// CA OS, for a chartered accountants' firm: clients, the compliance
// calendar, work with partner sign-off, documents, GST month-end, notices,
// the DSC register and fee billing.

import { COMMON, type ProductPack } from "../kit.ts";
import { CA_ENTITIES, CA_PROTECTED } from "./entities.ts";
import { CA_TEMPLATES } from "./templates.ts";
export type * from "./site.ts";

export const ca: ProductPack = {
  def: {
    id: "ca",
    name: "CA OS",
    tagline: "End-to-end CA firm management",
    customer: { entity: "client", one: "client", many: "clients" },
    business: { noun: "firm", full: "CA firm" },
    modules: [
      COMMON.dashboard,
      { id: "clients", label: "Clients", about: "Every client with their PAN, GSTINs, services and fees.", core: true },
      { id: "compliance", label: "Compliance calendar", about: "Due dates for every client and service, with who's on each.", core: true },
      { id: "work", label: "Work", about: "Tasks, checklists, partner review and timesheets." },
      { id: "documents", label: "Documents", about: "Upload links for clients, AI that sorts and reads what arrives, reminders for what's missing." },
      { id: "gst", label: "GST month-end", about: "Purchase and sales registers, checks, the GSTR-2B match and Tally export." },
      { id: "notices", label: "Notices", about: "GST and income tax notices with reply dates and AI summaries." },
      { id: "dsc", label: "DSC register", about: "Digital signatures, who holds them and when they expire." },
      { ...COMMON.billing, about: "Fee invoices with GST, retainers and receipts." },
      COMMON.messages,
      COMMON.queue,
      COMMON.reports,
      COMMON.team,
      COMMON.settings,
    ],
    roles: [
      { id: "partner", label: "Partner", about: "Everything, including sign-off, settings and team.", admin: true, access: "all" },
      {
        id: "manager",
        label: "Manager",
        about: "All client work, billing and reports.",
        access: { dashboard: "view", clients: "edit", compliance: "edit", work: "edit", documents: "edit", gst: "edit", notices: "edit", dsc: "edit", billing: "edit", messages: "edit", queue: "edit", reports: "view" },
      },
      {
        id: "staff",
        label: "Staff",
        about: "Client work: compliance, tasks, documents, GST and notices. Sees clients.",
        access: { dashboard: "view", clients: "view", compliance: "edit", work: "edit", documents: "edit", gst: "edit", notices: "edit", dsc: "view", messages: "view", queue: "edit" },
      },
      {
        id: "article",
        label: "Article assistant",
        about: "Tasks, documents and GST registers.",
        access: { dashboard: "view", clients: "view", compliance: "view", work: "edit", documents: "edit", gst: "edit", queue: "view" },
      },
    ],
    nav: [
      { to: "/", label: "Today", icon: "home", module: "dashboard" },
      { to: "/clients", label: "Clients", icon: "briefcase", module: "clients" },
      { to: "/compliance", label: "Compliance", icon: "calendar", module: "compliance" },
      { to: "/work", label: "Work", icon: "checklist", module: "work" },
      { to: "/documents", label: "Documents", icon: "file", module: "documents" },
      { to: "/gst", label: "GST month-end", icon: "scale", module: "gst" },
      { to: "/notices", label: "Notices", icon: "alert", module: "notices" },
      { to: "/dsc", label: "DSC register", icon: "key", module: "dsc" },
      { to: "/billing", label: "Billing", icon: "receipt", module: "billing" },
      { to: "/messages", label: "WhatsApp", icon: "chat", module: "messages" },
      { to: "/queue", label: "Needs a person", icon: "inbox", module: "queue" },
      { to: "/reports", label: "Reports", icon: "chart", module: "reports" },
      { to: "/settings", label: "Settings", icon: "settings", module: "settings" },
    ],
    demo: { name: "Mehra Rao & Associates", short: "MRA", colour: "#1d4ed8", city: "Ahmedabad", owner: "CA Kavita Mehra" },
  },
  own: CA_ENTITIES,
  entities: ["invoice", "payment", "task", "client", "compliance", "doc", "gstr2b", "dsc", "notice", "timesheet"],
  protected: CA_PROTECTED,
  templates: CA_TEMPLATES,
  workflows: [
    { id: "documents", label: "Reading documents", about: "Sorting what clients send and reading each bill.", auto: "Bills that pass every check are accepted on their own. Anything that fails a check waits for a person." },
    { id: "reminders", label: "Reminders to clients", about: "Messages asking for missing documents and unpaid fees.", auto: "Sent on schedule without a person." },
  ],
  leads: ["become_client", "notice", "remind"],
};
