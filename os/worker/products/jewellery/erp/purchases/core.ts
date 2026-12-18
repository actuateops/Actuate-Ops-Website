// Purchases and suppliers: the records' shapes, and the plain-software rules
// every route uses. Line checks (weights in whole milligrams, net no more
// than gross, money in whole paise), each line's amount and the bill's
// subtotal, GST and total, all worked out here and never taken from the
// browser. What a bill still owes in money and in metal, and its status.
//
// "On metal terms": a bullion line with no rate. The supplier gave the metal
// and is owed the same weight of that purity back (the "metal account" the
// trade keeps), so the line's amount is only their charges, if any.
import { addDays, daysBetween } from "../../../../../shared/dates.ts";
import { CATEGORIES } from "../../../../../shared/products/jewellery/entities.ts";
import { PURCHASE_KINDS } from "../../../../../shared/products/jewellery/erp.ts";
import { isPurity, PURITY_KEYS, purityOf, type PurityKey } from "../../../../../shared/products/jewellery/pricing.ts";
import type { Rec } from "../../../../../shared/schema.ts";
import { bad } from "../../../../http.ts";
import type { JewellerySettings } from "../../core.ts";

export interface Supplier {
  name: string;
  kind: string;
  contact: string;
  phone: string;
  email: string;
  gstin: string;
  pan: string;
  address: string;
  terms_days: number | null;
  /** Metal the studio owes the supplier, by purity, in mg (positive: the studio owes). */
  metal: Partial<Record<PurityKey, number>> | null;
  notes: string;
}

export interface PurchaseLine {
  id: string;
  desc: string;
  category: string;
  purity: string;
  gross: number | null;
  net: number | null;
  rate: number | null;
  making: number | null;
  stones: number | null;
  amount: number;
  tag: string;
}

export interface PayEntry {
  id: string;
  date: string;
  amount: number;
  mode: string;
  reference: string;
  by: string | null;
  at: string;
}

export interface MetalEntry {
  id: string;
  date: string;
  purity: PurityKey;
  /** Milligrams of that purity. */
  weight: number;
  note: string;
  by: string | null;
  at: string;
}

export type PurchaseKind = "bullion" | "finished" | "stones" | "other";
export type PurchaseStatus = "draft" | "received" | "part_paid" | "paid" | "cancelled";

export interface Purchase {
  number: string;
  supplier_id: string;
  supplier_name: string;
  bill_no: string;
  date: string;
  kind: PurchaseKind;
  branch_id: string;
  lines: PurchaseLine[];
  subtotal: number;
  tax: number;
  total: number;
  paid: number;
  payments: PayEntry[] | null;
  metal_given: MetalEntry[] | null;
  due: string;
  notes: string;
  status: PurchaseStatus;
}

export type P = Rec<Purchase>;
export type S = Rec<Supplier>;

/** Bills that count: received, and not cancelled. */
export const RECEIVED: PurchaseStatus[] = ["received", "part_paid", "paid"];
export const isReceived = (p: Purchase) => RECEIVED.includes(p.status);

/** GST rates the owner can choose on "other" purchases (packing, tools, services). */
export const OTHER_GST_RATES = [0, 5, 12, 18, 28];
export const DEFAULT_OTHER_GST = 18;
/** A single cash payment above this to one supplier in a day isn't allowed as a business expense (Income Tax Act, section 40A(3)). */
export const CASH_EXPENSE_LIMIT = 1_000_000;
/** Ways the studio pays a supplier. */
export const SUPPLIER_PAY_MODES = ["bank", "upi", "cheque", "cash", "card"];

export const isPurchaseKind = (v: unknown): v is PurchaseKind => typeof v === "string" && PURCHASE_KINDS.some((k) => k.value === v);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const isDay = (v: unknown): v is string => typeof v === "string" && DATE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

/** The GST rate on a purchase: the studio's jewellery rate on bullion, jewellery and stones; the owner's choice on anything else. */
export function gstRateFor(kind: PurchaseKind, s: JewellerySettings, given?: unknown): number {
  if (kind !== "other") return s.gst.jewellery;
  if (given === undefined || given === null || given === "") return DEFAULT_OTHER_GST;
  const r = Number(given);
  if (!OTHER_GST_RATES.includes(r)) throw bad(`Choose the GST rate: ${OTHER_GST_RATES.map((x) => `${x}%`).join(", ")}.`, "gst_rate");
  return r;
}

/** The rate a saved purchase was taxed at (an "other" purchase keeps the owner's choice in its tax). */
export function savedGstRate(p: Pick<Purchase, "kind" | "subtotal" | "tax">, s: JewellerySettings): number {
  if (p.kind !== "other") return s.gst.jewellery;
  if (!p.subtotal) return DEFAULT_OTHER_GST;
  return OTHER_GST_RATES.find((r) => Math.round((p.subtotal * r) / 100) === p.tax) ?? DEFAULT_OTHER_GST;
}

export interface Totals {
  subtotal: number;
  tax: number;
  total: number;
}
export function totalsOf(lines: Pick<PurchaseLine, "amount">[], rate: number): Totals {
  const subtotal = lines.reduce((s, l) => s + l.amount, 0);
  const tax = Math.round((subtotal * rate) / 100);
  return { subtotal, tax, total: subtotal + tax };
}

/** The metal in a line, in money: net weight at the line's rate (paise a gram). */
export const metalValue = (net: number | null, rate: number | null) => (net && rate ? Math.round((net * rate) / 1000) : 0);
/** A bullion line on metal terms: no rate, so the metal is owed back, not paid for. */
export const onMetalTerms = (kind: PurchaseKind, l: Pick<PurchaseLine, "rate" | "net">) => kind === "bullion" && !l.rate && (l.net ?? 0) > 0;

const MAX_MG = 100_000_000;
const MAX_PAISE = 100_000_000_000;

/**
 * Checks a purchase's lines and works out each one's amount: the metal at
 * its rate plus making and stones, or the amount entered when there's no
 * breakdown. With `strict` off (the live total while someone types), the
 * first problem is returned instead of thrown and incomplete lines still count.
 */
export function cleanLines(kind: PurchaseKind, raw: unknown, strict: boolean, keep: PurchaseLine[] = []): { lines: PurchaseLine[]; problem: string | null } {
  let problem: string | null = null;
  const fail = (msg: string) => {
    if (strict) throw bad(msg, "lines");
    problem ??= msg;
  };
  if (!Array.isArray(raw)) {
    fail("Add the bill's items.");
    return { lines: [], problem };
  }
  if (raw.length > 100) throw bad("A purchase can have 100 items at most. Split it into two.", "lines");
  if (!raw.length) fail("Add at least one item from the bill.");
  const lines: PurchaseLine[] = [];
  for (const [i, row] of raw.entries()) {
    const n = `Item ${i + 1}`;
    const r = (row && typeof row === "object" ? row : {}) as Record<string, unknown>;
    const whole = (v: unknown, what: string, max: number, unit: "mg" | "paise"): number | null => {
      if (v === undefined || v === null || v === "") return null;
      const x = typeof v === "number" ? v : Number(v);
      if (!Number.isFinite(x) || !Number.isInteger(x) || x < 0 || x > max) {
        fail(unit === "mg" ? `${n}: enter the ${what} in whole milligrams (10.250 g is 10250).` : `${n}: the ${what} must be whole paise, and not less than nothing.`);
        return null;
      }
      return x;
    };
    const desc = String(r.desc ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
    if (!desc) fail(`${n}: say what it is, like "22K temple necklace".`);
    let category = typeof r.category === "string" ? r.category : "";
    if (category && !CATEGORIES.some((c) => c.value === category)) {
      fail(`${n}: choose the category from the list.`);
      category = "";
    }
    let purity = typeof r.purity === "string" ? r.purity : "";
    if (purity && !isPurity(purity)) {
      fail(`${n}: choose the metal from the list.`);
      purity = "";
    }
    let gross = whole(r.gross, "gross weight", MAX_MG, "mg");
    let net = whole(r.net, "net weight", MAX_MG, "mg");
    const rate = whole(r.rate, "rate", MAX_PAISE, "paise");
    const making = whole(r.making, "making", MAX_PAISE, "paise");
    const stones = whole(r.stones, "stones' value", MAX_PAISE, "paise");
    const entered = whole(r.amount, "amount", MAX_PAISE, "paise");
    if (kind === "finished") {
      if (!category) fail(`${n}: choose the category, so the piece is filed in the catalogue.`);
      if (!purity) fail(`${n}: choose the metal.`);
      if (!gross) fail(`${n}: enter the gross weight.`);
      if (gross && net === null) net = gross;
    }
    if (kind === "bullion") {
      if (!purity) fail(`${n}: choose the metal.`);
      if (!net && !gross) fail(`${n}: enter the weight.`);
      if (net === null && gross) net = gross;
      if (gross === null && net) gross = net;
    }
    if (gross !== null && net !== null && net > gross) fail(`${n}: the net weight can't be more than the gross weight.`);
    const computed = metalValue(net, rate) + (making ?? 0) + (stones ?? 0);
    const amount = computed > 0 ? computed : (entered ?? 0);
    const metalTerms = kind === "bullion" && !rate && (net ?? 0) > 0;
    if (!amount && !metalTerms) fail(kind === "bullion" ? `${n}: enter the rate a gram, or leave it empty if the metal is on metal terms (you'll give the same weight back).` : `${n}: enter the amount.`);
    const id = typeof r.id === "string" && /^[A-Za-z0-9_-]{1,24}$/.test(r.id) ? r.id : crypto.randomUUID().replace(/-/g, "").slice(0, 12);
    lines.push({ id, desc, category, purity, gross, net, rate, making, stones, amount, tag: keep.find((k) => k.id === id)?.tag ?? "" });
  }
  return { lines, problem };
}

export const paymentsOf = (p: Purchase) => p.payments ?? [];
export const metalGivenOf = (p: Purchase) => p.metal_given ?? [];
export const owedOn = (p: Purchase) => (isReceived(p) ? Math.max(0, p.total - (p.paid ?? 0)) : 0);

/** Metal a bill still owes the supplier, by purity (bullion on metal terms, less metal given against it). */
export function metalOwedOn(p: Purchase): Partial<Record<PurityKey, number>> {
  if (!isReceived(p) || p.kind !== "bullion") return {};
  const out: Partial<Record<PurityKey, number>> = {};
  for (const l of p.lines) if (onMetalTerms(p.kind, l) && isPurity(l.purity)) out[l.purity] = (out[l.purity] ?? 0) + (l.net ?? 0);
  for (const g of metalGivenOf(p)) out[g.purity] = (out[g.purity] ?? 0) - g.weight;
  for (const k of Object.keys(out) as PurityKey[]) if (!out[k] || out[k]! <= 0) delete out[k];
  return out;
}
/** Metal taken on metal terms on a bill, by purity, before anything was given back. */
export function metalTakenOn(p: Purchase): Partial<Record<PurityKey, number>> {
  const out: Partial<Record<PurityKey, number>> = {};
  if (p.kind !== "bullion") return out;
  for (const l of p.lines) if (onMetalTerms(p.kind, l) && isPurity(l.purity)) out[l.purity] = (out[l.purity] ?? 0) + (l.net ?? 0);
  return out;
}

/** Received, partly paid or paid, from what's been paid and given. */
export function statusOf(p: Purchase): PurchaseStatus {
  if (p.status === "draft" || p.status === "cancelled") return p.status;
  const money = p.total - (p.paid ?? 0);
  const metal = Object.values(metalOwedOn({ ...p, status: "received" })).some((v) => (v ?? 0) > 0);
  if (money <= 0 && !metal) return "paid";
  if ((p.paid ?? 0) > 0 || metalGivenOf(p).length > 0) return "part_paid";
  return "received";
}

/** When a bill dated `date` is due, on the supplier's terms (30 days when they have none). */
export const dueFor = (date: string, s: Pick<Supplier, "terms_days"> | null) => addDays(date, Math.max(0, Math.min(365, Math.round(s?.terms_days ?? 30))));

export const isOverdue = (p: Purchase, today: string) => owedOn(p) > 0 && !!p.due && p.due < today;
export const daysLate = (p: Purchase, today: string) => (p.due ? daysBetween(p.due, today) : 0);

/** Metal by purity as a list, in the order purities are listed, without the empty ones. */
export const purityRows = (m: Partial<Record<PurityKey, number>>) => PURITY_KEYS.filter((k) => (m[k] ?? 0) !== 0).map((k) => ({ purity: k, label: purityOf(k).label, weight: m[k]! }));

export function addMetal(into: Partial<Record<PurityKey, number>>, from: Partial<Record<PurityKey, number>>): Partial<Record<PurityKey, number>> {
  for (const [k, v] of Object.entries(from) as [PurityKey, number][]) into[k] = (into[k] ?? 0) + v;
  return into;
}
