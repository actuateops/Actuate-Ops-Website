// Loyalty points: one row per change (earned, used, adjusted, expired), and
// the customer's balance kept on their record (`points`), always the sum of
// their rows (refreshBalance recomputes it after every row).
//
// - Earned once, when a bill is paid in full: on the making and stones (or
//   the whole value) before GST, at the rate in Settings → Loyalty. If the
//   bill stops being fully paid (a payment removed, the bill cancelled), the
//   points are taken back with a row of their own. syncBillPoints works out
//   what a bill's rows should add up to and writes only the difference, so
//   running it again changes nothing.
// - Used as a way of paying (mode "points"): usePoints checks the balance,
//   the smallest balance and the most of a bill points may pay, records the
//   payment through the shared billing (so a receipt is made), then the
//   "redeem" row. A points payment removed later gives the points back.
// - Adjusted by hand with a note (owner and accounts), and expired by the
//   monthly job, oldest points first.
import type { Rec } from "../../../../../shared/schema.ts";
import { addMonths } from "../../../../../shared/dates.ts";
import { money, plural } from "../../../../../shared/format.ts";
import { createRec, getRec, listAll, mustGet } from "../../../../db.ts";
import { todayOf } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import { bad, HttpError } from "../../../../http.ts";
import { recordPayment, totalsOf, type Inv, type Pay } from "../../../../billing.ts";
import type { Cust } from "../../core.ts";
import { loyaltyOf, pointsLive, type LoyaltySettings } from "./settings.ts";

export interface PointsRow {
  customer_id: string;
  customer_name: string;
  date: string;
  kind: "earn" | "redeem" | "adjust" | "expire";
  points: number;
  invoice_id: string;
  note: string;
}

/** Job work on a customer's own metal: its making is the whole charge. */
const SAC_JOB_WORK = "998892";
const POINTS_REF = /^(\d+) points?$/;

/** The sum of a customer's rows. */
export async function balanceOf(env: Env, customerId: string): Promise<number> {
  const r = await env.DB.prepare("SELECT COALESCE(SUM(CAST(json_extract(data, '$.points') AS INTEGER)), 0) AS n FROM records WHERE entity = 'points' AND deleted_at IS NULL AND parent_id = ?").bind(customerId).first<{ n: number }>();
  return Number(r?.n ?? 0);
}

/** Puts the sum of their rows on the customer's record (without touching anything else on it). */
export async function refreshBalance(env: Env, customerId: string): Promise<number> {
  const n = await balanceOf(env, customerId);
  await env.DB.prepare("UPDATE records SET data = json_set(data, '$.points', ?) WHERE id = ? AND entity = 'customer'").bind(n, customerId).run();
  return n;
}

export async function addPoints(env: Env, row: Omit<PointsRow, "customer_name"> & { customer_name?: string }, by: string | null): Promise<Rec<PointsRow>> {
  const name = row.customer_name || (await getRec<Cust>(env.DB, row.customer_id, "customer"))?.data.name || "";
  const rec = await createRec<PointsRow>(env.DB, "points", { ...row, customer_name: name, note: row.note.slice(0, 200) }, { user: by, today: todayOf(env), quiet: true });
  await refreshBalance(env, row.customer_id);
  return rec;
}

/** What a bill earns on: its making and stone rows (or every row), after any discount, before GST. */
export function earnBase(inv: Inv, basis: LoyaltySettings["basis"]): number {
  const t = totalsOf(inv);
  if (basis === "value") return t.taxable;
  let base = 0;
  for (const r of t.rows as (typeof t.rows[number] & { id?: string; hsn?: string })[]) {
    const id = String(r.id ?? "");
    if (!(/-[ms]$/.test(id) || r.hsn === SAC_JOB_WORK)) continue;
    const share = t.subtotal ? Math.round((r.amount * t.discount) / t.subtotal) : 0;
    base += r.amount - share;
  }
  return Math.max(0, base);
}

/** Points a bill earns at these settings. */
export const pointsFor = (inv: Inv, s: LoyaltySettings) => Math.floor((earnBase(inv, s.basis) * s.per_100) / 10_000 + 1e-9);

/** The value of some points, in paise. */
export const worth = (points: number, s: LoyaltySettings) => points * s.point_value;

async function paymentsOf(env: Env, invoiceId: string): Promise<Rec<Pay>[]> {
  return listAll<Pay>(env.DB, "payment", { parent: invoiceId });
}

const pointsIn = (p: Pay, s: LoyaltySettings) => {
  const m = POINTS_REF.exec(String(p.reference ?? "").trim());
  return m ? Number(m[1]) : Math.round(p.amount / s.point_value);
};

/**
 * Makes a bill's points rows add up to what they should: what it earned if
 * it's paid in full (once), nothing if it isn't any more, and the points
 * used on it matching its points payments. Writes only the difference.
 */
export async function syncBillPoints(env: Env, invoiceId: string, by: string | null = null, o: { paidNow?: boolean } = {}): Promise<number> {
  const s = await pointsLive(env);
  if (!s) return 0;
  const inv = await getRec<Inv>(env.DB, invoiceId, "invoice");
  if (!inv || !inv.data.party_id || (inv.data.party_entity && inv.data.party_entity !== "customer")) return 0;
  const customer = await getRec<Cust>(env.DB, inv.data.party_id, "customer");
  if (!customer) return 0;
  const [rows, pays] = await Promise.all([listAll<PointsRow>(env.DB, "points", { ref: inv.id }), paymentsOf(env, inv.id)]);
  const net = (k: string) => rows.filter((r) => r.data.kind === k).reduce((sum, r) => sum + (r.data.points ?? 0), 0);
  const today = todayOf(env);
  const label = inv.data.number || "a draft bill";
  let changes = 0;
  // Earned: once, when it's paid in full on or after the programme began.
  const earned = net("earn");
  const paid = o.paidNow || inv.data.status === "paid";
  if (paid && earned <= 0) {
    const last = pays.reduce((m, p) => (p.data.date > m ? p.data.date : m), "");
    const on = o.paidNow ? today : last || today;
    if (!s.started || on >= s.started) {
      const n = pointsFor(inv.data, s) - earned;
      if (n > 0) {
        await addPoints(env, { customer_id: customer.id, customer_name: customer.data.name, date: on > today ? today : on, kind: "earn", points: n, invoice_id: inv.id, note: `Earned on ${label}, paid in full` }, by);
        changes++;
      }
    }
  } else if (!paid && earned > 0) {
    await addPoints(env, { customer_id: customer.id, customer_name: customer.data.name, date: today, kind: "earn", points: -earned, invoice_id: inv.id, note: `Taken back: ${label} is no longer paid in full` }, by);
    changes++;
  }
  // Used: the points payments on it.
  const used = -pays.filter((p) => p.data.mode === "points").reduce((sum, p) => sum + pointsIn(p.data, s), 0);
  const diff = used - net("redeem");
  if (diff !== 0) {
    await addPoints(env, { customer_id: customer.id, customer_name: customer.data.name, date: today, kind: "redeem", points: diff, invoice_id: inv.id, note: diff < 0 ? `Used on ${label}` : `Given back: a points payment on ${label} was removed` }, by);
    changes++;
  }
  return changes;
}

/**
 * The bill rule for every payment (money.ts calls it before the payment is
 * saved): points only through usePoints, and a payment that settles the
 * bill earns its points straight away. syncBillPoints corrects anything
 * later, so a payment that then fails to save is put right on the next run.
 */
export async function pointsPaymentRule(env: Env, inv: Rec<Inv>, p: Record<string, unknown>): Promise<void> {
  if (p.mode === "points") {
    if (p.via !== "marketing") throw bad("Use points with the bill's Use points button, so the customer's balance is checked and kept.", "mode");
    if (!(await pointsLive(env))) throw bad("Loyalty points are switched off.", "mode");
  }
  const amount = Number(p.amount);
  if (Number.isInteger(amount) && amount > 0 && (inv.data.paid ?? 0) + amount >= (inv.amount ?? 0) && (await pointsLive(env))) await syncBillPoints(env, inv.id, null, { paidNow: true });
}

export interface PointsCheck {
  balance: number;
  /** The most points that can go on this bill now: the balance, the cap and what's left to pay. */
  usable: number;
  point_value: number;
  /** The most of the bill points may pay (paise), and how much they already have. */
  cap: number;
  used_here: number;
  reason: string | null;
}

/** What a customer can use on a bill now, and if nothing, why. */
export async function pointsCheck(env: Env, inv: Rec<Inv>, s: LoyaltySettings): Promise<PointsCheck> {
  const balance = inv.data.party_id ? await balanceOf(env, inv.data.party_id) : 0;
  const pays = await paymentsOf(env, inv.id);
  const usedHere = pays.filter((p) => p.data.mode === "points").reduce((sum, p) => sum + p.data.amount, 0);
  const total = inv.amount ?? 0;
  const cap = Math.floor((total * s.max_pct) / 100);
  const due = inv.data.status === "draft" ? total - (inv.data.paid ?? 0) : Math.max(0, total - (inv.data.paid ?? 0));
  const room = Math.max(0, Math.min(cap - usedHere, due));
  const usable = Math.max(0, Math.min(balance, Math.floor(room / s.point_value)));
  const reason =
    !inv.data.party_id ? "Choose the customer on the bill first."
    : ["cancelled", "paid"].includes(inv.data.status) ? `This bill is ${inv.data.status}.`
    : balance <= 0 ? "They have no points to use."
    : balance < s.min_balance ? `Points can be used once a customer has ${plural(s.min_balance, "point")}; they have ${balance}.`
    : usable <= 0 ? (cap - usedHere <= 0 ? `Points already pay the most they can on this bill: ${s.max_pct}% of it, ${money(cap)}.` : "Nothing is left to pay on this bill.")
    : null;
  return { balance, usable: reason ? 0 : usable, point_value: s.point_value, cap, used_here: usedHere, reason };
}

/** Pays part of a bill with the customer's points: checked against their balance, the smallest balance and the cap. */
export async function usePoints(env: Env, invoiceId: string, points: number, by: string | null): Promise<{ payment: Rec<Pay>; balance: number }> {
  const s = await pointsLive(env);
  if (!s) throw new HttpError(409, "Loyalty points are switched off.");
  if (!Number.isInteger(points) || points <= 0) throw bad("Enter the number of points to use, a whole number.", "points");
  const inv = await mustGet<Inv>(env.DB, invoiceId, "invoice");
  if (inv.data.link_id && inv.data.status === "draft") throw new HttpError(409, "Points go on a custom order's bill once it's issued, at delivery.");
  const check = await pointsCheck(env, inv, s);
  if (check.reason) throw new HttpError(409, check.reason);
  if (points > check.balance) throw bad(`They have ${plural(check.balance, "point")}, fewer than ${points}.`, "points");
  if (points > check.usable) throw bad(`At most ${plural(check.usable, "point")} (${money(worth(check.usable, s))}) can go on this bill: points pay up to ${s.max_pct}% of a bill.`, "points");
  const payment = await recordPayment(env, inv.id, { amount: worth(points, s), mode: "points", reference: `${points} points`, note: `Loyalty points, ${money(s.point_value)} each`, via: "marketing" }, by);
  await syncBillPoints(env, inv.id, by);
  return { payment, balance: await balanceOf(env, inv.data.party_id) };
}

/** A change by hand, with the reason (owner and accounts). A balance never goes below zero. */
export async function adjustPoints(env: Env, customerId: string, points: number, note: string, by: string | null): Promise<{ row: Rec<PointsRow>; balance: number }> {
  if (!Number.isInteger(points) || points === 0 || Math.abs(points) > 1_000_000) throw bad("Enter the points to add, or take away with a minus sign: a whole number, not 0.", "points");
  const why = note.trim();
  if (why.length < 3) throw bad("Say why the points change, for the record.", "note");
  if (why.length > 200) throw bad("Keep the note to 200 characters.", "note");
  const customer = await mustGet<Cust>(env.DB, customerId, "customer");
  const balance = await balanceOf(env, customer.id);
  if (balance + points < 0) throw bad(`${customer.data.name} has ${plural(balance, "point")}, so at most ${balance} can be taken away.`, "points");
  const row = await addPoints(env, { customer_id: customer.id, customer_name: customer.data.name, date: todayOf(env), kind: "adjust", points, invoice_id: "", note: why }, by);
  return { row, balance: balance + points };
}

/**
 * Expires points older than the setting's months, oldest first: whatever
 * of the points earned up to the cut-off hasn't been used, expired or taken
 * back since. Running it twice expires nothing more.
 */
export async function expirePoints(env: Env): Promise<number> {
  const s = await pointsLive(env);
  if (!s || s.expiry_months <= 0) return 0;
  const today = todayOf(env);
  const cutoff = addMonths(today, -s.expiry_months);
  const rows = await env.DB.prepare(
    `SELECT parent_id AS id, SUM(CASE WHEN p > 0 AND day <= ? THEN p ELSE 0 END) AS old, SUM(CASE WHEN p < 0 THEN -p ELSE 0 END) AS gone, SUM(p) AS bal
     FROM (SELECT parent_id, day, CAST(json_extract(data, '$.points') AS INTEGER) AS p FROM records WHERE entity = 'points' AND deleted_at IS NULL) GROUP BY parent_id`,
  )
    .bind(cutoff)
    .all<{ id: string; old: number; gone: number; bal: number }>();
  let n = 0;
  for (const r of rows.results) {
    const expire = Math.min(Number(r.bal), Number(r.old) - Number(r.gone));
    if (expire <= 0) continue;
    await addPoints(env, { customer_id: r.id, date: today, kind: "expire", points: -expire, invoice_id: "", note: `Earned on or before ${cutoff} and not used within ${plural(s.expiry_months, "month")}` }, null);
    n++;
  }
  return n;
}

/** Bills changed lately, and bills whose points may need taking back: their rows made to match (the hourly job). */
export async function syncRecent(env: Env): Promise<number> {
  if (!(await pointsLive(env))) return 0;
  const since = new Date(Date.now() - 3 * 86_400_000).toISOString();
  const recent = await env.DB.prepare("SELECT id FROM records WHERE entity = 'invoice' AND deleted_at IS NULL AND updated_at >= ? AND status IN ('paid', 'part_paid', 'issued', 'cancelled') LIMIT 500").bind(since).all<{ id: string }>();
  const earnedUnpaid = await env.DB.prepare(
    "SELECT DISTINCT p.ref_id AS id FROM records p JOIN records i ON i.id = p.ref_id WHERE p.entity = 'points' AND p.deleted_at IS NULL AND p.ref_id IS NOT NULL AND (i.status IS NULL OR i.status != 'paid' OR i.deleted_at IS NOT NULL) LIMIT 500",
  ).all<{ id: string }>();
  let n = 0;
  for (const id of new Set([...recent.results, ...earnedUnpaid.results].map((r) => r.id))) n += await syncBillPoints(env, id);
  return n;
}

export interface BillPoints {
  /** Points the bill has earned so far (0 until it's paid in full), and would earn at today's settings. */
  earned: number;
  will_earn: number;
  used: number;
  basis: LoyaltySettings["basis"];
  /** The customer's balance and what they can use on it now. */
  check: PointsCheck;
}

/** The points block on a bill's page (money.ts billView), or null when points are off. */
export async function billPoints(env: Env, inv: Rec<Inv>): Promise<BillPoints | null> {
  const s = await pointsLive(env);
  if (!s || !inv.data.party_id) return null;
  await syncBillPoints(env, inv.id);
  const rows = await listAll<PointsRow>(env.DB, "points", { ref: inv.id });
  const sum = (k: string) => rows.filter((r) => r.data.kind === k).reduce((t, r) => t + (r.data.points ?? 0), 0);
  return { earned: sum("earn"), will_earn: pointsFor(inv.data, s), used: -sum("redeem"), basis: s.basis, check: await pointsCheck(env, await mustGet<Inv>(env.DB, inv.id, "invoice"), s) };
}

export interface CustomerPoints {
  balance: number;
  value: number;
  point_value: number;
  on: boolean;
  expiry_months: number;
  /** Points that expire at the next monthly run if they're not used, and when. */
  expiring: { points: number; on: string } | null;
  offers_ok: boolean;
  /** The day they replied STOP, while they haven't written START since. */
  stopped: string | null;
  history: { id: string; date: string; kind: string; points: number; note: string; invoice_id: string; invoice_number: string }[];
}

/** A customer's balance and history (their page in the app, and their own page on the website). */
export async function customerPoints(env: Env, customerId: string, stopped: string | null = null): Promise<CustomerPoints> {
  const s = await loyaltyOf(env);
  const [customer, rows] = await Promise.all([mustGet<Cust & { offers_ok?: boolean }>(env.DB, customerId, "customer"), listAll<PointsRow>(env.DB, "points", { parent: customerId, sort: "-day", limit: 200 })]);
  const balance = rows.reduce((t, r) => t + (r.data.points ?? 0), 0);
  const invIds = [...new Set(rows.map((r) => r.data.invoice_id).filter(Boolean))];
  const numbers = new Map<string, string>();
  if (invIds.length) {
    const r = await env.DB.prepare("SELECT id, json_extract(data, '$.number') AS n FROM records WHERE entity = 'invoice' AND id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(invIds)).all<{ id: string; n: string }>();
    for (const x of r.results) numbers.set(x.id, x.n ?? "");
  }
  // What expires at the start of next month if not used (the job runs on the 1st).
  let expiring: CustomerPoints["expiring"] = null;
  if (s.expiry_months > 0 && balance > 0) {
    const today = todayOf(env);
    const next = addMonths(`${today.slice(0, 7)}-01`, 1);
    const cutoff = addMonths(next, -s.expiry_months);
    const old = rows.filter((r) => r.data.points > 0 && r.data.date <= cutoff).reduce((t, r) => t + r.data.points, 0);
    const gone = rows.filter((r) => r.data.points < 0).reduce((t, r) => t - r.data.points, 0);
    const n = Math.min(balance, old - gone);
    if (n > 0) expiring = { points: n, on: next };
  }
  rows.sort((a, b) => (b.data.date + b.created_at).localeCompare(a.data.date + a.created_at));
  return {
    balance,
    value: worth(balance, s),
    point_value: s.point_value,
    on: s.on,
    expiry_months: s.expiry_months,
    expiring,
    offers_ok: customer.data.offers_ok === true,
    stopped,
    history: rows.slice(0, 50).map((r) => ({ id: r.id, date: r.data.date, kind: r.data.kind, points: r.data.points, note: r.data.note, invoice_id: r.data.invoice_id, invoice_number: numbers.get(r.data.invoice_id) ?? "" })),
  };
}
