// The website's customer area: a patient's, customer's or client's own
// page, opened from a link sent to their WhatsApp. Each link is signed for
// one person and the phone number it was sent to, and stops working after
// 30 days. A page shows that person's records and nobody else's.

import type { Rec } from "../shared/schema.ts";
import { optionLabel } from "../shared/schema.ts";
import { APPOINTMENT_STATUSES, COMPLIANCE_STATUSES, ENTITIES, EVENT_STATUSES } from "../shared/entities.ts";
import { addDays, daysBetween, formatDate, formatMonth, formatTime, relativeDay } from "../shared/dates.ts";
import { money } from "../shared/format.ts";
import { CATEGORY_LABEL } from "../shared/ask.ts";
import type { InvoiceItem, MeCa, MeDental, MeEvents, MePage, Money, NeededCard, TreatmentPlan, VisitItem } from "../shared/site.ts";
import { getRec, listAll } from "./db.ts";
import { nowOf, product, todayOf } from "./context.ts";
import type { Env } from "./env.ts";
import { HttpError } from "./http.ts";
import { expiringToken, readExpiring } from "./guards.ts";
import { brandOf, businessOf, firstName, originOf } from "./settings.ts";
import { resources, setApptStatus, type Appt, type Patient, type Treatment } from "./dental.ts";
import type { Ev, Guest, Prop } from "./events.ts";
import { ensurePortal, periodFor, portalLink, type Client, type Comp, type Doc } from "./ca.ts";
import { dueOf, type Inv } from "./billing.ts";
import { conversationFor, queueItem, say, sendNow } from "./messaging.ts";
import { contactOf, dueDate, eventTypeLabel, siteOf } from "./site.ts";

export const ME_DAYS = 30;

export interface Person {
  entity: "patient" | "customer" | "client";
  id: string;
  name: string;
  first: string;
  phone: string;
  language: string;
  /** CA OS: the portal key, so rotating it cancels old links too. */
  key: string;
}

const entityOf = (env: Env): Person["entity"] => (product(env).id === "dental" ? "patient" : product(env).id === "ca" ? "client" : "customer");

function personOf(env: Env, r: Rec<Record<string, unknown>>): Person {
  const d = r.data as Record<string, string>;
  const entity = entityOf(env);
  const name = entity === "client" ? d.contact || d.name || "" : d.name || "";
  return { entity, id: r.id, name: entity === "client" ? (d.name ?? "") : name, first: firstName(name), phone: d.phone ?? "", language: d.language || "en", key: entity === "client" ? (d.portal_key ?? "") : "" };
}

/**
 * Everyone with this phone number (oldest record first, at most three):
 * families share a number at a clinic, and one owner often has several
 * businesses with a CA. Each gets their own page.
 */
export async function peopleByPhone(env: Env, phone: string): Promise<Person[]> {
  const entity = entityOf(env);
  const rows = await env.DB.prepare(`SELECT id FROM records WHERE entity = ? AND deleted_at IS NULL AND json_extract(data, '$.phone') = ?${entity === "client" ? " AND (status IS NULL OR status != 'left')" : ""} ORDER BY created_at, id LIMIT 3`)
    .bind(entity, phone)
    .all<{ id: string }>();
  const out: Person[] = [];
  for (const { id } of rows.results) {
    let r = await getRec(env.DB, id, entity);
    if (!r) continue;
    if (entity === "client") r = (await ensurePortal(env, r as unknown as Rec<Client>, null)) as unknown as Rec<Record<string, unknown>>;
    out.push(personOf(env, r));
  }
  return out;
}

const extraOf = (p: Pick<Person, "phone" | "key">) => `${p.phone}|${p.key}`;

/** A link to someone's own page, on the website's own address when it has one. */
export async function meLink(env: Env, person: Person): Promise<{ link: string; expires: string }> {
  const site = await siteOf(env);
  const origin = site.host ? `https://${site.host}` : await originOf(env);
  const { token, expires } = await expiringToken(env, "me", person.id, ME_DAYS, extraOf(person));
  return { link: `${origin}/p/me/${token}`, expires };
}

/** Whose page a token opens (404 for a wrong link, 410 once it has expired). */
export async function personFromToken(env: Env, token: string): Promise<{ person: Person; expires: string }> {
  const entity = entityOf(env);
  let found: Person | null = null;
  const { id, expires } = await readExpiring(env, "me", token, async (rid) => {
    const r = await getRec(env.DB, rid, entity);
    if (!r || (entity === "client" && (r.data as { status?: string }).status === "left")) return crypto.randomUUID();
    found = personOf(env, r);
    return extraOf(found);
  });
  const person = found as Person | null;
  if (!person || person.id !== id) throw new HttpError(404, "This link doesn't work. Ask for a new one.");
  return { person, expires };
}

const statusLabel = (entity: string, v: string | null | undefined) => optionLabel(ENTITIES[entity]?.statuses, v ?? "");

/** A bill, prescription or proposal opened from someone's page stops working when the page's link does. */
async function docLink(env: Env, purpose: "invoice" | "rx" | "proposal", id: string, expires: string): Promise<string | null> {
  if (!env.LINK_SECRET || env.LINK_SECRET.length < 16) return null;
  const { token } = await expiringToken(env, purpose, id, Math.max(0, daysBetween(todayOf(env), expires)));
  return `${await originOf(env)}/p/${purpose}/${token}`;
}
const m = (amount: number): Money => ({ amount, label: money(amount) });
const when = (start: string, today: string) => `${relativeDay(start.slice(0, 10), today)} at ${formatTime(start)}`;

function invoiceItem(inv: Rec<Inv>, link: string | null): InvoiceItem {
  const total = inv.amount ?? 0;
  const draft = inv.data.status === "draft";
  const first = inv.data.items?.[0]?.desc ?? "";
  const more = (inv.data.items?.length ?? 0) - 1;
  return {
    number: inv.data.number ?? "",
    date: inv.data.date,
    date_label: formatDate(inv.data.date),
    label: `${first}${more > 0 ? ` and ${more} more` : ""}`,
    total: m(total),
    paid: m(inv.data.paid ?? 0),
    due: m(draft ? total : dueOf(inv)),
    due_date: inv.data.due_date || inv.data.date,
    due_date_label: formatDate(inv.data.due_date || inv.data.date),
    status: draft ? "upcoming" : inv.data.status,
    status_label: draft ? "Coming up" : statusLabel("invoice", inv.data.status),
    link,
  };
}

async function invoicesOf(env: Env, list: Rec<Inv>[], drafts: boolean, expires: string): Promise<InvoiceItem[]> {
  const out: InvoiceItem[] = [];
  for (const inv of list) {
    if (inv.data.status === "cancelled" || (inv.data.status === "draft" && !drafts)) continue;
    out.push(invoiceItem(inv, inv.data.status === "draft" ? null : await docLink(env, "invoice", inv.id, expires)));
  }
  return out;
}

// ---------- Dental OS ----------

const UPCOMING = ["booked", "confirmed", "arrived", "in_chair"];

export function visitItem(a: Rec<Appt>, dentist: string, now: { at: string; date: string }): VisitItem {
  return {
    id: a.id,
    start: a.data.start,
    end: a.data.end,
    label: when(a.data.start, now.date),
    dentist,
    treatment: a.data.treatment_name,
    status: a.data.status,
    status_label: optionLabel(APPOINTMENT_STATUSES, a.data.status),
    can_cancel: a.data.start > now.at && ["booked", "confirmed"].includes(a.data.status),
  };
}

interface Plan {
  title: string;
  date: string;
  status: string;
  items: { tooth: string; desc: string; price: number; visit: number; status: string }[];
  discount: number | null;
  notes: string;
}

function planOf(p: Rec<Plan>): TreatmentPlan {
  const done = p.data.items.filter((i) => i.status === "done").length;
  return {
    id: p.id,
    title: p.data.title,
    date: p.data.date,
    date_label: formatDate(p.data.date),
    status: p.data.status,
    status_label: statusLabel("plan", p.data.status),
    items: p.data.items.map((i) => ({ tooth: i.tooth, desc: i.desc, price: i.price, price_label: money(i.price), visit: i.visit ?? 1, done: i.status === "done" })),
    estimate: m(p.amount ?? 0),
    discount: p.data.discount ? m(p.data.discount) : null,
    done,
    total: p.data.items.length,
    progress: p.data.items.length ? Math.round((done / p.data.items.length) * 100) / 100 : 0,
    notes: p.data.notes ?? "",
  };
}

async function dentalPage(env: Env, person: Person, expires: string): Promise<MeDental> {
  const now = nowOf(env);
  const [res, appts, plans, invoices, rxs, site] = await Promise.all([
    resources(env),
    listAll<Appt>(env.DB, "appointment", { parent: person.id, sort: "-start" }),
    listAll<Plan>(env.DB, "plan", { parent: person.id, sort: "-day" }),
    listAll<Inv>(env.DB, "invoice", { parent: person.id, sort: "-day" }),
    listAll<{ provider_id: string; date: string; items: unknown[] }>(env.DB, "prescription", { parent: person.id, sort: "-day" }),
    siteOf(env),
  ]);
  const dentist = (id: string) => res.providers.find((p) => p.id === id)?.data.name ?? "";
  const upcoming = appts.filter((a) => a.data.end > now.at && UPCOMING.includes(a.data.status)).sort((a, b) => a.data.start.localeCompare(b.data.start));
  const recent = appts.filter((a) => a.data.status === "done").slice(0, 5);
  const items = await invoicesOf(env, invoices, false, expires);
  // Aftercare for what was done in the last 30 days.
  const since = addDays(now.date, -30);
  const categories = new Set(recent.filter((a) => a.data.start.slice(0, 10) >= since).map((a) => res.treatments.find((t) => t.id === a.data.treatment_id)?.data.category).filter((c): c is string => !!c));
  const prescriptions = [];
  for (const rx of rxs.slice(0, 10)) prescriptions.push({ date: rx.data.date, date_label: formatDate(rx.data.date), dentist: dentist(rx.data.provider_id), medicines: rx.data.items?.length ?? 0, link: await docLink(env, "rx", rx.id, expires) });
  return {
    product: "dental",
    first_name: person.first,
    upcoming: upcoming.map((a) => visitItem(a, dentist(a.data.provider_id), now)),
    recent: recent.map((a) => visitItem(a, dentist(a.data.provider_id), now)),
    plans: plans.filter((p) => p.data.status !== "declined").map(planOf),
    invoices: items,
    balance: m(items.reduce((s, i) => s + i.due.amount, 0)),
    prescriptions,
    aftercare: site.aftercare.filter((a) => categories.has(a.category)).map((a) => ({ category: a.category, category_label: CATEGORY_LABEL[a.category] ?? a.category, text: a.text })),
  };
}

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
    await sendNow(env, conv, await say(env, "dental", "cancelled", lang, vars), { meta: { appointment_id: a.id, via: "website" }, template: { key: "cancelled", lang, vars } });
  }
  return visitItem(done, dentist, now);
}

// ---------- Event OS ----------

async function eventsPage(env: Env, person: Person, expires: string): Promise<MeEvents> {
  const evs = (await listAll<Ev>(env.DB, "event", { parent: person.id, sort: "day" })).filter((e) => e.data.status !== "cancelled");
  const out: MeEvents["events"] = [];
  for (const e of evs) {
    const [guests, invoices, proposals] = await Promise.all([listAll<Guest>(env.DB, "guest", { parent: e.id }), listAll<Inv>(env.DB, "invoice", { ref: e.id, sort: "day" }), listAll<Prop>(env.DB, "proposal", { ref: e.id })]);
    const people = (gs: Rec<Guest>[]) => gs.reduce((s, g) => s + (g.data.pax || 1), 0);
    const payments = await invoicesOf(env, invoices, true, expires);
    const prop = proposals.find((p) => p.data.status === "accepted") ?? proposals.find((p) => p.data.status === "sent");
    const end = e.data.end || e.data.start;
    out.push({
      id: e.id,
      name: e.data.name,
      type: e.data.type,
      type_label: eventTypeLabel(e.data.type),
      start: e.data.start,
      end,
      dates_label: end && end !== e.data.start ? `${formatDate(e.data.start, { weekday: true, noYear: e.data.start.slice(0, 4) === end.slice(0, 4) })} to ${formatDate(end, { weekday: true })}` : formatDate(e.data.start, { weekday: true }),
      city: e.data.city,
      venue: e.data.venue,
      status: e.data.status,
      status_label: optionLabel(EVENT_STATUSES, e.data.status),
      functions: (e.data.functions ?? [])
        .slice()
        .sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`))
        .map((f) => ({ name: f.name, date: f.date, date_label: f.date ? formatDate(f.date, { weekday: true, noYear: true }) : "", start: f.start, end: f.end, time_label: f.start ? `${formatTime(f.start)}${f.end ? ` to ${formatTime(f.end)}` : ""}` : "", venue: f.venue })),
      rsvp: {
        invited: people(guests),
        yes: people(guests.filter((g) => g.data.status === "yes")),
        maybe: people(guests.filter((g) => g.data.status === "maybe")),
        no: people(guests.filter((g) => g.data.status === "no")),
        waiting: people(guests.filter((g) => g.data.status === "invited")),
      },
      proposal: prop ? { number: prop.data.number, status: prop.data.status, status_label: statusLabel("proposal", prop.data.status), link: await docLink(env, "proposal", prop.id, expires) } : null,
      payments,
      paid: m(payments.reduce((s, p) => s + p.paid.amount, 0)),
      due: m(payments.filter((p) => p.status !== "upcoming").reduce((s, p) => s + p.due.amount, 0)),
      upcoming: m(payments.filter((p) => p.status === "upcoming").reduce((s, p) => s + p.due.amount, 0)),
    });
  }
  return { product: "events", first_name: person.first, events: out };
}

// ---------- CA OS ----------

const CLIENT_STATUS: Record<string, string> = { pending: "Not started", waiting: "Waiting on you", in_progress: "In progress", review: "Being checked", approved: "Ready to file", filed: "Filed", na: "Not needed" };

export async function neededOf(env: Env, client: Rec<Client>): Promise<NeededCard["months"]> {
  const docs = await listAll<Doc>(env.DB, "doc", { parent: client.id });
  const period = periodFor(todayOf(env));
  const prev = (ym: string) => addDays(`${ym}-01`, -1).slice(0, 7);
  const months = [period, prev(period), prev(prev(period))];
  const has = (mo: string, kinds: string[]) => docs.some((d) => d.data.period === mo && d.status !== "rejected" && kinds.includes(d.data.kind));
  const gst = client.data.services?.includes("gst") ?? false;
  return months.map((mo) => ({
    period: mo,
    label: formatMonth(mo),
    received: docs.filter((d) => d.data.period === mo).length,
    missing: gst ? [!has(mo, ["sales_invoice", "sales_register"]) && "Sales bills or the sales register", !has(mo, ["purchase_bill", "purchase_register"]) && "Purchase bills", !has(mo, ["bank_statement"]) && "Bank statement"].filter((x): x is string => !!x) : [],
  }));
}

async function caPage(env: Env, person: Person, expires: string): Promise<MeCa> {
  const today = todayOf(env);
  const client = await getRec<Client>(env.DB, person.id, "client");
  if (!client) throw new HttpError(404, "This link doesn't work. Ask for a new one.");
  const [needed, comp, invoices] = await Promise.all([
    neededOf(env, client),
    listAll<Comp>(env.DB, "compliance", { parent: client.id, from: today, to: addDays(today, 60), sort: "day" }),
    listAll<Inv>(env.DB, "invoice", { parent: client.id, sort: "-day" }),
  ]);
  const items = await invoicesOf(env, invoices, false, expires);
  return {
    product: "ca",
    first_name: firstName(client.data.contact || client.data.name),
    client: client.data.name,
    portal: await portalLink(env, client),
    needed,
    due: comp.filter((c) => c.data.status !== "na").map((c) => dueDate({ form: c.data.form, period: c.data.period, due: c.data.due, service: c.data.service }, today, "", CLIENT_STATUS[c.data.status] ?? optionLabel(COMPLIANCE_STATUSES, c.data.status))),
    invoices: items,
    balance: m(items.reduce((s, i) => s + i.due.amount, 0)),
  };
}

// ---------- The page ----------

export const ME_SUGGESTIONS: Record<string, string[]> = {
  dental: ["When is my next visit?", "What do I still owe?", "Aftercare for my treatment", "Where's my prescription?"],
  ca: ["What do you still need from me?", "What's due this month?", "Do I owe any fees?"],
  events: ["When is my next payment?", "How many guests have said yes?", "What's the schedule?"],
};

export async function mePage(env: Env, person: Person, expires: string): Promise<MePage> {
  const p = product(env).id;
  const [brand, business, site] = await Promise.all([brandOf(env), businessOf(env), siteOf(env)]);
  const body = p === "dental" ? await dentalPage(env, person, expires) : p === "ca" ? await caPage(env, person, expires) : await eventsPage(env, person, expires);
  return { ...body, brand, contact: contactOf(business, site), expires, suggestions: ME_SUGGESTIONS[p] ?? [] };
}

export type { Patient, Treatment };
