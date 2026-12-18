// Demo installs only (DEMO=1): sample data that's always about today. The
// first request of each day resets it (keeping any brand the demo was
// switched to), and "Reset demo" in Settings does the same on demand. Each
// product seeds its own records, users and business details, its website's
// content and sample WhatsApp conversations (worker/products/<id>/). The
// conversations go through the real pipeline, so what's in "Needs a
// person" is exactly what the product would have drafted.

import { setSetting } from "../db.ts";
import { isDemo, todayOf } from "../context.ts";
import type { Env } from "../env.ts";
import { nowIso } from "../http.ts";
import { serverOf } from "../products.ts";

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
  const p = serverOf(env);
  await p.seed(env);
  if (p.demoSite) await setSetting(env.DB, "site", p.demoSite);
  if (p.chats) await p.chats(env);
  // The seed's own audit trail goes; a product's deliberate timeline entries stay.
  await env.DB.prepare(`DELETE FROM audit${p.keepAudit.length ? ` WHERE ${p.keepAudit.map(() => "action NOT LIKE ?").join(" AND ")}` : ""}`)
    .bind(...p.keepAudit.map((k) => `${k}%`))
    .run();
  await setSetting(env.DB, "seed", { day: todayOf(env), state: "done", at: nowIso() });
}
