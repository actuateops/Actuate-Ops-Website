// Dental OS: the calendar, slots, bookings and the clinic's day. Booking
// rules are plain software (shared/slots.ts); AI only reads what patients
// write (worker/assistant.ts).

import { Hono } from "hono";
import type { Rec } from "../shared/schema.ts";
import { addDays, addMinutes, addMonths, daysBetween } from "../shared/dates.ts";
import { DEFAULT_HOURS, clashFor, findSlots, type Hours, type Slot } from "../shared/slots.ts";
import { balance } from "../shared/invoice.ts";
import { createRec, getRec, getSetting, listAll, listRecs, mustGet, updateRec } from "./db.ts";
import { need, nowOf, todayOf, type AppEnv } from "./context.ts";
import type { Env } from "./env.ts";
import { bad, body, HttpError } from "./http.ts";
import type { Hooks } from "./hooks.ts";
import { linkToken } from "./guards.ts";
import { brandOf, firstName, originOf } from "./settings.ts";
import { conversationFor, say, sendNow } from "./messaging.ts";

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

const LIVE = ["booked", "confirmed", "arrived", "in_chair", "done"];

export async function resources(env: Env) {
  const [providers, chairs, treatments] = await Promise.all([listAll<Provider>(env.DB, "provider"), listAll<{ name: string; active: boolean }>(env.DB, "chair"), listAll<Treatment>(env.DB, "treatment")]);
  return { providers: providers.filter((p) => p.data.active !== false), chairs: chairs.filter((c) => c.data.active !== false), treatments: treatments.filter((t) => t.data.active !== false) };
}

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
}

type Resources = Awaited<ReturnType<typeof resources>>;

/** Free slots on one day, from a calendar already read. */
function freeIn(clinic: ClinicSettings, res: Resources, appts: Rec<Appt>[], now: ReturnType<typeof nowOf>, q: SlotAsk): Slot[] {
  if (q.day < now.date) return [];
  const providers = (q.provider_id ? res.providers.filter((p) => p.id === q.provider_id) : res.providers).map((p) => ({ id: p.id, hours: p.data.hours ?? null }));
  const booked = appts
    .filter((a) => a.id !== q.exclude && ["booked", "confirmed", "arrived", "in_chair"].includes(a.data.status))
    .map((a) => ({ start: a.data.start, end: a.data.end, provider_id: a.data.provider_id, chair_id: a.data.chair_id || null }));
  // Today: nothing sooner than 30 minutes from now.
  const from = q.day === now.date ? addMinutes(now.at, 30).slice(11, 16) : undefined;
  return findSlots({ day: q.day, duration: q.duration, providers, clinicHours: clinic.hours, chairs: res.chairs.map((c) => c.id), booked, step: clinic.step, from: from && from > now.time ? from : undefined, after: q.after ?? null, window: q.window ?? null, limit: q.limit ?? 40 });
}

export async function slotsFor(env: Env, q: SlotAsk): Promise<Slot[]> {
  const [clinic, res, appts] = await Promise.all([clinicSettings(env), resources(env), dayAppointments(env, q.day)]);
  return freeIn(clinic, res, appts, nowOf(env), q);
}

/**
 * Free slots for a run of days, one per dentist when `each` is set, reading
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
    // Each dentist on their own, so a busy first dentist doesn't hide the others' times.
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

export async function patientByPhone(env: Env, phone: string): Promise<Rec<Patient> | null> {
  const row = await env.DB.prepare("SELECT id FROM records WHERE entity = 'patient' AND deleted_at IS NULL AND json_extract(data, '$.phone') = ? ORDER BY updated_at DESC LIMIT 1").bind(phone).first<{ id: string }>();
  return row ? getRec<Patient>(env.DB, row.id, "patient") : null;
}

export async function nextAppointment(env: Env, patientId: string): Promise<Rec<Appt> | null> {
  const now = nowOf(env);
  const { items } = await listRecs<Appt>(env.DB, "appointment", { parent: patientId, status: ["booked", "confirmed"], startFrom: now.at, sort: "start", limit: 1 });
  return items[0] ?? null;
}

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
  if (clash) throw new HttpError(409, "That time is taken: the dentist or the chair already has an appointment then.", "start");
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
  if (clash) throw new HttpError(409, "That time is taken: the dentist or the chair already has an appointment then.", "start");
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

export const dental = new Hono<AppEnv>();

dental.get("/calendar", async (c) => {
  need(c, "calendar");
  const day = c.req.query("day") || todayOf(c.env);
  const [res, appts, clinic] = await Promise.all([resources(c.env), dayAppointments(c.env, day), clinicSettings(c.env)]);
  return c.json({ day, ...res, appointments: appts, hours: clinic.hours, step: clinic.step });
});

dental.get("/week", async (c) => {
  need(c, "calendar");
  const from = c.req.query("from") || todayOf(c.env);
  const { items } = await listRecs<Appt>(c.env.DB, "appointment", { startFrom: `${from}T00:00`, startTo: `${addDays(from, 7)}T00:00`, sort: "start", limit: 2000 });
  return c.json({ from, appointments: items });
});

dental.get("/slots", async (c) => {
  need(c, "calendar");
  const day = c.req.query("day") || todayOf(c.env);
  const tId = c.req.query("treatment_id");
  const t = tId ? await getRec<Treatment>(c.env.DB, tId, "treatment") : null;
  const duration = Number(c.req.query("duration")) || t?.data.duration || 30;
  const slots = await slotsFor(c.env, { day, duration, provider_id: c.req.query("provider_id") || null, exclude: c.req.query("exclude") || null });
  return c.json({ slots });
});

dental.post("/appointments", async (c) => {
  const u = need(c, "calendar", "edit");
  const b = await body<Record<string, string>>(c.req.raw);
  if (!b.patient_id) throw bad("Choose the patient.", "patient_id");
  if (!b.provider_id) throw bad("Choose the dentist.", "provider_id");
  if (!b.start) throw bad("Choose a time.", "start");
  return c.json(await book(c.env, { patient_id: b.patient_id, provider_id: b.provider_id, chair_id: b.chair_id, treatment_id: b.treatment_id, start: b.start, end: b.end, notes: b.notes, source: b.source || "staff" }, u.id), 201);
});

dental.post("/appointments/:id/status", async (c) => {
  const u = need(c, "calendar", "edit");
  const { status } = await body<{ status: string }>(c.req.raw, 1000);
  if (!["booked", "confirmed", "arrived", "in_chair", "done", "no_show", "cancelled"].includes(status)) throw bad("That status isn't valid.");
  return c.json(await setApptStatus(c.env, c.req.param("id"), status, u.id));
});

dental.post("/appointments/:id/move", async (c) => {
  const u = need(c, "calendar", "edit");
  const b = await body<{ start: string; end?: string; provider_id?: string; chair_id?: string }>(c.req.raw, 2000);
  if (!b.start) throw bad("Choose the new time.", "start");
  return c.json(await moveAppointment(c.env, c.req.param("id"), b, u.id));
});

/** Everything about one patient, for their page. */
dental.get("/patients/:id", async (c) => {
  need(c, "patients");
  const id = c.req.param("id");
  const patient = await mustGet<Patient>(c.env.DB, id, "patient");
  const [appointments, chart, plans, visits, prescriptions, consents, labs, invoices, files, conv] = await Promise.all([
    listAll<Appt>(c.env.DB, "appointment", { parent: id, sort: "-start" }),
    listAll(c.env.DB, "chart", { parent: id, sort: "-day" }),
    listAll(c.env.DB, "plan", { parent: id }),
    listAll(c.env.DB, "visit", { parent: id, sort: "-day" }),
    listAll(c.env.DB, "prescription", { parent: id, sort: "-day" }),
    listAll(c.env.DB, "consent", { parent: id }),
    listAll(c.env.DB, "lab_order", { parent: id }),
    listAll<{ items: unknown[]; paid: number; status: string }>(c.env.DB, "invoice", { parent: id, sort: "-day" }),
    c.env.DB.prepare("SELECT id, name, type, size, created_at FROM files WHERE entity = 'patient' AND entity_id = ? ORDER BY created_at DESC").bind(id).all(),
    c.env.DB.prepare("SELECT id FROM conversations WHERE phone = ?").bind(patient.data.phone || "-").first<{ id: string }>(),
  ]);
  const due = invoices.filter((i) => i.data.status !== "cancelled" && i.data.status !== "draft").reduce((s, i) => s + Math.max(0, (i.amount ?? 0) - (i.data.paid ?? 0)), 0);
  return c.json({ patient, appointments, chart, plans, visits, prescriptions, consents, labs, invoices, files: files.results, conversation: conv?.id ?? null, due });
});

/** The front desk's day. */
dental.get("/today", async (c) => {
  need(c, "dashboard");
  const today = todayOf(c.env);
  const [appts, res, payments, labs, stock, queue, newPatients] = await Promise.all([
    dayAppointments(c.env, today),
    resources(c.env),
    listAll<{ amount: number; mode: string }>(c.env.DB, "payment", { from: today, to: today }),
    listAll<{ due_on: string; patient_name: string; work: string; lab: string }>(c.env.DB, "lab_order", { status: ["sent"], to: addDays(today, 2) }),
    listAll<{ name: string; qty: number; reorder_at: number; unit: string }>(c.env.DB, "stock_item"),
    c.env.DB.prepare("SELECT COUNT(*) AS n, SUM(urgent) AS urgent FROM queue WHERE status = 'open'").first<{ n: number; urgent: number | null }>(),
    c.env.DB.prepare("SELECT COUNT(*) AS n FROM records WHERE entity = 'patient' AND deleted_at IS NULL AND created_at >= ?").bind(`${addDays(today, -30)}T00:00`).first<{ n: number }>(),
  ]);
  const live = appts.filter((a) => a.data.status !== "cancelled");
  // Medical alerts for today's patients, shown in red on the list.
  const ids = [...new Set(live.map((a) => a.data.patient_id))];
  const alerts: Record<string, string> = {};
  for (const p of ids.length ? await listAll<Patient>(c.env.DB, "patient", { ids }) : []) if (p.data.alert) alerts[p.id] = p.data.alert;
  return c.json({
    today,
    appointments: live,
    alerts,
    providers: res.providers,
    counts: {
      total: live.length,
      waiting: live.filter((a) => a.data.status === "arrived").length,
      inChair: live.filter((a) => a.data.status === "in_chair").length,
      done: live.filter((a) => a.data.status === "done").length,
      noShow: live.filter((a) => a.data.status === "no_show").length,
      unconfirmed: live.filter((a) => a.data.status === "booked").length,
    },
    collected: payments.reduce((s, p) => s + p.data.amount, 0),
    byMode: Object.entries(payments.reduce<Record<string, number>>((m, p) => ((m[p.data.mode] = (m[p.data.mode] ?? 0) + p.data.amount), m), {})),
    labsDue: labs,
    lowStock: stock.filter((s) => (s.data.qty ?? 0) <= (s.data.reorder_at ?? 0)),
    queue: { open: queue?.n ?? 0, urgent: queue?.urgent ?? 0 },
    newPatients: newPatients?.n ?? 0,
  });
});

/** Turns a plan's done (or chosen) items into a draft invoice. */
dental.post("/plans/:id/invoice", async (c) => {
  const u = need(c, "billing", "edit");
  const { items: chosen } = await body<{ items?: string[] }>(c.req.raw, 4000);
  const plan = await mustGet<{ patient_id: string; title: string; items: { id: string; desc: string; tooth: string; price: number; status: string; treatment_id: string; invoice_id?: string }[]; discount: number }>(c.env.DB, c.req.param("id"), "plan");
  const patient = await mustGet<Patient>(c.env.DB, plan.data.patient_id, "patient");
  // A row is billed while its bill exists and isn't cancelled.
  const billed = new Set<string>();
  for (const id of new Set(plan.data.items.map((i) => i.invoice_id).filter((x): x is string => !!x))) {
    const inv = await getRec<{ status: string }>(c.env.DB, id, "invoice");
    if (inv && inv.data.status !== "cancelled") billed.add(id);
  }
  const open = plan.data.items.filter((i) => !i.invoice_id || !billed.has(i.invoice_id));
  const rows = open.filter((i) => (chosen?.length ? chosen.includes(i.id) : i.status === "done"));
  if (!rows.length) throw bad(open.length < plan.data.items.length ? "The done treatments are already billed. Mark more as done, or choose some." : "Mark the treatments that were done first, or choose some.");
  const treatments = await listAll<Treatment>(c.env.DB, "treatment");
  const inv = await createRec(
    c.env.DB,
    "invoice",
    {
      party_entity: "patient",
      party_id: patient.id,
      party_name: patient.data.name,
      party_phone: patient.data.phone,
      link_id: plan.id,
      date: todayOf(c.env),
      items: rows.map((r) => ({ desc: `${r.desc}${r.tooth ? ` (tooth ${r.tooth})` : ""}`, qty: 1, rate: r.price, tax: treatments.find((t) => t.id === r.treatment_id)?.data.tax ?? 0, hsn: "9993" })),
      discount: chosen?.length || rows.length === plan.data.items.length ? plan.data.discount ?? 0 : 0,
      status: "draft",
    },
    { user: u.id, today: todayOf(c.env) },
  );
  const ids = new Set(rows.map((r) => r.id));
  await updateRec(c.env.DB, "plan", plan.id, { items: plan.data.items.map((i) => (ids.has(i.id) ? { ...i, invoice_id: inv.id } : i)) }, { user: u.id, quiet: true });
  return c.json(inv, 201);
});

/** A prescription's link for the patient (it opens without signing in). */
dental.get("/prescriptions/:id/link", async (c) => {
  need(c, "clinical");
  const rx = await mustGet(c.env.DB, c.req.param("id"), "prescription");
  if (!c.env.LINK_SECRET || c.env.LINK_SECRET.length < 16) throw new HttpError(503, "Public links are switched off on this install (LINK_SECRET isn't set).");
  return c.json({ link: `${await originOf(c.env)}/p/rx/${await linkToken(c.env, "rx", rx.id)}` });
});

/** Sends the prescription's link to the patient on WhatsApp. */
dental.post("/prescriptions/:id/send", async (c) => {
  const u = need(c, "clinical", "edit");
  const rx = await mustGet<{ patient_id: string }>(c.env.DB, c.req.param("id"), "prescription");
  const patient = await mustGet<Patient>(c.env.DB, rx.data.patient_id, "patient");
  if (!patient.data.phone) throw bad("Add the patient's mobile number first.");
  if (!c.env.LINK_SECRET || c.env.LINK_SECRET.length < 16) throw new HttpError(503, "Public links are switched off on this install (LINK_SECRET isn't set).");
  const link = `${await originOf(c.env)}/p/rx/${await linkToken(c.env, "rx", rx.id)}`;
  const brand = await brandOf(c.env);
  const vars = { name: firstName(patient.data.name), clinic: brand.name, link };
  const conv = await conversationFor(c.env.DB, patient.data.phone, patient.data.name, { entity: "patient", id: patient.id });
  const msg = await sendNow(c.env, conv, await say(c.env, "dental", "rx", patient.data.language || "en", vars), { by: u.id, meta: { prescription_id: rx.id }, template: { key: "rx", lang: patient.data.language || "en", vars } });
  return c.json({ ok: msg.status !== "failed", conversation_id: conv.id, link });
});

dental.get("/reports", async (c) => {
  need(c, "reports");
  const today = todayOf(c.env);
  const from = c.req.query("from") || addDays(today, -89);
  const to = c.req.query("to") || today;
  const [payments, appts, invoices, plans, providers, patients] = await Promise.all([
    listAll<{ amount: number; mode: string; date: string; invoice_id: string }>(c.env.DB, "payment", { from, to }),
    listAll<Appt>(c.env.DB, "appointment", { from, to }),
    listAll<{ items: { rate: number; qty: number }[]; paid: number; status: string; date: string; link_id: string }>(c.env.DB, "invoice", { from, to }),
    listAll<{ status: string }>(c.env.DB, "plan", { from, to }),
    listAll<Provider>(c.env.DB, "provider"),
    c.env.DB.prepare("SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS n FROM records WHERE entity = 'patient' AND deleted_at IS NULL AND created_at >= ? GROUP BY day").bind(`${from}T00:00`).all<{ day: string; n: number }>(),
  ]);
  const byDay: Record<string, number> = {};
  for (let d = from; d <= to; d = addDays(d, 1)) byDay[d] = 0;
  for (const p of payments) byDay[p.data.date] = (byDay[p.data.date] ?? 0) + p.data.amount;
  // Revenue by dentist: each paid appointment's treatment price, by who did it.
  const doneAppts = appts.filter((a) => a.data.status === "done");
  const treatments = await listAll<Treatment>(c.env.DB, "treatment");
  const priceOf = (id: string) => treatments.find((t) => t.id === id)?.data.price ?? 0;
  const byProvider = providers.map((p) => {
    const mine = doneAppts.filter((a) => a.data.provider_id === p.id);
    const value = mine.reduce((s, a) => s + priceOf(a.data.treatment_id), 0);
    return { id: p.id, name: p.data.name, kind: p.data.kind, visits: mine.length, value, payout: p.data.kind === "visiting" ? Math.round((value * (p.data.payout ?? 0)) / 100) : 0 };
  });
  const statusCount = (s: string) => appts.filter((a) => a.data.status === s).length;
  const invoiced = invoices.filter((i) => i.data.status !== "cancelled" && i.data.status !== "draft");
  const totalInvoiced = invoiced.reduce((s, i) => s + (i.amount ?? 0), 0);
  return c.json({
    from,
    to,
    collections: Object.entries(byDay).map(([day, amount]) => ({ day, amount })),
    collected: payments.reduce((s, p) => s + p.data.amount, 0),
    byMode: Object.entries(payments.reduce<Record<string, number>>((m, p) => ((m[p.data.mode] = (m[p.data.mode] ?? 0) + p.data.amount), m), {})).map(([mode, amount]) => ({ mode, amount })),
    invoiced: totalInvoiced,
    outstanding: invoiced.reduce((s, i) => s + Math.max(0, (i.amount ?? 0) - (i.data.paid ?? 0)), 0),
    appointments: { total: appts.length, done: statusCount("done"), noShow: statusCount("no_show"), cancelled: statusCount("cancelled") },
    noShowRate: appts.length ? statusCount("no_show") / Math.max(1, appts.filter((a) => a.data.status !== "cancelled").length) : 0,
    plans: { total: plans.length, accepted: plans.filter((p) => ["accepted", "in_progress", "done"].includes(p.data.status)).length },
    byProvider,
    newPatients: patients.results.reduce((s, r) => s + r.n, 0),
    topTreatments: Object.entries(doneAppts.reduce<Record<string, number>>((m, a) => ((m[a.data.treatment_name] = (m[a.data.treatment_name] ?? 0) + 1), m), {}))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, n]) => ({ name, n })),
  });
});

export const LIVE_STATUSES = LIVE;
export const balanceOf = balance;

const str = (v: unknown) => (typeof v === "string" ? v : "");

export const dentalHooks: Record<string, Hooks> = {
  appointment: {
    create: async (env, d, u) => {
      if (!str(d.patient_id)) throw bad("Choose the patient.", "patient_id");
      if (!str(d.provider_id)) throw bad("Choose the dentist.", "provider_id");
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
  stock_move: {
    create: async (env, d, u) => {
      const item = await mustGet<{ qty: number; name: string }>(env.DB, str(d.item_id), "stock_item");
      const qty = Number(d.qty);
      if (!Number.isFinite(qty) || qty === 0) throw bad("Enter how many came in (+) or went out (−).", "qty");
      const left = (item.data.qty ?? 0) + qty;
      if (left < 0) throw bad(`Only ${item.data.qty} in stock.`, "qty");
      const m = await createRec(env.DB, "stock_move", { ...d, date: str(d.date) || todayOf(env) }, { user: u.id });
      await updateRec(env.DB, "stock_item", item.id, { qty: left }, { user: u.id, quiet: true });
      return m;
    },
  },
};
