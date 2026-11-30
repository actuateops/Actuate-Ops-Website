// "Needs a person" and the WhatsApp inbox: the queue, conversations, drafts
// to approve, replies by hand, the simulator (which plays the patient,
// client or guest) and the WhatsApp Cloud API webhook.

import { Hono } from "hono";
import type { Conversation, Message } from "../shared/api.ts";
import { normalisePhone } from "../shared/schema.ts";
import { getRec } from "./db.ts";
import { isDemo, need, product, type AppEnv, type Ctx } from "./context.ts";
import { bad, body, HttpError } from "./http.ts";
import { conversationFor, getConversation, parseWebhook, resolveQueue, sendNow, verifySignature, waConnected } from "./messaging.ts";
import { approveDraft, approveItem, discardDraft, dismissItem, getItem, hiddenFrom, openCounts, replacedByHand, toItem } from "./queue.ts";
import { handleInbound, simulate } from "./assistant.ts";
import { serverOf } from "./products.ts";

export const inbox = new Hono<AppEnv>();

/** An item this role may act on; one it can't see (hiddenFrom, ./queue.ts) is as good as not there. */
async function itemFor(c: Ctx, id: string) {
  const item = await getItem(c.env, id);
  if (hiddenFrom(c, item.payload)) throw new HttpError(404, "That item doesn't exist.");
  return item;
}

inbox.get("/queue", async (c) => {
  need(c, "queue");
  const done = c.req.query("status") === "done";
  const rows = await c.env.DB.prepare(
    `SELECT q.*, m.body AS draft, m.status AS draft_status, cv.name AS conv_name, cv.phone AS conv_phone
     FROM queue q
     LEFT JOIN messages m ON m.id = json_extract(q.payload, '$.message_id')
     LEFT JOIN conversations cv ON cv.id = q.conversation_id
     WHERE q.status ${done ? "!= 'open'" : "= 'open'"}
     ORDER BY ${done ? "q.resolved_at DESC" : "q.urgent DESC, q.created_at DESC"} LIMIT 200`,
  ).all<Record<string, unknown>>();
  const items = [];
  for (const r of rows.results) {
    const item = { ...toItem(r as never), draft: r.draft ?? null, draft_status: r.draft_status ?? null, conv_name: r.conv_name ?? null, conv_phone: r.conv_phone ?? null, batch: null as null | { count: number; preview: { name: string; body: string }[] } };
    if (hiddenFrom(c, item.payload)) continue;
    if (item.kind === "batch" && Array.isArray(item.payload?.message_ids)) {
      const ids = (item.payload!.message_ids as string[]).slice(0, 3);
      const preview = ids.length
        ? await c.env.DB.prepare(`SELECT m.body, cv.name FROM messages m JOIN conversations cv ON cv.id = m.conversation_id WHERE m.id IN (${ids.map(() => "?").join(",")})`)
            .bind(...ids)
            .all<{ body: string; name: string }>()
        : { results: [] };
      item.batch = { count: (item.payload!.message_ids as string[]).length, preview: preview.results };
    }
    items.push(item);
  }
  const counts = await openCounts(c);
  return c.json({ items, open: counts.open, urgent: counts.urgent });
});

/** Numbers for the menu: what's waiting for a person, unread chats. */
inbox.get("/counts", async (c) => {
  const u = c.get("user");
  if (!u) return c.json({ queue: 0, urgent: 0, unread: 0 });
  const [q, m] = await Promise.all([openCounts(c), c.env.DB.prepare("SELECT COUNT(*) AS n FROM conversations WHERE unread > 0").first<{ n: number }>()]);
  return c.json({ queue: q.open, urgent: q.urgent, unread: m?.n ?? 0 });
});

inbox.post("/queue/:id/approve", async (c) => {
  const u = need(c, "queue", "edit");
  const { text } = await body<{ text?: string }>(c.req.raw, 10_000);
  await itemFor(c, c.req.param("id"));
  await approveItem(c.env, c.req.param("id"), typeof text === "string" ? text : null, u.id);
  return c.json({ ok: true });
});

inbox.post("/queue/:id/dismiss", async (c) => {
  const u = need(c, "queue", "edit");
  await itemFor(c, c.req.param("id"));
  await dismissItem(c.env, c.req.param("id"), u.id);
  return c.json({ ok: true });
});

/** For items with nothing to send: the person has dealt with it. */
inbox.post("/queue/:id/done", async (c) => {
  const u = need(c, "queue", "edit");
  const item = await itemFor(c, c.req.param("id"));
  if (item.status !== "open") throw new HttpError(409, "Someone has already dealt with this.");
  await resolveQueue(c.env.DB, item.id, u.id, "Done");
  return c.json({ ok: true });
});

// ---------- Conversations ----------

inbox.get("/conversations", async (c) => {
  need(c, "messages");
  const q = (c.req.query("q") ?? "").trim().toLowerCase();
  const rows = await c.env.DB.prepare(
    `SELECT c.id, c.phone, c.name, c.entity, c.entity_id, c.last_at, c.last_text, c.unread,
       (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id AND m.status = 'draft') AS drafts
     FROM conversations c ${q ? "WHERE lower(c.name) LIKE ? OR c.phone LIKE ?" : ""} ORDER BY c.last_at DESC LIMIT 300`,
  )
    .bind(...(q ? [`%${q}%`, `%${q.replace(/\D/g, "") || q}%`] : []))
    .all<Conversation>();
  return c.json({ items: rows.results, connected: waConnected(c.env) });
});

inbox.get("/conversations/:id", async (c) => {
  need(c, "messages");
  const conv = await getConversation(c.env.DB, c.req.param("id"));
  const rows = await c.env.DB.prepare(
    "SELECT * FROM (SELECT rowid AS seq, id, conversation_id, direction, kind, body, file_id, status, meta, created_at FROM messages WHERE conversation_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 300) ORDER BY created_at ASC, seq ASC",
  )
    .bind(conv.id)
    .all<Omit<Message, "meta"> & { meta: string | null; seq: number }>();
  const messages = rows.results.map(({ seq: _seq, ...m }) => ({ ...m, meta: m.meta ? (JSON.parse(m.meta) as Record<string, unknown>) : null }));
  // What the team needs beside the chat: the patient's alert and next visit, the client, the guest's event.
  let about: Record<string, unknown> | null = null;
  if (conv.entity && conv.entity_id) {
    const rec = await getRec(c.env.DB, conv.entity_id, conv.entity);
    if (rec) {
      about = { entity: conv.entity, id: rec.id, title: rec.title, status: rec.status, data: rec.data };
      const more = serverOf(c.env).about[conv.entity];
      if (more) Object.assign(about, await more(c.env, rec));
    }
  }
  const { state: _state, stateObj, ...rest } = conv;
  return c.json({ conversation: { ...rest, offer: (stateObj as { offer?: unknown }).offer ?? null }, messages, about, connected: waConnected(c.env) });
});

inbox.post("/conversations/:id/read", async (c) => {
  need(c, "messages");
  await c.env.DB.prepare("UPDATE conversations SET unread = 0 WHERE id = ?").bind(c.req.param("id")).run();
  return c.json({ ok: true });
});

/** A reply typed by a person. Drafts waiting in this chat are set aside. */
inbox.post("/conversations/:id/send", async (c) => {
  const u = need(c, "messages", "edit");
  const { text } = await body<{ text?: string }>(c.req.raw, 10_000);
  const t = String(text ?? "").trim();
  if (!t) throw bad("Type a message first.", "text");
  if (t.length > 4000) throw bad("That's too long for one WhatsApp message.", "text");
  const conv = await getConversation(c.env.DB, c.req.param("id"));
  await replacedByHand(c.env, conv.id, u.id);
  const msg = await sendNow(c.env, conv, t, { by: u.id });
  await c.env.DB.prepare("UPDATE conversations SET unread = 0 WHERE id = ?").bind(conv.id).run();
  return c.json(msg);
});

/** Start a chat with someone new (or find the one already there). */
inbox.post("/conversations", async (c) => {
  const u = need(c, "messages", "edit");
  const b = await body<{ phone?: string; name?: string; text?: string }>(c.req.raw, 10_000);
  const phone = normalisePhone(String(b.phone ?? ""));
  if (!phone) throw bad("Enter a mobile number.", "phone");
  const conv = await conversationFor(c.env.DB, phone, String(b.name ?? "").slice(0, 80));
  if (b.text?.trim()) await sendNow(c.env, conv, b.text.trim().slice(0, 4000), { by: u.id });
  return c.json({ id: conv.id }, 201);
});

inbox.post("/messages/:id/approve", async (c) => {
  const u = need(c, "messages", "edit");
  const { text } = await body<{ text?: string }>(c.req.raw, 10_000);
  await approveDraft(c.env, c.req.param("id"), typeof text === "string" ? text : null, u.id);
  return c.json({ ok: true });
});

inbox.post("/messages/:id/discard", async (c) => {
  const u = need(c, "messages", "edit");
  await discardDraft(c.env, c.req.param("id"), u.id);
  return c.json({ ok: true });
});

/**
 * The simulator: a message as if a patient, client or guest sent it on
 * WhatsApp. It runs the same pipeline as real messages. Off once WhatsApp is
 * connected on a real install, so nobody can fake a customer's message.
 */
inbox.post("/simulate", async (c) => {
  need(c, "messages");
  if (waConnected(c.env) && !isDemo(c.env)) throw new HttpError(409, "WhatsApp is connected, so the simulator is off. Send a real message to the business number to test.");
  const b = await body<{ phone?: string; name?: string; text?: string; file?: { name: string; type: string; base64: string } }>(c.req.raw, 12_000_000);
  const phone = normalisePhone(String(b.phone ?? ""));
  if (!phone) throw bad("Enter the mobile number the message comes from.", "phone");
  if (!b.text?.trim() && !b.file) throw bad("Type a message or attach a file.", "text");
  if (b.file && (typeof b.file.base64 !== "string" || b.file.base64.length > 11_000_000)) throw bad("That file is too large for the simulator.");
  return c.json(await simulate(c.env, { phone, name: String(b.name ?? "").slice(0, 80), text: b.text, file: b.file }));
});

// ---------- WhatsApp Cloud API ----------

export const webhook = new Hono<AppEnv>();

/** Meta checks the address once, when the webhook is set up. */
webhook.get("/", (c) => {
  const mode = c.req.query("hub.mode");
  const token = c.req.query("hub.verify_token");
  if (mode === "subscribe" && c.env.WA_VERIFY_TOKEN && token === c.env.WA_VERIFY_TOKEN) return c.text(c.req.query("hub.challenge") ?? "");
  return c.text("Forbidden", 403);
});

webhook.post("/", async (c) => {
  const raw = await c.req.text();
  if (!(await verifySignature(c.env, raw, c.req.header("x-hub-signature-256") ?? null))) return c.text("Bad signature", 401);
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return c.text("Bad request", 400);
  }
  const { inbound, statuses } = parseWebhook(json);
  c.executionCtx.waitUntil(
    (async () => {
      for (const s of statuses) await c.env.DB.prepare("UPDATE messages SET status = ? WHERE wa_id = ? AND status IN ('sent', 'delivered')").bind(s.status === "read" || s.status === "delivered" ? s.status : s.status === "failed" ? "failed" : "sent", s.waId).run();
      for (const m of inbound) {
        try {
          await handleInbound(c.env, m);
        } catch (err) {
          console.error(`${product(c.env).id} inbound failed`, err instanceof Error ? err.message : err);
        }
      }
    })(),
  );
  return c.text("ok");
});
