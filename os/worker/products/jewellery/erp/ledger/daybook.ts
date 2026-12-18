// The day book: every money movement the studio's records hold for a date
// range, as one list. Bill payments by way of paying (old gold and savings
// plans used on a bill are shown, but aren't new money), savings plan
// instalments, supplier payments, labour paid to craftsmen (no way of
// paying is recorded for it) and online refunds. Each part comes from its
// own module's records and is left out when the person can't see that
// module (or the studio has switched it off).
import { addDays, daysBetween, localNow } from "../../../../../shared/dates.ts";
import { NOT_MONEY, type DayBookEntry } from "../../../../../shared/products/jewellery/ledger.ts";
import type { Rec } from "../../../../../shared/schema.ts";
import { listAll } from "../../../../db.ts";
import { can, todayOf, tzOf, type Ctx } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import { bad } from "../../../../http.ts";
import type { Inv, Pay } from "../../../../billing.ts";
import type { Job, Plan } from "../../core.ts";
import { storesFor, type Stores } from "../branches/stores.ts";
import { RECEIVED, type Purchase } from "../purchases/core.ts";

/** Which modules' records a person sees here. */
export interface Show {
  billing: boolean;
  plans: boolean;
  purchases: boolean;
  craftsmen: boolean;
  shop: boolean;
}
export const SHOW_ALL: Show = { billing: true, plans: true, purchases: true, craftsmen: true, shop: true };
export const showFor = (c: Ctx): Show => ({ billing: can(c, "billing"), plans: can(c, "plans"), purchases: can(c, "purchases"), craftsmen: can(c, "craftsmen"), shop: can(c, "shop") });

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const isDay = (v: unknown): v is string => typeof v === "string" && DATE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

/** A date range from the query: this month so far by default, a year at most, never past today. */
export function rangeOf(env: Env, q: { from?: string; to?: string }): { from: string; to: string } {
  const today = todayOf(env);
  const to = isDay(q.to) ? (q.to > today ? today : q.to) : today;
  const from = isDay(q.from) ? q.from : `${to.slice(0, 7)}-01`;
  if (from > to) throw bad("The start date is after the end date.", "from");
  if (daysBetween(from, to) > 366) throw bad("Choose a year or less.", "from");
  return { from, to };
}

export const daysIn = (from: string, to: string) => {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
};

/** Where an entry happened: its own store, else the main store; "" when stores aren't shown. */
const storeOf = (stores: Stores | null, id: string | null | undefined) => (stores ? stores.of(id) : "");

interface Refund {
  amount: number;
  reference: string;
  at: string;
  return_id?: string;
}
interface ShopOrderLite {
  number: string;
  name: string;
  branch_id: string;
  total: number;
  tax: number;
  payment: { refunds?: Refund[] } | null;
}

/** Online refunds with the day they were made (in the studio's time). */
export async function refundsIn(env: Env, from: string, to: string): Promise<{ order: Rec<ShopOrderLite>; refund: Refund; date: string; n: number }[]> {
  const tz = tzOf(env);
  const orders = await listAll<ShopOrderLite>(env.DB, "shoporder", { status: ["cancelled", "refunded", "delivered", "collected", "paid", "packed", "shipped", "ready_pickup"] });
  const out: { order: Rec<ShopOrderLite>; refund: Refund; date: string; n: number }[] = [];
  for (const o of orders)
    for (const [n, r] of (o.data.payment?.refunds ?? []).entries()) {
      if (!r?.at || !(r.amount > 0)) continue;
      const date = localNow(tz, new Date(r.at)).date;
      if (date >= from && date <= to) out.push({ order: o, refund: r, date, n });
    }
  return out;
}

/** Every money movement from `from` to `to`, in no particular order. */
export async function dayBookEntries(env: Env, o: { from: string; to: string; show: Show; stores: Stores | null }): Promise<DayBookEntry[]> {
  const { from, to, show, stores } = o;
  const out: DayBookEntry[] = [];
  const inRange = (d: string | null | undefined) => !!d && d >= from && d <= to;
  if (show.billing) {
    const pays = await listAll<Pay>(env.DB, "payment", { from, to, sort: "day" });
    const bills = new Map((await listAll<Inv & { branch_id?: string }>(env.DB, "invoice", { ids: [...new Set(pays.map((p) => p.data.invoice_id))] })).map((b) => [b.id, b]));
    for (const p of pays) {
      const b = bills.get(p.data.invoice_id);
      out.push({
        id: `pay-${p.id}`,
        date: p.data.date,
        at: p.created_at,
        kind: "bill",
        dir: "in",
        mode: p.data.mode || "upi",
        amount: p.data.amount,
        money: !NOT_MONEY.includes(p.data.mode),
        party: p.data.party_name || b?.data.party_name || "",
        ref: b?.data.number || (b?.data.status === "draft" ? "Order advance" : ""),
        entity: "invoice",
        entity_id: p.data.invoice_id,
        store: storeOf(stores, b?.data.branch_id),
        note: [p.data.receipt ? `Receipt ${p.data.receipt}` : "", p.data.note || p.data.reference || ""].filter(Boolean).join(". "),
      });
    }
  }
  if (show.plans) {
    for (const p of await listAll<Plan>(env.DB, "plan", {}))
      for (const i of p.data.instalments ?? []) {
        if (!inRange(i.paid_on) || !(i.amount && i.amount > 0)) continue;
        out.push({ id: `plan-${p.id}-${i.n}`, date: i.paid_on, at: `${i.paid_on}T12:00:00.000Z`, kind: "instalment", dir: "in", mode: i.mode || "upi", amount: i.amount, money: true, party: p.data.customer_name, ref: p.data.number, entity: "plan", entity_id: p.id, store: storeOf(stores, ""), note: [`Instalment ${i.n} of ${p.data.months}`, i.reference || ""].filter(Boolean).join(". ") });
      }
  }
  if (show.purchases) {
    for (const b of await listAll<Purchase>(env.DB, "purchase", { status: RECEIVED }))
      for (const x of b.data.payments ?? []) {
        if (!inRange(x.date)) continue;
        out.push({ id: `pur-${b.id}-${x.id}`, date: x.date, at: x.at || `${x.date}T12:00:00.000Z`, kind: "supplier", dir: "out", mode: x.mode, amount: x.amount, money: true, party: b.data.supplier_name, ref: b.data.number, entity: "purchase", entity_id: b.id, store: storeOf(stores, b.data.branch_id), note: [b.data.bill_no ? `Their bill ${b.data.bill_no}` : "", x.reference || ""].filter(Boolean).join(". ") });
      }
  }
  if (show.craftsmen) {
    for (const j of await listAll<Job>(env.DB, "job", { status: ["settled"] })) {
      if (!inRange(j.data.labour_paid_on) || !(j.data.labour && j.data.labour > 0)) continue;
      out.push({ id: `job-${j.id}`, date: j.data.labour_paid_on, at: j.updated_at, kind: "labour", dir: "out", mode: "", amount: j.data.labour, money: true, party: j.data.craftsman_name, ref: j.data.number, entity: "job", entity_id: j.id, parent_id: j.data.craftsman_id, store: storeOf(stores, ""), note: `Labour for ${j.data.description}`.slice(0, 200) });
    }
  }
  if (show.shop) {
    for (const r of await refundsIn(env, from, to))
      out.push({ id: `ref-${r.order.id}-${r.n}`, date: r.date, at: r.refund.at, kind: "refund", dir: "out", mode: "gateway", amount: r.refund.amount, money: true, party: r.order.data.name, ref: r.order.data.number, entity: "shoporder", entity_id: r.order.id, store: storeOf(stores, r.order.data.branch_id), note: r.refund.reference ? `Refund ${r.refund.reference}` : "Refund" });
  }
  return out;
}

/** The stores this person sees, and the one chosen (only when stores are shown; "" for all). */
export async function storePick(c: Ctx, chosen: string | undefined): Promise<{ stores: Stores | null; store: string }> {
  const stores = await storesFor(c);
  if (!stores || !chosen) return { stores, store: "" };
  if (!stores.byId.has(chosen)) throw bad("Choose a store from the list.", "store");
  return { stores, store: chosen };
}
