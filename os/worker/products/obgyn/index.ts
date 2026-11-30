// OB/GYN OS on the server. It has the "clinic" capability, so the clinic
// core's API (/api/clinic/: the calendar, slots, bookings, prescriptions),
// settings, reminders, recalls and reviews, the booking page and the
// patient's own cancel come with it (worker/clinic.ts, worker/clinic-site.ts).
// Its own parts are in this folder:
//
//   api.ts       /api/obgyn/: Today, pregnancies and their timeline, visits,
//                scans and the Form F register and report, labs and vaccines,
//                screening, the maternity home, a patient's record, reports
//   records.ts   saving its records, and the hooks for generic writes
//   data.ts      its settings ("obgyn") and what the rest shares
//   whatsapp.ts  the WhatsApp pipeline
//   jobs.ts      schedule, vaccine, postnatal and screening reminders,
//                week-by-week notes, the Form F report reminder
//   site.ts      the website's live data, assistant and due-date tool, and
//                the patient's own page behind her date of birth
//   seed.ts      Janani Women's Clinic and Maternity Home, the demo

import type { Rec } from "../../../shared/schema.ts";
import { datesOf } from "../../../shared/products/obgyn/pregnancy.ts";
import { listAll } from "../../db.ts";
import { todayOf } from "../../context.ts";
import type { ServerProduct } from "../../products.ts";
import { nextAppointment } from "../../clinic.ts";
import { obgynApi } from "./api.ts";
import { obgynSetting, type Preg } from "./data.ts";
import { obgynHooks } from "./records.ts";
import { obgynInbound } from "./whatsapp.ts";
import { obgynJobs } from "./jobs.ts";
import { obgynWeb } from "./site.ts";
import { OBGYN_SITE, obgynChats, seedObgyn } from "./seed.ts";

export const obgynServer: ServerProduct = {
  id: "obgyn",
  router: obgynApi,
  settings: [obgynSetting],
  seed: seedObgyn,
  demoSite: OBGYN_SITE,
  chats: obgynChats,
  jobs: obgynJobs,
  inbound: obgynInbound,
  hooks: obgynHooks,
  search: ["patient", "pregnancy", "appointment", "scan", "admission", "invoice"],
  // Beside a patient's chat: her next visit, and her week and due date when she's pregnant.
  about: {
    patient: async (env, rec: Rec<Record<string, unknown>>) => {
      const [next, preg] = await Promise.all([nextAppointment(env, rec.id), listAll<Preg>(env.DB, "pregnancy", { parent: rec.id, status: ["ongoing"], limit: 1 })]);
      const p = preg[0];
      const d = p ? datesOf(p.data, todayOf(env)) : null;
      // Her week and due date, which the whole team may see; not her risk flags, as the front desk reads WhatsApp too.
      return { next, pregnancy: p && d ? { id: p.id, week_label: d.short, weeks_text: d.label, edd: d.edd } : null };
    },
  },
  web: obgynWeb,
};
