// Studio OS, for an agency: clients and their projects on boards, client
// messages, files, approvals, access, monthly reports, support, meetings,
// proposals, time and billing, with a portal for the agency's clients.
// Each feature adds its own records (entities/), menu line (nav.ts) and
// messages (templates.ts); docs/studio/plan.md has the whole design.

import { COMMON, type ProductPack } from "../kit.ts";
import { STUDIO_ENTITIES, STUDIO_PROTECTED } from "./entities/index.ts";
import { STUDIO_NAV } from "./nav.ts";
import { STUDIO_TEMPLATES } from "./templates.ts";

export const studio: ProductPack = {
  def: {
    id: "studio",
    name: "Studio OS",
    tagline: "Client work, approvals and a client portal for an agency.",
    customer: { entity: "client", one: "client", many: "clients" },
    business: { noun: "agency", full: "agency" },
    modules: [
      COMMON.dashboard,
      { id: "clients", label: "Clients", about: "Every client with their contacts, who may use the portal, and the messages sent to them.", core: true },
      { id: "projects", label: "Projects", about: "Each client's projects as boards: stages, items, owners and due dates.", core: true },
      { id: "threads", label: "Client messages", about: "Conversations with each client in threads, from the portal and WhatsApp, with team-only notes." },
      { id: "approvals", label: "Approvals", about: "Work sent to clients to approve, version by version, and what you need from them." },
      { id: "files", label: "Files", about: "Each client's files library: brand assets, photos, documents, deliverables and reports." },
      { id: "access", label: "Access", about: "A checklist of the access you need from each client, with the steps for giving it. Never passwords." },
      { id: "reporting", label: "Monthly reports", about: "What you did each month, the numbers and what's next, published to the client's portal." },
      { id: "support", label: "Support", about: "Support requests from clients, with a target reply time for each priority." },
      { id: "meetings", label: "Meetings", about: "Meeting notes, decisions and action items, shared with the client to confirm." },
      { id: "proposals", label: "Proposals", about: "Proposals with phases and prices that clients accept in the portal." },
      { id: "time", label: "Time", about: "Time spent on each project, and its margin for owners and account managers." },
      COMMON.billing,
      COMMON.messages,
      COMMON.queue,
      COMMON.team,
      COMMON.settings,
    ],
    roles: [
      { id: "owner", label: "Owner", about: "Everything, including settings, billing and the team.", admin: true, access: "all" },
      {
        id: "manager",
        label: "Account manager",
        about: "All client work, proposals, time and billing. No settings or team.",
        access: { dashboard: "edit", clients: "edit", projects: "edit", threads: "edit", approvals: "edit", files: "edit", access: "edit", reporting: "edit", support: "edit", meetings: "edit", proposals: "edit", time: "edit", billing: "edit", messages: "edit", queue: "edit" },
      },
      {
        id: "member",
        label: "Team member",
        about: "Project work, client messages, approvals, files, access, reports, support, meetings and time. Sees clients; no billing, proposals or fees.",
        access: { dashboard: "edit", clients: "view", projects: "edit", threads: "edit", approvals: "edit", files: "edit", access: "edit", reporting: "edit", support: "edit", meetings: "edit", time: "edit", queue: "edit", messages: "edit" },
      },
    ],
    nav: STUDIO_NAV,
    demo: { name: "Actuate Ops", short: "Actuate", colour: "#1f2f52", city: "Bengaluru", owner: "Neelesh Jain" },
  },
  own: STUDIO_ENTITIES,
  entities: ["invoice", "payment", ...STUDIO_ENTITIES.map((e) => e.name)],
  protected: STUDIO_PROTECTED,
  templates: STUDIO_TEMPLATES,
  workflows: [
    {
      id: "replies",
      label: "WhatsApp replies",
      about: "Replies to messages from clients and anyone else who writes to your WhatsApp number.",
      auto: "Nothing goes out on its own yet: every message waits for a person, with a holding reply drafted for them to send.",
    },
  ],
  leads: [],
};
