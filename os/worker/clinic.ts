// The clinic core, for every product with the "clinic" capability (Dental
// OS, OB/GYN OS): providers (dentists or doctors), rooms (chairs), services
// (treatments), patients, appointments, the calendar and the week, free
// slots, bookings and moves, prescriptions and their links, the public
// booking page, a patient cancelling on their own page, and the reminder,
// recall and review jobs. Booking rules are plain software
// (shared/slots.ts); AI only reads what patients write.
//
// Its API is at /api/clinic/ on any clinic product (Dental's own address,
// /api/dental/, has the same routes). Words come from the product's
// definition (ProductDef.clinic): "the dentist or the chair" on Dental,
// "the doctor or the room" on OB/GYN.

import { Hono } from "hono";
import { optionLabel, type Rec } from "../shared/schema.ts";
import { APPOINTMENT_STATUSES } from "../shared/clinic/entities.ts";
import { DENTAL_WORDS, type ClinicWords } from "../shared/clinic/words.ts";
import type { VisitItem } from "../shared/site.ts";
import { addDays, addMinutes, addMonths, daysBetween, formatDate, formatTime, relativeDay, WEEKDAYS, type Weekday } from "../shared/dates.ts";
import { DEFAULT_HOURS, clashFor, findSlots, type Hours, type Slot } from "../shared/slots.ts";
import { phone as phoneText } from "../shared/format.ts";
import { entityOf } from "../shared/entities.ts";
import { createRec, getRec, getSetting, listAll, listRecs, mustGet, updateRec } from "./db.ts";
import { need, nowOf, product, todayOf, type AppEnv } from "./context.ts";
import { accessTo } from "../shared/products.ts";
import type { Env } from "./env.ts";
import { bad, body, HttpError } from "./http.ts";
import type { Hooks } from "./hooks.ts";
import { linkToken } from "./guards.ts";
import { brandOf, businessOf, firstName, originOf } from "./settings.ts";
import { conversationFor, say, sendNow, setState, linkConversation } from "./messaging.ts";
import { sendBatch, type Outgoing } from "./queue.ts";
import type { ActionFn, JobDef, ServerCore, SettingDef } from "./products.ts";

// ---------- Settings and words ----------

export interface ClinicSettings {
  hours: Hours;
  step: number;
  reminders: boolean;
  recall: boolean;
  review: boolean;
  /** Treatments patients can book on the booking page (none chosen: consultations and check-ups). */
  online: string[];
}
export const DEFAULT_CLINIC: ClinicSettings = { hours: DEFAULT_HOURS, step: 15, reminders: true, recall: true, review: true, online: [] };
export const clinicSettings = (env: Env) => getSetting<ClinicSettings>(env.DB, "clinic", DEFAULT_CLINIC);

/** The install's clinic words: dentist, chair and treatment on Dental OS. */
export const clinicWords = (env: Env): ClinicWords => product(env).clinic ?? DENTAL_WORDS;

export interface Appt {
  patient_id: string;
  patient_name: string;
  provider_id: string;
  chair_id: string;
  treatment_id: string;
  treatment_name: string;
  start: string;
  end: string;
  status: string;
  source: string;
  notes: string;
  reminded_at?: string;
  review_asked?: boolean;
}
export interface Provider {
  name: string;
  kind: string;
  colour: string;
  hours?: Hours | null;
  active: boolean;
  payout?: number | null;
  specialty?: string;
}
export interface Treatment {
  name: string;
  duration: number;
  price: number;
  tax: number | null;
  recall_months: number | null;
  category: string;
  active: boolean;
  /** Who gives it (provider ids); empty or missing: anyone. */
  providers?: string[];
  /** The rooms it needs (chair ids); empty or missing: any room. */
  rooms?: string[];
}
export interface Patient {
  code: string;
  name: string;
  phone: string;
  language: string;
  alert: string;
  last_visit: string;
  recall_due: string;
  family: string;
  whatsapp: boolean;
}

export const LIVE_STATUSES = ["booked", "confirmed", "arrived", "in_chair", "done"];

// ---------- Providers, rooms, services and free slots ----------

export async function resources(env: Env) {
  const [providers, chairs, treatments] = await Promise.all([listAll<Provider>(env.DB, "provider"), listAll<{ name: string; active: boolean }>(env.DB, "chair"), listAll<Treatment>(env.DB, "treatment")]);
  return { providers: providers.filter((p) => p.data.active !== false), chairs: chairs.filter((c) => c.data.active !== false), treatments: treatments.filter((t) => t.data.active !== false) };
}

export type ClinicResources = Awaited<ReturnType<typeof resources>>;

export async function dayAppointments(env: Env, day: string): Promise<Rec<Appt>[]> {
  return (await listRecs<Appt>(env.DB, "appointment", { startFrom: `${day}T00:00`, startTo: `${addDays(day, 1)}T00:00`, sort: "start", limit: 1000 })).items;
}

export interface SlotAsk {
  day: string;
  duration: number;
  provider_id?: string | null;
  after?: string | null;
  window?: "morning" | "afternoon" | "evening" | null;
  exclude?: string | null;
  limit?: number;
  /** Only these providers (a service's own, from serviceAsk); null or empty: anyone. */
  providers?: string[] | null;
  /** Only these rooms (a service that needs its own room, like a scan); null or empty: any room. */
  chairs?: string[] | null;
}

/** The providers and rooms a service names, for the slot search (both null when it names none, as on Dental OS). */
export function serviceAsk(t: Rec<Treatment> | null | undefined): { providers: string[] | null; chairs: string[] | null } {
  return { providers: t?.data.providers?.length ? t.data.providers : null, chairs: t?.data.rooms?.length ? t.data.rooms : null };
}

/** Free slots on one day, from a calendar already read. */
function freeIn(clinic: ClinicSettings, res: ClinicResources, appts: Rec<Appt>[], now: ReturnType<typeof nowOf>, q: SlotAsk): Slot[] {
  if (q.day < now.date) return [];
  let pool = q.provider_id ? res.providers.filter((p) => p.id === q.provider_id) : res.providers;
  if (q.providers?.length) pool = pool.filter((p) => q.providers!.includes(p.id));
  const providers = pool.map((p) => ({ id: p.id, hours: p.data.hours ?? null }));
  // A service's own rooms, when it names any that are in use; otherwise every room.
  const rooms = q.chairs?.length ? res.chairs.filter((c) => q.chairs!.includes(c.id)) : [];
  const chairs = (rooms.length ? rooms : res.chairs).map((c) => c.id);
  const booked = appts
    .filter((a) => a.id !== q.exclude && ["booked", "confirmed", "arrived", "in_chair"].includes(a.data.status))
    .map((a) => ({ start: a.data.start, end: a.data.end, provider_id: a.data.provider_id, chair_id: a.data.chair_id || null }));
  // Today: nothing sooner than 30 minutes from now.
  const from = q.day === now.date ? addMinutes(now.at, 30).slice(11, 16) : undefined;
  return findSlots({ day: q.day, duration: q.duration, providers, clinicHours: clinic.hours, chairs, booked, step: clinic.step, from: from && from > now.time ? from : undefined, after: q.after ?? null, window: q.window ?? null, limit: q.limit ?? 40 });
}

export async function slotsFor(env: Env, q: SlotAsk): Promise<Slot[]> {
  const [clinic, res, appts] = await Promise.all([clinicSettings(env), resources(env), dayAppointments(env, q.day)]);
  return freeIn(clinic, res, appts, nowOf(env), q);
}

/**
 * Free slots for a run of days, one per provider when `each` is set, reading
 * the calendar once (the website's departures board and day counts).
 */
export async function slotsOver(env: Env, q: Omit<SlotAsk, "day"> & { from: string; days: number; each?: boolean; only?: string[] }): Promise<{ day: string; slots: Slot[] }[]> {
  const [clinic, res, list] = await Promise.all([
    clinicSettings(env),
    resources(env),
    listRecs<Appt>(env.DB, "appointment", { startFrom: `${q.from}T00:00`, startTo: `${addDays(q.from, q.days)}T00:00`, sort: "start", limit: 2000 }),
  ]);
  const now = nowOf(env);
  const out: { day: string; slots: Slot[] }[] = [];
  for (let i = 0; i < q.days; i++) {
    const day = addDays(q.from, i);
    const appts = list.items.filter((a) => a.data.start.slice(0, 10) === day);
    // Each provider on their own, so a busy first one doesn't hide the others' times.
    const ids = q.provider_id ? [q.provider_id] : q.each ? (q.only ?? res.providers.map((p) => p.id)) : [null];
    const slots = ids.flatMap((id) => freeIn(clinic, res, appts, now, { ...q, day, provider_id: id }));
    out.push({ day, slots: slots.sort((a, b) => a.start.localeCompare(b.start)) });
  }
  return out;
}

/** The first day (from `day`, up to two weeks ahead) with free slots. */
export async function slotsAhead(env: Env, q: SlotAsk, days = 14): Promise<Slot[]> {
  for (let i = 0; i < days; i++) {
    const s = await slotsFor(env, { ...q, day: addDays(q.day, i) });
    if (s.length) return s;
  }
  return [];
}

/** Treatments patients can book themselves: the clinic's online list, else consultations and check-ups. */
export function bookable(treatments: Rec<Treatment>[], clinic: ClinicSettings): Rec<Treatment>[] {
  return treatments.filter((t) => (clinic.online?.length ? clinic.online.includes(t.id) : t.data.price > 0 && (["consultation", "preventive", "paediatric"].includes(t.data.category) || /consult/i.test(t.data.name))));
}

/** "Monday to Friday, 10 am to 2 pm and 5 pm to 9 pm; Sunday closed". */
export function hoursText(hours: Hours): string {
  const NAMES: Record<Weekday, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };
  const order: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
  const text = (d: Weekday) => (hours[d] ?? []).map(([a, b]) => `${formatTime(a)} to ${formatTime(b)}`).join(" and ");
  const groups: { from: Weekday; to: Weekday; text: string }[] = [];
  for (const d of order) {
    const t = text(d);
    const last = groups[groups.length - 1];
    if (last && last.text === t) last.to = d;
    else groups.push({ from: d, to: d, text: t });
  }
  return groups.map((g) => `${g.from === g.to ? NAMES[g.from] : `${NAMES[g.from]} to ${NAMES[g.to]}`}${g.text ? `, ${g.text}` : " closed"}`).join("; ");
}

// ---------- Patients and appointments ----------

export async function patientByPhone(env: Env, phone: string): Promise<Rec<Patient> | null> {
  const row = await env.DB.prepare("SELECT id FROM records WHERE entity = 'patient' AND deleted_at IS NULL AND json_extract(data, '$.phone') = ? ORDER BY updated_at DESC LIMIT 1").bind(phone).first<{ id: string }>();
  return row ? getRec<Patient>(env.DB, row.id, "patient") : null;
}

export async function nextAppointment(env: Env, patientId: string): Promise<Rec<Appt> | null> {
  const now = nowOf(env);
  const { items } = await listRecs<Appt>(env.DB, "appointment", { parent: patientId, status: ["booked", "confirmed"], startFrom: now.at, sort: "start", limit: 1 });
  return items[0] ?? null;
}

const taken = (w: ClinicWords) => `That time is taken: the ${w.provider} or the ${w.room} already has an appointment then.`;

export async function book(
  env: Env,
  a: { patient_id: string; provider_id: string; chair_id?: string | null; treatment_id?: string | null; start: string; end?: string | null; source?: string; notes?: string; status?: string },
  by: string | null,
): Promise<Rec<Appt>> {
  const patient = await mustGet<Patient>(env.DB, a.patient_id, "patient");
  const treatment = a.treatment_id ? await getRec<Treatment>(env.DB, a.treatment_id, "treatment") : null;
  const end = a.end || addMinutes(a.start, treatment?.data.duration ?? 30);
  if (end <= a.start) throw bad("The appointment must end after it starts.", "end");
  const day = a.start.slice(0, 10);
  const appts = await dayAppointments(env, day);
  const clash = clashFor(
    { start: a.start, end, provider_id: a.provider_id, chair_id: a.chair_id || null },
    appts.filter((x) => ["booked", "confirmed", "arrived", "in_chair"].includes(x.data.status)).map((x) => ({ id: x.id, start: x.data.start, end: x.data.end, provider_id: x.data.provider_id, chair_id: x.data.chair_id || null })),
  );
  if (clash) throw new HttpError(409, taken(clinicWords(env)), "start");
  return createRec<Appt>(
    env.DB,
    "appointment",
    {
      patient_id: patient.id,
      patient_name: patient.data.name,
      provider_id: a.provider_id,
      chair_id: a.chair_id ?? "",
      treatment_id: a.treatment_id ?? "",
      treatment_name: treatment?.data.name ?? "Consultation",
      start: a.start,
      end,
      source: a.source ?? "staff",
      notes: a.notes ?? "",
      status: a.status ?? "booked",
    },
    { user: by },
  );
}

export async function moveAppointment(env: Env, id: string, to: { start: string; end?: string | null; provider_id?: string | null; chair_id?: string | null }, by: string | null): Promise<Rec<Appt>> {
  const cur = await mustGet<Appt>(env.DB, id, "appointment");
  const len = daysBetween(cur.data.start.slice(0, 10), cur.data.end.slice(0, 10)) === 0 ? Number(cur.data.end.slice(11, 13)) * 60 + Number(cur.data.end.slice(14, 16)) - (Number(cur.data.start.slice(11, 13)) * 60 + Number(cur.data.start.slice(14, 16))) : 30;
  const end = to.end || addMinutes(to.start, len);
  const provider = to.provider_id || cur.data.provider_id;
  const chair = to.chair_id === undefined ? cur.data.chair_id : to.chair_id || "";
  const appts = await dayAppointments(env, to.start.slice(0, 10));
  const clash = clashFor(
    { id, start: to.start, end, provider_id: provider, chair_id: chair || null },
    appts.filter((x) => ["booked", "confirmed", "arrived", "in_chair"].includes(x.data.status)).map((x) => ({ id: x.id, start: x.data.start, end: x.data.end, provider_id: x.data.provider_id, chair_id: x.data.chair_id || null })),
  );
  if (clash) throw new HttpError(409, taken(clinicWords(env)), "start");
  return updateRec<Appt>(env.DB, "appointment", id, { start: to.start, end, provider_id: provider, chair_id: chair, status: "booked", reminded_at: "" }, { user: by });
}

/** Status changes, with what follows from them (last visit and recall date when it's done). */
export async function setApptStatus(env: Env, id: string, status: string, by: string | null): Promise<Rec<Appt>> {
  const a = await updateRec<Appt>(env.DB, "appointment", id, { status }, { user: by });
  if (status === "done") {
    const t = a.data.treatment_id ? await getRec<Treatment>(env.DB, a.data.treatment_id, "treatment") : null;
    const day = a.data.start.slice(0, 10);
    const patch: Record<string, unknown> = { last_visit: day };
    if (t?.data.recall_months) patch.recall_due = addMonths(day, t.data.recall_months);
    await updateRec(env.DB, "patient", a.data.patient_id, patch, { user: by, quiet: true });
  }
  return a;
}

/** Everything a clinic shows about one patient, before any product's own records (Dental adds the chart, plans and lab work). */
export async function patientBasics(env: Env, id: string) {
  const patient = await mustGet<Patient>(env.DB, id, "patient");
  const [appointments, prescriptions, consents, invoices, files, conv] = await Promise.all([
    listAll<Appt>(env.DB, "appointment", { parent: id, sort: "-start" }),
    listAll(env.DB, "prescription", { parent: id, sort: "-day" }),
    listAll(env.DB, "consent", { parent: id }),
    listAll<{ items: unknown[]; paid: number; status: string }>(env.DB, "invoice", { parent: id, sort: "-day" }),
    env.DB.prepare("SELECT id, name, type, size, created_at FROM files WHERE entity = 'patient' AND entity_id = ? ORDER BY created_at DESC").bind(id).all(),
    env.DB.prepare("SELECT id FROM conversations WHERE phone = ?").bind(patient.data.phone || "-").first<{ id: string }>(),
  ]);
  const due = invoices.filter((i) => i.data.status !== "cancelled" && i.data.status !== "draft").reduce((s, i) => s + Math.max(0, (i.amount ?? 0) - (i.data.paid ?? 0)), 0);
  return { patient, appointments, prescriptions, consents, invoices, files: files.results, conversation: conv?.id ?? null, due };
}

async function rxLink(env: Env, id: string): Promise<string> {
  if (!env.LINK_SECRET || env.LINK_SECRET.length < 16) throw new HttpError(503, "Public links are switched off on this install (LINK_SECRET isn't set).");
  return `${await originOf(env)}/p/rx/${await linkToken(env, "rx", id)}`;
}

// ---------- The API: /api/clinic/ (and /api/dental/) ----------

export const clinic = new Hono<AppEnv>();

clinic.get("/calendar", async (c) => {
  need(c, "calendar");
  const day = c.req.query("day") || todayOf(c.env);
  const [res, appts, settings] = await Promise.all([resources(c.env), dayAppointments(c.env, day), clinicSettings(c.env)]);
  return c.json({ day, ...res, appointments: appts, hours: settings.hours, step: settings.step });
});

clinic.get("/week", async (c) => {
  need(c, "calendar");
  const from = c.req.query("from") || todayOf(c.env);
  const { items } = await listRecs<Appt>(c.env.DB, "appointment", { startFrom: `${from}T00:00`, startTo: `${addDays(from, 7)}T00:00`, sort: "start", limit: 2000 });
  return c.json({ from, appointments: items });
});

clinic.get("/slots", async (c) => {
  need(c, "calendar");
  const day = c.req.query("day") || todayOf(c.env);
  const tId = c.req.query("treatment_id");
  const t = tId ? await getRec<Treatment>(c.env.DB, tId, "treatment") : null;
  const duration = Number(c.req.query("duration")) || t?.data.duration || 30;
  const providerId = c.req.query("provider_id") || null;
  // The service's own rooms always; its own providers unless the team picked one.
  const ask = serviceAsk(t);
  const slots = await slotsFor(c.env, { day, duration, provider_id: providerId, exclude: c.req.query("exclude") || null, chairs: ask.chairs, providers: providerId ? null : ask.providers });
  return c.json({ slots });
});

clinic.post("/appointments", async (c) => {
  const u = need(c, "calendar", "edit");
  const b = await body<Record<string, string>>(c.req.raw);
  if (!b.patient_id) throw bad("Choose the patient.", "patient_id");
  if (!b.provider_id) throw bad(`Choose the ${clinicWords(c.env).provider}.`, "provider_id");
  if (!b.start) throw bad("Choose a time.", "start");
  return c.json(await book(c.env, { patient_id: b.patient_id, provider_id: b.provider_id, chair_id: b.chair_id, treatment_id: b.treatment_id, start: b.start, end: b.end, notes: b.notes, source: b.source || "staff" }, u.id), 201);
});

clinic.post("/appointments/:id/status", async (c) => {
  const u = need(c, "calendar", "edit");
  const { status } = await body<{ status: string }>(c.req.raw, 1000);
  if (!["booked", "confirmed", "arrived", "in_chair", "done", "no_show", "cancelled"].includes(status)) throw bad("That status isn't valid.");
  return c.json(await setApptStatus(c.env, c.req.param("id"), status, u.id));
});

clinic.post("/appointments/:id/move", async (c) => {
  const u = need(c, "calendar", "edit");
  const b = await body<{ start: string; end?: string; provider_id?: string; chair_id?: string }>(c.req.raw, 2000);
  if (!b.start) throw bad("Choose the new time.", "start");
  return c.json(await moveAppointment(c.env, c.req.param("id"), b, u.id));
});

/** One patient's page: details, appointments, prescriptions, consent forms, bills and files. */
clinic.get("/patients/:id", async (c) => {
  const u = need(c, "patients");
  const b = await patientBasics(c.env, c.req.param("id"));
  // Prescriptions and consent forms are clinical records: left out for a role that has no clinical access
  // (OB/GYN OS's front desk). By role only, so a clinic that switches the module off sees the same as before.
  const clinical = accessTo(c.get("product"), u.role, "clinical", null) !== null;
  return c.json(clinical ? b : { ...b, prescriptions: [], consents: [] });
});

/** A prescription's link for the patient (it opens without signing in). */
clinic.get("/prescriptions/:id/link", async (c) => {
  need(c, "clinical");
  const rx = await mustGet(c.env.DB, c.req.param("id"), "prescription");
  if (!c.env.LINK_SECRET || c.env.LINK_SECRET.length < 16) throw new HttpError(503, "Public links are switched off on this install (LINK_SECRET isn't set).");
  return c.json({ link: await rxLink(c.env, rx.id) });
});

/** Sends the prescription's link to the patient on WhatsApp. */
clinic.post("/prescriptions/:id/send", async (c) => {
  const u = need(c, "clinical", "edit");
  const rx = await mustGet<{ patient_id: string }>(c.env.DB, c.req.param("id"), "prescription");
  const patient = await mustGet<Patient>(c.env.DB, rx.data.patient_id, "patient");
  if (!patient.data.phone) throw bad("Add the patient's mobile number first.");
  const link = await rxLink(c.env, rx.id);
  const brand = await brandOf(c.env);
  const vars = { name: firstName(patient.data.name), clinic: brand.name, link };
  const conv = await conversationFor(c.env.DB, patient.data.phone, patient.data.name, { entity: "patient", id: patient.id });
  const msg = await sendNow(c.env, conv, await say(c.env, product(c.env).id, "rx", patient.data.language || "en", vars), { by: u.id, meta: { prescription_id: rx.id }, template: { key: "rx", lang: patient.data.language || "en", vars } });
  return c.json({ ok: msg.status !== "failed", conversation_id: conv.id, link });
});

// ---------- Rules for generic writes (/api/r/appointment) ----------

const str = (v: unknown) => (typeof v === "string" ? v : "");

export const clinicHooks: Record<string, Hooks> = {
  appointment: {
    create: async (env, d, u) => {
      if (!str(d.patient_id)) throw bad("Choose the patient.", "patient_id");
      if (!str(d.provider_id)) throw bad(`Choose the ${clinicWords(env).provider}.`, "provider_id");
      if (!str(d.start)) throw bad("Choose a time.", "start");
      return book(env, { patient_id: str(d.patient_id), provider_id: str(d.provider_id), chair_id: str(d.chair_id), treatment_id: str(d.treatment_id), start: str(d.start), end: str(d.end), notes: str(d.notes), source: str(d.source) || "staff", status: str(d.status) || "booked" }, u.id);
    },
    update: async (env, id, patch, u) => {
      const cur = await mustGet<Appt>(env.DB, id, "appointment");
      const { status, start, end, provider_id, chair_id, ...rest } = patch;
      const moved = (start !== undefined && start !== cur.data.start) || (end !== undefined && end !== cur.data.end) || (provider_id !== undefined && provider_id !== cur.data.provider_id) || (chair_id !== undefined && chair_id !== cur.data.chair_id);
      if (moved) await moveAppointment(env, id, { start: str(start) || cur.data.start, end: str(end) || null, provider_id: str(provider_id) || null, chair_id: chair_id === undefined ? undefined : str(chair_id) }, u.id);
      if (Object.keys(rest).length) await updateRec(env.DB, "appointment", id, rest, { user: u.id });
      if (typeof status === "string" && status !== cur.data.status) await setApptStatus(env, id, status, u.id);
      return mustGet(env.DB, id, "appointment");
    },
  },
};

// ---------- What an approved WhatsApp reply does ----------

const actions: Record<string, ActionFn> = {
  offer: async (env, conv, action) => {
    await setState(env.DB, conv.id, { offer: action.offer, purpose: action.purpose, appointment_id: action.appointment_id ?? null, treatment_id: action.treatment_id ?? null, at: new Date().toISOString() });
  },
  book: async (env, conv, action, by) => {
    const slot = action.slot as Slot | undefined;
    if (!slot) throw new HttpError(400, "The booking has no time.");
    let patient = await patientByPhone(env, conv.phone);
    if (!patient) {
      patient = await createRec<Patient>(env.DB, "patient", { name: conv.name || `WhatsApp ${phoneText(conv.phone)}`, phone: conv.phone, whatsapp: true, language: typeof action.language === "string" ? action.language : "en", status: "active" }, { user: by });
    }
    await linkConversation(env.DB, conv.id, "patient", patient.id, patient.data.name);
    await book(env, { patient_id: patient.id, provider_id: slot.provider_id, chair_id: slot.chair_id, treatment_id: typeof action.treatment_id === "string" ? action.treatment_id : null, start: slot.start, end: slot.end, source: "whatsapp" }, by);
    await setState(env.DB, conv.id, null);
  },
  move: async (env, conv, action, by) => {
    const slot = action.slot as Slot | undefined;
    if (!slot) throw new HttpError(400, "The move has no time.");
    await moveAppointment(env, String(action.appointment_id), { start: slot.start, end: slot.end, provider_id: slot.provider_id, chair_id: slot.chair_id }, by);
    await setState(env.DB, conv.id, null);
  },
  cancel: async (env, _conv, action, by) => void (await setApptStatus(env, String(action.appointment_id), "cancelled", by)),
  confirm: async (env, _conv, action, by) => void (await setApptStatus(env, String(action.appointment_id), "confirmed", by)),
};

// ---------- Scheduled: reminders, recalls and reviews ----------

const vars = (v: Record<string, string | number | null | undefined>) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === null || x === undefined ? "" : String(x)]));

export async function clinicReminders(env: Env): Promise<number> {
  const settings = await clinicSettings(env);
  if (!settings.reminders) return 0;
  const w = clinicWords(env);
  const tomorrow = addDays(todayOf(env), 1);
  const [brand, res, appts] = await Promise.all([brandOf(env), resources(env), listAll<Appt>(env.DB, "appointment", { from: tomorrow, to: tomorrow, status: ["booked", "confirmed"], sort: "start" })]);
  const items: Outgoing[] = [];
  for (const a of appts.filter((x) => !x.data.reminded_at)) {
    const pt = await mustGet<Patient>(env.DB, a.data.patient_id, "patient");
    if (!pt.data.phone || pt.data.whatsapp === false) continue;
    const lang = pt.data.language || "en";
    const v = vars({ name: firstName(pt.data.name), [w.provider]: res.providers.find((p) => p.id === a.data.provider_id)?.data.name ?? brand.name, day: formatDate(tomorrow, { weekday: true, noYear: true }), time: formatTime(a.data.start), clinic: brand.name });
    items.push({
      phone: pt.data.phone,
      name: pt.data.name,
      link: { entity: "patient", id: pt.id },
      text: await say(env, product(env).id, "reminder", lang, v),
      template: { key: "reminder", lang, vars: v },
      after: async () => void (await updateRec(env.DB, "appointment", a.id, { reminded_at: new Date().toISOString() }, { quiet: true })),
    });
  }
  return sendBatch(env, "reminders", `Reminders for tomorrow's ${items.length} ${items.length === 1 ? "appointment" : "appointments"}`, items);
}

export async function clinicRecalls(env: Env): Promise<number> {
  const settings = await clinicSettings(env);
  if (!settings.recall) return 0;
  const today = todayOf(env);
  const brand = await brandOf(env);
  const rows = await env.DB.prepare(
    "SELECT id FROM records WHERE entity = 'patient' AND deleted_at IS NULL AND status = 'active' AND json_extract(data, '$.recall_due') BETWEEN ? AND ? AND COALESCE(json_extract(data, '$.recalled_on'), '') = ''",
  )
    .bind(addDays(today, -14), today)
    .all<{ id: string }>();
  const items: Outgoing[] = [];
  for (const r of rows.results.slice(0, 200)) {
    const pt = await mustGet<Patient>(env.DB, r.id, "patient");
    if (!pt.data.phone || pt.data.whatsapp === false) continue;
    const upcoming = await env.DB.prepare("SELECT 1 FROM records WHERE entity = 'appointment' AND deleted_at IS NULL AND parent_id = ? AND status IN ('booked', 'confirmed') AND start_at >= ?").bind(pt.id, today).first();
    if (upcoming) continue;
    const lang = pt.data.language || "en";
    const v = vars({ name: firstName(pt.data.name), clinic: brand.name });
    items.push({ phone: pt.data.phone, name: pt.data.name, link: { entity: "patient", id: pt.id }, text: await say(env, product(env).id, "recall", lang, v), template: { key: "recall", lang, vars: v }, after: async () => void (await updateRec(env.DB, "patient", pt.id, { recalled_on: today }, { quiet: true })) });
  }
  return sendBatch(env, "reminders", `${items.length} check-up ${items.length === 1 ? "recall" : "recalls"} due`, items);
}

export async function clinicReviews(env: Env): Promise<number> {
  const settings = await clinicSettings(env);
  const business = await businessOf(env);
  if (!settings.review || !business.review_link) return 0;
  const now = nowOf(env);
  const brand = await brandOf(env);
  const appts = await listAll<Appt>(env.DB, "appointment", { from: now.date, to: now.date, status: ["done"] });
  const items: Outgoing[] = [];
  const seen = new Set<string>();
  for (const a of appts) {
    if (a.data.review_asked || seen.has(a.data.patient_id)) continue;
    const ended = Date.parse(`${a.data.end}:00Z`);
    if (Date.parse(`${now.at}:00Z`) - ended < 60 * 60_000) continue;
    seen.add(a.data.patient_id);
    const pt = await mustGet<Patient & { review_on: string }>(env.DB, a.data.patient_id, "patient");
    // Once every six months at most.
    if (!pt.data.phone || pt.data.whatsapp === false || (pt.data.review_on && pt.data.review_on > addDays(now.date, -180))) {
      await updateRec(env.DB, "appointment", a.id, { review_asked: true }, { quiet: true });
      continue;
    }
    const lang = pt.data.language || "en";
    const v = vars({ name: firstName(pt.data.name), clinic: brand.name, link: business.review_link });
    items.push({
      phone: pt.data.phone,
      name: pt.data.name,
      link: { entity: "patient", id: pt.id },
      text: await say(env, product(env).id, "review", lang, v),
      template: { key: "review", lang, vars: v },
      after: async () => {
        await updateRec(env.DB, "appointment", a.id, { review_asked: true }, { quiet: true });
        await updateRec(env.DB, "patient", pt.id, { review_on: now.date }, { quiet: true });
      },
    });
  }
  return sendBatch(env, "reminders", `${items.length} review ${items.length === 1 ? "request" : "requests"} after today's visits`, items);
}

const jobs: JobDef[] = [
  { id: "reminders", label: "Tomorrow's appointment reminders", when: "Every day at 6 pm", due: (now) => now.hour === 18, run: clinicReminders },
  { id: "recalls", label: "Six-monthly recalls", when: "Every day at 11 am", due: (now) => now.hour === 11, run: clinicRecalls },
  { id: "reviews", label: "Review requests after today's visits", when: "Every hour, an hour after a visit", due: (now) => now.hour >= 11 && now.hour <= 21, run: clinicReviews },
];

// ---------- The "clinic" setting ----------

const setting: SettingDef = {
  key: "clinic",
  read: clinicSettings,
  validate: async (env, v) => {
    const cur = await clinicSettings(env);
    const hours = (v.hours ?? cur.hours) as Record<string, unknown>;
    const clean: ClinicSettings["hours"] = {};
    for (const d of WEEKDAYS) {
      const ranges = Array.isArray(hours[d]) ? (hours[d] as unknown[]) : [];
      clean[d] = ranges.slice(0, 3).map((r) => {
        const [a, b] = Array.isArray(r) ? r : [];
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(a)) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(b)) || String(a) >= String(b)) throw bad(`The hours for ${d} aren't valid: each session needs a start before its end.`);
        return [String(a), String(b)] as [string, string];
      });
    }
    const step = Number(v.step ?? cur.step);
    if (![5, 10, 15, 20, 30].includes(step)) throw bad("Slots must be 5, 10, 15, 20 or 30 minutes apart.");
    const flag = (k: keyof ClinicSettings) => (k in v ? v[k] === true : (cur[k] as boolean));
    return { ...DEFAULT_CLINIC, hours: clean, step, reminders: flag("reminders"), recall: flag("recall"), review: flag("review"), online: Array.isArray(v.online) ? v.online.filter((x): x is string => typeof x === "string").slice(0, 50) : cur.online };
  },
};

// ---------- A patient's own visits, as their page shows them ----------

const UPCOMING = ["booked", "confirmed", "arrived", "in_chair"];
const when = (start: string, today: string) => `${relativeDay(start.slice(0, 10), today)} at ${formatTime(start)}`;

/** One appointment as a patient's page shows it, with the status in the product's words. */
export function visitItem(env: Env, a: Rec<Appt>, dentist: string, now: { at: string; date: string }): VisitItem {
  return {
    id: a.id,
    start: a.data.start,
    end: a.data.end,
    label: when(a.data.start, now.date),
    dentist,
    treatment: a.data.treatment_name,
    status: a.data.status,
    status_label: optionLabel(entityOf(product(env).id, "appointment")?.statuses ?? APPOINTMENT_STATUSES, a.data.status),
    can_cancel: a.data.start > now.at && ["booked", "confirmed"].includes(a.data.status),
  };
}

/** A patient's coming visits (not yet over), soonest first. */
export const upcomingOf = (appts: Rec<Appt>[], nowAt: string) => appts.filter((a) => a.data.end > nowAt && UPCOMING.includes(a.data.status)).sort((a, b) => a.data.start.localeCompare(b.data.start));

// ---------- What the core gives a product (with the public parts in worker/clinic-site.ts) ----------

export const clinicParts: Omit<ServerCore, "capability" | "publicRoutes" | "web"> = {
  router: clinic,
  settings: [setting],
  jobs,
  actions,
  hooks: clinicHooks,
  // Beside a patient's chat: their next visit.
  about: { patient: async (env, rec) => ({ next: await nextAppointment(env, rec.id) }) },
};
