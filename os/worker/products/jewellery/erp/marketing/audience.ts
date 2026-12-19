// Who a campaign goes to: the customers in a segment who said yes to offers
// on WhatsApp (`offers_ok`), have a mobile number and haven't replied STOP
// (or wrote START since). One message a number, even when two records
// share it.
//
// STOP: an inbound "STOP" or "stop offers" is read straight from the
// messages, so it counts the moment it arrives, before the hourly job
// (stopOffers) switches the customer's offers_ok off on their record.
import type { Rec } from "../../../../../shared/schema.ts";
import { addDays, addMonths, fyStart } from "../../../../../shared/dates.ts";
import { optionLabel } from "../../../../../shared/schema.ts";
import { SEGMENTS } from "../../../../../shared/products/jewellery/erp.ts";
import { listAll, updateRec } from "../../../../db.ts";
import { todayOf } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import type { Inv } from "../../../../billing.ts";
import type { Cust, Enquiry, Plan } from "../../core.ts";
import { loyaltyOf } from "./settings.ts";

export type Customer = Rec<Cust & { offers_ok?: boolean; points?: number }>;

export const SEGMENT_IDS = SEGMENTS.map((s) => s.value);
export const segmentLabel = (id: string) => optionLabel(SEGMENTS, id);

/** How each segment is worked out, as the campaign page says it. */
export const SEGMENT_ABOUT: Record<string, string> = {
  all_ok: "Every customer who said yes to offers on WhatsApp.",
  birthday_month: "Customers with a birthday in their occasions this month.",
  anniversary_month: "Customers with an anniversary in their occasions this month.",
  bridal: "Customers who asked about bridal or wedding jewellery in the last 12 months and haven't ordered from that enquiry.",
  plan_holders: "Customers with a savings plan that's paying or has matured.",
  lapsed: "Customers who bought before but haven't had a bill in the last 12 months.",
  big_buyers: "Customers whose bills since 1 April, this financial year, add up to ₹1 lakh or more.",
  points: "Customers with loyalty points they can use now.",
};

const STOP = /^\s*(stop|stop offers?|unsubscribe)\s*[.!]?\s*$/i;
const START = /^\s*(start|start offers?)\s*[.!]?\s*$/i;
const BRIDAL = /\b(bridal|bride|wedding|marriage|shaadi|shadi|muhurtham|vivah)\b/i;
const BIG = 1_00_000_00;

/** Numbers that replied STOP and haven't written START since, with the day they stopped. */
export async function stoppedPhones(env: Env): Promise<Map<string, string>> {
  const r = await env.DB.prepare(
    "SELECT c.phone AS phone, m.body AS body, m.created_at AS at FROM messages m JOIN conversations c ON c.id = m.conversation_id WHERE m.direction = 'in' AND length(m.body) <= 20 AND (lower(trim(m.body)) LIKE 'stop%' OR lower(trim(m.body)) LIKE 'start%' OR lower(trim(m.body)) LIKE 'unsubscribe%') ORDER BY m.created_at",
  ).all<{ phone: string; body: string; at: string }>();
  const out = new Map<string, string>();
  for (const x of r.results) {
    if (STOP.test(x.body)) out.set(x.phone, x.at.slice(0, 10));
    else if (START.test(x.body)) out.delete(x.phone);
  }
  return out;
}

/** Switches offers off on the record of anyone who replied STOP (the hourly job). */
export async function stopOffers(env: Env, stopped?: Map<string, string>): Promise<number> {
  const stops = stopped ?? (await stoppedPhones(env));
  if (!stops.size) return 0;
  const r = await env.DB.prepare("SELECT id FROM records WHERE entity = 'customer' AND deleted_at IS NULL AND json_extract(data, '$.offers_ok') = 1 AND json_extract(data, '$.phone') IN (SELECT value FROM json_each(?))").bind(JSON.stringify([...stops.keys()])).all<{ id: string }>();
  for (const x of r.results) await updateRec(env.DB, "customer", x.id, { offers_ok: false }, { user: null });
  return r.results.length;
}

export interface Ctx {
  today: string;
  customers: Customer[];
  stopped: Map<string, string>;
}

export async function audienceCtx(env: Env): Promise<Ctx> {
  const [customers, stopped] = await Promise.all([listAll<Cust & { offers_ok?: boolean; points?: number }>(env.DB, "customer", { sort: "title" }), stoppedPhones(env)]);
  return { today: todayOf(env), customers, stopped };
}

/** Whether a customer may get offers at all. */
export const reachable = (c: Customer, stopped: Map<string, string>) => c.data.offers_ok === true && !!c.data.phone && !stopped.has(c.data.phone);

const month = (d: string) => d.slice(5, 7);

/** The ids of everyone in a segment, before the offers check. */
export async function segmentIds(env: Env, segment: string, x: Ctx): Promise<Set<string>> {
  const { today, customers } = x;
  const ids = (list: Customer[]) => new Set(list.map((c) => c.id));
  switch (segment) {
    case "all_ok":
      return ids(customers);
    case "birthday_month":
    case "anniversary_month": {
      const what = segment === "birthday_month" ? "birthday" : "anniversary";
      return ids(customers.filter((c) => (c.data.occasions ?? []).some((o) => o.what === what && o.date && month(o.date) === month(today))));
    }
    case "bridal": {
      const enq = await listAll<Enquiry>(env.DB, "enquiry", { notStatus: ["ordered"] });
      const since = addMonths(today, -12);
      const byPhone = new Map(customers.filter((c) => c.data.phone).map((c) => [c.data.phone, c.id]));
      const out = new Set<string>();
      for (const e of enq) {
        if (e.data.order_id || e.created_at.slice(0, 10) < since) continue;
        if (!BRIDAL.test([e.data.occasion, e.data.brief, e.data.message].join(" "))) continue;
        const id = e.data.customer_id || byPhone.get(e.data.phone);
        if (id) out.add(id);
      }
      return out;
    }
    case "plan_holders":
      return new Set((await listAll<Plan>(env.DB, "plan", { status: ["active", "matured"] })).map((p) => p.data.customer_id));
    case "lapsed":
    case "big_buyers": {
      const bills = await listAll<Inv>(env.DB, "invoice", { notStatus: ["draft", "cancelled"] });
      const last = new Map<string, string>();
      const fy = new Map<string, number>();
      const from = fyStart(today);
      for (const b of bills) {
        const id = b.data.party_id;
        if (!id) continue;
        if ((last.get(id) ?? "") < b.data.date) last.set(id, b.data.date);
        if (b.data.date >= from) fy.set(id, (fy.get(id) ?? 0) + (b.amount ?? 0));
      }
      if (segment === "big_buyers") return new Set([...fy].filter(([, v]) => v >= BIG).map(([k]) => k));
      const cut = addDays(today, -365);
      return new Set([...last].filter(([, d]) => d < cut).map(([k]) => k));
    }
    case "points": {
      const s = await loyaltyOf(env);
      return ids(customers.filter((c) => (c.data.points ?? 0) > 0 && (c.data.points ?? 0) >= s.min_balance));
    }
    default:
      return new Set();
  }
}

export interface Audience {
  segment: string;
  count: number;
  sample: string[];
  people: Customer[];
  /** In the segment but not reachable: no yes to offers, no number, or replied STOP. */
  left_out: number;
}

/** The people a campaign to a segment goes to now: one a number, in name order. */
export async function audienceOf(env: Env, segment: string, ctx?: Ctx): Promise<Audience> {
  const x = ctx ?? (await audienceCtx(env));
  const inSeg = await segmentIds(env, segment, x);
  const seen = new Set<string>();
  const people: Customer[] = [];
  let left = 0;
  for (const c of x.customers) {
    if (!inSeg.has(c.id)) continue;
    if (!reachable(c, x.stopped) || seen.has(c.data.phone)) {
      if (!seen.has(c.data.phone)) left++;
      continue;
    }
    seen.add(c.data.phone);
    people.push(c);
  }
  return { segment, count: people.length, sample: people.slice(0, 5).map((c) => c.data.name), people, left_out: left };
}

/** Bridal enquiries in the last 90 days that haven't become an order, for the suggestions. */
export async function recentBridal(env: Env, today: string): Promise<number> {
  const enq = await listAll<Enquiry>(env.DB, "enquiry", { notStatus: ["ordered"] });
  const since = addDays(today, -90);
  return enq.filter((e) => !e.data.order_id && e.created_at.slice(0, 10) >= since && BRIDAL.test([e.data.occasion, e.data.brief, e.data.message].join(" "))).length;
}

/** Savings plans maturing in the next 60 days. */
export async function maturingPlans(env: Env, today: string): Promise<number> {
  const plans = await listAll<Plan>(env.DB, "plan", { status: ["active", "matured"] });
  const to = addDays(today, 60);
  return plans.filter((p) => p.data.maturity && p.data.maturity >= today && p.data.maturity <= to).length;
}

