// Demo installs only (DEMO=1): sample data that's always about today. The
// first request of each day resets it (keeping any brand the demo was
// switched to), and "Reset demo" in Settings does the same on demand. The
// sample WhatsApp conversations go through the real pipeline, so what's in
// "Needs a person" is exactly what the product would have drafted.

import { setSetting } from "../db.ts";
import { isDemo, product, todayOf } from "../context.ts";
import type { Env } from "../env.ts";
import { nowIso } from "../http.ts";
import { handleInbound } from "../assistant.ts";
import { approveItem } from "../queue.ts";
import { addDays } from "../../shared/dates.ts";
import { DENTAL_CHATS, seedDental } from "./dental.ts";
import { CA_CHATS, sampleBill, seedCa } from "./ca.ts";
import { EVENTS_CHATS, seedEvents } from "./events.ts";
import { seedSite } from "./site.ts";

interface SeedState {
  day: string;
  state: "running" | "done";
  at: string;
}

/** Is the demo's data ready for today? Resets it if not (one request claims the work). */
export async function ensureDemo(env: Env): Promise<boolean> {
  if (!isDemo(env)) return true;
  const today = todayOf(env);
  const row = await env.DB.prepare("SELECT value, updated_at FROM settings WHERE key = 'seed'").first<{ value: string; updated_at: string }>();
  const s = row ? (JSON.parse(row.value) as SeedState) : null;
  if (s && s.day === today && s.state === "done") return true;
  if (s?.state === "running" && Date.now() - Date.parse(s.at) < 120_000) return false;
  const value = JSON.stringify({ day: today, state: "running", at: nowIso() });
  const claim = row
    ? await env.DB.prepare("UPDATE settings SET value = ?, updated_at = ? WHERE key = 'seed' AND updated_at = ?").bind(value, nowIso(), row.updated_at).run()
    : await env.DB.prepare("INSERT INTO settings (key, value, updated_at) VALUES ('seed', ?, ?) ON CONFLICT (key) DO NOTHING").bind(value, nowIso()).run();
  if (!claim.meta.changes) return false;
  try {
    await resetDemo(env, { keepBrand: true });
    return true;
  } catch (err) {
    await env.DB.prepare("DELETE FROM settings WHERE key = 'seed'").run();
    throw err;
  }
}

const WIPE = ["records", "audit", "files", "counters", "queue", "conversations", "messages", "ai_runs", "login_codes"];

export async function resetDemo(env: Env, o: { keepBrand: boolean }): Promise<void> {
  if (env.FILES) {
    const keys = (await env.DB.prepare("SELECT r2_key FROM files").all<{ r2_key: string }>()).results.map((r) => r.r2_key);
    for (let i = 0; i < keys.length; i += 500) await env.FILES.delete(keys.slice(i, i + 500));
  }
  await env.DB.batch([
    ...WIPE.map((t) => env.DB.prepare(`DELETE FROM ${t}`)),
    env.DB.prepare(`DELETE FROM settings WHERE key NOT IN ('seed', 'origin'${o.keepBrand ? ", 'brand'" : ""})`),
  ]);
  await setSetting(env.DB, "setup", { done: true, at: nowIso() });
  const p = product(env).id;
  if (p === "dental") await seedDental(env);
  else if (p === "ca") await seedCa(env);
  else await seedEvents(env);
  await seedSite(env, p);
  await sampleChats(env, p);
  await env.DB.prepare("DELETE FROM audit").run();
  await setSetting(env.DB, "seed", { day: todayOf(env), state: "done", at: nowIso() });
}

async function approveOpen(env: Env, conversationId: string, by: string): Promise<void> {
  const q = await env.DB.prepare("SELECT id FROM queue WHERE conversation_id = ? AND status = 'open' ORDER BY created_at DESC LIMIT 1").bind(conversationId).first<{ id: string }>();
  if (q) await approveItem(env, q.id, null, by);
}

async function sampleChats(env: Env, p: string): Promise<void> {
  if (p === "dental") {
    // One booking that went all the way through: asked, offered, picked, booked.
    const a = await handleInbound(env, { phone: "+919000010008", name: "Ananya Krishnan", kind: "text", text: "Hi, I need a check-up and cleaning next week, any evening after 6 is fine" });
    await approveOpen(env, a.conversation_id, "u_demo_frontdesk");
    await handleInbound(env, { phone: "+919000010008", name: "Ananya Krishnan", kind: "text", text: "2" });
    await approveOpen(env, a.conversation_id, "u_demo_frontdesk");
    for (const c of DENTAL_CHATS) await handleInbound(env, { phone: c.phone, name: c.name, kind: "text", text: c.text });
    return;
  }
  if (p === "ca") {
    const [bills, question] = CA_CHATS("+919000020001");
    const shreeji = await env.DB.prepare("SELECT json_extract(data, '$.gstins[0].gstin') AS g FROM records WHERE entity = 'client' AND json_extract(data, '$.phone') = ?").bind(bills!.phone).first<{ g: string }>();
    for (const [i, seller] of ["Maninagar Hardware Mart", "Kankaria Electric Works"].entries()) {
      const text = sampleBill(seller, "Shreeji Textiles", shreeji?.g ?? "", addDays(todayOf(env), -1 - i));
      await handleInbound(env, { phone: bills!.phone, name: bills!.name, kind: "document", text: "", bytes: new TextEncoder().encode(text).buffer as ArrayBuffer, mime: "text/plain", filename: `bill-${i + 1}-${seller.toLowerCase().replace(/[^a-z]+/g, "-")}.txt` });
    }
    await handleInbound(env, { phone: question!.phone, name: question!.name, kind: "text", text: question!.text });
    return;
  }
  // Event OS: a new enquiry, and two wedding guests replying to their invitation.
  await handleInbound(env, { phone: EVENTS_CHATS[0]!.phone, name: EVENTS_CHATS[0]!.name, kind: "text", text: EVENTS_CHATS[0]!.text });
  const invited = await env.DB.prepare(
    "SELECT g.id, json_extract(g.data, '$.phone') AS phone, g.title AS name FROM records g JOIN records e ON e.id = g.parent_id WHERE g.entity = 'guest' AND e.entity = 'event' AND e.title LIKE '%wedding%' AND g.status = 'invited' AND json_extract(g.data, '$.phone') != '' ORDER BY g.title LIMIT 2",
  ).all<{ id: string; phone: string; name: string }>();
  for (const [i, g] of invited.results.entries()) await handleInbound(env, { phone: g.phone, name: g.name, kind: "text", text: EVENTS_CHATS[i + 1]!.text });
}
