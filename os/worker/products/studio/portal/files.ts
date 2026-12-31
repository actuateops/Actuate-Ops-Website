// The portal's one way to a stored file: GET /api/public/studio/portal/files/:id.
// A file is served only when a feature says it belongs to something the
// signed-in contact may see (its portalFile: a shared asset, a version sent
// for approval, a published report...). Anything else, including another
// client's file, is a 404. Previews pass ?preview=<contactId>, because an
// <img> can't send the preview header; it's read-only all the same.
import { Hono } from "hono";
import type { AppEnv } from "../../../context.ts";
import { HttpError } from "../../../http.ts";
import { rateLimit } from "../../../guards.ts";
import { fileResponse, fileRow } from "../../../files.ts";
import type { StudioFeature } from "../kit.ts";
import { PORTAL_HEADERS, portalSession } from "./session.ts";
export function portalFiles(features: StudioFeature[]): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  app.get("/files/:id", async (c) => {
    const s = await portalSession(c, { query: true });
    await rateLimit(c.env, `contact:${s.contact.id}`, "studio-portal-file", 600);
    const id = c.req.param("id");
    const row = /^[a-z0-9_]{3,64}$/i.test(id) ? await fileRow(c.env, id) : null;
    let mine = false;
    if (row) for (const f of features) if (f.portalFile && (await f.portalFile(c.env, s, row))) (mine = true);
    if (!row || !mine) throw new HttpError(404, "Not found.");
    const res = await fileResponse(c.env, row.id, c.req.query("download") === "1");
    for (const [k, v] of Object.entries(PORTAL_HEADERS)) res.headers.set(k, k === "cache-control" ? "private, no-store" : v);
    return res;
  });
  return app;
}
