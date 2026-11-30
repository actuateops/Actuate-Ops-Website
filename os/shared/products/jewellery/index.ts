// Jewellery OS, for a jewellery design studio. A stub so far: the shared
// back office (Today, billing, WhatsApp, Needs a person, team and
// settings). Its own modules, records and messages go in this folder.

import { COMMON, COMMON_NAV, OWNER_ROLE, type ProductPack } from "../kit.ts";
import { JEWELLERY_ENTITIES } from "./entities.ts";
import { JEWELLERY_TEMPLATES } from "./templates.ts";
export type * from "./site.ts";

export const jewellery: ProductPack = {
  def: {
    id: "jewellery",
    name: "Jewellery OS",
    tagline: "End-to-end jewellery studio management",
    customer: { entity: "customer", one: "customer", many: "customers" },
    business: { noun: "studio", full: "jewellery studio" },
    modules: [COMMON.dashboard, COMMON.billing, COMMON.messages, COMMON.queue, COMMON.reports, COMMON.team, COMMON.settings],
    roles: [
      OWNER_ROLE,
      { id: "sales", label: "Sales", about: "Customers, billing and WhatsApp.", access: { dashboard: "view", billing: "edit", messages: "edit", queue: "edit", reports: "view" } },
      { id: "craftsman", label: "Craftsman", about: "Sees the day and what's waiting on them.", access: { dashboard: "view", queue: "view" } },
      { id: "accounts", label: "Accounts", about: "Billing, payments and reports.", access: { dashboard: "view", billing: "edit", queue: "view", reports: "view" } },
    ],
    nav: [COMMON_NAV.today, COMMON_NAV.messages, COMMON_NAV.queue, COMMON_NAV.billing, COMMON_NAV.settings],
    demo: { name: "Kanak Jewellery Studio", short: "Kanak", colour: "#a16207", city: "Banjara Hills, Hyderabad", owner: "Nandini Reddy" },
  },
  own: JEWELLERY_ENTITIES,
  entities: ["invoice", "payment", ...JEWELLERY_ENTITIES.map((e) => e.name)],
  templates: JEWELLERY_TEMPLATES,
  workflows: [{ id: "replies", label: "WhatsApp replies", about: "Replies to customers' messages on WhatsApp.", auto: "Routine replies go out on their own. Anything unclear or about money waits for a person." }],
  leads: [],
};
