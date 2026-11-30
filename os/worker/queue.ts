// "Needs a person": approving a drafted reply runs what it does (books the
// slot, records the RSVP) and then sends it; dismissing discards the draft.
// Scheduled messages (reminders, recalls) can wait as one batch.

import type { QueueItem } from "../shared/api.ts";
import type { Env } from "./env.ts";
import { can, type Ctx } from "./context.ts";
import { HttpError, nowIso } from "./http.ts";
import { addMessage, conversationFor, modeFor, queueItem, resolveQueue, sendDraft, sendNow } from "./messaging.ts";
import { runAction } from "./assistant.ts";

interface Row extends Omit<QueueItem, "payload"> {
  payload: string | null;
}

export const toItem = (r: Row): QueueItem => ({ ...r, payload: r.payload ? (JSON.parse(r.payload) as Record<string, unknown>) : null });

/**
 * An item can belong to a module (payload.module): OB/GYN OS's blood
 * pressure flags are Antenatal visits', its abnormal results Lab tests'. A
 * role without that module neither sees nor counts the item, so the front
 * desk isn't shown readings and results meant for the doctor. Items
 * without one are for everyone with the queue, as they always were.
 */
export const hiddenFrom = (c: Ctx, payload: unknown): boolean => {
  const m = (payload as { module?: unknown } | null | undefined)?.module;
  return typeof m === "string" && !!m && !can(c, m);
};

/** What's open for the signed-in role: the menu's count, Today's and the queue's own. */
export async function openCounts(c: Ctx): Promise<{ open: number; urgent: number }> {
  const rows = await c.env.DB.prepare("SELECT urgent, json_extract(payload, '$.module') AS module FROM queue WHERE status = 'open'").all<{ urgent: number | null; module: string | null }>();
  const mine = rows.results.filter((r) => !r.module || can(c, r.module));
  return { open: mine.length, urgent: mine.filter((r) => r.urgent).length };
}

export async function getItem(env: Env, id: string): Promise<QueueItem> {
  const r = await env.DB.prepare("SELECT * FROM queue WHERE id = ?").bind(id).first<Row>();
  if (!r) throw new HttpError(404, "That item doesn't exist.");
  return toItem(r);
}

/** Approve: run the reply's action (if any), send it (edited or not), close the item. */
export async function approveItem(env: Env, id: string, text: string | null, by: string | null): Promise<void> {
  const item = await getItem(env, id);
  if (item.status !== "open") throw new HttpError(409, "Someone has already dealt with this.");
  const p = item.payload ?? {};
  if (item.kind === "batch") {
    const ids = Array.isArray(p.message_ids) ? (p.message_ids as string[]) : [];
    let sent = 0;
    for (const mid of ids) {
      try {
        await sendDraft(env, mid, null, by);
        sent++;
      } catch {
        // already sent or discarded on its own
      }
    }
    await resolveQueue(env.DB, id, by, `Sent ${sent} of ${ids.length}`);
    return;
  }
  if (p.action && item.conversation_id) await runAction(env, item.conversation_id, p.action as Record<string, unknown>, by);
  if (typeof p.message_id === "string") await sendDraft(env, p.message_id, text, by);
  await resolveQueue(env.DB, id, by, text !== null ? "Edited and sent" : p.message_id ? "Approved and sent" : "Done");
}

/** Dismiss: the draft (or batch of drafts) is discarded and nothing is sent. */
export async function dismissItem(env: Env, id: string, by: string | null, outcome = "Dismissed"): Promise<void> {
  const item = await getItem(env, id);
  if (item.status !== "open") throw new HttpError(409, "Someone has already dealt with this.");
  const p = item.payload ?? {};
  const ids = [...(typeof p.message_id === "string" ? [p.message_id] : []), ...(Array.isArray(p.message_ids) ? (p.message_ids as string[]) : [])];
  for (const mid of ids) await env.DB.prepare("UPDATE messages SET status = 'discarded' WHERE id = ? AND status = 'draft'").bind(mid).run();
  await resolveQueue(env.DB, id, by, outcome, "dismissed");
}

/** Approving a draft from the inbox closes its queue item too. */
export async function approveDraft(env: Env, messageId: string, text: string | null, by: string | null): Promise<void> {
  const q = await env.DB.prepare("SELECT id FROM queue WHERE status = 'open' AND json_extract(payload, '$.message_id') = ? LIMIT 1").bind(messageId).first<{ id: string }>();
  if (q) return approveItem(env, q.id, text, by);
  await sendDraft(env, messageId, text, by);
}

export async function discardDraft(env: Env, messageId: string, by: string | null): Promise<void> {
  const q = await env.DB.prepare("SELECT id FROM queue WHERE status = 'open' AND json_extract(payload, '$.message_id') = ? LIMIT 1").bind(messageId).first<{ id: string }>();
  if (q) return dismissItem(env, q.id, by, "Discarded");
  await env.DB.prepare("UPDATE messages SET status = 'discarded' WHERE id = ? AND status = 'draft'").bind(messageId).run();
}

/** A person replied by hand: drafts in that conversation are set aside. */
export async function replacedByHand(env: Env, conversationId: string, by: string | null): Promise<void> {
  const open = await env.DB.prepare("SELECT id FROM queue WHERE status = 'open' AND kind = 'reply' AND conversation_id = ?").bind(conversationId).all<{ id: string }>();
  for (const q of open.results) await dismissItem(env, q.id, by, "Answered by hand");
}

export interface Outgoing {
  phone: string;
  name: string;
  link?: { entity: string; id: string };
  text: string;
  template: { key: string; lang: string; vars: Record<string, string> };
  /** Marks the record so the message isn't made twice (reminded_at, recalled...). */
  after?: () => Promise<void>;
}

/**
 * Scheduled messages for a workflow: sent straight away "Within limits",
 * kept as one batch to approve when "Assisted", not made at all in "Shadow".
 */
export async function sendBatch(env: Env, workflow: string, title: string, items: Outgoing[]): Promise<number> {
  if (!items.length) return 0;
  const mode = await modeFor(env, workflow);
  if (mode === "shadow") return 0;
  if (mode === "auto") {
    for (const it of items) {
      const conv = await conversationFor(env.DB, it.phone, it.name, it.link);
      await sendNow(env, conv, it.text, { meta: { workflow, scheduled: true }, template: it.template });
      await it.after?.();
    }
    return items.length;
  }
  const ids: string[] = [];
  for (const it of items) {
    const conv = await conversationFor(env.DB, it.phone, it.name, it.link);
    const m = await addMessage(env.DB, conv.id, { direction: "out", body: it.text, status: "draft", meta: { workflow, scheduled: true, template: it.template } });
    ids.push(m.id);
    await it.after?.();
  }
  await queueItem(env.DB, { kind: "batch", title, detail: `${ids.length} ${ids.length === 1 ? "message is" : "messages are"} ready. Approve to send them all, or open WhatsApp to change any first.`, payload: { message_ids: ids, workflow, at: nowIso() } });
  return ids.length;
}
