// The portal's API: its own routes (base.ts, files.ts) at
// /api/public/studio/portal/, then each feature's `portal` routes at
// /api/public/studio/portal/<id>/. studioServer mounts the result as its
// public routes, so all of it answers only on Studio OS installs.
//
// Every handler is wrapped so each answer, errors included, carries
// no-store, no-referrer and noindex, and a refusal from portalSession
// reaches the app with its code: 401 { error, code: "signed_out", reason }.
import { Hono } from "hono";
import type { AppEnv, Ctx } from "../../../context.ts";
import { HttpError } from "../../../http.ts";
import type { StudioFeature } from "../kit.ts";
import { portalBase } from "./base.ts";
import { portalFiles } from "./files.ts";
import { PORTAL_HEADERS, PortalError } from "./session.ts";
/** The first part of a path the portal's own routes use, so no feature can take it as its id. */
export const PORTAL_OWN = ["enter", "link", "leave", "me", "home", "projects", "files"];
const BASE = "/studio/portal";
type Handler = (c: Ctx, next: () => Promise<void>) => Response | Promise<Response | void> | void;
function wrap(handler: Handler): Handler {
  return async (c, next) => {
    try {
      const res = await handler(c, next);
      if (res instanceof Response)
        try {
          for (const [k, v] of Object.entries(PORTAL_HEADERS)) if (!res.headers.has(k)) res.headers.set(k, v);
        } catch {
          // some responses' headers can't be changed
        }
      return res;
    } catch (e) {
      if (e instanceof PortalError) return c.json({ error: e.message, code: e.code, reason: e.reason ?? null }, e.status as 401, PORTAL_HEADERS);
      if (e instanceof HttpError) return c.json({ error: e.message, field: e.field ?? null }, e.status as 400, PORTAL_HEADERS);
      throw e;
    }
  };
}
export function portalApi(features: StudioFeature[]): Hono<AppEnv> {
  const joined = new Hono<AppEnv>();
  joined.route(BASE, portalBase(features));
  joined.route(BASE, portalFiles(features));
  for (const f of features) {
    if (!f.portal) continue;
    if (PORTAL_OWN.includes(f.id)) throw new Error(`A Studio OS feature with portal routes can't be called "${f.id}": the portal's own /${f.id} routes use that path.`);
    joined.route(`${BASE}/${f.id}`, f.portal);
  }
  const out = new Hono<AppEnv>();
  for (const r of joined.routes) out.on(r.method, r.path, wrap(r.handler as Handler) as never);
  return out;
}
