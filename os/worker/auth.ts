// Staff sign-in, branded per install: an email code (no passwords), and on
// demo installs a one-click sign-in for each role. Sessions are random
// tokens in an HttpOnly cookie; only their hash is stored.

import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { Me } from "../shared/api.ts";
import { getSetting } from "./db.ts";
import type { AppEnv, Ctx } from "./context.ts";
import { isDemo, product } from "./context.ts";
import type { Env } from "./env.ts";
import { body, HttpError, nowIso, sha256, uid } from "./http.ts";
import { clientIp, rateLimit } from "./guards.ts";

const COOKIE = "os_session";
const DAYS = 30;
const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;

const randomToken = () => [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");

export async function sessionUser(c: Ctx): Promise<Me | null> {
  const token = getCookie(c, COOKIE);
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const row = await c.env.DB.prepare(
    `SELECT u.id, u.name, u.email, u.role, u.link_id, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.id = ? AND u.status = 'active'`,
  )
    .bind(await sha256(token))
    .first<Me & { expires_at: string }>();
  if (!row || row.expires_at < nowIso()) return null;
  return { id: row.id, name: row.name, email: row.email, role: row.role, link_id: row.link_id };
}

async function startSession(c: Ctx, userId: string): Promise<void> {
  const token = randomToken();
  const expires = new Date(Date.now() + DAYS * 86_400_000).toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare("INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)").bind(await sha256(token), userId, nowIso(), expires),
    c.env.DB.prepare("UPDATE users SET last_login_at = ? WHERE id = ?").bind(nowIso(), userId),
    c.env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(nowIso()),
  ]);
  const secure = new URL(c.req.url).protocol === "https:";
  setCookie(c, COOKIE, token, { httpOnly: true, secure, sameSite: "Lax", path: "/", maxAge: DAYS * 86_400 });
}

const isLocal = (req: Request) => ["localhost", "127.0.0.1"].includes(new URL(req.url).hostname);

async function sendCode(env: Env, to: string, code: string, brand: string): Promise<void> {
  if (!env.MAIL || !env.MAIL_FROM) throw new HttpError(503, "Email isn't set up for this install yet, so sign-in codes can't be sent.");
  await env.MAIL.send({
    to,
    from: { name: brand, email: env.MAIL_FROM },
    subject: `${code} is your sign-in code for ${brand}`,
    text: `Your sign-in code for ${brand} is ${code}.\n\nIt works for 10 minutes. If you didn't ask for it, you can ignore this email.\n`,
  });
}

export const auth = new Hono<AppEnv>();

/** Step 1: email a six-digit code to a team member. */
auth.post("/code", async (c) => {
  const { email: raw } = await body<{ email?: string }>(c.req.raw, 2000);
  const email = String(raw ?? "").trim().toLowerCase();
  if (!EMAIL.test(email)) throw new HttpError(400, "Enter the email address you were added with.", "email");
  await rateLimit(c.env, `${clientIp(c.req.raw)}|${email}`, "code", 5);
  const user = await c.env.DB.prepare("SELECT id, status FROM users WHERE email = ?").bind(email).first<{ id: string; status: string }>();
  const anyUser = await c.env.DB.prepare("SELECT 1 FROM users LIMIT 1").first();
  // The owner named at set-up may sign in before anyone else exists.
  const allowed = (user && user.status !== "disabled") || (!anyUser && c.env.OWNER_EMAIL?.toLowerCase() === email);
  const generic = { ok: true, message: `If ${email} is on the team, a code is on its way. It works for 10 minutes.` };
  if (!allowed) return c.json(generic);
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000).padStart(6, "0");
  await c.env.DB.prepare(
    "INSERT INTO login_codes (email, code_hash, expires_at, attempts) VALUES (?, ?, ?, 0) ON CONFLICT (email) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0",
  )
    .bind(email, await sha256(`${email}|${code}|${c.env.LINK_SECRET ?? ""}`), new Date(Date.now() + 10 * 60_000).toISOString())
    .run();
  const brand = (await getSetting(c.env.DB, "brand", { name: product(c.env).name })).name;
  if (c.env.DEV_SHOW_CODES === "1" && isLocal(c.req.raw)) return c.json({ ...generic, devCode: code });
  await sendCode(c.env, email, code, brand);
  return c.json(generic);
});

/** Step 2: the code starts a session. */
auth.post("/verify", async (c) => {
  const { email: raw, code: rawCode } = await body<{ email?: string; code?: string }>(c.req.raw, 2000);
  const email = String(raw ?? "").trim().toLowerCase();
  const code = String(rawCode ?? "").replace(/\D/g, "");
  const row = await c.env.DB.prepare("SELECT code_hash, expires_at, attempts FROM login_codes WHERE email = ?").bind(email).first<{ code_hash: string; expires_at: string; attempts: number }>();
  if (!row || row.expires_at < nowIso() || row.attempts >= 5) throw new HttpError(400, "That code has run out. Ask for a new one.", "code");
  if ((await sha256(`${email}|${code}|${c.env.LINK_SECRET ?? ""}`)) !== row.code_hash) {
    await c.env.DB.prepare("UPDATE login_codes SET attempts = attempts + 1 WHERE email = ?").bind(email).run();
    throw new HttpError(400, "That code isn't right. Check the latest email and try again.", "code");
  }
  await c.env.DB.prepare("DELETE FROM login_codes WHERE email = ?").bind(email).run();
  let user = await c.env.DB.prepare("SELECT id FROM users WHERE email = ? AND status != 'disabled'").bind(email).first<{ id: string }>();
  if (!user) {
    const anyUser = await c.env.DB.prepare("SELECT 1 FROM users LIMIT 1").first();
    if (anyUser || c.env.OWNER_EMAIL?.toLowerCase() !== email) throw new HttpError(403, "This email isn't on the team.");
    const p = product(c.env);
    const id = uid("u_");
    await c.env.DB.prepare("INSERT INTO users (id, email, name, role, status, created_at) VALUES (?, ?, ?, ?, 'active', ?)").bind(id, email, email.split("@")[0]!, p.roles[0]!.id, nowIso()).run();
    user = { id };
  }
  await c.env.DB.prepare("UPDATE users SET status = 'active' WHERE id = ? AND status = 'invited'").bind(user.id).run();
  await startSession(c, user.id);
  return c.json({ ok: true });
});

/** Demo installs: sign in as any role in one click. */
auth.post("/demo", async (c) => {
  if (!isDemo(c.env)) throw new HttpError(404, "Not available.");
  const { role } = await body<{ role?: string }>(c.req.raw, 500);
  const p = product(c.env);
  const r = p.roles.find((x) => x.id === role) ?? p.roles[0]!;
  const row = await c.env.DB.prepare("SELECT id FROM users WHERE role = ? AND status = 'active' ORDER BY created_at LIMIT 1").bind(r.id).first<{ id: string }>();
  if (!row) throw new HttpError(409, "The demo isn't ready yet. Reload the page in a moment.");
  await startSession(c, row.id);
  return c.json({ ok: true });
});

auth.post("/logout", async (c) => {
  const token = getCookie(c, COOKIE);
  if (token && /^[0-9a-f]{64}$/.test(token)) await c.env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(await sha256(token)).run();
  deleteCookie(c, COOKIE, { path: "/" });
  return c.json({ ok: true });
});
