// POST /api/apply: stores a "Talk to us" message (a founding-sprint enquiry).

import { checkApplication } from "../src/lib/apply.ts";
import { bypassing, checkOrigin, rateLimit, verifyTurnstile, type GuardEnv } from "./lib/guards.ts";
import { HttpError, json, readJson } from "./lib/http.ts";

export const APPLY_MAX_BYTES = 24_000;
export const APPLY_PER_HOUR = 3;

export async function handleApply(req: Request, env: GuardEnv, url: URL): Promise<Response> {
  if (req.method !== "POST") throw new HttpError(405, "Use POST.");
  checkOrigin(req, env, url);
  const body = await readJson(req, APPLY_MAX_BYTES);

  // Bots fill every field, including the one people never see. Pretend it worked.
  if (typeof body.website === "string" && body.website.trim()) return json({ ok: true }, 201);

  const checked = checkApplication(body);
  if (!checked.ok) throw new HttpError(400, checked.error.message, checked.error.field);

  const ip = req.headers.get("cf-connecting-ip");
  if (!bypassing(env, url)) {
    await verifyTurnstile(env, body.token, "apply", ip);
    await rateLimit(env, ip ?? "unknown", "apply", APPLY_PER_HOUR);
  }

  const a = checked.value;
  await env.DB.prepare(
    `INSERT INTO applications (id, created_at, name, email, phone, business, city, team_size, task, mode, message, xray_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      crypto.randomUUID(),
      new Date().toISOString(),
      a.name,
      a.email,
      a.phone,
      a.business,
      a.city,
      a.team,
      a.task,
      a.mode,
      a.message,
      a.xray ? JSON.stringify(a.xray) : null,
    )
    .run();

  return json({ ok: true }, 201);
}
