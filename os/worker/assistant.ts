// What happens when a message arrives on WhatsApp (or in the simulator).
// AI (or the rules, when AI is off) only reads the message; plain software
// decides what can be offered, and the workflow's mode decides whether the
// reply waits for a person. Replies that change something (a booking, an
// RSVP) carry an action, which runs only when the reply is sent.
//
// Each product has its own pipeline and actions (worker/products/<id>/);
// a product without one hands every message to a person.

import { addMessage, conversationFor, fetchMedia, getConversation } from "./messaging.ts";
import type { Env } from "./env.ts";
import { saveFile, type FileRow } from "./files.ts";
import { serverOf, type IncomingMessage } from "./products.ts";

export type { IncomingMessage } from "./products.ts";

const fileKinds = ["image", "document", "audio"];

/** Saves the message and runs the product's pipeline. */
export async function handleInbound(env: Env, m: IncomingMessage): Promise<{ conversation_id: string; outcome: string }> {
  if (m.waId && (await env.DB.prepare("SELECT 1 FROM messages WHERE wa_id = ?").bind(m.waId).first())) {
    const conv = await conversationFor(env.DB, m.phone, m.name);
    return { conversation_id: conv.id, outcome: "duplicate" };
  }
  const conv = await conversationFor(env.DB, m.phone, m.name);
  let file: FileRow | null = null;
  if (fileKinds.includes(m.kind)) {
    const media = m.bytes ? { bytes: m.bytes, type: m.mime ?? "application/octet-stream" } : m.mediaId ? await fetchMedia(env, m.mediaId) : null;
    if (media) {
      try {
        file = await saveFile(env, { name: m.filename || `${m.kind === "image" ? "photo" : m.kind === "audio" ? "voice-note" : "document"}-${Date.now()}`, type: media.type, bytes: media.bytes, entity: "conversation", entity_id: conv.id });
      } catch (err) {
        console.error("couldn't keep a WhatsApp file", err instanceof Error ? err.message : err);
      }
    }
  }
  await addMessage(env.DB, conv.id, { direction: "in", body: m.text, kind: m.kind === "other" ? "text" : m.kind, status: "received", file_id: file?.id ?? null, wa_id: m.waId ?? null });
  const fresh = await getConversation(env.DB, conv.id);
  const outcome = await serverOf(env).inbound(env, fresh, m, file);
  return { conversation_id: conv.id, outcome };
}

/** Runs what an approved (or automatic) reply does, if the product has that kind of action. */
export async function runAction(env: Env, convId: string, action: Record<string, unknown>, by: string | null): Promise<void> {
  const conv = await getConversation(env.DB, convId);
  const run = serverOf(env).actions[String(action.type ?? "")];
  if (run) await run(env, conv, action, by);
}

/** The demo's simulator: a message as if sent by a patient, client or guest. */
export async function simulate(env: Env, b: { phone: string; name?: string; text?: string; file?: { name: string; type: string; base64: string } }): Promise<{ conversation_id: string; outcome: string }> {
  const bytes = b.file ? Uint8Array.from(atob(b.file.base64), (ch) => ch.charCodeAt(0)).buffer : undefined;
  const kind = b.file ? (b.file.type.startsWith("image/") ? "image" : b.file.type.startsWith("audio/") ? "audio" : "document") : "text";
  return handleInbound(env, { phone: b.phone, name: b.name ?? "", kind, text: (b.text ?? "").slice(0, 4000), bytes, mime: b.file?.type, filename: b.file?.name });
}
