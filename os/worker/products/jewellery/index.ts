// Jewellery OS on the server: its API at /api/jewellery/ (api.ts), its
// settings, the rules for generic writes (work.ts) and for bills (money.ts:
// PAN above ₹2 lakh, no cash of ₹2 lakh or more on one bill), the demo
// seed (seed.ts), scheduled jobs (jobs.ts), the WhatsApp pipeline
// (inbound.ts), the design approval page (public.ts) and the website's
// live data, assistant and customer pages (site.ts). The ERP modules
// (erp/: online shop, stores, purchases, stock check, accounts, campaigns,
// catalogue writing) add their own routes, jobs, hooks, settings and demo
// data on top, each at /api/jewellery/<module>/.

import { Hono } from "hono";
import type { AppEnv } from "../../context.ts";
import type { Env } from "../../env.ts";
import type { ServerProduct } from "../../products.ts";
import { api } from "./api.ts";
import { settingsOf, validateSettings } from "./core.ts";
import { jewelleryBilling } from "./money.ts";
import { jewelleryHooks } from "./work.ts";
import { jewelleryChats, seedJewellery } from "./seed.ts";
import { JEWELLERY_SITE } from "./content.ts";
import { jewelleryJobs } from "./jobs.ts";
import { customerAbout, jewelleryActions, jewelleryInbound } from "./inbound.ts";
import { jewelleryPublic } from "./public.ts";
import { jewelleryWeb, jewellerySite } from "./site.ts";
import { ERP_MODULES } from "./erp/index.ts";

/** The studio's routes, then each ERP module's under its own path. */
function joined(base: Hono<AppEnv> | null, part: "api" | "site" | "me" | "public", prefix: (id: string) => string): Hono<AppEnv> {
  const out = new Hono<AppEnv>();
  if (base) out.route("/", base);
  for (const m of ERP_MODULES) {
    const r = m[part];
    if (r) out.route(prefix(m.id), r);
  }
  return out;
}

async function seed(env: Env): Promise<void> {
  await seedJewellery(env);
  for (const m of ERP_MODULES) if (m.seed) await m.seed(env);
}

export const jewelleryServer: ServerProduct = {
  id: "jewellery",
  router: joined(api, "api", (id) => `/${id}`),
  settings: [{ key: "jewellery", read: settingsOf, validate: (_env, v) => validateSettings(v) }, ...ERP_MODULES.flatMap((m) => m.settings ?? [])],
  seed,
  demoSite: JEWELLERY_SITE,
  chats: jewelleryChats,
  // The online orders' timelines (erp/shop) are seeded as audit entries.
  keepAudit: ["shop:"],
  jobs: [...jewelleryJobs, ...ERP_MODULES.flatMap((m) => m.jobs ?? [])],
  inbound: jewelleryInbound,
  actions: jewelleryActions,
  hooks: Object.assign({}, jewelleryHooks(), ...ERP_MODULES.map((m) => m.hooks ?? {})),
  search: ["customer", "order", "piece", "repair", "enquiry", "consultation", "craftsman", "invoice", "shoporder", "supplier", "purchase"],
  about: { customer: (env, rec) => customerAbout(env, rec.id) },
  publicRoutes: joined(jewelleryPublic, "public", () => "/"),
  billing: jewelleryBilling,
  web: { ...jewelleryWeb, siteRoutes: joined(jewellerySite, "site", () => "/"), meRoutes: joined(null, "me", () => "/") },
};
