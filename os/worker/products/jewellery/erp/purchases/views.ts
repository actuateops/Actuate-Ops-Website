// What the purchase pages read: purchases as rows, a purchase in full, the
// suppliers with what's owed to each in money and metal, a supplier's page
// with their statement, and the studio's metal in hand by purity.
import { addDays, monthOf } from "../../../../../shared/dates.ts";
import { checkGstin, stateName, stateOfGstin, splitTax } from "../../../../../shared/gst.ts";
import { optionLabel } from "../../../../../shared/schema.ts";
import { CATEGORIES } from "../../../../../shared/products/jewellery/entities.ts";
import { PURCHASE_KINDS, PURCHASE_STATUSES, SUPPLIER_KINDS } from "../../../../../shared/products/jewellery/erp.ts";
import { grams, isPurity, PURITY_KEYS, purityOf, type PurityKey } from "../../../../../shared/products/jewellery/pricing.ts";
import { listAll } from "../../../../db.ts";
import { todayOf } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import { businessOf } from "../../../../settings.ts";
import { day, settingsOf, usersOf, userName, type Job, type OldGold, type Piece } from "../../core.ts";
import { cancelBlock, moduleOn, payModeLabel } from "./actions.ts";
import { addMetal, daysLate, isOverdue, isReceived, metalGivenOf, metalOwedOn, metalTakenOn, metalValue, onMetalTerms, owedOn, paymentsOf, purityRows, RECEIVED, savedGstRate, type P, type Purchase, type S, type Supplier } from "./core.ts";

const statusLabel = (s: string) => optionLabel(PURCHASE_STATUSES, s);
const statusTone = (s: string) => PURCHASE_STATUSES.find((x) => x.value === s)?.tone ?? "neutral";
const metalList = (m: Partial<Record<PurityKey, number>>) => purityRows(m).map((r) => ({ ...r, weight_label: grams(r.weight) }));

export interface Stores {
  on: boolean;
  items: { id: string; name: string; main: boolean }[];
}
/** The stores to receive at: none unless Stores is on and has some. */
export async function storesOf(env: Env): Promise<Stores> {
  if (!(await moduleOn(env, "branches"))) return { on: false, items: [] };
  const list = await listAll<{ name: string; main: boolean; status: string }>(env.DB, "branch", { sort: "title" });
  const items = list.filter((b) => (b.data.status ?? "open") !== "closed").map((b) => ({ id: b.id, name: b.data.name, main: !!b.data.main }));
  return { on: items.length > 0, items };
}

/** "3 pieces, 64.200 g", "1.000 kg of 24K", "Diamonds and rubies". */
function itemsLabel(p: Purchase): string {
  const n = p.lines.length;
  if (p.kind === "finished") {
    const g = p.lines.reduce((s, l) => s + (l.gross ?? 0), 0);
    return `${n} ${n === 1 ? "piece" : "pieces"}, ${grams(g)}`;
  }
  if (p.kind === "bullion") {
    const by: Partial<Record<PurityKey, number>> = {};
    for (const l of p.lines) if (isPurity(l.purity)) by[l.purity] = (by[l.purity] ?? 0) + (l.net ?? 0);
    return purityRows(by).map((r) => `${grams(r.weight)} of ${r.label}`).join(", ") || `${n} ${n === 1 ? "item" : "items"}`;
  }
  return n === 1 ? p.lines[0]!.desc : `${p.lines[0]?.desc ?? ""} and ${n - 1} more`;
}

export function purchaseRow(p: P, today: string, stores: Stores) {
  const d = p.data;
  const owed = owedOn(d);
  return {
    id: p.id,
    number: d.number,
    supplier_id: d.supplier_id,
    supplier_name: d.supplier_name,
    bill_no: d.bill_no,
    date: d.date,
    date_label: day(d.date, today),
    kind: d.kind,
    kind_label: optionLabel(PURCHASE_KINDS, d.kind),
    items_label: itemsLabel(d),
    subtotal: d.subtotal,
    tax: d.tax,
    total: d.total,
    paid: d.paid ?? 0,
    owed,
    metal_owed: metalList(metalOwedOn(d)),
    due: d.due,
    due_label: d.due ? day(d.due, today) : "",
    overdue: isOverdue(d, today),
    days_late: isOverdue(d, today) ? daysLate(d, today) : 0,
    status: d.status,
    status_label: statusLabel(d.status),
    tone: statusTone(d.status),
    store: stores.on ? (stores.items.find((s) => s.id === d.branch_id)?.name ?? null) : null,
  };
}
export type PurchaseRow = ReturnType<typeof purchaseRow>;

export interface ListFilters {
  supplier?: string;
  status?: string[];
  kind?: string;
  month?: string;
}

/** Purchases, newest first, filtered, with their totals, and the page's figures (owed, due this week, bought this month). */
export async function purchaseList(env: Env, f: ListFilters) {
  const today = todayOf(env);
  const [all, stores, suppliers] = await Promise.all([listAll<Purchase>(env.DB, "purchase", { sort: "-day" }), storesOf(env), listAll<Supplier>(env.DB, "supplier", { sort: "title" })]);
  const rows = all.map((p) => purchaseRow(p, today, stores));
  const items = rows.filter((r) => (!f.supplier || r.supplier_id === f.supplier) && (!f.status?.length || f.status.includes(r.status)) && (!f.kind || r.kind === f.kind) && (!f.month || monthOf(r.date) === f.month));
  const live = items.filter((r) => r.status !== "cancelled" && r.status !== "draft");
  const open = rows.filter((r) => r.owed > 0);
  const week = addDays(today, 7);
  const dueWeek = open.filter((r) => r.due && r.due <= week);
  const month = monthOf(today);
  const bought = rows.filter((r) => RECEIVED.includes(r.status as never) && monthOf(r.date) === month);
  const metal = all.reduce((m, p) => addMetal(m, metalOwedOn(p.data)), {});
  return {
    today,
    items,
    totals: { count: items.length, total: live.reduce((s, r) => s + r.total, 0), paid: live.reduce((s, r) => s + r.paid, 0), owed: live.reduce((s, r) => s + r.owed, 0) },
    stats: {
      owed: open.reduce((s, r) => s + r.owed, 0),
      owed_bills: open.length,
      owed_suppliers: new Set(open.map((r) => r.supplier_id)).size,
      due_week: dueWeek.reduce((s, r) => s + r.owed, 0),
      due_week_bills: dueWeek.length,
      overdue: open.filter((r) => r.overdue).reduce((s, r) => s + r.owed, 0),
      overdue_bills: open.filter((r) => r.overdue).length,
      bought_month: bought.reduce((s, r) => s + r.total, 0),
      bought_month_bills: bought.length,
      drafts: rows.filter((r) => r.status === "draft").length,
      metal_owed: metalList(metal),
    },
    months: [...new Set(rows.map((r) => monthOf(r.date)))].sort().reverse(),
    suppliers: suppliers.map((s) => ({ id: s.id, name: s.data.name })),
    stores,
  };
}

const gstOf = (g: string) => {
  if (!g) return { ok: false, missing: true, problem: "No GSTIN on file.", state: null as string | null };
  const c = checkGstin(g);
  return { ok: c.ok, missing: false, problem: c.ok ? null : (c.problem ?? null), state: c.ok && c.state ? stateName(c.state) : null };
};

export function supplierRow(s: S, bills: P[], today: string) {
  const mine = bills.filter((b) => b.data.supplier_id === s.id);
  const live = mine.filter((b) => isReceived(b.data));
  const open = live.filter((b) => owedOn(b.data) > 0);
  const metal = live.reduce((m, b) => addMetal(m, metalOwedOn(b.data)), {});
  const nextDue = open.map((b) => b.data.due).filter(Boolean).sort()[0] ?? "";
  const last = live.map((b) => b.data.date).sort().reverse()[0] ?? "";
  return {
    id: s.id,
    name: s.data.name,
    kind: s.data.kind,
    kind_label: optionLabel(SUPPLIER_KINDS, s.data.kind),
    contact: s.data.contact,
    phone: s.data.phone,
    gstin: s.data.gstin,
    gst: gstOf(s.data.gstin),
    terms_days: s.data.terms_days ?? 30,
    owed: open.reduce((sum, b) => sum + owedOn(b.data), 0),
    metal_owed: metalList(metal),
    open_bills: open.length,
    overdue_bills: open.filter((b) => isOverdue(b.data, today)).length,
    next_due: nextDue,
    next_due_label: nextDue ? day(nextDue, today) : "",
    last_purchase: last,
    last_purchase_label: last ? day(last, today) : "",
    bills: live.length,
  };
}
export type SupplierRow = ReturnType<typeof supplierRow>;

export async function supplierList(env: Env) {
  const today = todayOf(env);
  const [sups, bills] = await Promise.all([listAll<Supplier>(env.DB, "supplier", { sort: "title" }), listAll<Purchase>(env.DB, "purchase", { sort: "-day" })]);
  const items = sups.map((s) => supplierRow(s, bills, today));
  return { items, totals: { owed: items.reduce((s, x) => s + x.owed, 0), metal_owed: metalList(items.reduce((m, x) => addMetal(m, Object.fromEntries(x.metal_owed.map((r) => [r.purity, r.weight]))), {} as Partial<Record<PurityKey, number>>)) } };
}

/** A supplier's page: balances, their bills, payments, metal movements and a statement for a date range. */
export async function supplierPage(env: Env, s: S, from: string, to: string) {
  const today = todayOf(env);
  const [bills, stores, users] = await Promise.all([listAll<Purchase>(env.DB, "purchase", { ref: s.id, sort: "-day" }), storesOf(env), usersOf(env)]);
  const row = supplierRow(s, bills, today);
  const live = bills.filter((b) => isReceived(b.data));
  const payments = live.flatMap((b) => paymentsOf(b.data).map((x) => ({ id: x.id, date: x.date, date_label: day(x.date, today), amount: x.amount, mode: x.mode, mode_label: payModeLabel(x.mode), reference: x.reference, by: userName(users, x.by), purchase_id: b.id, number: b.data.number }))).sort((a, z) => z.date.localeCompare(a.date));
  const metal = live
    .flatMap((b) => [
      ...purityRows(metalTakenOn(b.data)).map((r) => ({ id: `${b.id}-t-${r.purity}`, date: b.data.date, kind: "taken" as const, purity: r.purity, label: r.label, weight: r.weight, weight_label: grams(r.weight), purchase_id: b.id, number: b.data.number, note: "Bought on metal terms" })),
      ...metalGivenOf(b.data).map((g) => ({ id: g.id, date: g.date, kind: "given" as const, purity: g.purity, label: purityOf(g.purity).label, weight: g.weight, weight_label: grams(g.weight), purchase_id: b.id, number: b.data.number, note: g.note })),
    ])
    .sort((a, z) => z.date.localeCompare(a.date))
    .map((x) => ({ ...x, date_label: day(x.date, today) }));
  // The statement: what was owed before `from`, then each bill and payment in the range, oldest first.
  const before = live.reduce((sum, b) => sum + (b.data.date < from ? b.data.total : 0) - paymentsOf(b.data).filter((x) => x.date < from).reduce((s2, x) => s2 + x.amount, 0), 0);
  const events = [
    ...live.filter((b) => b.data.date >= from && b.data.date <= to).map((b) => ({ date: b.data.date, kind: "bill" as const, what: `Bill ${b.data.bill_no || "without a number"} (${b.data.number})`, purchase_id: b.id, debit: b.data.total, credit: 0 })),
    ...payments.filter((x) => x.date >= from && x.date <= to).map((x) => ({ date: x.date, kind: "payment" as const, what: `Paid by ${x.mode_label.toLowerCase()}${x.reference ? `, ${x.reference}` : ""} (${x.number})`, purchase_id: x.purchase_id, debit: 0, credit: x.amount })),
  ].sort((a, z) => a.date.localeCompare(z.date) || (a.kind === "bill" ? -1 : 1));
  let bal = before;
  const lines = events.map((e, i) => {
    bal += e.debit - e.credit;
    return { id: `${e.date}-${i}`, ...e, date_label: day(e.date, today), balance: bal };
  });
  return {
    supplier: s,
    row,
    balance: { owed: row.owed, metal: row.metal_owed, overdue: live.filter((b) => isOverdue(b.data, today)).reduce((sum, b) => sum + owedOn(b.data), 0) },
    purchases: bills.map((b) => purchaseRow(b, today, stores)),
    payments,
    metal,
    statement: { from, to, opening: before, lines, bought: lines.reduce((s2, l) => s2 + l.debit, 0), paid: lines.reduce((s2, l) => s2 + l.credit, 0), closing: bal },
    today,
  };
}

/** One purchase in full: its lines with the pieces they made, GST, payments, metal, and what can be done next. */
export async function purchasePage(env: Env, p: P) {
  const today = todayOf(env);
  const d = p.data;
  const [sups, stores, users, s, business, pieces] = await Promise.all([listAll<Supplier>(env.DB, "supplier", { ids: [d.supplier_id] }), storesOf(env), usersOf(env), settingsOf(env), businessOf(env), listAll<Piece>(env.DB, "piece", { match: { purchase_id: p.id } })]);
  const sup = sups[0] ?? null;
  const rate = savedGstRate(d, s);
  const theirs = stateOfGstin(sup?.data.gstin);
  const ours = stateOfGstin(business.gstin);
  const same = !theirs || !ours || theirs === ours;
  const owed = owedOn(d);
  const block = isReceived(d) || d.status === "draft" ? await cancelBlock(env, p) : "It's already cancelled.";
  return {
    purchase: p,
    row: purchaseRow(p, today, stores),
    supplier: sup ? { id: sup.id, name: sup.data.name, phone: sup.data.phone, gstin: sup.data.gstin, gst: gstOf(sup.data.gstin), terms_days: sup.data.terms_days ?? 30, kind_label: optionLabel(SUPPLIER_KINDS, sup.data.kind) } : null,
    store: stores.on ? (stores.items.find((x) => x.id === d.branch_id) ?? null) : null,
    stores,
    lines: d.lines.map((l) => {
      const piece = l.tag ? pieces.find((x) => x.data.tag === l.tag) : undefined;
      return { ...l, category_label: l.category ? optionLabel(CATEGORIES, l.category) : "", purity_label: isPurity(l.purity) ? purityOf(l.purity).label : "", metal_value: metalValue(l.net, l.rate), metal_terms: onMetalTerms(d.kind, l), piece: piece ? { id: piece.id, status: piece.data.status } : null };
    }),
    gst: { rate, same_state: same, split: splitTax(d.subtotal, rate, same), claimable: !!sup?.data.gstin && gstOf(sup.data.gstin).ok, state: theirs ? stateName(theirs) : null },
    owed,
    metal_owed: metalList(metalOwedOn(d)),
    metal_taken: metalList(metalTakenOn(d)),
    payments: paymentsOf(d).map((x) => ({ ...x, date_label: day(x.date, today), mode_label: payModeLabel(x.mode), by_name: userName(users, x.by) })),
    metal_given: metalGivenOf(d).map((g) => ({ ...g, label: purityOf(g.purity).label, weight_label: grams(g.weight), date_label: day(g.date, today), by_name: userName(users, g.by) })),
    cancel_block: block,
    today,
  };
}

/**
 * The studio's metal in hand by purity, in mg, from what's recorded: bullion
 * received, less metal given to suppliers, less metal issued to craftsmen on
 * job work, plus metal they returned, plus old gold bought (its fine weight,
 * counted as 24K). Metal in finished pieces isn't in it.
 */
export async function metalInHand(env: Env) {
  const [bills, jobs, old] = await Promise.all([listAll<Purchase>(env.DB, "purchase", { status: RECEIVED }), listAll<Job>(env.DB, "job", { notStatus: ["cancelled"] }), listAll<OldGold>(env.DB, "oldgold", { notStatus: ["cancelled"] })]);
  const zero = () => Object.fromEntries(PURITY_KEYS.map((k) => [k, 0])) as Record<PurityKey, number>;
  const bought = zero();
  const given = zero();
  const issued = zero();
  const returned = zero();
  const oldGold = zero();
  const owed = zero();
  for (const b of bills) {
    if (b.data.kind === "bullion") for (const l of b.data.lines) if (isPurity(l.purity)) bought[l.purity] += l.net ?? 0;
    for (const g of metalGivenOf(b.data)) given[g.purity] += g.weight;
    for (const [k, v] of Object.entries(metalOwedOn(b.data)) as [PurityKey, number][]) owed[k] += v;
  }
  for (const j of jobs) {
    if (!isPurity(j.data.purity)) continue;
    issued[j.data.purity] += j.data.metal_issued ?? 0;
    returned[j.data.purity] += j.data.metal_returned ?? 0;
  }
  for (const o of old) oldGold.k24 += o.data.fine ?? 0;
  const rows = PURITY_KEYS.map((k) => {
    const inHand = bought[k] - given[k] - issued[k] + returned[k] + oldGold[k];
    return { purity: k, label: purityOf(k).label, metal: purityOf(k).metal, bought: bought[k], given: given[k], issued: issued[k], returned: returned[k], old_gold: oldGold[k], in_hand: inHand, in_hand_label: grams(inHand), owed_to_suppliers: owed[k], fine: Math.round((inHand * purityOf(k).fineness) / 1000) };
  }).filter((r) => r.bought || r.given || r.issued || r.returned || r.old_gold);
  const fineGold = rows.filter((r) => r.metal === "gold").reduce((s, r) => s + r.fine, 0);
  return {
    rows,
    fine_gold: fineGold,
    fine_gold_label: grams(fineGold),
    owed_to_suppliers: metalList(owed),
    about: "Bullion received, less metal given to suppliers and issued to craftsmen, plus metal they returned and old gold bought (its pure gold, counted as 24K). Metal already in finished pieces isn't counted, and there's no opening balance, so a purity can show less than nothing when more was issued than bought.",
  };
}

