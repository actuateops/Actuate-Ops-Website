// Dance OS, for a dance studio teaching children and adults: the weekly
// timetable of batches, students (a child's contact is their parent or
// guardian), roll calls with make-up credits, fee plans and monthly fees
// with a sibling discount, free trials, instructors and their pay, shows
// and competitions with costume fees, sangeet and wedding choreography,
// private lessons, studio hire and grade exams.

import { COMMON, type ProductPack } from "../kit.ts";
import { DANCE_ENTITIES, DANCE_PROTECTED } from "./entities.ts";
import { DANCE_TEMPLATES } from "./templates.ts";
export type * from "./site.ts";

export const dance: ProductPack = {
  def: {
    id: "dance",
    name: "Dance OS",
    tagline: "End-to-end dance studio management",
    customer: { entity: "student", one: "student", many: "students" },
    business: { noun: "studio", full: "dance studio" },
    modules: [
      COMMON.dashboard,
      { id: "timetable", label: "Timetable", about: "Batches by style, age and level, repeating every week, with holidays and one-off changes.", core: true },
      { id: "students", label: "Students", about: "Students with their parents' contacts, batches, medical notes and costume sizes.", core: true },
      { id: "attendance", label: "Attendance", about: "A roll call for every class, make-up credits for missed ones, and practice notes." },
      { id: "fees", label: "Fees", about: "Fee plans, enrolments, monthly invoices on the fee day and reminders after the due date." },
      { id: "trials", label: "Free trials", about: "Trial classes booked on WhatsApp or the website, with reminders, follow-ups and conversion." },
      { id: "instructors", label: "Instructors", about: "Your instructors, their styles and batches." },
      { id: "payouts", label: "Instructor pay", about: "What each instructor is owed for the month, per class or as a share of fees." },
      { id: "shows", label: "Shows", about: "The annual show and competitions: dances, dancers, rehearsals and costume fees." },
      { id: "private", label: "Private and wedding work", about: "Sangeet and wedding choreography, private lessons and studio hire, all billable." },
      { id: "exams", label: "Exams", about: "Grade exam entries for classical styles, with fees and results." },
      { ...COMMON.billing, about: "Fee invoices, receipts and UPI payment links in your name." },
      COMMON.messages,
      COMMON.queue,
      { ...COMMON.reports, about: "Students by style and batch, attendance, retention, trial conversion, fees and instructor pay." },
      COMMON.team,
      COMMON.settings,
    ],
    roles: [
      { id: "owner", label: "Owner", about: "Everything, including money, instructor pay, settings and team.", admin: true, access: "all" },
      {
        id: "instructor",
        label: "Instructor",
        about: "Their own batches and roll calls, their students' details and practice notes, shows and exams. No money.",
        // No Needs a person: it holds every family's WhatsApp drafts, fee answers and quotes, not just their own classes.
        access: { dashboard: "view", timetable: "view", attendance: "edit", shows: "view", exams: "edit" },
      },
      {
        id: "frontdesk",
        label: "Front desk",
        about: "Students, trials, fees, billing, WhatsApp and the timetable, plus shows and private bookings.",
        access: { dashboard: "view", timetable: "edit", students: "edit", attendance: "edit", fees: "edit", trials: "edit", instructors: "view", shows: "edit", private: "edit", exams: "edit", billing: "edit", messages: "edit", queue: "edit", reports: "view" },
      },
    ],
    nav: [
      { to: "/", label: "Today", icon: "home", module: "dashboard" },
      { to: "/timetable", label: "Timetable", icon: "calendar", module: "timetable" },
      { to: "/students", label: "Students", icon: "users", module: "students" },
      { to: "/attendance", label: "Attendance", icon: "checklist", module: "attendance" },
      { to: "/fees", label: "Fees", icon: "rupee", module: "fees" },
      { to: "/trials", label: "Free trials", icon: "spark", module: "trials" },
      { to: "/shows", label: "Shows", icon: "star", module: "shows" },
      { to: "/private", label: "Private and wedding", icon: "sparkles", module: "private" },
      { to: "/exams", label: "Exams", icon: "file", module: "exams" },
      { to: "/instructors", label: "Instructors", icon: "user", module: "instructors" },
      { to: "/payouts", label: "Instructor pay", icon: "bank", module: "payouts" },
      { to: "/billing", label: "Billing", icon: "receipt", module: "billing" },
      { to: "/messages", label: "WhatsApp", icon: "chat", module: "messages" },
      { to: "/queue", label: "Needs a person", icon: "inbox", module: "queue" },
      { to: "/reports", label: "Reports", icon: "chart", module: "reports" },
      { to: "/settings", label: "Settings", icon: "settings", module: "settings" },
    ],
    demo: { name: "Laya Dance Studio", short: "Laya", colour: "#c2410c", city: "Bandra West, Mumbai", owner: "Tanvi Shah" },
  },
  own: DANCE_ENTITIES,
  entities: ["invoice", "payment", ...DANCE_ENTITIES.map((e) => e.name)],
  protected: DANCE_PROTECTED,
  templates: DANCE_TEMPLATES,
  workflows: [
    { id: "replies", label: "WhatsApp replies", about: "Finding a class, booking free trials, absences and make-ups, timings and holidays, from students' and parents' messages.", auto: "Class suggestions, trial bookings, absences and make-ups go out on their own. Fees, sangeet and studio hire enquiries, and anything unclear, wait for a person." },
    { id: "fees", label: "Fee messages", about: "Monthly fee invoices on the fee day and reminders after the due date.", auto: "Sent on schedule without a person." },
    { id: "reminders", label: "Class reminders", about: "Trial reminders and follow-ups, class changes and holidays, rehearsals, choreography sessions, expiring class packs and birthday wishes.", auto: "Sent on schedule without a person." },
  ],
  leads: ["callback", "studio_hire", "choreography"],
};
