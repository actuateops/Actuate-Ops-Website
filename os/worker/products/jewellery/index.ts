// Jewellery OS on the server: its API at /api/jewellery/ (api.ts), its
// settings, the rules for generic writes (work.ts) and for bills (money.ts:
// PAN above ₹2 lakh, no cash of ₹2 lakh or more on one bill), the demo
// seed (seed.ts), scheduled jobs (jobs.ts), the WhatsApp pipeline
// (inbound.ts), the design approval page (public.ts) and the website's
// live data, assistant and customer pages (site.ts).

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
import { jewelleryWeb } from "./site.ts";

export const jewelleryServer: ServerProduct = {
  id: "jewellery",
  router: api,
  settings: [{ key: "jewellery", read: settingsOf, validate: (_env, v) => validateSettings(v) }],
  seed: seedJewellery,
  demoSite: JEWELLERY_SITE,
  chats: jewelleryChats,
  jobs: jewelleryJobs,
  inbound: jewelleryInbound,
  actions: jewelleryActions,
  hooks: jewelleryHooks(),
  search: ["customer", "order", "piece", "repair", "enquiry", "consultation", "craftsman", "invoice"],
  about: { customer: (env, rec) => customerAbout(env, rec.id) },
  publicRoutes: jewelleryPublic,
  billing: jewelleryBilling,
  web: jewelleryWeb,
};
