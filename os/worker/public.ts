// Pages anyone with the link can open, in the client's brand: invoices,
// proposals, guest passes, a CA client's upload page, prescriptions, the
// clinic's booking page and an event company's enquiry form. Links are
// signed (worker/guards.ts); forms are rate limited. Nothing here needs a
// sign-in, so each response carries only what its page shows.

import { Hono } from "hono";
import type { Rec } from "../shared/schema.ts";
import { proposalTotals } from "../shared/entities.ts";
import { normalisePhone } from "../shared/schema.ts";
import { moneyShort, phone as phoneText } from "../shared/format.ts";
import { addDays, dayName, formatDate, formatTime, weekdayKey } from "../shared/dates.ts";
import { getRec, listAll, mustGet, createRec, updateRec } from "./db.ts";
import { product, todayOf, type AppEnv } from "./context.ts";
import type { Env } from "./env.ts";
import { bad, body, HttpError } from "./http.ts";
import { clientIp, rateLimit, readLink, readToken } from "./guards.ts";
import { brandOf, businessOf, firstName } from "./settings.ts";
import { invoiceView, type Inv } from "./billing.ts";
import { acceptProposal, type Ev, type Guest, type Prop } from "./events.ts";
import { addDocuments, periodFor, readDocument, type Client, type Doc } from "./ca.ts";
import { book, clinicSettings, patientByPhone, resources, slotsFor, type Patient } from "./dental.ts";
import { conversationFor, queueItem, say, sendNow } from "./messaging.ts";
import { enquiryTask, runTask } from "./ai.ts";
import { bookable, contactOf, siteOf } from "./site.ts";
import type { BookedCard, LeadCard } from "../shared/site.ts";

export const pub = new Hono<AppEnv>();

const only = (env: Env, p: string) => {
  if (product(env).id !== p) throw new HttpError(404, "Not found.");
};

export async function face(env: Env) {
  const [brand, business] = await Promise.all([brandOf(env), businessOf(env)]);
  return {
    brand,
    business: { legal_name: business.legal_name, phone: business.phone, email: business.email, address: business.address, city: business.city, website: business.website, gstin: business.gstin },
    product: product(env).id,
  };
}

pub.get("/brand", async (c) => c.json(await face(c.env)));

pub.get("/invoice/:token", async (c) => {
  const id = await readLink(c.env, "invoice", c.req.param("token"));
  const inv = await getRec<Inv>(c.env.DB, id, "invoice");
  if (!inv || inv.data.status === "draft") throw new HttpError(404, "This link doesn't work. Ask for a new one.");
  return c.json({ ...(await invoiceView(c.env, inv)), product: product(c.env).id });
});

/** A proposal as the customer sees it: prices, never costs or margins. */
pub.get("/proposal/:token", async (c) => {
  only(c.env, "events");
  const id = await readLink(c.env, "proposal", c.req.param("token"));
  const p = await getRec<Prop>(c.env.DB, id, "proposal");
  if (!p || p.data.status === "draft") throw new HttpError(404, "This link doesn't work. Ask for a new one.");
  const t = proposalTotals(p.data as unknown as Record<string, unknown>);
  return c.json({
    ...(await face(c.env)),
    proposal: {
      number: p.data.number,
      title: p.data.title,
      customer_name: p.data.customer_name,
      event_type: p.data.event_type,
      date: p.data.date,
      guests: p.data.guests,
      items: p.data.items.map((i) => ({ section: i.section, desc: i.desc, qty: i.qty, unit: i.unit, price: i.price, amount: Math.round((Number(i.qty) || 0) * i.price) })),
      terms: p.data.terms,
      valid_until: p.data.valid_until,
      status: p.data.status,
      accepted_name: p.data.accepted_name,
      accepted_at: p.data.accepted_at,
      tax: p.data.tax,
    },
    totals: { subtotal: t.subtotal, discount: t.discount, taxable: t.taxable, tax: t.tax, total: t.total },
    expired: !!p.data.valid_until && p.data.valid_until < todayOf(c.env) && p.data.status !== "accepted",
  });
});

pub.post("/proposal/:token/accept", async (c) => {
  only(c.env, "events");
  const token = c.req.param("token");
  await rateLimit(c.env, `${clientIp(c.req.raw)}|${token}`, "accept", 10);
  const id = await readLink(c.env, "proposal", token);
  const { name, agree } = await body<{ name?: string; agree?: boolean }>(c.req.raw, 2000);
  const who = String(name ?? "").trim();
  if (who.length < 2) throw bad("Type your full name to accept.", "name");
  if (agree !== true) throw bad("Tick the box to agree to the terms.", "agree");
  const p = await acceptProposal(c.env, id, who, null);
  return c.json({ ok: true, status: p.data.status, accepted_name: p.data.accepted_name, accepted_at: p.data.accepted_at });
});

/** A guest's pass: their QR code for check-in, the functions and an RSVP. */
pub.get("/pass/:token", async (c) => {
  only(c.env, "events");
  const id = await readToken(c.env, "pass", c.req.param("token"));
  const g = await mustGet<Guest>(c.env.DB, id, "guest").catch(() => {
    throw new HttpError(404, "This link doesn't work. Ask for a new one.");
  });
  const e = await mustGet<Ev>(c.env.DB, g.data.event_id, "event");
  const fns = (e.data.functions ?? []).filter((f) => !g.data.functions?.length || g.data.functions.includes(f.id));
  return c.json({
    ...(await face(c.env)),
    guest: { name: g.data.name, pax: g.data.pax || 1, status: g.data.status, room: g.data.room, checked_in: !!g.data.checked_in && Object.keys(g.data.checked_in).length > 0 },
    event: { name: e.data.name, start: e.data.start, end: e.data.end, venue: e.data.venue, city: e.data.city, functions: fns.map((f) => ({ name: f.name, date: f.date, start: f.start, end: f.end, venue: f.venue })) },
    token: c.req.param("token"),
  });
});

pub.post("/pass/:token/rsvp", async (c) => {
  only(c.env, "events");
  const token = c.req.param("token");
  await rateLimit(c.env, `${clientIp(c.req.raw)}|${token}`, "rsvp", 20);
  const id = await readToken(c.env, "pass", token);
  const { answer, pax } = await body<{ answer?: string; pax?: number }>(c.req.raw, 500);
  if (!["yes", "no", "maybe"].includes(String(answer))) throw bad("Choose yes, no or maybe.");
  const n = Math.round(Number(pax));
  const g = await updateRec<Guest>(c.env.DB, "guest", id, { status: answer, ...(answer === "yes" && n >= 1 && n <= 50 ? { pax: n } : {}) }, { user: null });
  return c.json({ ok: true, status: g.data.status, pax: g.data.pax });
});

// ---------- CA OS: a client's upload page ----------

async function portalClient(env: Env, token: string): Promise<Rec<Client>> {
  const id = await readToken(env, "portal", token, async (cid) => (await getRec<Client>(env.DB, cid, "client"))?.data.portal_key || crypto.randomUUID());
  const client = await getRec<Client>(env.DB, id, "client");
  if (!client || client.data.status === "left") throw new HttpError(404, "This link doesn't work. Ask for a new one.");
  return client;
}

pub.get("/portal/:token", async (c) => {
  only(c.env, "ca");
  const client = await portalClient(c.env, c.req.param("token"));
  const docs = await listAll<Doc>(c.env.DB, "doc", { parent: client.id });
  const period = periodFor(todayOf(c.env));
  const months = [period, addDays(`${period}-01`, -1).slice(0, 7), addDays(`${addDays(`${period}-01`, -1).slice(0, 7)}-01`, -1).slice(0, 7)];
  const has = (m: string, kinds: string[]) => docs.some((d) => d.data.period === m && kinds.includes(d.data.kind));
  return c.json({
    ...(await face(c.env)),
    client: { name: client.data.name, contact: firstName(client.data.contact || client.data.name), gst: client.data.services?.includes("gst") ?? false },
    period,
    months: months.map((m) => ({
      period: m,
      count: docs.filter((d) => d.data.period === m).length,
      missing: client.data.services?.includes("gst")
        ? [!has(m, ["sales_invoice", "sales_register"]) && "Sales bills or the sales register", !has(m, ["purchase_bill", "purchase_register"]) && "Purchase bills", !has(m, ["bank_statement"]) && "Bank statement"].filter((x): x is string => !!x)
        : [],
    })),
    recent: docs
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 20)
      .map((d) => ({ filename: d.data.filename, period: d.data.period, at: d.created_at, status: d.status === "accepted" ? "Checked" : d.status === "rejected" ? "Not needed" : "Received" })),
  });
});

pub.post("/portal/:token/upload", async (c) => {
  only(c.env, "ca");
  const token = c.req.param("token");
  await rateLimit(c.env, token, "portal-upload", 60);
  const client = await portalClient(c.env, token);
  const form = await c.req.formData();
  const files = form.getAll("files").filter((f): f is File => typeof f !== "string");
  const period = String(form.get("period") ?? periodFor(todayOf(c.env)));
  const docs = await addDocuments(c.env, { client, period, files, source: "upload", by: null, note: String(form.get("note") ?? "").slice(0, 200) });
  c.executionCtx.waitUntil(
    (async () => {
      for (const d of docs) await readDocument(c.env, d.id, null).catch((e: unknown) => console.error("read failed", e instanceof Error ? e.message : e));
    })(),
  );
  return c.json({ ok: true, added: docs.length });
});

// ---------- Dental OS: prescriptions and the booking page ----------

pub.get("/rx/:token", async (c) => {
  only(c.env, "dental");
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

/** What patients can book online: the clinic's chosen treatments and its dentists. */
pub.get("/booking", async (c) => {
  only(c.env, "dental");
  const [res, clinic] = await Promise.all([resources(c.env), clinicSettings(c.env)]);
  const treatments = res.treatments.filter((t) => (clinic.online?.length ? clinic.online.includes(t.id) : ["consultation", "preventive", "paediatric"].includes(t.data.category) && t.data.price > 0));
  return c.json({
    ...(await face(c.env)),
    treatments: treatments.map((t) => ({ id: t.id, name: t.data.name, duration: t.data.duration, price: t.data.price })),
    dentists: res.providers.filter((p) => p.data.kind !== "visiting").map((p) => ({ id: p.id, name: p.data.name, specialty: p.data.specialty })),
    today: todayOf(c.env),
  });
});

pub.get("/booking/slots", async (c) => {
  only(c.env, "dental");
  const res = await resources(c.env);
  const t = res.treatments.find((x) => x.id === c.req.query("treatment_id"));
  if (!t) throw bad("Choose a treatment.");
  const day = c.req.query("day") || todayOf(c.env);
  if (day > addDays(todayOf(c.env), 30)) throw bad("Bookings open 30 days ahead.");
  const providerId = c.req.query("dentist_id") || null;
  const [slots, clinic] = await Promise.all([slotsFor(c.env, { day, duration: t.data.duration, provider_id: providerId, limit: 60 }), clinicSettings(c.env)]);
  // Closed by the clinic's own hours, so the page can say so rather than "nothing free".
  const closed = !(clinic.hours[weekdayKey(day)] ?? []).length;
  return c.json({ day, closed, dayName: dayName(day), slots: slots.filter((s) => res.providers.find((p) => p.id === s.provider_id)?.data.kind !== "visiting").map((s) => ({ start: s.start, provider_id: s.provider_id, label: formatTime(s.start) })) });
});

pub.post("/booking", async (c) => {
  only(c.env, "dental");
  await rateLimit(c.env, clientIp(c.req.raw), "booking", 5);
  const b = await body<{ name?: string; phone?: string; treatment_id?: string; start?: string; provider_id?: string; note?: string; website?: string }>(c.req.raw, 4000);
  if (b.website) return c.json({ ok: true });
  const name = String(b.name ?? "").trim();
  if (name.length < 2) throw bad("Enter your name.", "name");
  const phone = normalisePhone(String(b.phone ?? ""));
  if (!phone) throw bad("Enter your mobile number.", "phone");
  const [res, clinic] = await Promise.all([resources(c.env), clinicSettings(c.env)]);
  const t = res.treatments.find((x) => x.id === b.treatment_id);
  if (!t) throw bad("Choose a treatment.", "treatment_id");
  // Only what the clinic lets patients book themselves; anything else starts with a consultation.
  if (!bookable(res.treatments, clinic).some((x) => x.id === t.id)) throw bad("That treatment can't be booked online. Book a consultation, and the dentist will plan the rest.", "treatment_id");
  const start = String(b.start ?? "");
  const free = (await slotsFor(c.env, { day: start.slice(0, 10), duration: t.data.duration, provider_id: b.provider_id || null, limit: 200 })).find((s) => s.start === start && (!b.provider_id || s.provider_id === b.provider_id));
  if (!free) throw new HttpError(409, "That time was just taken. Choose another.", "start");
  const existing = await patientByPhone(c.env, phone);
  const patient = existing ?? (await createRec<Patient>(c.env.DB, "patient", { name, phone, whatsapp: true, status: "active", notes: "Booked online." }, { user: null }));
  const appt = await book(c.env, { patient_id: patient.id, provider_id: free.provider_id, chair_id: free.chair_id, treatment_id: t.id, start: free.start, end: free.end, source: "online", notes: String(b.note ?? "").slice(0, 500) }, null);
  const [brand, business] = await Promise.all([brandOf(c.env), businessOf(c.env)]);
  const dentist = res.providers.find((p) => p.id === free.provider_id)?.data.name ?? "";
  const vars = { name: firstName(name), dentist, day: formatDate(free.start.slice(0, 10), { weekday: true, noYear: true }), time: formatTime(free.start), clinic: brand.name, address: business.address, phone: phoneText(business.phone) };
  const conv = await conversationFor(c.env.DB, phone, patient.data.name, { entity: "patient", id: patient.id });
  await sendNow(c.env, conv, await say(c.env, "dental", "booked", "en", vars), { meta: { appointment_id: appt.id, online: true }, template: { key: "booked", lang: "en", vars } });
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

// ---------- Event OS: the enquiry form ----------

pub.post("/enquiry", async (c) => {
  only(c.env, "events");
  await rateLimit(c.env, clientIp(c.req.raw), "enquiry", 5);
  const b = await body<Record<string, unknown>>(c.req.raw, 12_000);
  const sent: LeadCard = { type: "lead", lead: "enquiry", state: "sent", title: "Thank you", text: "A planner will call you today to talk it through.", actions: [] };
  if (b.website) return c.json({ ok: true, card: sent });
  const name = String(b.name ?? "").trim();
  if (name.length < 2) throw bad("Enter your name.", "name");
  const phone = normalisePhone(String(b.phone ?? ""));
  if (!phone) throw bad("Enter your mobile number, so a planner can call you.", "phone");
  const message = String(b.message ?? "").slice(0, 4000);
  const today = todayOf(c.env);
  const { out: f } = await runTask(c.env, enquiryTask, { text: message, today });
  const guests = (Number.isInteger(Number(b.guests)) && Number(b.guests) > 0 && Number(b.guests) <= 100_000 ? Number(b.guests) : null) || f.guests || null;
  // What the website's planner worked out, if it came from there.
  const budget = Number.isInteger(b.budget) && (b.budget as number) > 0 && (b.budget as number) <= 1e13 ? (b.budget as number) : f.budget;
  const functions = Array.isArray(b.functions) ? b.functions.filter((x): x is string => typeof x === "string").map((x) => x.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 60)).filter(Boolean).slice(0, 10) : [];
  const details = b.details && typeof b.details === "object" && !Array.isArray(b.details) ? Object.entries(b.details as Record<string, unknown>).filter(([k, v]) => /^[a-z_]{1,30}$/.test(k) && ["string", "number", "boolean"].includes(typeof v)).slice(0, 12).map(([k, v]) => `${k.replace(/_/g, " ")}: ${String(v).slice(0, 120)}`) : [];
  const notes = [functions.length ? `Functions from the website's planner: ${functions.join(", ")}.` : "", details.length ? `${details.join("; ")}.` : ""].filter(Boolean).join(" ");
  const date = typeof b.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : f.date && f.date >= today ? f.date : "";
  const type = typeof b.event_type === "string" && b.event_type ? b.event_type : (f.event_type ?? "");
  const enq = await createRec(
    c.env.DB,
    "enquiry",
    { name, phone, email: String(b.email ?? "").trim().slice(0, 120), event_type: type, date, city: String(b.city ?? "").slice(0, 80) || f.city || "", venue: String(b.venue ?? "").slice(0, 120), guests, budget, source: "website", message, notes, follow_up: today, status: "new" },
    { user: null },
  );
  await queueItem(c.env.DB, { kind: "follow_up", title: `New enquiry from ${name} on the website`, detail: `${[type, date && formatDate(date), guests && `${guests} guests`, budget && `budget ${moneyShort(budget)}`].filter(Boolean).join(", ")}.${notes ? ` ${notes}` : ""} Call them today.`, entity: "enquiry", entity_id: enq.id });
  return c.json({ ok: true, card: sent });
});
