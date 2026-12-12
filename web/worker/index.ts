// actuateops-web Worker.
//
// Every page is a static file in dist/ and is served by Workers static assets
// without running this code. wrangler.jsonc sends only /api/* here first
// (`run_worker_first`). Anything else that reaches the Worker is handed back
// to the static assets.
//
//   POST /api/xray   a first sketch of a workflow (worker/xray.ts)
//   POST /api/apply  a founding-sprint application (worker/apply.ts),
//                    emailed to the owner (worker/notify.ts)

import { handleApply } from "./apply.ts";
import { HttpError, json } from "./lib/http.ts";
import { retryAlerts, type NotifyEnv } from "./notify.ts";
import { handleXray, type XrayEnv } from "./xray.ts";

export { HttpError, json };

export interface Env extends XrayEnv, NotifyEnv {
  ASSETS: Fetcher;
}

async function handleApi(req: Request, env: Env, url: URL, ctx: ExecutionContext): Promise<Response> {
  switch (url.pathname) {
    case "/api/xray":
      return handleXray(req, env, url);
    case "/api/apply":
      return handleApply(req, env, url, ctx);
    default:
      throw new HttpError(404, `There's nothing at ${url.pathname}.`);
  }
}

/** Hourly clean-up: expired rate-limit rows, old applications and run logs. */
export async function cleanUp(env: Env, now = Date.now()): Promise<void> {
  const year = new Date(now - 365 * 86_400_000).toISOString();
  const quarter = new Date(now - 90 * 86_400_000).toISOString();
  const week = new Date(now - 7 * 86_400_000).toISOString().slice(0, 10);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM rate_limits WHERE expires_at < ?").bind(Math.floor(now / 1000)),
    env.DB.prepare("DELETE FROM applications WHERE created_at < ?").bind(year),
    env.DB.prepare("DELETE FROM xray_runs WHERE created_at < ?").bind(quarter),
    env.DB.prepare("DELETE FROM usage_daily WHERE day < ?").bind(week),
  ]);
}

export default {
  async fetch(req, env, ctx): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      try {
        return await handleApi(req, env, url, ctx);
      } catch (err) {
        if (err instanceof HttpError) return json({ error: err.message, field: err.field ?? null }, err.status);
        console.error(err);
        return json({ error: "Something went wrong on our side. Please try again." }, 500);
      }
    }
    return env.ASSETS.fetch(req);
  },
  // Hourly: the clean-up, and email alerts that haven't gone out yet.
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(cleanUp(env));
    ctx.waitUntil(retryAlerts(env));
  },
} satisfies ExportedHandler<Env>;
