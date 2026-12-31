// Studio OS on the server: Today at /api/studio/today (today.ts), then each
// feature in features.ts joined on, as Jewellery OS joins its ERP modules:
// its team API at /api/studio/<id>/, its portal API at
// /api/public/studio/portal/<id>/, its settings, jobs, record hooks,
// search, reply actions and demo data. Until the base seed (task 3) is in,
// the demo has one person for each role (the platform's default seed).

import { Hono } from "hono";
import type { AppEnv } from "../../context.ts";
import type { Env } from "../../env.ts";
import { defaultSeed, type ServerProduct } from "../../products.ts";
import { STUDIO_FEATURES } from "./features.ts";
import { todayApi } from "./today.ts";

/** The base routes, then each feature's under its own path. */
function joined(base: Hono<AppEnv> | null, part: "api" | "portal", prefix: (id: string) => string): Hono<AppEnv> {
  const out = new Hono<AppEnv>();
  if (base) out.route("/", base);
  for (const f of STUDIO_FEATURES) {
    const r = f[part];
    if (r) out.route(prefix(f.id), r);
  }
  return out;
}

async function seed(env: Env): Promise<void> {
  await defaultSeed(env);
  for (const f of STUDIO_FEATURES) if (f.seed) await f.seed(env);
}

export const studioServer: ServerProduct = {
  id: "studio",
  router: joined(todayApi, "api", (id) => `/${id}`),
  // Mounted under /api/public/ (plain routes only, so each answers only on Studio OS installs).
  publicRoutes: joined(null, "portal", (id) => `/studio/portal/${id}`),
  settings: STUDIO_FEATURES.flatMap((f) => f.settings ?? []),
  seed,
  jobs: STUDIO_FEATURES.flatMap((f) => f.jobs ?? []),
  actions: Object.assign({}, ...STUDIO_FEATURES.map((f) => f.actions ?? {})),
  hooks: Object.assign({}, ...STUDIO_FEATURES.map((f) => f.hooks ?? {})),
  search: [...STUDIO_FEATURES.flatMap((f) => f.search ?? []), "invoice"],
};
