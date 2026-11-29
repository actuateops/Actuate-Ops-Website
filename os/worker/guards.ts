// Signed public links and hourly rate limits. Neither stores an IP address.

import type { Env } from "./env.ts";
import { HttpError, hmac, sameText } from "./http.ts";
import { todayOf } from "./context.ts";

const secretOf = (env: Env) => {
  if (!env.LINK_SECRET || env.LINK_SECRET.length < 16) throw new HttpError(503, "This install's LINK_SECRET isn't set, so public links are switched off.");
  return env.LINK_SECRET;
};

/**
 * A link token for one record and one purpose (an invoice view, a guest's
 * pass, a client's portal). `extra` ties it to something that can be
 * changed to cancel old links, like a client's portal key.
 */
export async function linkToken(env: Env, purpose: string, id: string, extra = ""): Promise<string> {
  const sig = (await hmac(secretOf(env), `${purpose}|${id}|${extra}`)).slice(0, 24);
  return `${id}.${sig}`;
}

/** The record id inside a valid token, or a 404 (a wrong token looks the same as a missing record). */
export async function readToken(env: Env, purpose: string, token: string, extra: (id: string) => Promise<string> | string = () => ""): Promise<string> {
  const dot = token.lastIndexOf(".");
  const id = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (dot < 1 || !/^[a-z0-9_]{3,64}$/i.test(id) || !/^[0-9a-f]{24}$/.test(sig)) throw new HttpError(404, "This link doesn't work. Ask for a new one.");
  const want = (await hmac(secretOf(env), `${purpose}|${id}|${await extra(id)}`)).slice(0, 24);
  if (!sameText(sig, want)) throw new HttpError(404, "This link doesn't work. Ask for a new one.");
  return id;
}

const DAY = 86_400_000;
/** A local date (YYYY-MM-DD) as a day number, and back. */
const dayNo = (date: string) => Math.floor(Date.parse(`${date}T00:00:00Z`) / DAY);
const dateOf = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);

/**
 * A link token that stops working after `days` days (a customer's own page,
 * and the bills and prescriptions it opens). The expiry is a date in the
 * install's time zone, kept inside the signed id so it can't be changed.
 */
export async function expiringToken(env: Env, purpose: string, id: string, days: number, extra = "", today = todayOf(env)): Promise<{ token: string; expires: string }> {
  const until = dayNo(today) + days;
  return { token: await linkToken(env, purpose, `${id}_x${until.toString(36)}`, extra), expires: dateOf(until) };
}

const STAMP = /^(.+)_x([0-9a-z]+)$/;

/** The record id inside a valid expiring token: 404 when it's wrong, 410 once it has expired (after its last day). */
export async function readExpiring(env: Env, purpose: string, token: string, extra: (id: string) => Promise<string> | string = () => "", today = todayOf(env)): Promise<{ id: string; expires: string }> {
  const stamped = await readToken(env, purpose, token, (s) => extra(s.replace(/_x[0-9a-z]+$/, "")));
  const m = STAMP.exec(stamped);
  if (!m) throw new HttpError(404, "This link doesn't work. Ask for a new one.");
  const until = parseInt(m[2]!, 36);
  if (until < dayNo(today)) throw new HttpError(410, "This link has expired. Ask for a new one on the website.");
  return { id: m[1]!, expires: dateOf(until) };
}

/** A public link's record id, whether the link lasts (an invoice sent by the team) or expires (one opened from a customer's page). */
export async function readLink(env: Env, purpose: string, token: string): Promise<string> {
  const dot = token.lastIndexOf(".");
  return STAMP.test(token.slice(0, Math.max(0, dot))) ? (await readExpiring(env, purpose, token)).id : readToken(env, purpose, token);
}

/** Counts requests per hour for an action; 429 over the limit. */
export async function rateLimit(env: Env, who: string, action: string, limit: number, now = Date.now()): Promise<void> {
  const hour = Math.floor(now / 3_600_000);
  const day = new Date(now).toISOString().slice(0, 10);
  const bucket = await hmac(`${env.LINK_SECRET ?? "dev-only"}:${day}`, `${who}|${action}|${hour}`);
  const row = await env.DB.prepare("INSERT INTO rate_limits (bucket, hits, expires_at) VALUES (?, 1, ?) ON CONFLICT (bucket) DO UPDATE SET hits = hits + 1 RETURNING hits")
    .bind(bucket, (hour + 2) * 3600)
    .first<{ hits: number }>();
  if ((row?.hits ?? 0) > limit) throw new HttpError(429, "That's a lot of tries in an hour. Please wait a while and try again.");
}

export const clientIp = (req: Request) => req.headers.get("cf-connecting-ip") ?? "local";
