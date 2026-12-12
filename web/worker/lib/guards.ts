// Protections for the public API: allowed origins, Turnstile, and hourly
// rate limits that never store an IP address.

import { HttpError } from "./http.ts";

export interface GuardEnv {
  DB: D1Database;
  /** HMAC key for rate-limit buckets. */
  SITE_SECRET?: string;
  TURNSTILE_SECRET?: string;
  /** Extra allowed origins, comma separated (e.g. the workers.dev address). */
  ALLOWED_ORIGINS?: string;
  /** "1" skips Turnstile and rate limits, on localhost only (for evals). */
  DEV_BYPASS?: string;
}

const BASE_ORIGINS = ["https://actuateops.com", "https://www.actuateops.com"];
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\]):\d+$/;

export function isLocal(url: URL): boolean {
  return ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
}

/** Writes must come from our own pages. */
export function checkOrigin(req: Request, env: GuardEnv, url: URL): void {
  const origin = req.headers.get("origin");
  const extra = (env.ALLOWED_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const allowed = origin && (BASE_ORIGINS.includes(origin) || extra.includes(origin) || (isLocal(url) && LOCAL.test(origin)));
  if (!allowed) throw new HttpError(403, "This form only works on actuateops.com.");
}

/** True when local evals may skip Turnstile and rate limits. */
export function bypassing(env: GuardEnv, url: URL): boolean {
  return env.DEV_BYPASS === "1" && isLocal(url);
}

export async function verifyTurnstile(env: GuardEnv, token: unknown, action: string, ip: string | null): Promise<void> {
  if (!env.TURNSTILE_SECRET) throw new HttpError(503, "This form isn't switched on yet.");
  if (typeof token !== "string" || !token || token.length > 2048) {
    throw new HttpError(400, "The bot check didn't finish. Please try again.");
  }
  const form = new FormData();
  form.set("secret", env.TURNSTILE_SECRET);
  form.set("response", token);
  if (ip) form.set("remoteip", ip);
  let outcome: { success?: boolean; action?: string };
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
    outcome = (await res.json()) as typeof outcome;
  } catch {
    throw new HttpError(503, "We couldn't check the bot test just now. Please try again.");
  }
  // Cloudflare's test secret reports the action as "test"; real keys echo ours.
  if (!outcome.success || (outcome.action && outcome.action !== action && outcome.action !== "test")) {
    throw new HttpError(403, "The bot check failed. Please try again.");
  }
}

async function hmac(key: string, data: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(data));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Counts this visitor's requests for `action` in the current hour and throws
 * 429 over `limit`. The bucket is an HMAC keyed by a daily-rotating secret.
 */
export async function rateLimit(env: GuardEnv, ip: string, action: string, limit: number, now = Date.now()): Promise<void> {
  const hour = Math.floor(now / 3_600_000);
  const day = new Date(now).toISOString().slice(0, 10);
  const bucket = await hmac(`${env.SITE_SECRET ?? "dev-only-secret"}:${day}`, `${ip}|${action}|${hour}`);
  const row = await env.DB.prepare(
    "INSERT INTO rate_limits (bucket, hits, expires_at) VALUES (?, 1, ?) ON CONFLICT (bucket) DO UPDATE SET hits = hits + 1 RETURNING hits",
  )
    .bind(bucket, (hour + 2) * 3600)
    .first<{ hits: number }>();
  if ((row?.hits ?? 0) > limit) throw new HttpError(429, "That's a lot of requests in an hour. Please try again later.");
}
