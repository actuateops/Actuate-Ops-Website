// Dental OS, for a dental clinic. It runs on the clinic core (patients,
// dentists, chairs, treatments, the calendar, booking, prescriptions,
// consent forms, reminders and recalls) and adds the dental chart,
// treatment plans, clinical notes, lab orders and stock.

import { DENTAL_WORDS } from "../../clinic/words.ts";
import { COMMON, type ProductPack } from "../kit.ts";
import { DENTAL_ENTITIES } from "./entities.ts";
import { DENTAL_TEMPLATES } from "./templates.ts";
export type * from "./site.ts";

export const dental: ProductPack = {
  def: {
    id: "dental",
    name: "Dental OS",
    tagline: "End-to-end dental clinic management",
    customer: { entity: "patient", one: "patient", many: "patients" },
    business: { noun: "clinic", full: "clinic" },
    capabilities: ["clinic"],
    clinic: DENTAL_WORDS,
    modules: [
      COMMON.dashboard,
      { id: "calendar", label: "Calendar", about: "Appointments by dentist and chair, with a booking page for patients.", core: true },
      { id: "patients", label: "Patients", about: "Patient records with medical alerts, history and documents.", core: true },
      { id: "clinical", label: "Clinical", about: "Dental chart, treatment plans, clinical notes, prescriptions and consent forms." },
      COMMON.billing,
      { id: "lab", label: "Lab orders", about: "Crowns, dentures and aligners, tracked from sent to fitted." },
      { id: "stock", label: "Stock", about: "Consumables with low-stock alerts." },
      COMMON.messages,
      COMMON.queue,
      COMMON.reports,
      COMMON.team,
      COMMON.settings,
    ],
    roles: [
      { id: "owner", label: "Owner", about: "Everything, including settings, brand and team.", admin: true, access: "all" },
      {
        id: "dentist",
        label: "Dentist",
        about: "Calendar, patients and all clinical records. Sees billing.",
        access: { dashboard: "view", calendar: "edit", patients: "edit", clinical: "edit", billing: "view", lab: "edit", stock: "view", messages: "view", queue: "edit", reports: "view" },
      },
      {
        id: "frontdesk",
        label: "Front desk",
        about: "Calendar, patients, billing, WhatsApp, lab orders and stock. Reads clinical records.",
        access: { dashboard: "view", calendar: "edit", patients: "edit", clinical: "view", billing: "edit", lab: "edit", stock: "edit", messages: "edit", queue: "edit", reports: "view" },
      },
      {
        id: "assistant",
        label: "Assistant",
        about: "Sees the calendar and patients; keeps stock and lab orders.",
        access: { dashboard: "view", calendar: "view", patients: "view", clinical: "view", lab: "edit", stock: "edit", queue: "view" },
      },
    ],
    nav: [
      { to: "/", label: "Today", icon: "home", module: "dashboard" },
      { to: "/calendar", label: "Calendar", icon: "calendar", module: "calendar" },
      { to: "/patients", label: "Patients", icon: "users", module: "patients" },
      { to: "/messages", label: "WhatsApp", icon: "chat", module: "messages" },
      { to: "/queue", label: "Needs a person", icon: "inbox", module: "queue" },
      { to: "/billing", label: "Billing", icon: "receipt", module: "billing" },
      { to: "/lab", label: "Lab orders", icon: "flask", module: "lab" },
      { to: "/stock", label: "Stock", icon: "box", module: "stock" },
      { to: "/reports", label: "Reports", icon: "chart", module: "reports" },
      { to: "/settings", label: "Settings", icon: "settings", module: "settings" },
    ],
    demo: { name: "Smileline Dental", short: "Smileline", colour: "#0f766e", city: "Jayanagar, Bengaluru", owner: "Dr Ananya Rao" },
  },
  own: DENTAL_ENTITIES,
  entities: ["invoice", "payment", "provider", "chair", "treatment", "patient", "appointment", "chart", "plan", "visit", "prescription", "consent", "lab_order", "stock_item", "stock_move"],
  templates: DENTAL_TEMPLATES,
  workflows: [
    { id: "replies", label: "WhatsApp replies", about: "Booking, moving and cancelling appointments from patients' messages.", auto: "Routine bookings, moves, cancellations and confirmations go out on their own. Anything clinical, unclear or about money waits for a person." },
    { id: "reminders", label: "Reminders and recalls", about: "Day-before reminders, six-monthly recalls and review requests.", auto: "Sent on schedule without a person." },
  ],
  leads: ["callback"],
};
