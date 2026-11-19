// POST /api/apply: stores a "Talk to us" message (a founding-sprint enquiry),
// then emails it to the owner's inbox (worker/notify.ts) once the visitor has
// their answer.

import { checkApplication } from "../src/lib/apply.ts";
import { bypassing, checkOrigin, rateLimit, verifyTurnstile } from "./lib/guards.ts";
import { HttpError, json, readJson } from "./lib/http.ts";
import { sendAlert, type NotifyEnv, type StoredApplication } from "./notify.ts";

export const APPLY_MAX_BYTES = 24_000;
export const APPLY_PER_HOUR = 3;

export async function handleApply(req: Request, env: NotifyEnv, url: URL, ctx: ExecutionContext): Promise<Response> {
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
  const row: StoredApplication = {
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
    name: a.name,
    email: a.email,
    phone: a.phone,
    business: a.business,
    city: a.city,
    team_size: a.team,
    task: a.task,
    mode: a.mode,
    message: a.message,
    xray_json: a.xray ? JSON.stringify(a.xray) : null,
  };
  await env.DB.prepare(
    `INSERT INTO applications (id, created_at, name, email, phone, business, city, team_size, task, mode, message, xray_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(row.id, row.created_at, row.name, row.email, row.phone, row.business, row.city, row.team_size, row.task, row.mode, row.message, row.xray_json)
    .run();

  // The email goes after the response, so the visitor never waits on it.
  ctx.waitUntil(sendAlert(env, row));
  return json({ ok: true }, 201);
}
