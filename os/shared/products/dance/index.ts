// Dance OS, for a dance studio. A stub so far: the shared back office
// (Today, billing, WhatsApp, Needs a person, team and settings). Its own
// modules, records and messages go in this folder.

import { COMMON, COMMON_NAV, OWNER_ROLE, type ProductPack } from "../kit.ts";
import { DANCE_ENTITIES } from "./entities.ts";
import { DANCE_TEMPLATES } from "./templates.ts";
export type * from "./site.ts";

export const dance: ProductPack = {
  def: {
    id: "dance",
    name: "Dance OS",
    tagline: "End-to-end dance studio management",
    customer: { entity: "student", one: "student", many: "students" },
    business: { noun: "studio", full: "dance studio" },
    modules: [COMMON.dashboard, COMMON.billing, COMMON.messages, COMMON.queue, COMMON.reports, COMMON.team, COMMON.settings],
    roles: [
      OWNER_ROLE,
      { id: "instructor", label: "Instructor", about: "Sees the day and WhatsApp, and works through what needs a person.", access: { dashboard: "view", messages: "view", queue: "edit" } },
      { id: "frontdesk", label: "Front desk", about: "Billing, WhatsApp and the day's admin.", access: { dashboard: "view", billing: "edit", messages: "edit", queue: "edit", reports: "view" } },
    ],
    nav: [COMMON_NAV.today, COMMON_NAV.messages, COMMON_NAV.queue, COMMON_NAV.billing, COMMON_NAV.settings],
    demo: { name: "Laya Dance Studio", short: "Laya", colour: "#c2410c", city: "Bandra West, Mumbai", owner: "Tanvi Shah" },
  },
  own: DANCE_ENTITIES,
  entities: ["invoice", "payment", ...DANCE_ENTITIES.map((e) => e.name)],
  templates: DANCE_TEMPLATES,
  workflows: [{ id: "replies", label: "WhatsApp replies", about: "Replies to students' and parents' messages on WhatsApp.", auto: "Routine replies go out on their own. Anything unclear or about money waits for a person." }],
  leads: [],
};
