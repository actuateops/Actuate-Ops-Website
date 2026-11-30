// OB/GYN OS, for a women's health and maternity clinic. It runs on the
// clinic core (patients, doctors, rooms, services, the calendar, booking,
// prescriptions, consent forms, reminders and recalls), in a doctor's
// words, and adds pregnancy care (the pregnancy record, antenatal visits
// and the clinic's schedule as each pregnancy's timeline), scans with the
// Form F register the PCPNDT Act requires, lab tests and vaccines,
// consultation notes and screening recalls, and the maternity home.
//
// Its rules are in ./pregnancy.ts (dates, the timeline, Form F, the blood
// pressure flag) and ./read.ts (reading WhatsApp and website messages).

import { opts } from "../../schema.ts";
import { clinicLabels, type ClinicWords } from "../../clinic/words.ts";
import { COMMON, COMMON_NAV, type ProductPack } from "../kit.ts";
import { OBGYN_ENTITIES, OBGYN_PROTECTED } from "./entities.ts";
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
  // Its screening recalls and schedule reminders are its own, so the core's "Recall due" stays out.
  checkupRecalls: false,
  text: {
    recalls: "Check-up recalls (sent at 11 am when one is due)",
    providersAbout: "Everyone who sees patients (doctors, the visiting radiologist, the nurse for tests and vaccines), with the hours they're in.",
    servicesAbout: "The time each service needs sets how long its appointments are; prices go on bills. A service can name the doctors who give it and the room it needs.",
    patientsAbout: "Everyone registered at the clinic. Open a patient for her pregnancy, visits, scans, reports and bills.",
  },
};

/** Who sees patients at a women's clinic. */
export const OBGYN_SPECIALTIES = opts(
  "Obstetrician and gynaecologist",
  "Gynaecologist",
  "Obstetrician",
  "Fertility specialist",
  "Fetal medicine specialist",
  "Gynaecological oncologist",
  "Radiologist",
  "Sonologist",
  "Anaesthetist",
  "Paediatrician",
  "Nurse",
  "Lactation consultant",
  "Dietitian",
  "Physiotherapist",
);

/** What the clinic offers, as its price list groups it. */
export const OBGYN_CATEGORIES = opts("Consultation", "Antenatal care", "Scan", "Lab tests", "Gynaecology", "Fertility", "Procedure", "Delivery", "Postnatal care", "Vaccination", "Counselling");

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
      { id: "pregnancy", label: "Pregnancy care", about: "Each pregnancy's dates, risk flags and the clinic's schedule, from the first visit to the check after the birth.", core: true },
      { id: "antenatal", label: "Antenatal visits", about: "Weight, blood pressure, the baby's heartbeat and the rest at each visit, with blood pressure over the clinic's limit flagged for the doctor.", core: true },
      { id: "scans", label: "Scans and Form F", about: "Scan records, the Form F the PCPNDT Act needs for every scan in pregnancy, the monthly register and the report for the Appropriate Authority. Switch it off if the clinic has no ultrasound." },
      { id: "labs", label: "Lab tests and vaccines", about: "Tests ordered and their results, with abnormal ones flagged for the doctor, and vaccines with their due dates." },
      { id: "clinical", label: "Consultations", about: "Consultation notes, prescriptions, consent forms and screening recalls." },
      { id: "maternity", label: "Maternity home", about: "Beds, admissions, discharge summaries and delivery packages. Switch it off if the clinic has no beds." },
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
        about: "Everything clinical: pregnancies, visits, scans and Form F, lab tests, consultations and the maternity home. Sees billing.",
        access: { dashboard: "view", calendar: "edit", patients: "edit", pregnancy: "edit", antenatal: "edit", scans: "edit", labs: "edit", clinical: "edit", maternity: "edit", billing: "view", messages: "view", queue: "edit", reports: "view" },
      },
      {
        id: "nurse",
        label: "Nurse",
        about: "Vitals at antenatal visits, admissions, lab tests and vaccines. Reads the rest of the clinical record.",
        access: { dashboard: "view", calendar: "view", patients: "view", pregnancy: "view", antenatal: "edit", scans: "view", labs: "edit", clinical: "view", maternity: "edit", queue: "view" },
      },
      {
        id: "frontdesk",
        label: "Front desk",
        about: "Calendar, patients, billing, WhatsApp and admissions. Sees each pregnancy's dates and schedule, not clinical notes.",
        access: { dashboard: "view", calendar: "edit", patients: "edit", pregnancy: "view", maternity: "edit", billing: "edit", messages: "edit", queue: "edit", reports: "view" },
      },
    ],
    nav: [
      COMMON_NAV.today,
      { to: "/calendar", label: "Calendar", icon: "calendar", module: "calendar" },
      { to: "/patients", label: "Patients", icon: "users", module: "patients" },
      { to: "/pregnancies", label: "Pregnancies", icon: "sparkles", module: "pregnancy" },
      { to: "/scans", label: "Scans and Form F", icon: "eye", module: "scans" },
      { to: "/labs", label: "Labs and vaccines", icon: "flask", module: "labs" },
      { to: "/maternity", label: "Maternity home", icon: "layers", module: "maternity" },
      COMMON_NAV.messages,
      COMMON_NAV.queue,
      COMMON_NAV.billing,
      { to: "/reports", label: "Reports", icon: "chart", module: "reports" },
      COMMON_NAV.settings,
    ],
    demo: { name: "Janani Women's Clinic and Maternity Home", short: "Janani", colour: "#6d28d9", city: "Kothrud, Pune", owner: "Dr Meera Kulkarni" },
  },
  own: OBGYN_ENTITIES,
  entities: ["invoice", "payment", "provider", "chair", "treatment", "patient", "appointment", "prescription", "consent", ...OBGYN_ENTITIES.map((e) => e.name)],
  // The clinic core's records in a doctor's words.
  words: clinicLabels(
    OBGYN_WORDS,
    { inRoomStatus: "With the doctor", serviceTime: "Time needed (minutes)", priceList: "Services and prices" },
    {
      provider: { fields: { specialty: { options: OBGYN_SPECIALTIES }, reg_no: { label: "Medical council registration" } } },
      treatment: {
        fields: {
          category: { options: OBGYN_CATEGORIES },
          tax: { hint: "Healthcare services are usually exempt. Products and some cosmetic procedures can be taxable." },
          recall_months: { hint: "Leave empty: OB/GYN OS sends screening recalls and schedule reminders itself." },
        },
      },
      patient: { fields: { alert: { hint: "Shown in red wherever she appears, e.g. 'Allergic to penicillin', 'Rh negative'." } } },
    },
  ),
  protected: OBGYN_PROTECTED,
  templates: OBGYN_TEMPLATES,
  workflows: [
    {
      id: "replies",
      label: "WhatsApp replies",
      about: "Bookings, moves and cancellations, her week and due date, reports and prescriptions from her records, and the answer about the baby's sex.",
      auto: "Routine bookings, moves, cancellations, confirmations and answers from her records go out on their own. Danger signs always get the call-now reply straight away. Anything clinical, unclear or about money waits for a person.",
    },
    {
      id: "reminders",
      label: "Reminders and recalls",
      about: "Day-before reminders, schedule reminders, the check after the birth, screening recalls and week-by-week notes. None of them names a test, scan or condition.",
      auto: "Sent on schedule without a person.",
    },
  ],
  leads: ["callback", "insurance"],
};
