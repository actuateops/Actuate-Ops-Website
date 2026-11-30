// OB/GYN OS, for a women's health and maternity clinic. It runs on the
// clinic core (patients, doctors, rooms, services, the calendar, booking,
// prescriptions, consent forms, reminders and recalls), in a doctor's
// words. Its own records (pregnancies, antenatal visits, scans...) go in
// ./entities.ts.

import { opts } from "../../schema.ts";
import { clinicLabels, type ClinicWords } from "../../clinic/words.ts";
import { COMMON, COMMON_NAV, type ProductPack } from "../kit.ts";
import { OBGYN_ENTITIES } from "./entities.ts";
import { OBGYN_TEMPLATES } from "./templates.ts";
export type * from "./site.ts";

export const OBGYN_WORDS: ClinicWords = {
  provider: "doctor",
  providers: "doctors",
  room: "room",
  rooms: "rooms",
  service: "service",
  services: "services",
  callIn: "Call in",
  isIn: "is with the doctor",
  inRoom: "with the doctor",
  text: {
    recalls: "Check-up recalls (sent at 11 am when one is due)",
    providersAbout: "Everyone who sees patients, with the hours they're in.",
    servicesAbout: "The time each service needs sets how long its appointments are; prices go on bills.",
    patientsAbout: "Everyone registered at the clinic. Open a patient for their appointments, details and bills.",
  },
};

export const obgyn: ProductPack = {
  def: {
    id: "obgyn",
    name: "OB/GYN OS",
    tagline: "End-to-end women's health and maternity clinic management",
    customer: { entity: "patient", one: "patient", many: "patients" },
    business: { noun: "clinic", full: "women's health clinic" },
    capabilities: ["clinic"],
    clinic: OBGYN_WORDS,
    modules: [
      COMMON.dashboard,
      { id: "calendar", label: "Calendar", about: "Appointments by doctor and room, with a booking page for patients.", core: true },
      { id: "patients", label: "Patients", about: "Patient records with medical alerts, history and documents.", core: true },
      { id: "clinical", label: "Clinical", about: "Prescriptions and consent forms." },
      COMMON.billing,
      COMMON.messages,
      COMMON.queue,
      COMMON.reports,
      COMMON.team,
      COMMON.settings,
    ],
    roles: [
      { id: "owner", label: "Owner", about: "Everything, including settings, brand and team.", admin: true, access: "all" },
      {
        id: "doctor",
        label: "Doctor",
        about: "Calendar, patients and clinical records. Sees billing.",
        access: { dashboard: "view", calendar: "edit", patients: "edit", clinical: "edit", billing: "view", messages: "view", queue: "edit", reports: "view" },
      },
      {
        id: "nurse",
        label: "Nurse",
        about: "Sees the calendar; keeps patients' details and clinical records up to date.",
        access: { dashboard: "view", calendar: "view", patients: "edit", clinical: "edit", queue: "view" },
      },
      {
        id: "frontdesk",
        label: "Front desk",
        about: "Calendar, patients, billing and WhatsApp. Reads clinical records.",
        access: { dashboard: "view", calendar: "edit", patients: "edit", clinical: "view", billing: "edit", messages: "edit", queue: "edit", reports: "view" },
      },
    ],
    nav: [
      COMMON_NAV.today,
      { to: "/calendar", label: "Calendar", icon: "calendar", module: "calendar" },
      { to: "/patients", label: "Patients", icon: "users", module: "patients" },
      COMMON_NAV.messages,
      COMMON_NAV.queue,
      COMMON_NAV.billing,
      COMMON_NAV.settings,
    ],
    demo: { name: "Janani Women's Clinic", short: "Janani", colour: "#6d28d9", city: "Kothrud, Pune", owner: "Dr Meera Kulkarni" },
  },
  own: OBGYN_ENTITIES,
  entities: ["invoice", "payment", "provider", "chair", "treatment", "patient", "appointment", "prescription", "consent", ...OBGYN_ENTITIES.map((e) => e.name)],
  // The clinic core's records in a doctor's words.
  words: clinicLabels(
    OBGYN_WORDS,
    { inRoomStatus: "With the doctor", serviceTime: "Time needed (minutes)", priceList: "Services and prices" },
    {
      provider: {
        fields: {
          specialty: {
            options: opts("Obstetrician and gynaecologist", "Gynaecologist", "Obstetrician", "Fertility specialist", "Fetal medicine specialist", "Gynaecological oncologist", "Sonologist", "Anaesthetist", "Paediatrician", "Lactation consultant", "Dietitian", "Physiotherapist"),
          },
          reg_no: { label: "Medical council registration" },
        },
      },
      treatment: {
        fields: {
          category: { options: opts("Consultation", "Antenatal care", "Scan", "Lab tests", "Gynaecology", "Fertility", "Procedure", "Delivery", "Postnatal care", "Vaccination", "Counselling") },
          tax: { hint: "Healthcare services are usually exempt. Products and some cosmetic procedures can be taxable." },
          recall_months: { hint: "For check-ups and follow-ups: when to remind the patient to come back." },
        },
      },
    },
  ),
  templates: OBGYN_TEMPLATES,
  workflows: [
    { id: "replies", label: "WhatsApp replies", about: "Replies to patients' messages on WhatsApp.", auto: "Routine replies go out on their own. Anything clinical, unclear or about money waits for a person." },
    { id: "reminders", label: "Reminders and recalls", about: "Day-before reminders and recalls for check-ups.", auto: "Sent on schedule without a person." },
  ],
  leads: [],
};
