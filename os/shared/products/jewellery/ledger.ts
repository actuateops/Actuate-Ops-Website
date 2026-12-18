// Jewellery OS's accounts and GST, the pure parts: the day book's kinds of
// entry and its totals, the cash close's sums, the metal ledger's opening,
// in, out and closing by purity, and the GST summary's maths (each bill
// row's tax split the way the invoice itself splits it, grouped by HSN and
// rate). No database here: the server gathers the records, these functions
// add them up, and the tests check the sums on their own.
//
// Units as everywhere: money in whole paise, weights in whole milligrams.
import { splitTax } from "../../gst.ts";
import { opts, type Option } from "../../schema.ts";
import { PURITY_KEYS, purityOf, type PurityKey } from "./pricing.ts";

// ---------- Day book ----------

export type DayBookKind = "bill" | "instalment" | "supplier" | "labour" | "refund";
export const DAYBOOK_KINDS = opts(["bill", "Bill payments"], ["instalment", "Savings plan instalments"], ["supplier", "Supplier payments"], ["labour", "Labour paid to craftsmen"], ["refund", "Online refunds"]);
/** Ways money moves in the day book: the ways of paying a bill, plus a gateway refund and labour paid with no way recorded. */
export const DAYBOOK_MODES: Option[] = [
  { value: "cash", label: "Cash" },
  { value: "upi", label: "UPI" },
  { value: "card", label: "Card" },
  { value: "bank", label: "Bank transfer" },
  { value: "cheque", label: "Cheque" },
  { value: "old_gold", label: "Old gold" },
  { value: "plan", label: "Savings plan" },
  { value: "gateway", label: "Payment gateway" },
  { value: "", label: "Not recorded" },
];
export const modeLabel = (m: string) => DAYBOOK_MODES.find((x) => x.value === m)?.label ?? m;
/** Old gold and savings plans settle a bill without new money coming in, so they're shown but not added to the money totals. */
export const NOT_MONEY = ["old_gold", "plan"];

export interface DayBookEntry {
  id: string;
  date: string;
  /** When it was recorded (ISO), for the order within a day. */
  at: string;
  kind: DayBookKind;
  dir: "in" | "out";
  mode: string;
  amount: number;
  /** False for old gold and savings plans used on a bill. */
  money: boolean;
  party: string;
  /** The bill, plan, purchase, job or order number. */
  ref: string;
  /** The record it links to. */
  entity: string;
  entity_id: string;
  parent_id?: string;
  /** The store ("" when stores aren't shown). */
  store: string;
  note: string;
}

export interface DayBookRow extends DayBookEntry {
  /** Money in less money out, from the first entry shown to this one. */
  running: number;
}

export interface DayBookTotals {
  money_in: number;
  money_out: number;
  net: number;
  /** Bills settled with old gold or a savings plan: not money. */
  settled_other: number;
  count: number;
  by_mode: { mode: string; label: string; in: number; out: number }[];
  by_kind: { kind: DayBookKind; label: string; amount: number; count: number }[];
}

export const sortEntries = (es: DayBookEntry[]) => [...es].sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at) || a.id.localeCompare(b.id));

/** The entries in date order with a running total of money in less money out. */
export function withRunning(es: DayBookEntry[]): DayBookRow[] {
  let run = 0;
  return sortEntries(es).map((e) => {
    if (e.money) run += e.dir === "in" ? e.amount : -e.amount;
    return { ...e, running: run };
  });
}

export function dayBookTotals(es: DayBookEntry[]): DayBookTotals {
  const money = es.filter((e) => e.money);
  const sum = (xs: DayBookEntry[]) => xs.reduce((s, e) => s + e.amount, 0);
  const money_in = sum(money.filter((e) => e.dir === "in"));
  const money_out = sum(money.filter((e) => e.dir === "out"));
  const by_mode = DAYBOOK_MODES.map((m) => ({ mode: m.value, label: m.label, in: sum(es.filter((e) => e.mode === m.value && e.dir === "in")), out: sum(es.filter((e) => e.mode === m.value && e.dir === "out")) })).filter((m) => m.in || m.out);
  const by_kind = DAYBOOK_KINDS.map((k) => {
    const of = es.filter((e) => e.kind === k.value);
    return { kind: k.value as DayBookKind, label: k.label, amount: sum(of), count: of.length };
  }).filter((k) => k.count > 0);
  return { money_in, money_out, net: money_in - money_out, settled_other: sum(es.filter((e) => !e.money)), count: es.length, by_mode, by_kind };
}

/** Money in and out each day from `from` to `to` (every day, empty ones too), for the chart. */
export function byDay(es: DayBookEntry[], days: string[]): { date: string; in: number; out: number }[] {
  const m = new Map(days.map((d) => [d, { date: d, in: 0, out: 0 }]));
  for (const e of es) {
    const d = m.get(e.date);
    if (!d || !e.money) continue;
    if (e.dir === "in") d.in += e.amount;
    else d.out += e.amount;
  }
  return [...m.values()];
}

const csvCell = (v: string) => (/[",\n\r]/.test(v) || /^[=+\-@]/.test(v) ? `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"` : v);
/** Rupees with two decimals, for spreadsheets. */
export const rupees = (paise: number) => (paise / 100).toFixed(2);
/** A CSV file (with a byte-order mark, so Excel reads ₹ and Indian names right). Cells starting with = + - @ are quoted so a spreadsheet never runs them. */
export function csv(head: string[], rows: (string | number)[][]): string {
  return `\uFEFF${[head, ...rows].map((r) => r.map((c) => csvCell(String(c))).join(",")).join("\n")}\n`;
}

// ---------- Cash close ----------

/** A difference bigger than this (either way) goes to "Needs a person": ₹500. */
export const CASH_ALERT = 50_000;

export interface CloseSums {
  opening: number;
  cash_in: number;
  cash_out: number;
  expected: number;
  counted: number;
  difference: number;
  /** More than ₹500 out either way. */
  alert: boolean;
}

/** Expected cash is the opening plus cash taken, less cash paid out; the difference is what was counted less that (negative: short). */
export function closeSums(o: { opening: number; cash_in: number; cash_out: number; counted: number }): CloseSums {
  const expected = o.opening + o.cash_in - o.cash_out;
  const difference = o.counted - expected;
  return { ...o, expected, difference, alert: Math.abs(difference) > CASH_ALERT };
}

// ---------- Metal ledger ----------

export type MetalKind = "bullion" | "old_gold" | "purchased" | "tagged" | "from_craftsmen" | "to_craftsmen" | "sold" | "to_suppliers";
export const METAL_IN: { kind: MetalKind; label: string }[] = [
  { kind: "bullion", label: "Bullion bought" },
  { kind: "old_gold", label: "Old gold taken in" },
  { kind: "purchased", label: "Pieces bought from suppliers" },
  { kind: "tagged", label: "Pieces tagged into stock by hand" },
  { kind: "from_craftsmen", label: "Back from craftsmen" },
];
export const METAL_OUT: { kind: MetalKind; label: string }[] = [
  { kind: "to_craftsmen", label: "Issued to craftsmen" },
  { kind: "sold", label: "Pieces sold (net weight)" },
  { kind: "to_suppliers", label: "Metal given to suppliers" },
];
const OUT_KINDS = new Set<MetalKind>(METAL_OUT.map((x) => x.kind));
export const isOut = (k: MetalKind) => OUT_KINDS.has(k);

export interface MetalMove {
  date: string;
  purity: PurityKey;
  kind: MetalKind;
  /** Milligrams of that purity, as weighed. */
  weight: number;
  /** Pure metal in it, when it was tested (old gold); otherwise worked out from the purity. */
  fine?: number;
}

export interface MetalRow {
  purity: PurityKey;
  label: string;
  metal: string;
  opening: number;
  in: number;
  out: number;
  closing: number;
  in_by: Partial<Record<MetalKind, number>>;
  out_by: Partial<Record<MetalKind, number>>;
  /** Pure metal in the closing weight. */
  closing_fine: number;
  /** Old gold's pure gold as tested, in the period. */
  old_gold_fine: number;
}

export const fineOf = (purity: PurityKey, weight: number) => Math.round((weight * purityOf(purity).fineness) / 1000);

/** Opening (everything before `from`), in and out from `from` to `to`, and closing, by purity. Moves after `to` are left out. */
export function metalLedger(moves: MetalMove[], from: string, to: string): MetalRow[] {
  return PURITY_KEYS.map((k) => {
    const mine = moves.filter((m) => m.purity === k && m.date <= to);
    const sign = (m: MetalMove) => (isOut(m.kind) ? -m.weight : m.weight);
    const opening = mine.filter((m) => m.date < from).reduce((s, m) => s + sign(m), 0);
    const now = mine.filter((m) => m.date >= from);
    const in_by: Partial<Record<MetalKind, number>> = {};
    const out_by: Partial<Record<MetalKind, number>> = {};
    for (const m of now) {
      const into = isOut(m.kind) ? out_by : in_by;
      into[m.kind] = (into[m.kind] ?? 0) + m.weight;
    }
    const inSum = Object.values(in_by).reduce((s, v) => s + (v ?? 0), 0);
    const outSum = Object.values(out_by).reduce((s, v) => s + (v ?? 0), 0);
    const closing = opening + inSum - outSum;
    const p = purityOf(k);
    return { purity: k, label: p.label, metal: p.metal, opening, in: inSum, out: outSum, closing, in_by, out_by, closing_fine: fineOf(k, closing), old_gold_fine: now.filter((m) => m.kind === "old_gold").reduce((s, m) => s + (m.fine ?? fineOf(k, m.weight)), 0) };
  }).filter((r) => r.opening || r.in || r.out);
}

// ---------- GST ----------

export interface TaxRowIn {
  hsn?: string;
  qty: number;
  rate: number;
  tax?: number | null;
}

export interface TaxRow {
  hsn: string;
  rate: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
}

/** Each row's taxable value and tax, the way invoiceTotals works them out (the discount shared by amount, tax per row). */
export function rowTaxes(rows: TaxRowIn[], discount: number, sameState: boolean): TaxRow[] {
  const lines = rows.map((r) => ({ r, amount: Math.round((Number(r.qty) || 0) * (Number(r.rate) || 0)) }));
  const subtotal = lines.reduce((s, l) => s + l.amount, 0);
  const disc = Math.min(Math.max(0, Math.round(discount || 0)), subtotal);
  return lines.map(({ r, amount }) => {
    const share = subtotal ? Math.round((amount * disc) / subtotal) : 0;
    const taxable = amount - share;
    const rate = Number(r.tax) || 0;
    const t = splitTax(taxable, rate, sameState);
    return { hsn: (r.hsn ?? "").trim(), rate, taxable, cgst: t.cgst, sgst: t.sgst, igst: t.igst };
  });
}

/** What an HSN or SAC code is, in the summary. */
export function hsnLabel(hsn: string): string {
  if (hsn === "7113") return "Jewellery";
  if (hsn === "7108") return "Gold bullion";
  if (hsn === "7106") return "Silver bullion";
  if (hsn === "7110") return "Platinum";
  if (hsn.startsWith("9988")) return "Job work on the customer's metal";
  if (hsn.startsWith("9968")) return "Delivery";
  if (!hsn) return "No HSN code on the row";
  return "Other";
}

export interface HsnGroup {
  hsn: string;
  label: string;
  rate: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  tax: number;
  bills: number;
}

export interface BillTax {
  id: string;
  b2b: boolean;
  rows: TaxRow[];
}

/** Rows grouped by HSN and rate, with the number of bills each appears on. */
export function hsnSummary(bills: BillTax[]): HsnGroup[] {
  const m = new Map<string, HsnGroup & { ids: Set<string> }>();
  for (const b of bills)
    for (const r of b.rows) {
      const key = `${r.hsn}|${r.rate}`;
      const g = m.get(key) ?? { hsn: r.hsn, label: hsnLabel(r.hsn), rate: r.rate, taxable: 0, cgst: 0, sgst: 0, igst: 0, tax: 0, bills: 0, ids: new Set<string>() };
      g.taxable += r.taxable;
      g.cgst += r.cgst;
      g.sgst += r.sgst;
      g.igst += r.igst;
      g.tax += r.cgst + r.sgst + r.igst;
      g.ids.add(b.id);
      g.bills = g.ids.size;
      m.set(key, g);
    }
  return [...m.values()].map(({ ids: _ids, ...g }) => g).sort((a, b) => b.taxable - a.taxable || a.hsn.localeCompare(b.hsn));
}

export interface TaxTotals {
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  tax: number;
  count: number;
}

export function taxTotals(bills: BillTax[]): TaxTotals {
  const t: TaxTotals = { taxable: 0, cgst: 0, sgst: 0, igst: 0, tax: 0, count: bills.length };
  for (const b of bills)
    for (const r of b.rows) {
      t.taxable += r.taxable;
      t.cgst += r.cgst;
      t.sgst += r.sgst;
      t.igst += r.igst;
      t.tax += r.cgst + r.sgst + r.igst;
    }
  return t;
}

/** GST in a refund, in proportion to the order it refunds (the order's GST over its total). */
export const taxInRefund = (amount: number, orderTax: number, orderTotal: number) => (orderTotal > 0 ? Math.round((amount * orderTax) / orderTotal) : 0);
