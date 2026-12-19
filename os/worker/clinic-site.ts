// The clinic core's public side, for every product with the "clinic"
// capability: a prescription's page, the booking page (what can be booked,
// free times, the booking itself) and a patient cancelling a visit on their
// own page. Links are signed (worker/guards.ts) and forms rate limited.
// Words come from the product (worker/clinic.ts clinicWords).

import { Hono } from "hono";
import { normalisePhone, type Rec } from "../shared/schema.ts";
import type { BookedCard, VisitItem } from "../shared/site.ts";
import { addDays, dayName, formatDate, formatTime, weekdayKey } from "../shared/dates.ts";
import { phone as phoneText } from "../shared/format.ts";
import { createRec, getRec, mustGet } from "./db.ts";
import { nowOf, product, todayOf, type AppEnv } from "./context.ts";
import type { Env } from "./env.ts";
import { bad, body, HttpError } from "./http.ts";
import { clientIp, rateLimit, readLink } from "./guards.ts";
import { brandOf, businessOf, firstName } from "./settings.ts";
import { conversationFor, queueItem, say, sendNow } from "./messaging.ts";
import { face } from "./public.ts";
import { contactOf, liveSite, lowerFirst, siteOf } from "./site.ts";
import { personFromToken, type Person } from "./customer.ts";
import { book, bookable, clinicParts, clinicSettings, clinicWords, moveAppointment, patientByPhone, resources, serviceAsk, setApptStatus, slotsFor, visitItem, type Appt, type Patient } from "./clinic.ts";
import { serverOf, type ServerCore } from "./products.ts";

// ---------- Prescriptions and the booking page (/api/public/) ----------

export const clinicPublic = new Hono<AppEnv>();

clinicPublic.get("/rx/:token", async (c) => {
  const id = await readLink(c.env, "rx", c.req.param("token"));
  const rx = await mustGet<{ patient_id: string; provider_id: string; date: string; items: unknown[]; advice: string }>(c.env.DB, id, "prescription");
  const [pt, dr] = await Promise.all([getRec<Patient & { dob: string; gender: string }>(c.env.DB, rx.data.patient_id, "patient"), getRec<{ name: string; reg_no: string; specialty: string }>(c.env.DB, rx.data.provider_id, "provider")]);
  return c.json({
    ...(await face(c.env)),
    rx: { date: rx.data.date, items: rx.data.items, advice: rx.data.advice },
    patient: { name: pt?.data.name ?? "", code: pt?.data.code ?? "", dob: pt?.data.dob ?? "", gender: pt?.data.gender ?? "" },
    dentist: { name: dr?.data.name ?? "", reg_no: dr?.data.reg_no ?? "", specialty: dr?.data.specialty ?? "" },
  });
});

/** What patients can book online: the clinic's chosen treatments and its own providers. */
clinicPublic.get("/booking", async (c) => {
  const [res, clinic] = await Promise.all([resources(c.env), clinicSettings(c.env)]);
  const treatments = res.treatments.filter((t) => (clinic.online?.length ? clinic.online.includes(t.id) : ["consultation", "preventive", "paediatric"].includes(t.data.category) && t.data.price > 0));
  return c.json({
    ...(await face(c.env)),
    // `providers`: who gives it, when the service names them (empty: any of the dentists below).
    treatments: treatments.map((t) => ({ id: t.id, name: t.data.name, duration: t.data.duration, price: t.data.price, providers: t.data.providers ?? [] })),
    // Visiting providers only when a service listed here names them (OB/GYN OS's visiting radiologist for scans).
    dentists: res.providers.filter((p) => p.data.kind !== "visiting" || treatments.some((t) => t.data.providers?.includes(p.id))).map((p) => ({ id: p.id, name: p.data.name, specialty: p.data.specialty })),
    today: todayOf(c.env),
  });
});

clinicPublic.get("/booking/slots", async (c) => {
  const res = await resources(c.env);
  const t = res.treatments.find((x) => x.id === c.req.query("treatment_id"));
  if (!t) throw bad(`Choose a ${clinicWords(c.env).service}.`);
  const day = c.req.query("day") || todayOf(c.env);
  if (day > addDays(todayOf(c.env), 30)) throw bad("Bookings open 30 days ahead.");
  const providerId = c.req.query("dentist_id") || null;
  const [slots, clinic] = await Promise.all([slotsFor(c.env, { day, duration: t.data.duration, provider_id: providerId, limit: 60, ...serviceAsk(t) }), clinicSettings(c.env)]);
  // Closed by the clinic's own hours, so the page can say so rather than "nothing free".
  const closed = !(clinic.hours[weekdayKey(day)] ?? []).length;
  // Visiting providers' times only for a service that names them (a scan with the visiting radiologist).
  const named = t.data.providers ?? [];
  const own = (s: { provider_id: string }) => named.includes(s.provider_id) || res.providers.find((p) => p.id === s.provider_id)?.data.kind !== "visiting";
  return c.json({ day, closed, dayName: dayName(day), slots: slots.filter(own).map((s) => ({ start: s.start, provider_id: s.provider_id, label: formatTime(s.start) })) });
});

clinicPublic.post("/booking", async (c) => {
  await rateLimit(c.env, clientIp(c.req.raw), "booking", 5);
  const b = await body<{ name?: string; phone?: string; treatment_id?: string; start?: string; provider_id?: string; note?: string; website?: string }>(c.req.raw, 4000);
  if (b.website) return c.json({ ok: true });
  const name = String(b.name ?? "").trim();
  if (name.length < 2) throw bad("Enter your name.", "name");
  const phone = normalisePhone(String(b.phone ?? ""));
  if (!phone) throw bad("Enter your mobile number.", "phone");
  const w = clinicWords(c.env);
  const [res, clinic] = await Promise.all([resources(c.env), clinicSettings(c.env)]);
  const t = res.treatments.find((x) => x.id === b.treatment_id);
  if (!t) throw bad(`Choose a ${w.service}.`, "treatment_id");
  // Only what the clinic lets patients book themselves; anything else starts with a consultation.
  if (!bookable(res.treatments, clinic).some((x) => x.id === t.id)) throw bad(`That ${w.service} can't be booked online. Book a consultation, and the ${w.provider} will plan the rest.`, "treatment_id");
  const start = String(b.start ?? "");
  // Only with whoever gives the service, in the room it needs (when it names them).
  const free = (await slotsFor(c.env, { day: start.slice(0, 10), duration: t.data.duration, provider_id: b.provider_id || null, limit: 200, ...serviceAsk(t) })).find((s) => s.start === start && (!b.provider_id || s.provider_id === b.provider_id));
  if (!free) throw new HttpError(409, "That time was just taken. Choose another.", "start");
  const existing = await patientByPhone(c.env, phone);
  const patient = existing ?? (await createRec<Patient>(c.env.DB, "patient", { name, phone, whatsapp: true, status: "active", notes: "Booked online." }, { user: null }));
  const appt = await book(c.env, { patient_id: patient.id, provider_id: free.provider_id, chair_id: free.chair_id, treatment_id: t.id, start: free.start, end: free.end, source: "online", notes: String(b.note ?? "").slice(0, 500) }, null);
  const [brand, business] = await Promise.all([brandOf(c.env), businessOf(c.env)]);
  const dentist = res.providers.find((p) => p.id === free.provider_id)?.data.name ?? "";
  // {dentist} on Dental OS, {doctor} on OB/GYN OS: the product's word is the placeholder.
  const vars = { name: firstName(name), [w.provider]: dentist, day: formatDate(free.start.slice(0, 10), { weekday: true, noYear: true }), time: formatTime(free.start), clinic: brand.name, address: business.address, phone: phoneText(business.phone) };
  const conv = await conversationFor(c.env.DB, phone, patient.data.name, { entity: "patient", id: patient.id });
  await sendNow(c.env, conv, await say(c.env, product(c.env).id, "booked", "en", vars), { meta: { appointment_id: appt.id, online: true }, template: { key: "booked", lang: "en", vars } });
  const contact = contactOf(business, await siteOf(c.env));
  const card: BookedCard = {
    type: "booked",
    start: free.start,
    end: free.end,
    when: `${vars.day} at ${vars.time}`,
    dentist,
    treatment: t.data.name,
    address: business.address,
    maps: contact.maps,
    calendar: { title: `${t.data.name} at ${brand.name}`, start: free.start, end: free.end, location: business.address },
    text: `You're booked${dentist ? ` with ${dentist}` : ""} on ${vars.day} at ${vars.time}. The details are on their way on WhatsApp.`,
  };
  return c.json({ ok: true, when: `${vars.day} at ${vars.time}`, dentist, treatment: t.data.name, address: business.address, card });
});

// ---------- A patient cancels a visit on their own page (/api/public/me/) ----------

/** A patient cancels one of their own future appointments: the slot is freed and the front desk told. */
export async function cancelOwn(env: Env, person: Person, appointmentId: string, reason: string): Promise<VisitItem> {
  const now = nowOf(env);
  const a = await getRec<Appt>(env.DB, appointmentId, "appointment");
  // Someone else's appointment looks the same as one that doesn't exist.
  if (!a || a.data.patient_id !== person.id) throw new HttpError(404, "That appointment isn't on your page.");
  if (a.data.start <= now.at || !["booked", "confirmed"].includes(a.data.status)) throw new HttpError(409, "This appointment can't be cancelled here any more. Call the clinic instead.");
  const res = await resources(env);
  const dentist = res.providers.find((p) => p.id === a.data.provider_id)?.data.name ?? "";
  const done = await setApptStatus(env, a.id, "cancelled", null);
  const label = `${formatDate(a.data.start.slice(0, 10), { weekday: true, noYear: true })} at ${formatTime(a.data.start)}`;
  await queueItem(env.DB, {
    kind: "follow_up",
    title: `${a.data.patient_name} cancelled ${label} on their page`,
    detail: `${reason ? `Their reason: "${reason}". ` : "They didn't give a reason. "}${dentist ? `${dentist}'s` : "The"} ${a.data.treatment_name.toLowerCase()} slot is free again. Offer it to someone waiting, or call them to book another time.`,
    entity: "appointment",
    entity_id: a.id,
  });
  if (person.phone) {
    const brand = await brandOf(env);
    const lang = person.language === "hi" ? "hi" : "en";
    const vars = { name: person.first, day: formatDate(a.data.start.slice(0, 10), { weekday: true, noYear: true }), time: formatTime(a.data.start), clinic: brand.name };
    const conv = await conversationFor(env.DB, person.phone, a.data.patient_name, { entity: "patient", id: person.id });
    await sendNow(env, conv, await say(env, product(env).id, "cancelled", lang, vars), { meta: { appointment_id: a.id, via: "website" }, template: { key: "cancelled", lang, vars } });
  }
  return visitItem(env, done, dentist, now);
}

/** Text from a form, without control characters. */
const clean = (v: unknown, max: number) =>
  (typeof v === "string" ? v : "")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ")
    .trim()
    .slice(0, max);

export const clinicMe = new Hono<AppEnv>();

clinicMe.post("/:token/appointments/:id/cancel", async (c) => {
  await liveSite(c.env);
  // A product whose page needs a second check cancels through its own route, after that check.
  if (serverOf(c.env).web.pageLocked) throw new HttpError(403, "Open your page first, then cancel the visit from there.");
  const { person } = await personFromToken(c.env, c.req.param("token"));
  await rateLimit(c.env, `me|${person.id}`, "me-cancel", 10);
  const b = await body<{ reason?: unknown }>(c.req.raw, 1000);
  const visit = await cancelOwn(c.env, person, c.req.param("id"), clean(b.reason, 300));
  const when = /^(Today|Tomorrow)/.test(visit.label) ? lowerFirst(visit.label) : `on ${visit.label}`;
  return c.json({ ok: true, reply: `Your visit ${when} is cancelled, and the clinic has been told. Book another time whenever you're ready.`, appointment: visit });
});

// ---------- A patient moves a visit on their own page (/api/public/me/) ----------
/** How far ahead a patient may move a visit themselves, like booking. */
const MOVE_DAYS = 30;
/** One of the person's own visits that they may still move (booked or confirmed, not started). */
async function ownMovable(env: Env, person: Person, appointmentId: string): Promise<Rec<Appt>> {
  const a = await getRec<Appt>(env.DB, appointmentId, "appointment");
  // Someone else's appointment looks the same as one that doesn't exist.
  if (!a || a.data.patient_id !== person.id) throw new HttpError(404, "That appointment isn't on your page.");
  if (a.data.start <= nowOf(env).at || !["booked", "confirmed"].includes(a.data.status)) throw new HttpError(409, "This visit can't be moved here any more. Call the clinic instead.");
  return a;
}
const minutesOf = (a: Rec<Appt>) => Math.max(10, Math.round((Date.parse(`${a.data.end}:00Z`) - Date.parse(`${a.data.start}:00Z`)) / 60_000) || 30);
/** Free times on one day for this visit: the same length, with the same dentist, never in the past or beyond 30 days. */
async function timesFor(env: Env, a: Rec<Appt>, day: string) {
  const today = todayOf(env);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < today || day > addDays(today, MOVE_DAYS)) throw bad(`Choose a day in the next ${MOVE_DAYS} days.`, "day");
  const [clinic, slots] = await Promise.all([clinicSettings(env), slotsFor(env, { day, duration: minutesOf(a), provider_id: a.data.provider_id, exclude: a.id, limit: 60 })]);
  return { closed: !(clinic.hours[weekdayKey(day)] ?? []).length, slots: slots.filter((s) => s.start !== a.data.start) };
}
function refuseLocked(env: Env) {
  // A product whose page needs a second check moves visits through its own routes, after that check.
  if (serverOf(env).web.pageLocked) throw new HttpError(403, "Open your page first, then change the visit from there.");
}
clinicMe.get("/:token/appointments/:id/times", async (c) => {
  await liveSite(c.env);
  refuseLocked(c.env);
  const { person } = await personFromToken(c.env, c.req.param("token"));
  await rateLimit(c.env, `me|${person.id}`, "me-times", 120);
  const a = await ownMovable(c.env, person, c.req.param("id"));
  const day = c.req.query("day") || todayOf(c.env);
  const { closed, slots } = await timesFor(c.env, a, day);
  return c.json({ day, closed, dayName: dayName(day), last_day: addDays(todayOf(c.env), MOVE_DAYS), slots: slots.map((s) => ({ start: s.start, label: formatTime(s.start) })) });
});
clinicMe.post("/:token/appointments/:id/move", async (c) => {
  await liveSite(c.env);
  refuseLocked(c.env);
  const { person } = await personFromToken(c.env, c.req.param("token"));
  await rateLimit(c.env, `me|${person.id}`, "me-move", 10);
  const a = await ownMovable(c.env, person, c.req.param("id"));
  const b = await body<{ start?: unknown }>(c.req.raw, 1000);
  const start = typeof b.start === "string" ? b.start : "";
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(start)) throw bad("Choose a new time.", "start");
  const free = (await timesFor(c.env, a, start.slice(0, 10))).slots.find((s) => s.start === start);
  if (!free) throw new HttpError(409, "That time was just taken. Choose another.", "start");
  const was = `${formatDate(a.data.start.slice(0, 10), { weekday: true, noYear: true })} at ${formatTime(a.data.start)}`;
  const moved = await moveAppointment(c.env, a.id, { start: free.start, end: free.end, provider_id: free.provider_id, chair_id: free.chair_id }, null);
  const res = await resources(c.env);
  const dentist = res.providers.find((p) => p.id === moved.data.provider_id)?.data.name ?? "";
  const vars = { name: person.first, day: formatDate(free.start.slice(0, 10), { weekday: true, noYear: true }), time: formatTime(free.start) };
  await queueItem(c.env.DB, {
    kind: "info",
    title: `${a.data.patient_name} moved their visit to ${vars.day} at ${vars.time}`,
    detail: `Was ${was}. ${dentist ? `With ${dentist}, ` : ""}${a.data.treatment_name.toLowerCase()}. Changed on their own page; the old time is free again.`,
    entity: "appointment",
    entity_id: a.id,
  });
  if (person.phone) {
    const [brand, business] = await Promise.all([brandOf(c.env), businessOf(c.env)]);
    const w = clinicWords(c.env);
    const all = { ...vars, [w.provider]: dentist, clinic: brand.name, address: business.address, phone: phoneText(business.phone) };
    const conv = await conversationFor(c.env.DB, person.phone, a.data.patient_name, { entity: "patient", id: person.id });
    await sendNow(c.env, conv, await say(c.env, product(c.env).id, "booked", "en", all), { meta: { appointment_id: a.id, via: "website", moved: true }, template: { key: "booked", lang: "en", vars: all } });
  }
  const visit = visitItem(c.env, moved, dentist, nowOf(c.env));
  return c.json({ ok: true, reply: `Done. Your visit is now ${/^(Today|Tomorrow)/.test(visit.label) ? lowerFirst(visit.label) : `on ${visit.label}`}${dentist ? ` with ${dentist}` : ""}, and the clinic has been told. The details are on their way on WhatsApp.`, appointment: visit });
});

// ---------- The core, as products with the "clinic" capability get it ----------

export const clinicCore: ServerCore = {
  capability: "clinic",
  ...clinicParts,
  publicRoutes: clinicPublic,
  web: { person: { entity: "patient" }, meRoutes: clinicMe },
};


