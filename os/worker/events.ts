// Event OS, for event management companies: enquiries to proposals (with
// online acceptance), events with functions and run sheets, vendors and
// what's owed to them, guests with WhatsApp RSVPs and QR passes, check-in,
// and money per event.

import { Hono } from "hono";
import type { Rec } from "../shared/schema.ts";
import { proposalTotals } from "../shared/entities.ts";
import { addDays, addMonths, formatDate } from "../shared/dates.ts";
import { money } from "../shared/format.ts";
import { balance } from "../shared/invoice.ts";
import { createRec, deleteRec, getRec, getSetting, listAll, listRecs, mustGet, updateRec } from "./db.ts";
import { can, need, nowOf, todayOf, type AppEnv } from "./context.ts";
import type { Env } from "./env.ts";
import { bad, body, HttpError, nowIso } from "./http.ts";
import { linkToken, readToken } from "./guards.ts";
import { brandOf, firstName, originOf } from "./settings.ts";
import { conversationFor, linkConversation, queueItem, respond, say, sendNow, type Conv, type Reply } from "./messaging.ts";
import { dueOf, invoiceLink, totalsOf, type Inv } from "./billing.ts";
import type { Hooks } from "./hooks.ts";
import { phone as phoneText } from "../shared/format.ts";
import { enquiryTask, rsvpTask, runTask } from "./ai.ts";
import { runAction } from "./assistant.ts";
import { sendBatch, type Outgoing } from "./queue.ts";
import type { ActionFn, IncomingMessage, JobDef } from "./products.ts";

export interface Enq {
  name: string;
  phone: string;
  email: string;
  event_type: string;
  date: string;
  city: string;
  venue: string;
  guests: number | null;
  budget: number | null;
  source: string;
  message: string;
  follow_up: string;
  owner: string;
  lost_reason: string;
  notes: string;
  status: string;
}

export interface Fn {
  id: string;
  name: string;
  date: string;
  start: string;
  end: string;
  venue: string;
}

export interface Ev {
  name: string;
  customer_id: string;
  customer_name: string;
  type: string;
  start: string;
  end: string;
  city: string;
  venue: string;
  guests: number | null;
  budget: number | null;
  functions: Fn[];
  owner: string;
  enquiry_id: string;
  notes: string;
  status: string;
}

export interface Prop {
  number: string;
  enquiry_id: string;
  event_id: string;
  customer_name: string;
  title: string;
  event_type: string;
  date: string;
  guests: number | null;
  items: { id: string; section: string; desc: string; qty: number; unit: string; cost: number | null; price: number }[];
  discount: number | null;
  tax: number | null;
  terms: string;
  valid_until: string;
  accepted_name: string;
  accepted_at: string;
  status: string;
}

export interface Guest {
  event_id: string;
  name: string;
  phone: string;
  side: string;
  pax: number;
  functions: string[] | null;
  room: string;
  arrival: string;
  departure: string;
  pickup: boolean;
  dietary: string;
  notes: string;
  checked_in: Record<string, string> | null;
  invited_at: string;
  nudged_at: string;
  status: string;
}

export interface Booking {
  event_id: string;
  vendor_id: string;
  vendor_name: string;
  service: string;
  function_id: string;
  amount: number;
  paid: number | null;
  due_on: string;
  notes: string;
  status: string;
}

export interface Milestone {
  label: string;
  pct: number;
  /** Days before the event it's due; null means on acceptance. */
  before: number | null;
}

export interface EventsSettings {
  milestones: Milestone[];
  sac: string;
}

export const DEFAULT_EVENTS: EventsSettings = {
  milestones: [
    { label: "Advance on booking", pct: 30, before: null },
    { label: "Second payment", pct: 50, before: 30 },
    { label: "Balance", pct: 20, before: 3 },
  ],
  sac: "998596",
};

export async function passLink(env: Env, guestId: string): Promise<string | null> {
  if (!env.LINK_SECRET || env.LINK_SECRET.length < 16) return null;
  return `${await originOf(env)}/p/pass/${await linkToken(env, "pass", guestId)}`;
}

export async function proposalLink(env: Env, id: string): Promise<string | null> {
  if (!env.LINK_SECRET || env.LINK_SECRET.length < 16) return null;
  return `${await originOf(env)}/p/proposal/${await linkToken(env, "proposal", id)}`;
}

/** A guest of an event that hasn't finished, by phone (for WhatsApp RSVPs). */
export async function guestByPhone(env: Env, phone: string): Promise<{ guest: Rec<Guest>; event: Rec<Ev> } | null> {
  const rows = await env.DB.prepare("SELECT id, parent_id FROM records WHERE entity = 'guest' AND deleted_at IS NULL AND json_extract(data, '$.phone') = ? ORDER BY updated_at DESC LIMIT 10").bind(phone).all<{ id: string; parent_id: string }>();
  const yesterday = addDays(todayOf(env), -1);
  for (const r of rows.results) {
    const event = await getRec<Ev>(env.DB, r.parent_id, "event");
    if (event && (event.data.end || event.data.start) >= yesterday && event.data.status !== "cancelled") {
      const guest = await getRec<Guest>(env.DB, r.id, "guest");
      if (guest) return { guest, event };
    }
  }
  return null;
}

export async function openEnquiryByPhone(env: Env, phone: string): Promise<Rec<Enq> | null> {
  const row = await env.DB.prepare("SELECT id FROM records WHERE entity = 'enquiry' AND deleted_at IS NULL AND status IN ('new', 'contacted', 'proposal') AND json_extract(data, '$.phone') = ? ORDER BY updated_at DESC LIMIT 1").bind(phone).first<{ id: string }>();
  return row ? getRec<Enq>(env.DB, row.id, "enquiry") : null;
}

export async function customerByPhone(env: Env, phone: string): Promise<Rec<{ name: string; phone: string }> | null> {
  const row = await env.DB.prepare("SELECT id FROM records WHERE entity = 'customer' AND deleted_at IS NULL AND json_extract(data, '$.phone') = ? ORDER BY updated_at DESC LIMIT 1").bind(phone).first<{ id: string }>();
  return row ? getRec(env.DB, row.id, "customer") : null;
}

const TYPE_LABEL: Record<string, string> = { wedding: "wedding", engagement: "engagement", reception: "reception", corporate: "corporate event", conference: "conference", birthday: "birthday", social: "celebration", concert: "concert", other: "event" };
export const eventWord = (type: string | null | undefined) => TYPE_LABEL[type ?? ""] ?? "event";

/** Won: a customer (found by phone, or new) and an event in planning. */
export async function convertEnquiry(env: Env, enquiryId: string, by: string | null): Promise<{ event: Rec<Ev>; customerId: string }> {
  const enq = await mustGet<Enq>(env.DB, enquiryId, "enquiry");
  const existing = await env.DB.prepare("SELECT id FROM records WHERE entity = 'event' AND deleted_at IS NULL AND json_extract(data, '$.enquiry_id') = ?").bind(enq.id).first<{ id: string }>();
  if (existing) {
    const event = await mustGet<Ev>(env.DB, existing.id, "event");
    return { event, customerId: event.data.customer_id };
  }
  const found = enq.data.phone ? await customerByPhone(env, enq.data.phone) : null;
  const customer = found ?? (await createRec(env.DB, "customer", { name: enq.data.name, phone: enq.data.phone, email: enq.data.email }, { user: by }));
  const start = enq.data.date || addDays(todayOf(env), 60);
  const event = await createRec<Ev>(
    env.DB,
    "event",
    {
      name: `${firstName(enq.data.name)}'s ${eventWord(enq.data.event_type)}`,
      customer_id: customer.id,
      customer_name: customer.title,
      type: enq.data.event_type || "other",
      start,
      end: start,
      city: enq.data.city,
      venue: enq.data.venue,
      guests: enq.data.guests,
      budget: enq.data.budget,
      functions: [],
      owner: enq.data.owner,
      enquiry_id: enq.id,
      status: "confirmed",
    },
    { user: by },
  );
  await updateRec(env.DB, "enquiry", enq.id, { status: "won" }, { user: by });
  const props = await listAll<Prop>(env.DB, "proposal", { parent: enq.id });
  for (const p of props) if (!p.data.event_id) await updateRec(env.DB, "proposal", p.id, { event_id: event.id }, { user: by, quiet: true });
  return { event, customerId: customer.id };
}

/** Draft invoices for the payment milestones of an accepted proposal. */
export async function milestoneInvoices(env: Env, proposal: Rec<Prop>, event: Rec<Ev>, by: string | null): Promise<number> {
  const already = await listRecs(env.DB, "invoice", { ref: event.id, limit: 1 });
  if (already.total) return 0;
  const settings = await getSetting<EventsSettings>(env.DB, "events", DEFAULT_EVENTS);
  const t = proposalTotals(proposal.data as unknown as Record<string, unknown>);
  const customer = event.data.customer_id ? await getRec<{ name: string; phone: string; gstin: string; address: string }>(env.DB, event.data.customer_id, "customer") : null;
  const today = todayOf(env);
  let n = 0;
  let left = t.taxable;
  for (const [i, m] of settings.milestones.entries()) {
    const last = i === settings.milestones.length - 1;
    const amount = last ? left : Math.round((t.taxable * m.pct) / 100);
    left -= amount;
    if (amount <= 0) continue;
    const due = m.before === null ? today : addDays(event.data.start, -m.before);
    await createRec(
      env.DB,
      "invoice",
      {
        party_entity: "customer",
        party_id: customer?.id ?? "",
        party_name: customer?.data.name ?? proposal.data.customer_name,
        party_phone: customer?.data.phone ?? "",
        party_gstin: customer?.data.gstin ?? "",
        party_address: customer?.data.address ?? "",
        link_id: event.id,
        date: due < today ? today : due,
        due_date: due < today ? today : due,
        items: [{ desc: `${m.label} (${m.pct}%) for ${event.data.name}`, hsn: settings.sac, qty: 1, rate: amount, tax: proposal.data.tax ?? 18 }],
        notes: `Per proposal ${proposal.data.number}.`,
        status: "draft",
      },
      { user: by, today },
    );
    n++;
  }
  return n;
}

/** Accepting a proposal: by the customer on its public page, or by staff for them. */
export async function acceptProposal(env: Env, id: string, name: string, by: string | null): Promise<Rec<Prop>> {
  const p = await mustGet<Prop>(env.DB, id, "proposal");
  if (p.data.status === "accepted") return p;
  if (p.data.status === "declined") throw new HttpError(409, "This proposal was declined. Ask for a new one.");
  if (p.data.valid_until && p.data.valid_until < todayOf(env)) throw new HttpError(409, "This proposal has expired. Ask for an updated one.");
  let accepted = await updateRec<Prop>(env.DB, "proposal", id, { status: "accepted", accepted_name: name.slice(0, 120), accepted_at: nowIso() }, { user: by });
  let event: Rec<Ev> | null = p.data.event_id ? await getRec<Ev>(env.DB, p.data.event_id, "event") : null;
  if (!event && p.data.enquiry_id) event = (await convertEnquiry(env, p.data.enquiry_id, by)).event;
  if (event) {
    if (!accepted.data.event_id) accepted = await updateRec<Prop>(env.DB, "proposal", id, { event_id: event.id }, { user: by, quiet: true });
    if (event.data.status === "planning") await updateRec(env.DB, "event", event.id, { status: "confirmed" }, { user: by, quiet: true });
    await milestoneInvoices(env, accepted, event, by);
  }
  await queueItem(env.DB, { kind: "info", title: `${p.data.customer_name} accepted ${p.data.number}`, detail: `${p.data.title}: ${money(accepted.amount)}. ${by ? "Recorded by the team." : `Accepted online by ${name}.`} Draft invoices for the payment milestones are in Money.`, entity: "proposal", entity_id: id });
  return accepted;
}

/** Money for one event: what the customer pays, what vendors are owed, what's left. */
export async function eventMoney(env: Env, eventId: string) {
  const [invoices, bookings, payouts, expenses, proposals] = await Promise.all([
    listAll<Inv>(env.DB, "invoice", { ref: eventId, sort: "day" }),
    listAll<Booking>(env.DB, "booking", { parent: eventId, sort: "day" }),
    listAll<{ amount: number; date: string; vendor_name: string; booking_id: string; mode: string }>(env.DB, "payout", { ref: eventId, sort: "-day" }),
    listAll<{ amount: number; date: string; category: string; note: string }>(env.DB, "expense", { parent: eventId, sort: "-day" }),
    listAll<Prop>(env.DB, "proposal", { ref: eventId }),
  ]);
  const live = invoices.filter((i) => i.data.status !== "cancelled");
  const accepted = proposals.find((p) => p.data.status === "accepted");
  const contract = accepted ? proposalTotals(accepted.data as unknown as Record<string, unknown>).taxable : live.reduce((s, i) => s + totalsOf(i.data).taxable, 0);
  const billed = live.filter((i) => i.data.status !== "draft");
  const received = live.reduce((s, i) => s + (i.data.paid ?? 0), 0);
  const vendorCost = bookings.filter((b) => b.data.status !== "cancelled").reduce((s, b) => s + b.data.amount, 0);
  const paidOut = payouts.reduce((s, p) => s + p.data.amount, 0);
  const spent = expenses.reduce((s, e) => s + e.data.amount, 0);
  return {
    contract,
    plannedCost: accepted ? proposalTotals(accepted.data as unknown as Record<string, unknown>).cost : null,
    invoiced: billed.reduce((s, i) => s + (i.amount ?? 0), 0),
    received,
    dueFromCustomer: live.reduce((s, i) => s + dueOf(i), 0),
    vendorCost,
    paidOut,
    owedToVendors: Math.max(0, vendorCost - paidOut),
    expenses: spent,
    margin: contract - vendorCost - spent,
    marginPct: contract ? (contract - vendorCost - spent) / contract : null,
    cash: received - paidOut - spent,
    invoices: live,
    bookings,
    payouts,
    expensesList: expenses,
  };
}

export async function syncBooking(env: Env, bookingId: string, by: string | null): Promise<void> {
  const b = await mustGet<Booking>(env.DB, bookingId, "booking");
  const pays = await listAll<{ amount: number }>(env.DB, "payout", { parent: bookingId });
  const bal = balance(b.data.amount, pays.map((p) => p.data));
  const status = b.data.status === "cancelled" ? "cancelled" : bal.status === "paid" ? "paid" : b.data.status === "paid" ? "confirmed" : b.data.status;
  await updateRec(env.DB, "booking", bookingId, { paid: bal.paid, status }, { user: by, quiet: true });
}

export const eventsHooks: Record<string, Hooks> = {
  payout: {
    create: async (env, data, u) => {
      const b = await mustGet<Booking>(env.DB, String(data.booking_id ?? ""), "booking");
      const amount = Number(data.amount);
      const owed = b.data.amount - (b.data.paid ?? 0);
      if (Number.isInteger(amount) && amount > owed) throw bad(`That's more than the ${money(owed)} still owed to ${b.data.vendor_name}.`, "amount");
      const p = await createRec(env.DB, "payout", { ...data, event_id: b.data.event_id, vendor_name: b.data.vendor_name }, { user: u.id });
      await syncBooking(env, b.id, u.id);
      return p;
    },
    update: async (env, id, patch, u) => {
      const cur = await mustGet<{ booking_id: string; amount: number }>(env.DB, id, "payout");
      const b = await mustGet<Booking>(env.DB, cur.data.booking_id, "booking");
      const amount = "amount" in patch ? Number(patch.amount) : cur.data.amount;
      const owed = b.data.amount - (b.data.paid ?? 0) + cur.data.amount;
      if (Number.isInteger(amount) && amount > owed) throw bad(`That's more than the ${money(owed)} owed to ${b.data.vendor_name}.`, "amount");
      const { booking_id: _ignored, ...rest } = patch;
      const p = await updateRec(env.DB, "payout", id, rest, { user: u.id });
      await syncBooking(env, b.id, u.id);
      return p;
    },
    remove: async (env, id, u) => {
      const p = await mustGet<{ booking_id: string }>(env.DB, id, "payout");
      await deleteRec(env.DB, "payout", id, { user: u.id });
      await syncBooking(env, p.data.booking_id, u.id);
    },
  },
  proposal: {
    create: async (env, data, u) => {
      const input = { ...data };
      if (typeof input.enquiry_id === "string" && input.enquiry_id) {
        const enq = await mustGet<Enq>(env.DB, input.enquiry_id, "enquiry");
        input.customer_name ||= enq.data.name;
        input.event_type ||= enq.data.event_type;
        input.date ||= enq.data.date;
        input.guests ??= enq.data.guests;
        input.title ||= `${firstName(enq.data.name)}'s ${eventWord(enq.data.event_type)}`;
        if (enq.data.status === "new" || enq.data.status === "contacted") await updateRec(env.DB, "enquiry", enq.id, { status: "proposal" }, { user: u.id, quiet: true });
      }
      input.valid_until ||= addDays(todayOf(env), 15);
      return createRec(env.DB, "proposal", input, { user: u.id, today: todayOf(env) });
    },
  },
};

export const events = new Hono<AppEnv>();

/** The planner's day. */
events.get("/today", async (c) => {
  need(c, "dashboard");
  const today = todayOf(c.env);
  const db = c.env.DB;
  const [fresh, followUps, upcoming, live, due, owed] = await Promise.all([
    listAll<Enq>(db, "enquiry", { status: ["new"], sort: "-updated" }),
    db.prepare("SELECT id FROM records WHERE entity = 'enquiry' AND deleted_at IS NULL AND status IN ('new', 'contacted', 'proposal') AND json_extract(data, '$.follow_up') != '' AND json_extract(data, '$.follow_up') <= ?").bind(today).all<{ id: string }>(),
    listAll<Ev>(db, "event", { from: today, to: addDays(today, 45), notStatus: ["cancelled"], sort: "day" }),
    listAll<Ev>(db, "event", { from: addDays(today, -10), to: today, notStatus: ["cancelled", "completed"], sort: "day" }),
    listAll<Inv>(db, "invoice", { status: ["issued", "part_paid", "draft"] }),
    listAll<Booking>(db, "booking", { to: addDays(today, 14), status: ["booked", "confirmed"], sort: "day" }),
  ]);
  const todays = live.filter((e) => (e.data.end || e.data.start) >= today);
  const happening = [];
  for (const e of todays) {
    const [run, guests] = await Promise.all([listAll<{ at: string; title: string; owner: string; done: boolean }>(db, "runsheet", { parent: e.id, sort: "start" }), listAll<Guest>(db, "guest", { parent: e.id })]);
    const todayRun = run.filter((r) => r.data.at.slice(0, 10) === today);
    happening.push({ event: e, run: todayRun, guests: { invited: guests.length, yes: guests.filter((g) => g.data.status === "yes").reduce((s, g) => s + (g.data.pax || 1), 0), checkedIn: guests.filter((g) => g.data.checked_in && Object.keys(g.data.checked_in).length).reduce((s, g) => s + (g.data.pax || 1), 0) } });
  }
  const followIds = followUps.results.map((r) => r.id);
  const follow = followIds.length ? await listAll<Enq>(db, "enquiry", { ids: followIds }) : [];
  const paymentsDue = due.filter((i) => (i.data.due_date || i.data.date) <= addDays(today, 14) && i.data.link_id).map((i) => ({ id: i.id, number: i.data.number, party_name: i.data.party_name, due_date: i.data.due_date, amount: i.data.status === "draft" ? (i.amount ?? 0) : dueOf(i), status: i.data.status, event_id: i.data.link_id }));
  return c.json({
    today,
    now: nowOf(c.env).at,
    fresh: fresh.slice(0, 10),
    newCount: fresh.length,
    followUps: follow,
    upcoming: upcoming.filter((e) => e.data.start > today).slice(0, 8),
    happening,
    paymentsDue,
    vendorDue: owed.map((b) => ({ id: b.id, vendor_name: b.data.vendor_name, service: b.data.service, due_on: b.data.due_on, owed: b.data.amount - (b.data.paid ?? 0), event_id: b.data.event_id })).filter((b) => b.owed > 0),
  });
});

/** Enquiries by stage, for the pipeline board. */
events.get("/pipeline", async (c) => {
  need(c, "enquiries");
  const today = todayOf(c.env);
  const items = await listAll<Enq>(c.env.DB, "enquiry", { from: undefined, sort: "-updated" });
  const recent = items.filter((i) => !["won", "lost"].includes(i.data.status) || i.updated_at >= `${addDays(today, -60)}T00:00`);
  return c.json({ items: recent, today });
});

events.get("/enquiries/:id", async (c) => {
  need(c, "enquiries");
  const enq = await mustGet<Enq>(c.env.DB, c.req.param("id"), "enquiry");
  const ev = await c.env.DB.prepare("SELECT id FROM records WHERE entity = 'event' AND deleted_at IS NULL AND json_extract(data, '$.enquiry_id') = ?").bind(enq.id).first<{ id: string }>();
  return c.json({ enquiry: enq, event_id: ev?.id ?? null });
});

events.post("/enquiries/:id/won", async (c) => {
  const u = need(c, "events", "edit");
  const r = await convertEnquiry(c.env, c.req.param("id"), u.id);
  return c.json({ event_id: r.event.id });
});

events.post("/enquiries/:id/lost", async (c) => {
  const u = need(c, "enquiries", "edit");
  const { reason } = await body<{ reason?: string }>(c.req.raw, 2000);
  return c.json(await updateRec(c.env.DB, "enquiry", c.req.param("id"), { status: "lost", lost_reason: String(reason ?? "").slice(0, 200) }, { user: u.id }));
});

events.get("/proposals/:id", async (c) => {
  need(c, "proposals");
  const p = await mustGet<Prop>(c.env.DB, c.req.param("id"), "proposal");
  return c.json({ proposal: p, totals: proposalTotals(p.data as unknown as Record<string, unknown>), link: p.data.status === "draft" ? null : await proposalLink(c.env, p.id) });
});

/** Marks a proposal sent and shares its link on WhatsApp (when there's a number). */
events.post("/proposals/:id/send", async (c) => {
  const u = need(c, "proposals", "edit");
  let p = await mustGet<Prop>(c.env.DB, c.req.param("id"), "proposal");
  if (!p.data.items?.length) throw bad("Add what's included before sending it.");
  if (p.data.status === "draft") p = await updateRec<Prop>(c.env.DB, "proposal", p.id, { status: "sent" }, { user: u.id });
  const link = await proposalLink(c.env, p.id);
  if (!link) throw new HttpError(503, "Public links are switched off on this install (LINK_SECRET isn't set).");
  const enq = p.data.enquiry_id ? await getRec<Enq>(c.env.DB, p.data.enquiry_id, "enquiry") : null;
  if (enq && ["new", "contacted"].includes(enq.data.status)) await updateRec(c.env.DB, "enquiry", enq.id, { status: "proposal" }, { user: u.id, quiet: true });
  const phone = enq?.data.phone;
  if (!phone) return c.json({ ok: true, link, sent: false });
  const brand = await brandOf(c.env);
  const vars = { name: firstName(p.data.customer_name), event: p.data.title, link, company: brand.name };
  const conv = await conversationFor(c.env.DB, phone, enq!.data.name, { entity: "enquiry", id: enq!.id });
  const msg = await sendNow(c.env, conv, await say(c.env, "events", "proposal", "en", vars), { by: u.id, meta: { proposal_id: p.id }, template: { key: "proposal", lang: "en", vars } });
  return c.json({ ok: msg.status !== "failed", link, sent: true, conversation_id: conv.id });
});

events.post("/proposals/:id/accept", async (c) => {
  const u = need(c, "proposals", "edit");
  const { name } = await body<{ name?: string }>(c.req.raw, 1000);
  return c.json(await acceptProposal(c.env, c.req.param("id"), String(name ?? "").trim() || "the customer (recorded by staff)", u.id));
});

/** Everything about one event, for its page. */
events.get("/events/:id", async (c) => {
  need(c, "events");
  const id = c.req.param("id");
  const event = await mustGet<Ev>(c.env.DB, id, "event");
  const db = c.env.DB;
  const [run, guests, tasks, m] = await Promise.all([
    listAll(db, "runsheet", { parent: id, sort: "start" }),
    listAll<Guest>(db, "guest", { parent: id }),
    listAll(db, "task", { parent: id, sort: "day" }),
    eventMoney(c.env, id),
  ]);
  const people = (gs: Rec<Guest>[]) => gs.reduce((s, g) => s + (g.data.pax || 1), 0);
  return c.json({
    event,
    run,
    tasks,
    guests: {
      total: guests.length,
      people: people(guests),
      yes: people(guests.filter((g) => g.data.status === "yes")),
      maybe: people(guests.filter((g) => g.data.status === "maybe")),
      no: guests.filter((g) => g.data.status === "no").length,
      waiting: guests.filter((g) => g.data.status === "invited").length,
      rooms: guests.filter((g) => g.data.room).length,
      pickups: guests.filter((g) => g.data.pickup).length,
      checkedIn: people(guests.filter((g) => g.data.checked_in && Object.keys(g.data.checked_in).length)),
    },
    // Roles without Money see the vendor side only (what's booked and owed to vendors).
    money: can(c, "billing") ? m : { ...m, contract: null, plannedCost: null, invoiced: null, received: null, dueFromCustomer: null, margin: null, marginPct: null, cash: null, expenses: null, invoices: [], payouts: [], expensesList: [] },
  });
});

/** WhatsApp invitations with each guest's pass link. */
events.post("/events/:id/invite", async (c) => {
  const u = need(c, "guests", "edit");
  const { ids, again } = await body<{ ids?: string[]; again?: boolean }>(c.req.raw, 100_000);
  const event = await mustGet<Ev>(c.env.DB, c.req.param("id"), "event");
  const all = await listAll<Guest>(c.env.DB, "guest", { parent: event.id });
  const chosen = all.filter((g) => (ids?.length ? ids.includes(g.id) : true) && g.data.phone && (again || ids?.length || (g.data.status === "invited" && !g.data.invited_at)));
  if (!chosen.length) throw bad(ids?.length ? "None of those guests has a mobile number." : "Everyone with a mobile number has been invited. Choose guests to send theirs again.");
  if (chosen.length > 400) throw bad("Send 400 invitations or fewer at a time.");
  let sent = 0;
  let failed = 0;
  for (const g of chosen) {
    const link = (await passLink(c.env, g.id)) ?? "";
    const vars = { name: firstName(g.data.name), event: event.data.name, date: formatDate(event.data.start, { weekday: true }), venue: event.data.venue || event.data.city, link };
    const conv = await conversationFor(c.env.DB, g.data.phone, g.data.name, { entity: "guest", id: g.id });
    const msg = await sendNow(c.env, conv, await say(c.env, "events", "rsvp_invite", "en", vars), { by: u.id, meta: { guest_id: g.id, event_id: event.id }, template: { key: "rsvp_invite", lang: "en", vars } });
    if (msg.status === "failed") failed++;
    else {
      sent++;
      await updateRec(c.env.DB, "guest", g.id, { invited_at: new Date().toISOString() }, { user: u.id, quiet: true });
    }
  }
  return c.json({ sent, failed });
});

/** A guest's pass link, to copy or send by hand. */
events.get("/guests/:id/pass", async (c) => {
  need(c, "guests");
  const g = await mustGet<Guest>(c.env.DB, c.req.param("id"), "guest");
  const link = await passLink(c.env, g.id);
  if (!link) throw new HttpError(503, "Public links are switched off on this install (LINK_SECRET isn't set).");
  return c.json({ link });
});

/** The guest list for check-in, compact. */
events.get("/events/:id/checkin", async (c) => {
  need(c, "guests");
  const event = await mustGet<Ev>(c.env.DB, c.req.param("id"), "event");
  const fn = c.req.query("function_id") || "event";
  const guests = await listAll<Guest>(c.env.DB, "guest", { parent: event.id, sort: "title" });
  const list = guests.map((g) => ({ id: g.id, name: g.data.name, phone: g.data.phone, side: g.data.side, pax: g.data.pax || 1, status: g.data.status, room: g.data.room, at: g.data.checked_in?.[fn] ?? null }));
  return c.json({
    event: { id: event.id, name: event.data.name, functions: event.data.functions, start: event.data.start },
    function_id: fn,
    guests: list,
    counts: { expected: list.filter((g) => g.status === "yes").reduce((s, g) => s + g.pax, 0), checkedIn: list.filter((g) => g.at).reduce((s, g) => s + g.pax, 0), guests: list.length },
  });
});

/** Checks a guest in, from their pass (scanned) or picked from the list. */
events.post("/events/:id/checkin", async (c) => {
  const u = need(c, "guests", "edit");
  const event = await mustGet<Ev>(c.env.DB, c.req.param("id"), "event");
  const b = await body<{ token?: string; guest_id?: string; function_id?: string; undo?: boolean }>(c.req.raw, 2000);
  let guestId = b.guest_id ?? "";
  if (b.token) {
    const raw = b.token.trim().split(/[/?#]/).filter(Boolean).pop() ?? "";
    guestId = await readToken(c.env, "pass", raw).catch(() => {
      throw new HttpError(404, "This pass isn't valid. Check the guest in by name instead.");
    });
  }
  const guest = await mustGet<Guest>(c.env.DB, guestId, "guest");
  if (guest.data.event_id !== event.id) throw new HttpError(409, `This pass is for another event, not ${event.data.name}.`);
  const fn = b.function_id || "event";
  const map = { ...(guest.data.checked_in ?? {}) };
  if (b.undo) {
    delete map[fn];
    const g = await updateRec<Guest>(c.env.DB, "guest", guest.id, { checked_in: map }, { user: u.id });
    return c.json({ guest: g, already: false, undone: true });
  }
  if (map[fn]) return c.json({ guest, already: true, at: map[fn] });
  map[fn] = nowOf(c.env).at;
  const g = await updateRec<Guest>(c.env.DB, "guest", guest.id, { checked_in: map, ...(guest.data.status !== "yes" ? { status: "yes" } : {}) }, { user: u.id });
  return c.json({ guest: g, already: false, at: map[fn] });
});

events.get("/vendors/:id", async (c) => {
  need(c, "vendors");
  const id = c.req.param("id");
  const vendor = await mustGet(c.env.DB, id, "vendor");
  const bookings = await listAll<Booking>(c.env.DB, "booking", { ref: id, sort: "-day" });
  const eventIds = [...new Set(bookings.map((b) => b.data.event_id))];
  const evs = eventIds.length ? await listAll<Ev>(c.env.DB, "event", { ids: eventIds }) : [];
  return c.json({
    vendor,
    bookings: bookings.map((b) => ({ ...b, event_name: evs.find((e) => e.id === b.data.event_id)?.data.name ?? "", event_start: evs.find((e) => e.id === b.data.event_id)?.data.start ?? "" })),
    owed: bookings.filter((b) => b.data.status !== "cancelled").reduce((s, b) => s + Math.max(0, b.data.amount - (b.data.paid ?? 0)), 0),
    total: bookings.filter((b) => b.data.status !== "cancelled").reduce((s, b) => s + b.data.amount, 0),
  });
});

events.get("/reports", async (c) => {
  need(c, "reports");
  const today = todayOf(c.env);
  const start = addMonths(`${today.slice(0, 7)}-01`, -11);
  const db = c.env.DB;
  const [enquiries, evs, bookings, vendors] = await Promise.all([
    listAll<Enq>(db, "enquiry"),
    listAll<Ev>(db, "event", { notStatus: ["cancelled"] }),
    listAll<Booking>(db, "booking", { notStatus: ["cancelled"] }),
    listAll<{ name: string; category: string }>(db, "vendor"),
  ]);
  const bySource: Record<string, { source: string; total: number; won: number }> = {};
  for (const e of enquiries) {
    const s = (bySource[e.data.source || "other"] ??= { source: e.data.source || "other", total: 0, won: 0 });
    s.total++;
    if (e.data.status === "won") s.won++;
  }
  const decided = enquiries.filter((e) => e.data.status === "won" || e.data.status === "lost");
  const won = enquiries.filter((e) => e.data.status === "won").length;
  const profit = [];
  for (const e of evs.filter((x) => x.data.start <= addDays(today, 90)).slice(-12)) {
    const m = await eventMoney(c.env, e.id);
    profit.push({ id: e.id, name: e.data.name, start: e.data.start, contract: m.contract, cost: m.vendorCost + m.expenses, margin: m.margin, marginPct: m.marginPct });
  }
  const byCategory: Record<string, number> = {};
  for (const b of bookings) {
    const cat = vendors.find((v) => v.id === b.data.vendor_id)?.data.category ?? "other";
    byCategory[cat] = (byCategory[cat] ?? 0) + b.data.amount;
  }
  const months = Array.from({ length: 12 }, (_, i) => addMonths(start, i).slice(0, 7));
  const enquiriesByMonth = months.map((m) => ({ month: m, total: enquiries.filter((e) => e.created_at.slice(0, 7) === m).length, won: enquiries.filter((e) => e.created_at.slice(0, 7) === m && e.data.status === "won").length }));
  return c.json({
    bySource: Object.values(bySource).sort((a, b) => b.total - a.total),
    conversion: decided.length ? won / decided.length : null,
    won,
    lost: decided.length - won,
    open: enquiries.length - decided.length,
    pipelineValue: enquiries.filter((e) => ["new", "contacted", "proposal"].includes(e.data.status)).reduce((s, e) => s + (e.data.budget ?? 0), 0),
    profit,
    byCategory: Object.entries(byCategory).map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount),
    enquiriesByMonth,
  });
});

// ---------- WhatsApp: guests' RSVPs and new enquiries ----------

export async function eventsInbound(env: Env, conv: Conv, m: IncomingMessage): Promise<string> {
  const today = todayOf(env);
  const brand = await brandOf(env);
  const text = m.text.trim();
  const g = await guestByPhone(env, conv.phone);
  if (g) {
    const { guest, event } = g;
    if (conv.entity_id !== guest.id) await linkConversation(env.DB, conv.id, "guest", guest.id, guest.data.name);
    const name = firstName(guest.data.name);
    const reply = (r: Reply) => respond(env, conv, "rsvp", { entity: "guest", entity_id: guest.id, ...r }, (a) => runAction(env, conv.id, a, null));
    if (!text) {
      await reply({ text: await say(env, "events", "handover", "en", { name, company: brand.name }), title: `${guest.data.name} (${event.data.name}) sent a file`, routine: false });
      return "handover";
    }
    const { out: a } = await runTask(env, rsvpTask, { text });
    if (a.answer === "unclear") {
      await reply({ text: await say(env, "events", "handover", "en", { name, company: brand.name }), title: `${guest.data.name} replied about ${event.data.name}`, detail: text, routine: false });
      return "handover";
    }
    const pax = a.pax ?? guest.data.pax ?? 1;
    const key = a.answer === "yes" ? "rsvp_yes" : a.answer === "no" ? "rsvp_no" : "rsvp_maybe";
    const out = await say(env, "events", key, "en", { name, event: event.data.name, pax: `${pax} ${pax === 1 ? "person" : "people"}`, link: (await passLink(env, guest.id)) ?? "" });
    const label = a.answer === "yes" ? `coming (${pax})` : a.answer === "no" ? "not coming" : "a maybe";
    await reply({ text: out, action: { type: "rsvp", guest_id: guest.id, answer: a.answer, pax: a.pax }, routine: true, title: `${guest.data.name} is ${label} for ${event.data.name}`, detail: text });
    return "rsvp";
  }

  const open = await openEnquiryByPhone(env, conv.phone);
  const customer = open ? null : await customerByPhone(env, conv.phone);
  if (open || customer) {
    const who = open?.data.name ?? customer!.data.name;
    if (!conv.entity_id) await linkConversation(env.DB, conv.id, open ? "enquiry" : "customer", (open ?? customer)!.id, who);
    await respond(env, conv, "enquiries", { text: await say(env, "events", "handover", "en", { name: firstName(who), company: brand.name }), title: `${who} wrote`, detail: text || "Sent a file.", routine: false, entity: open ? "enquiry" : "customer", entity_id: (open ?? customer)!.id }, (a) => runAction(env, conv.id, a, null));
    return "handover";
  }

  if (!text) return "noted";
  const { out: f } = await runTask(env, enquiryTask, { text, today });
  // The WhatsApp profile name when it's the fuller version of the name they gave.
  const name = conv.name && (!f.name || conv.name.toLowerCase().startsWith(f.name.toLowerCase())) ? conv.name : f.name || conv.name || `WhatsApp ${phoneText(conv.phone)}`;
  const enq = await createRec(
    env.DB,
    "enquiry",
    { name, phone: conv.phone, event_type: f.event_type ?? "", date: f.date && f.date >= today ? f.date : "", city: f.city ?? "", guests: f.guests, budget: f.budget, source: "whatsapp", message: text.slice(0, 8000), follow_up: today, status: "new" },
    { user: null },
  );
  await linkConversation(env.DB, conv.id, "enquiry", enq.id, name);
  const known = [f.event_type ? eventWord(f.event_type) : "", f.date ? `on ${formatDate(f.date, { noYear: f.date.slice(0, 4) === today.slice(0, 4) })}` : "", f.city ? `in ${f.city}` : "", f.guests ? `for about ${f.guests} guests` : ""].filter(Boolean);
  const vars = { name: firstName(name), company: brand.name, event: eventWord(f.event_type), date: f.date ? formatDate(f.date) : "", details: known.length >= 2 ? `We've noted your ${known.join(" ")}. ` : "" };
  const out = await say(env, "events", f.event_type && f.date ? "enquiry_known" : "enquiry_ack", "en", vars);
  await respond(env, conv, "enquiries", { text: out, routine: true, title: `New enquiry from ${name}`, detail: known.length ? `${known.join(", ")}. "${text.slice(0, 200)}"` : text.slice(0, 300), entity: "enquiry", entity_id: enq.id }, (a) => runAction(env, conv.id, a, null));
  return "enquiry";
}

/** Beside a guest's chat: their event. */
export const eventsAbout = { guest: async (env: Env, rec: Rec<Record<string, unknown>>) => (rec.parent_id ? { event: await getRec(env.DB, rec.parent_id, "event") } : {}) };

/** An approved RSVP reply records the guest's answer. */
export const eventsActions: Record<string, ActionFn> = {
  rsvp: async (env, _conv, action, by) => {
    const g = await mustGet<Guest>(env.DB, String(action.guest_id), "guest");
    const patch: Record<string, unknown> = { status: action.answer };
    if (typeof action.pax === "number" && action.pax > 0) patch.pax = Math.min(50, action.pax);
    await updateRec(env.DB, "guest", g.id, patch, { user: by });
  },
};

// ---------- Scheduled: payment and RSVP reminders, follow-ups ----------

const vars = (v: Record<string, string | number | null | undefined>) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === null || x === undefined ? "" : String(x)]));

export async function paymentReminders(env: Env): Promise<number> {
  const today = todayOf(env);
  const inThree = addDays(today, 3);
  const invoices = await listAll<Inv>(env.DB, "invoice", { status: ["issued", "part_paid", "draft"] });
  const items: Outgoing[] = [];
  let drafts = 0;
  for (const inv of invoices) {
    if (!inv.data.link_id) continue;
    const due = inv.data.due_date || inv.data.date;
    const event = await mustGet<Ev>(env.DB, inv.data.link_id, "event").catch(() => null);
    if (!event) continue;
    if (inv.data.status === "draft") {
      if (due <= addDays(today, 7)) {
        const open = await env.DB.prepare("SELECT 1 FROM queue WHERE entity = 'invoice' AND entity_id = ? AND status = 'open'").bind(inv.id).first();
        if (!open) {
          await queueItem(env.DB, { kind: "info", title: `Issue the ${money(inv.amount)} invoice for ${event.data.name}`, detail: `It's due on ${formatDate(due)}. Issue it in Money, then send it to ${inv.data.party_name}.`, entity: "invoice", entity_id: inv.id });
          drafts++;
        }
      }
      continue;
    }
    if (due !== inThree || !inv.data.party_phone) continue;
    const v = vars({ name: firstName(inv.data.party_name), event: event.data.name, amount: money(dueOf(inv)), date: formatDate(due), link: (await invoiceLink(env, inv.id)) ?? "" });
    items.push({ phone: inv.data.party_phone, name: inv.data.party_name, text: await say(env, "events", "payment_reminder", "en", v), template: { key: "payment_reminder", lang: "en", vars: v } });
  }
  return drafts + (await sendBatch(env, "reminders", `${items.length} payment ${items.length === 1 ? "reminder" : "reminders"} for ${formatDate(inThree)}`, items));
}

export async function rsvpReminders(env: Env): Promise<number> {
  const today = todayOf(env);
  const evs = await listAll<Ev>(env.DB, "event", { from: addDays(today, 6), to: addDays(today, 8), notStatus: ["cancelled", "completed"] });
  const items: Outgoing[] = [];
  for (const e of evs) {
    const guests = await listAll<Guest>(env.DB, "guest", { parent: e.id, status: ["invited"] });
    for (const g of guests) {
      if (!g.data.phone || g.data.nudged_at) continue;
      const v = vars({ name: firstName(g.data.name), event: e.data.name, date: formatDate(e.data.start, { weekday: true }), venue: e.data.venue || e.data.city, link: (await passLink(env, g.id)) ?? "" });
      items.push({ phone: g.data.phone, name: g.data.name, link: { entity: "guest", id: g.id }, text: await say(env, "events", "rsvp_invite", "en", v), template: { key: "rsvp_invite", lang: "en", vars: v }, after: async () => void (await updateRec(env.DB, "guest", g.id, { nudged_at: today }, { quiet: true })) });
    }
  }
  return sendBatch(env, "reminders", `RSVP reminders to ${items.length} ${items.length === 1 ? "guest" : "guests"} who haven't replied`, items);
}

export async function followUps(env: Env): Promise<number> {
  const today = todayOf(env);
  const rows = await env.DB.prepare("SELECT id, title FROM records WHERE entity = 'enquiry' AND deleted_at IS NULL AND status IN ('new', 'contacted', 'proposal') AND json_extract(data, '$.follow_up') = ?").bind(today).all<{ id: string; title: string }>();
  let n = 0;
  for (const r of rows.results) {
    const open = await env.DB.prepare("SELECT 1 FROM queue WHERE entity = 'enquiry' AND entity_id = ? AND kind = 'follow_up' AND status = 'open'").bind(r.id).first();
    if (open) continue;
    await queueItem(env.DB, { kind: "follow_up", title: `Follow up with ${r.title} today`, detail: "Call or message them, then set the next follow-up date on the enquiry.", entity: "enquiry", entity_id: r.id });
    n++;
  }
  return n;
}

export const eventsJobs: JobDef[] = [
  { id: "payment_reminders", label: "Payment milestone reminders", when: "Every day at 10 am", due: (now) => now.hour === 10, run: paymentReminders },
  { id: "rsvp_reminders", label: "RSVP reminders a week before", when: "Every day at noon", due: (now) => now.hour === 12, run: rsvpReminders },
  { id: "follow_ups", label: "Enquiry follow-ups due today", when: "Every day at 9 am", due: (now) => now.hour === 9, run: followUps },
];

