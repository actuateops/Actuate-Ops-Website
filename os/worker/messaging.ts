// WhatsApp: conversations, messages, drafts and the queue. With the
// WhatsApp Cloud API connected (WA_TOKEN, WA_PHONE_ID), messages really go
// out; without it, the built-in simulator plays the other side, so demos
// and testing never message a real person.

import type { AiMode, Conversation, Message } from "../shared/api.ts";
import { render } from "../shared/templates.ts";
import { getSetting } from "./db.ts";
import type { Env } from "./env.ts";
import { HttpError, nowIso, uid } from "./http.ts";

export const waConnected = (env: Env) => !!(env.WA_TOKEN && env.WA_PHONE_ID);
const graph = (env: Env) => `https://graph.facebook.com/${env.WA_GRAPH_VERSION || "v23.0"}`;

interface ConvRow extends Omit<Conversation, "drafts"> {
  state: string | null;
}

export interface Conv extends ConvRow {
  stateObj: Record<string, unknown>;
}

const toConv = (r: ConvRow): Conv => ({ ...r, stateObj: r.state ? (JSON.parse(r.state) as Record<string, unknown>) : {} });

export async function getConversation(db: D1Database, id: string): Promise<Conv> {
  const r = await db.prepare("SELECT * FROM conversations WHERE id = ?").bind(id).first<ConvRow>();
  if (!r) throw new HttpError(404, "That conversation doesn't exist.");
  return toConv(r);
}

export async function conversationFor(db: D1Database, phone: string, name = "", link?: { entity: string; id: string }): Promise<Conv> {
  const found = await db.prepare("SELECT * FROM conversations WHERE phone = ?").bind(phone).first<ConvRow>();
  if (found) {
    if ((name && !found.name) || (link && !found.entity_id)) {
      await db.prepare("UPDATE conversations SET name = COALESCE(NULLIF(name, ''), ?), entity = COALESCE(entity, ?), entity_id = COALESCE(entity_id, ?) WHERE id = ?").bind(name, link?.entity ?? null, link?.id ?? null, found.id).run();
      return getConversation(db, found.id);
    }
    return toConv(found);
  }
  const id = uid("c_");
  await db.prepare("INSERT INTO conversations (id, phone, name, entity, entity_id, last_at, last_text, unread) VALUES (?, ?, ?, ?, ?, ?, '', 0)").bind(id, phone, name, link?.entity ?? null, link?.id ?? null, nowIso()).run();
  return getConversation(db, id);
}

export async function linkConversation(db: D1Database, convId: string, entity: string, id: string, name?: string): Promise<void> {
  await db.prepare("UPDATE conversations SET entity = ?, entity_id = ?, name = COALESCE(?, name) WHERE id = ?").bind(entity, id, name ?? null, convId).run();
}

export async function setState(db: D1Database, convId: string, state: Record<string, unknown> | null): Promise<void> {
  await db.prepare("UPDATE conversations SET state = ? WHERE id = ?").bind(state ? JSON.stringify(state) : null, convId).run();
}

export async function addMessage(
  db: D1Database,
  convId: string,
  m: { direction: "in" | "out"; body: string; kind?: string; status: string; meta?: Record<string, unknown>; file_id?: string | null; wa_id?: string | null; by?: string | null },
): Promise<Message> {
  const id = uid("m_");
  const at = nowIso();
  await db.batch([
    db
      .prepare("INSERT INTO messages (id, conversation_id, direction, kind, body, file_id, status, wa_id, meta, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(id, convId, m.direction, m.kind ?? "text", m.body, m.file_id ?? null, m.status, m.wa_id ?? null, m.meta ? JSON.stringify(m.meta) : null, at, m.by ?? null),
    m.status === "draft"
      ? db.prepare("UPDATE conversations SET last_at = ? WHERE id = ?").bind(at, convId)
      : db
          .prepare("UPDATE conversations SET last_at = ?, last_text = ?, unread = unread + ? WHERE id = ?")
          .bind(at, (m.direction === "out" ? "You: " : "") + (m.body || (m.kind === "image" ? "Photo" : m.kind === "document" ? "Document" : m.kind === "audio" ? "Voice note" : "")).slice(0, 140), m.direction === "in" ? 1 : 0, convId),
  ]);
  return { id, conversation_id: convId, direction: m.direction, kind: m.kind ?? "text", body: m.body, file_id: m.file_id ?? null, status: m.status, meta: m.meta ?? null, created_at: at };
}

/** Sends free text (inside WhatsApp's 24-hour window) or, when it starts a conversation, a template. */
async function deliver(env: Env, phone: string, text: string, template?: { name: string; lang: string; vars: Record<string, string> }): Promise<{ ok: boolean; wa_id: string | null; error?: string }> {
  if (!waConnected(env)) return { ok: true, wa_id: null };
  const to = phone.replace(/\D/g, "");
  const payload = template
    ? {
        messaging_product: "whatsapp",
        to,
        type: "template",
        template: {
          name: template.name,
          language: { code: template.lang === "en" ? "en" : template.lang },
          components: [{ type: "body", parameters: Object.entries(template.vars).map(([k, v]) => ({ type: "text", parameter_name: k, text: v })) }],
        },
      }
    : { messaging_product: "whatsapp", to, type: "text", text: { body: text, preview_url: true } };
  try {
    const res = await fetch(`${graph(env)}/${env.WA_PHONE_ID}/messages`, { method: "POST", headers: { authorization: `Bearer ${env.WA_TOKEN}`, "content-type": "application/json" }, body: JSON.stringify(payload) });
    const out = (await res.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string } };
    if (!res.ok) return { ok: false, wa_id: null, error: out.error?.message ?? `WhatsApp said ${res.status}` };
    return { ok: true, wa_id: out.messages?.[0]?.id ?? null };
  } catch (err) {
    return { ok: false, wa_id: null, error: err instanceof Error ? err.message : "Couldn't reach WhatsApp" };
  }
}

export async function sendNow(env: Env, conv: Conv, text: string, o: { by?: string | null; meta?: Record<string, unknown>; template?: { key: string; lang: string; vars: Record<string, string> } } = {}): Promise<Message> {
  const d = await deliver(env, conv.phone, text, o.template ? { name: `os_${o.template.key}`, lang: o.template.lang, vars: o.template.vars } : undefined);
  return addMessage(env.DB, conv.id, { direction: "out", body: text, status: d.ok ? "sent" : "failed", wa_id: d.wa_id, by: o.by ?? null, meta: { ...o.meta, ...(d.error ? { error: d.error } : {}), simulated: !waConnected(env) || undefined } });
}

/** Sends a draft that was approved; returns the sent message. */
export async function sendDraft(env: Env, messageId: string, text: string | null, by: string | null): Promise<Message> {
  const m = await env.DB.prepare("SELECT * FROM messages WHERE id = ? AND status = 'draft'").bind(messageId).first<Message & { meta: string | null }>();
  if (!m) throw new HttpError(409, "That draft was already sent or discarded.");
  const conv = await getConversation(env.DB, m.conversation_id);
  const body = (text ?? m.body).trim();
  if (!body) throw new HttpError(400, "The message is empty.", "text");
  const old = m.meta ? (JSON.parse(m.meta) as Record<string, unknown>) : {};
  const edited = text !== null && text.trim() !== m.body.trim();
  // Messages that start a conversation go as their approved template, unless a person rewrote them.
  const t = old.template as { key: string; lang: string; vars: Record<string, string> } | undefined;
  const d = await deliver(env, conv.phone, body, t && !edited ? { name: `os_${t.key}`, lang: t.lang, vars: t.vars } : undefined);
  const meta = { ...old, approved_by: by, edited: edited || undefined, ...(d.error ? { error: d.error } : {}), simulated: !waConnected(env) || undefined };
  const at = nowIso();
  await env.DB.batch([
    env.DB.prepare("UPDATE messages SET body = ?, status = ?, wa_id = ?, meta = ?, created_at = ? WHERE id = ?").bind(body, d.ok ? "sent" : "failed", d.wa_id, JSON.stringify(meta), at, messageId),
    env.DB.prepare("UPDATE conversations SET last_at = ?, last_text = ? WHERE id = ?").bind(at, `You: ${body}`.slice(0, 140), conv.id),
  ]);
  return { ...m, body, status: d.ok ? "sent" : "failed", meta, created_at: at };
}

export async function queueItem(db: D1Database, q: { kind: string; title: string; detail?: string; urgent?: boolean; entity?: string | null; entity_id?: string | null; conversation_id?: string | null; payload?: Record<string, unknown> }): Promise<string> {
  const id = uid("q_");
  await db
    .prepare("INSERT INTO queue (id, kind, title, detail, urgent, entity, entity_id, conversation_id, payload, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)")
    .bind(id, q.kind, q.title.slice(0, 200), (q.detail ?? "").slice(0, 2000), q.urgent ? 1 : 0, q.entity ?? null, q.entity_id ?? null, q.conversation_id ?? null, q.payload ? JSON.stringify(q.payload) : null, nowIso())
    .run();
  return id;
}

export async function resolveQueue(db: D1Database, id: string, by: string | null, outcome: string, status: "done" | "dismissed" = "done"): Promise<void> {
  await db.prepare("UPDATE queue SET status = ?, resolved_at = ?, resolved_by = ?, outcome = ? WHERE id = ? AND status = 'open'").bind(status, nowIso(), by, outcome, id).run();
}

export async function modeFor(env: Env, workflow: string): Promise<AiMode> {
  const ai = await getSetting<{ modes: Record<string, AiMode> }>(env.DB, "ai", { modes: {} });
  return ai.modes[workflow] ?? "assisted";
}

export interface Reply {
  text: string;
  /** What happens when it's approved (book, move, cancel...). */
  action?: Record<string, unknown> | null;
  /** May go on its own in "Within limits" mode. */
  routine?: boolean;
  title: string;
  detail?: string;
  urgent?: boolean;
  entity?: string | null;
  entity_id?: string | null;
}

/**
 * Sends, drafts or just notes a reply, depending on the workflow's mode.
 * `run` carries out the reply's action (booking, recording an RSVP...) when
 * it's sent: straight away for routine replies within limits, else on
 * approval.
 */
export async function respond(env: Env, conv: Conv, workflow: string, r: Reply, run: (action: Record<string, unknown>) => Promise<void>): Promise<"sent" | "drafted" | "shadow"> {
  const mode = await modeFor(env, workflow);
  if (mode === "auto" && r.routine && !r.urgent) {
    if (r.action) await run(r.action);
    await sendNow(env, conv, r.text, { meta: { ai: true, workflow } });
    return "sent";
  }
  const msg = await addMessage(env.DB, conv.id, { direction: "out", body: r.text, status: "draft", meta: { ai: true, workflow, shadow: mode === "shadow" || undefined } });
  if (mode === "shadow") {
    if (r.urgent) await queueItem(env.DB, { kind: "urgent", title: r.title, detail: r.detail, urgent: true, entity: r.entity, entity_id: r.entity_id, conversation_id: conv.id });
    return "shadow";
  }
  await queueItem(env.DB, { kind: "reply", title: r.title, detail: r.detail ?? r.text, urgent: r.urgent, entity: r.entity, entity_id: r.entity_id, conversation_id: conv.id, payload: { message_id: msg.id, action: r.action ?? null, workflow } });
  return "drafted";
}

/** The rendered template text for a product, with the client's own wording if they changed it. */
export async function say(env: Env, product: string, key: string, lang: string, vars: Record<string, string | number | null | undefined>): Promise<string> {
  const overrides = await getSetting<Record<string, Partial<Record<string, string>>>>(env.DB, "templates", {});
  return render(product, key, lang, vars, overrides);
}

// ---------- The WhatsApp Cloud API webhook ----------

export async function verifySignature(env: Env, raw: string, header: string | null): Promise<boolean> {
  if (!env.WA_APP_SECRET || !header?.startsWith("sha256=")) return false;
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.WA_APP_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = [...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(raw)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const want = header.slice(7);
  if (sig.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ want.charCodeAt(i);
  return diff === 0;
}

export interface Inbound {
  phone: string;
  name: string;
  kind: "text" | "image" | "document" | "audio" | "other";
  text: string;
  mediaId?: string;
  mime?: string;
  filename?: string;
  waId?: string;
}

/** Parses a webhook body into inbound messages and delivery updates. */
export function parseWebhook(json: unknown): { inbound: Inbound[]; statuses: { waId: string; status: string }[] } {
  const inbound: Inbound[] = [];
  const statuses: { waId: string; status: string }[] = [];
  const root = (json ?? {}) as { entry?: { changes?: { value?: Record<string, unknown> }[] }[] };
  for (const entry of root.entry ?? [])
    for (const ch of entry.changes ?? []) {
      const v = ch.value ?? {};
      const contacts = (v.contacts as { wa_id: string; profile?: { name?: string } }[] | undefined) ?? [];
      for (const m of (v.messages as Record<string, unknown>[] | undefined) ?? []) {
        const from = String(m.from ?? "");
        const name = contacts.find((c) => c.wa_id === from)?.profile?.name ?? "";
        const type = String(m.type ?? "text");
        const media = (m[type] ?? {}) as { id?: string; mime_type?: string; caption?: string; filename?: string };
        inbound.push({
          phone: `+${from}`,
          name,
          kind: type === "text" ? "text" : type === "image" ? "image" : type === "document" ? "document" : type === "audio" ? "audio" : "other",
          text: type === "text" ? String((m.text as { body?: string })?.body ?? "") : type === "button" ? String((m.button as { text?: string })?.text ?? "") : String(media.caption ?? ""),
          mediaId: media.id,
          mime: media.mime_type,
          filename: media.filename,
          waId: String(m.id ?? ""),
        });
      }
      for (const s of (v.statuses as { id: string; status: string }[] | undefined) ?? []) statuses.push({ waId: s.id, status: s.status });
    }
  return { inbound, statuses };
}

/** Downloads a WhatsApp media file (it needs the access token). */
export async function fetchMedia(env: Env, mediaId: string): Promise<{ bytes: ArrayBuffer; type: string } | null> {
  if (!waConnected(env)) return null;
  const meta = (await (await fetch(`${graph(env)}/${mediaId}`, { headers: { authorization: `Bearer ${env.WA_TOKEN}` } })).json()) as { url?: string; mime_type?: string };
  if (!meta.url) return null;
  const res = await fetch(meta.url, { headers: { authorization: `Bearer ${env.WA_TOKEN}` } });
  if (!res.ok) return null;
  return { bytes: await res.arrayBuffer(), type: meta.mime_type ?? res.headers.get("content-type") ?? "application/octet-stream" };
}
