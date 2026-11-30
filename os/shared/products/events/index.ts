// Event OS, for an event company: enquiries, proposals the customer accepts
// online, events with functions and run sheets, vendors and payouts, guests
// with WhatsApp RSVPs and passes, check-in and money per event.

import { COMMON, type ProductPack } from "../kit.ts";
import { EVENTS_ENTITIES, EVENTS_PROTECTED } from "./entities.ts";
import { EVENTS_TEMPLATES } from "./templates.ts";
export type * from "./site.ts";

export const events: ProductPack = {
  def: {
    id: "events",
    name: "Event OS",
    tagline: "End-to-end platform for event management companies",
    customer: { entity: "customer", one: "customer", many: "customers" },
    business: { noun: "company", full: "event company" },
    modules: [
      COMMON.dashboard,
      { id: "enquiries", label: "Enquiries", about: "Every lead from WhatsApp and the website, with AI pulling out the date, guests and budget.", core: true },
      { id: "proposals", label: "Proposals", about: "Branded proposals from your price list, with margins and online acceptance." },
      { id: "events", label: "Events", about: "Functions, planning, run sheets and the event-day view.", core: true },
      { id: "vendors", label: "Vendors", about: "Your vendor list, bookings per event and what's owed." },
      { id: "guests", label: "Guests", about: "Guest lists, RSVPs on WhatsApp, rooms and QR check-in." },
      { id: "work", label: "Planning", about: "Tasks and checklists per event." },
      { ...COMMON.billing, label: "Money", about: "Customer invoices and payment milestones, vendor payments, expenses and profit per event." },
      COMMON.messages,
      COMMON.queue,
      COMMON.reports,
      COMMON.team,
      COMMON.settings,
    ],
    roles: [
      { id: "owner", label: "Owner", about: "Everything, including money, settings and team.", admin: true, access: "all" },
      {
        id: "manager",
        label: "Event manager",
        about: "Enquiries, proposals, events, vendors, guests and money.",
        access: { dashboard: "view", enquiries: "edit", proposals: "edit", events: "edit", vendors: "edit", guests: "edit", work: "edit", billing: "edit", messages: "edit", queue: "edit", reports: "view" },
      },
      {
        id: "coordinator",
        label: "Coordinator",
        about: "Events, guests, run sheets and check-in. Sees vendors.",
        access: { dashboard: "view", enquiries: "view", events: "edit", vendors: "view", guests: "edit", work: "edit", messages: "view", queue: "edit" },
      },
    ],
    nav: [
      { to: "/", label: "Today", icon: "home", module: "dashboard" },
      { to: "/enquiries", label: "Enquiries", icon: "spark", module: "enquiries" },
      { to: "/proposals", label: "Proposals", icon: "file", module: "proposals" },
      { to: "/events", label: "Events", icon: "calendar", module: "events" },
      { to: "/vendors", label: "Vendors", icon: "store", module: "vendors" },
      { to: "/checkin", label: "Check-in", icon: "qr", module: "guests" },
      { to: "/billing", label: "Money", icon: "receipt", module: "billing" },
      { to: "/messages", label: "WhatsApp", icon: "chat", module: "messages" },
      { to: "/queue", label: "Needs a person", icon: "inbox", module: "queue" },
      { to: "/reports", label: "Reports", icon: "chart", module: "reports" },
      { to: "/settings", label: "Settings", icon: "settings", module: "settings" },
    ],
    demo: { name: "Utsav Weddings & Events", short: "Utsav", colour: "#be185d", city: "Jaipur", owner: "Rhea Kapoor" },
  },
  own: EVENTS_ENTITIES,
  entities: ["invoice", "payment", "task", "customer", "enquiry", "proposal", "event", "vendor", "booking", "payout", "expense", "runsheet", "guest", "package"],
  protected: EVENTS_PROTECTED,
  templates: EVENTS_TEMPLATES,
  workflows: [
    { id: "enquiries", label: "Enquiry replies", about: "First replies to new enquiries on WhatsApp.", auto: "The first reply goes out on its own. Prices and promises always wait for a person." },
    { id: "rsvp", label: "Guest RSVPs", about: "Reading guests' yes/no replies and sending their passes.", auto: "Clear yes or no answers are recorded and answered on their own. Unclear ones wait for a person." },
    { id: "reminders", label: "Reminders", about: "Payment milestone reminders to customers and RSVP reminders to guests.", auto: "Sent on schedule without a person." },
  ],
  leads: [],
};
