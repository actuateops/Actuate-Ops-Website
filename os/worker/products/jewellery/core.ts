// Jewellery OS's shared server pieces: its settings and their defaults, the
// day's rates, the calculator applied to pieces and orders with the studio's
// settings, the records' shapes, and small helpers the API, the WhatsApp
// pipeline, the jobs and the website all use.

import type { Rec } from "../../../shared/schema.ts";
import { DATE, TIME } from "../../../shared/schema.ts";
import { addDays, formatDate, formatTime, minutesOf, weekdayKey, WEEKDAYS, type Weekday } from "../../../shared/dates.ts";
import type { Hours } from "../../../shared/slots.ts";
import { money } from "../../../shared/format.ts";
import { optionLabel } from "../../../shared/schema.ts";
import { CATEGORIES, ORDER_STAGES } from "../../../shared/products/jewellery/entities.ts";
import { gramsShort, isPurity, priceIt, purityOf, PURITY_KEYS, stonesWeight, type Breakdown, type GstRates, type MakingRule, type PurityKey, type Rates, type StoneLine } from "../../../shared/products/jewellery/pricing.ts";
import { getRec, getSetting, listRecs } from "../../db.ts";
import { todayOf } from "../../context.ts";
import type { Env } from "../../env.ts";
import { bad, settingText } from "../../http.ts";

// ---------- Records ----------

export interface StoneRow {
  id?: string;
  type: string;
  count: number | null;
  carat: number | null;
  weight: number | null;
  value: number | null;
  note: string;
}

export interface Cust {
  name: string;
  phone: string;
  email: string;
  pan: string;
  form60: boolean;
  ring_size: string;
  preferences: string;
  occasions: { id: string; what: string; date: string; who: string; sent: string }[];
  greetings: boolean;
  language: string;
  address: string;
  source: string;
  notes: string;
}

export interface RateRow {
  date: string;
  k24: number | null;
  k22: number | null;
  k18: number | null;
  k14: number | null;
  silver: number | null;
  platinum: number | null;
  note: string;
  set_by: string;
  set_at: string;
}

export interface Piece {
  tag: string;
  name: string;
  category: string;
  style: string;
  purity: PurityKey;
  gross: number;
  stone_weight: number | null;
  net: number | null;
  making_kind: string;
  making_pct: number | null;
  making_amount: number | null;
  wastage: number | null;
  stones: StoneRow[];
  hallmarked: boolean;
  huid: string;
  certificate: string;
  occasions: string[];
  description: string;
  location: string;
  location_note: string;
  on_site: boolean;
  featured: boolean;
  photo: string;
  reserved_for: string;
  reserved_name: string;
  sold_on: string;
  invoice_id: string;
  status: string;
}

export interface Design {
  version: number;
  note: string;
  files: string[];
  parts: { label: string; weight: number }[];
  by: string;
  date: string;
  sent: string | null;
}

export interface StageDate {
  done?: string;
  planned?: string;
  by?: string;
  note?: string;
}

export interface Order {
  number: string;
  customer_id: string;
  customer_name: string;
  title: string;
  kind: string;
  category: string;
  style: string;
  brief: string;
  purity: PurityKey;
  weight_min: number | null;
  weight_max: number | null;
  making_kind: string;
  making_pct: number | null;
  making_amount: number | null;
  wastage: number | null;
  stones: StoneRow[];
  hallmark_pieces: number | null;
  own_metal: boolean;
  own_metal_weight: number | null;
  budget: number | null;
  occasion: string;
  needed_by: string;
  due: string;
  stage: string;
  stage_dates: Record<string, StageDate> | null;
  design: Design | null;
  approval: string;
  approved_name: string;
  approved_at: string;
  change_note: string;
  rate_locked: number | null;
  rate_locked_on: string;
  advance_pct: number | null;
  advance: number | null;
  invoice_id: string;
  designer: string;
  craftsman: string;
  enquiry_id: string;
  consultation_id: string;
  ready_told: string;
  final_weight: number | null;
  delivered_on: string;
  notes: string;
  status: string;
}

export interface Repair {
  number: string;
  customer_id: string;
  customer_name: string;
  item: string;
  purity: string;
  weight_in: number | null;
  weight_out: number | null;
  work: string[];
  details: string;
  size_from: string;
  size_to: string;
  quote: number | null;
  quote_ok: boolean;
  received: string;
  ready_by: string;
  craftsman_id: string;
  assigned: string;
  ready_told: string;
  delivered_on: string;
  invoice_id: string;
  notes: string;
  status: string;
}

export interface Craftsman {
  name: string;
  contact: string;
  phone: string;
  speciality: string[];
  rates: { id: string; work: string; unit: string; rate: number }[];
  wastage: number | null;
  address: string;
  notes: string;
  active: boolean;
}

export interface Job {
  number: string;
  craftsman_id: string;
  craftsman_name: string;
  work: string;
  description: string;
  order_id: string;
  repair_id: string;
  purity: PurityKey;
  metal_issued: number;
  stones: StoneRow[];
  issued: string;
  due: string;
  wastage: number | null;
  received_on: string;
  received_weight: number | null;
  stones_set: number | null;
  metal_returned: number | null;
  labour: number | null;
  labour_paid_on: string;
  notes: string;
  status: string;
}

export interface OldGold {
  number: string;
  customer_id: string;
  customer_name: string;
  date: string;
  items: { id: string; desc: string; gross: number; less: number | null; purity: PurityKey; fineness: number | null }[];
  method: string;
  deduction: number | null;
  rates: Partial<Rates> | null;
  gross: number | null;
  net: number | null;
  fine: number | null;
  value: number | null;
  used: number | null;
  invoice_id: string;
  order_id: string;
  notes: string;
  status: string;
}

export interface Instalment {
  id: string;
  n: number;
  due: string;
  paid_on: string;
  amount: number | null;
  mode: string;
  reference: string;
  reminded: string;
}

export interface Plan {
  number: string;
  customer_id: string;
  customer_name: string;
  scheme: string;
  monthly: number;
  months: number;
  bonus: number | null;
  start: string;
  maturity: string;
  instalments: Instalment[];
  paid: number | null;
  redeemed_on: string;
  invoice_id: string;
  notes: string;
  status: string;
}

export interface Consult {
  customer_id: string;
  name: string;
  phone: string;
  start: string;
  end: string;
  mode: "studio" | "video";
  host: string;
  topic: string;
  brief: string;
  video_link: string;
  source: string;
  enquiry_id: string;
  order_id: string;
  notes: string;
  status: string;
}

export interface Enquiry {
  name: string;
  phone: string;
  customer_id: string;
  kind: string;
  message: string;
  brief: string;
  category: string;
  purity: string;
  budget: number | null;
  needed_by: string;
  occasion: string;
  photos: string[] | null;
  source: string;
  consultation_id: string;
  order_id: string;
  notes: string;
  status: string;
}

export interface Sale {
  invoice_id: string;
  date: string;
  customer_id: string;
  customer_name: string;
  source: string;
  piece_id: string;
  order_id: string;
  repair_id: string;
  desc: string;
  category: string;
  purity: string;
  net: number | null;
  rate: number | null;
  metal: number | null;
  wastage: number | null;
  making: number | null;
  stones: number | null;
  hallmark: number | null;
  value: number | null;
  tax: number | null;
  total: number | null;
  own_metal: boolean;
}

// ---------- Settings ----------

export type Style = "plain" | "studio" | "polki";

export interface TeamCard {
  name: string;
  title: string;
  about: string;
}

export interface JewellerySettings {
  /** Purities the studio sells and sets rates for. */
  purities: PurityKey[];
  /** The usual making charge for each category. */
  making: Record<string, MakingRule>;
  /** The making range customers are told for each kind of work, percent. */
  styles: Record<Style, [number, number]>;
  /** The usual wastage, percent of the weight (0 for none). */
  wastage: number;
  /** Hallmarking, paise a piece. */
  hallmark: number;
  /** Old gold's melting deduction, percent. */
  old_gold_deduction: number;
  gst: GstRates;
  /** Opening hours. */
  hours: Hours;
  /** Design consultations: when, how long and with whom. */
  consult: { hours: Hours; minutes: number; host: string; video: boolean };
  /** The advance on a custom order, percent. */
  advance_pct: number;
  /** What customers are told: custom orders take 3 to 5 weeks, repairs 3 to 7 days. */
  order_weeks: [number, number];
  repair_days: [number, number];
  /** Bills above this need a PAN or Form 60 (paise). */
  pan_limit: number;
  /** Cash of this much or more on one bill isn't accepted (paise). */
  cash_limit: number;
  /** Savings plans: the usual months and bonus, and the note on their legal set-up. */
  plan: { months: number; bonus_months: number; note: string };
  /** Who the website and customers' pages show, in this order. Empty: the team list's names and roles. */
  team: TeamCard[];
}

export const PLAN_NOTE =
  "Savings plans are regulated, and the rules depend on how your business is set up (a company, a partnership or a proprietor each has its own). Check the plan's terms, its length and the bonus with your CA or lawyer before you offer it, and keep the terms in writing for each customer.";

const week = (sessions: [string, string][], closed: Weekday[] = []): Hours => Object.fromEntries(WEEKDAYS.map((d) => [d, closed.includes(d) ? [] : sessions])) as Hours;

export const DEFAULT_JEWELLERY: JewellerySettings = {
  purities: [...PURITY_KEYS],
  making: {
    necklace: { kind: "percent", value: 15 },
    earrings: { kind: "percent", value: 15 },
    ring: { kind: "percent", value: 12 },
    bangle: { kind: "percent", value: 10 },
    bracelet: { kind: "percent", value: 12 },
    chain: { kind: "percent", value: 10 },
    pendant: { kind: "percent", value: 15 },
    mangalsutra: { kind: "percent", value: 12 },
    nose_pin: { kind: "flat", value: 50_000 },
    silver: { kind: "per_gram", value: 4000 },
    other: { kind: "percent", value: 15 },
  },
  styles: { plain: [8, 12], studio: [12, 18], polki: [18, 22] },
  wastage: 0,
  hallmark: 4500,
  old_gold_deduction: 2,
  gst: { jewellery: 3, job_work: 5 },
  hours: week([["11:00", "20:30"]], ["sun"]),
  consult: { hours: week([["11:30", "19:30"]], ["sun"]), minutes: 45, host: "", video: true },
  advance_pct: 30,
  order_weeks: [3, 5],
  repair_days: [3, 7],
  pan_limit: 20_000_000,
  cash_limit: 20_000_000,
  plan: { months: 11, bonus_months: 1, note: PLAN_NOTE },
  team: [],
};

export const settingsOf = async (env: Env): Promise<JewellerySettings> => {
  const s = await getSetting<JewellerySettings>(env.DB, "jewellery", DEFAULT_JEWELLERY);
  return { ...s, making: { ...DEFAULT_JEWELLERY.making, ...s.making }, styles: { ...DEFAULT_JEWELLERY.styles, ...s.styles }, gst: { ...DEFAULT_JEWELLERY.gst, ...s.gst }, consult: { ...DEFAULT_JEWELLERY.consult, ...s.consult }, plan: { ...DEFAULT_JEWELLERY.plan, ...s.plan } };
};

const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const pct = (v: unknown, label: string, max = 100): number => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > max) throw bad(`${label} must be a percentage from 0 to ${max}.`);
  return Math.round(n * 100) / 100;
};
const paise = (v: unknown, label: string, max = 1e11): number => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n > max) throw bad(`${label} must be whole paise.`);
  return n;
};
const whole = (v: unknown, label: string, lo: number, hi: number): number => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < lo || n > hi) throw bad(`${label} must be a whole number from ${lo} to ${hi}.`);
  return n;
};

export function cleanHours(v: unknown, label: string): Hours {
  const o = obj(v);
  const out: Hours = {};
  for (const d of WEEKDAYS) {
    const list = Array.isArray(o[d]) ? (o[d] as unknown[]) : [];
    if (list.length > 3) throw bad(`${label}: three sessions a day at most.`);
    out[d] = list.map((x) => {
      const [a, b] = Array.isArray(x) ? (x as unknown[]) : [];
      if (typeof a !== "string" || typeof b !== "string" || !TIME.test(a) || !TIME.test(b) || minutesOf(a) >= minutesOf(b)) throw bad(`${label}: each session needs a start and an end, like 11:00 to 20:30.`);
      return [a, b] as [string, string];
    });
  }
  return out;
}

export function cleanMaking(v: unknown, label: string): MakingRule {
  const o = obj(v);
  const kind = o.kind === "per_gram" || o.kind === "flat" ? o.kind : o.kind === "percent" ? "percent" : null;
  if (!kind) throw bad(`${label}: choose a percentage, an amount a gram or one amount.`);
  return { kind, value: kind === "percent" ? pct(o.value, label, 60) : paise(o.value, label, 1e9) };
}

export function validateSettings(v: Record<string, unknown>): JewellerySettings {
  const d = DEFAULT_JEWELLERY;
  const purities = Array.isArray(v.purities) ? [...new Set(v.purities.filter(isPurity))] : d.purities;
  if (!purities.length) throw bad("Choose at least one purity the studio sells.", "purities");
  const making: Record<string, MakingRule> = {};
  const m = obj(v.making ?? d.making);
  for (const c of CATEGORIES.map((x) => x.value)) making[c] = m[c] === undefined ? d.making[c]! : cleanMaking(m[c], `Making for ${optionLabel(CATEGORIES, c).toLowerCase()}`);
  const styles = {} as Record<Style, [number, number]>;
  const st = obj(v.styles ?? d.styles);
  for (const k of ["plain", "studio", "polki"] as Style[]) {
    const r = Array.isArray(st[k]) ? (st[k] as unknown[]) : d.styles[k];
    const lo = pct(r[0], "A making range", 60);
    const hi = pct(r[1], "A making range", 60);
    if (lo > hi) throw bad("Each making range runs from the lower figure to the higher.", "styles");
    styles[k] = [lo, hi];
  }
  const gst = obj(v.gst ?? d.gst);
  const consult = obj(v.consult ?? d.consult);
  const plan = obj(v.plan ?? d.plan);
  const range = (x: unknown, fallback: [number, number], label: string, hi: number): [number, number] => {
    const r = Array.isArray(x) ? x : fallback;
    const a = whole(r[0], label, 1, hi);
    const b = whole(r[1], label, 1, hi);
    if (a > b) throw bad(`${label} runs from the shorter time to the longer.`);
    return [a, b];
  };
  const team = (Array.isArray(v.team) ? v.team : d.team).slice(0, 12).map((x) => {
    const t = obj(x);
    return { name: settingText(t.name, 80, "A team member's name", true), title: settingText(t.title, 80, "A team member's title"), about: settingText(t.about, 160, "A line about a team member") };
  });
  return {
    purities,
    making,
    styles,
    wastage: pct(v.wastage ?? d.wastage, "Wastage", 30),
    hallmark: paise(v.hallmark ?? d.hallmark, "The hallmarking charge", 10_000_000),
    old_gold_deduction: pct(v.old_gold_deduction ?? d.old_gold_deduction, "The melting deduction", 20),
    gst: { jewellery: pct(gst.jewellery ?? d.gst.jewellery, "GST on jewellery", 28), job_work: pct(gst.job_work ?? d.gst.job_work, "GST on job work", 28) },
    hours: cleanHours(v.hours ?? d.hours, "Opening hours"),
    consult: { hours: cleanHours(consult.hours ?? d.consult.hours, "Consultation times"), minutes: whole(consult.minutes ?? d.consult.minutes, "A consultation's length in minutes", 15, 180), host: settingText(consult.host ?? "", 80, "Who takes consultations"), video: consult.video !== false },
    advance_pct: pct(v.advance_pct ?? d.advance_pct, "The advance", 100),
    order_weeks: range(v.order_weeks, d.order_weeks, "How long custom orders take", 26),
    repair_days: range(v.repair_days, d.repair_days, "How long repairs take", 60),
    pan_limit: paise(v.pan_limit ?? d.pan_limit, "The PAN limit"),
    cash_limit: paise(v.cash_limit ?? d.cash_limit, "The cash limit"),
    plan: { months: whole(plan.months ?? d.plan.months, "A plan's months", 1, 60), bonus_months: pct(plan.bonus_months ?? d.plan.bonus_months, "The plan's bonus in months", 12), note: settingText(plan.note ?? d.plan.note, 1000, "The note on savings plans") || PLAN_NOTE },
    team,
  };
}

// ---------- Today's rates ----------

export const rateOf = (r: RateRow | null | undefined, k: PurityKey): number => (r?.[k] && r[k]! > 0 ? r[k]! : 0);
export const ratesOfRow = (r: RateRow | null | undefined): Rates => Object.fromEntries(PURITY_KEYS.map((k) => [k, rateOf(r, k)])) as Rates;

export async function ratesOn(env: Env, date: string): Promise<Rec<RateRow> | null> {
  return (await listRecs<RateRow>(env.DB, "rate", { from: date, to: date, sort: "-updated", limit: 1 })).items[0] ?? null;
}

/** The last rates set on or before a day. */
export async function lastRates(env: Env, onOrBefore: string): Promise<Rec<RateRow> | null> {
  return (await listRecs<RateRow>(env.DB, "rate", { to: onOrBefore, sort: "-day", limit: 1 })).items[0] ?? null;
}

export interface Current {
  /** Today's rates are set. */
  today: boolean;
  /** The day the rates are from ("" when none were ever set). */
  date: string;
  rates: Rates;
  rec: Rec<RateRow> | null;
  /** The rates before these, for the day's change. */
  before: Rates | null;
}

/** Today's rates once they're set, else the last ones (with `today` false). */
export async function currentRates(env: Env): Promise<Current> {
  const today = todayOf(env);
  const rec = await lastRates(env, today);
  const prev = rec ? await lastRates(env, addDays(rec.data.date, -1)) : null;
  return { today: rec?.data.date === today, date: rec?.data.date ?? "", rates: ratesOfRow(rec?.data), rec, before: prev ? ratesOfRow(prev.data) : null };
}

// ---------- The calculator, with the studio's settings ----------

/** A piece's or order's making rule: its own, else the category's usual (polki and temple work at the middle of its range). */
export function makingOf(s: JewellerySettings, d: { making_kind?: string; making_pct?: number | null; making_amount?: number | null; category?: string; style?: string }): MakingRule {
  if (d.making_kind === "percent" && typeof d.making_pct === "number") return { kind: "percent", value: d.making_pct };
  if ((d.making_kind === "per_gram" || d.making_kind === "flat") && typeof d.making_amount === "number") return { kind: d.making_kind, value: d.making_amount };
  if (d.style === "polki") {
    const [lo, hi] = s.styles.polki;
    return { kind: "percent", value: Math.round(((lo + hi) / 2) * 100) / 100 };
  }
  return s.making[d.category ?? "other"] ?? s.making.other ?? { kind: "percent", value: 15 };
}

export const stoneLines = (rows: StoneRow[] | null | undefined): StoneLine[] => (rows ?? []).map((r) => ({ type: r.type, count: r.count ?? 0, carat: r.carat, weight: r.weight, value: r.value ?? 0, note: r.note }));

/** Gold pieces are hallmarked: the charge is on each one. */
const hallmarkFor = (s: JewellerySettings, purity: PurityKey, pieces: number) => (purityOf(purity).metal === "gold" && pieces > 0 ? { pieces, each: s.hallmark } : null);

export const netOf = (p: Pick<Piece, "gross" | "stone_weight" | "net" | "stones">) => (p.net && p.net > 0 ? p.net : Math.max(0, p.gross - (p.stone_weight ?? stonesWeight(stoneLines(p.stones)))));

export function pricePiece(s: JewellerySettings, p: Piece, rates: Rates): Breakdown {
  return priceIt({
    purity: p.purity,
    net: netOf(p),
    rate: rates[p.purity] ?? 0,
    making: makingOf(s, p),
    wastage: p.wastage ?? s.wastage,
    stones: stoneLines(p.stones),
    hallmark: hallmarkFor(s, p.purity, p.hallmarked === false ? 0 : 1),
    gst: s.gst,
  });
}

/** An order's weight for its quote: the final weight once weighed, else the middle of its range. */
export function orderWeight(o: Pick<Order, "weight_min" | "weight_max" | "final_weight">): number {
  if (o.final_weight && o.final_weight > 0) return o.final_weight;
  const a = o.weight_min ?? 0;
  const b = o.weight_max ?? 0;
  return a && b ? Math.round((a + b) / 2) : a || b;
}

/** "about 72 g" (the middle of the range), or the final weight once weighed. */
export function orderWeightLabel(o: Pick<Order, "weight_min" | "weight_max" | "final_weight">): string {
  if (o.final_weight && o.final_weight > 0) return gramsShort(o.final_weight);
  const w = orderWeight(o);
  return w ? `about ${gramsShort(w)}` : "";
}

/** "70 to 74 g", for the team. */
export function orderRangeLabel(o: Pick<Order, "weight_min" | "weight_max">): string {
  const a = o.weight_min ?? 0;
  const b = o.weight_max ?? 0;
  if (a && b && a !== b) return `${gramsShort(a).replace(" g", "")} to ${gramsShort(b)}`;
  return a || b ? gramsShort(a || b) : "";
}

/** An order's quote at a rate: the locked one, else today's. */
export function priceOrder(s: JewellerySettings, o: Order, rate: number): Breakdown {
  return priceIt({
    purity: o.purity,
    net: orderWeight(o),
    rate,
    making: makingOf(s, o),
    wastage: o.wastage ?? s.wastage,
    stones: stoneLines(o.stones),
    hallmark: hallmarkFor(s, o.purity, o.hallmark_pieces ?? 1),
    own_metal: o.own_metal === true,
    gst: s.gst,
  });
}

export interface OrderQuote {
  breakdown: Breakdown;
  rate: number;
  locked: boolean;
  /** The day of the rate: the day it was locked, or today's (or the last) rates' day. */
  rate_date: string;
  /** Today's rates aren't set and the rate isn't locked: the quote uses the last rates. */
  stale: boolean;
}

export async function quoteOrder(env: Env, o: Order, s?: JewellerySettings, cur?: Current): Promise<OrderQuote> {
  const set = s ?? (await settingsOf(env));
  if (o.rate_locked && o.rate_locked > 0) return { breakdown: priceOrder(set, o, o.rate_locked), rate: o.rate_locked, locked: true, rate_date: o.rate_locked_on, stale: false };
  const c = cur ?? (await currentRates(env));
  const rate = c.rates[o.purity] ?? 0;
  return { breakdown: priceOrder(set, o, rate), rate, locked: false, rate_date: c.date, stale: !c.today };
}

/** The advance asked for: the order's percentage of the estimate, to the nearest ₹1,000. */
export const advanceFor = (total: number, pctOf: number) => Math.round((total * pctOf) / 100 / 100_000) * 100_000;

// ---------- Stages ----------

export const STAGES = ORDER_STAGES.map((s) => s.value);
export const stageLabel = (k: string) => optionLabel(ORDER_STAGES, k);
export const stageIndex = (k: string) => STAGES.indexOf(k);
/** Stages the workshop works on. */
export const MAKING_STAGES = ["casting", "setting", "hallmarking", "polishing"];

// ---------- People and labels ----------

export async function customerByPhone(env: Env, phone: string): Promise<Rec<Cust> | null> {
  const row = await env.DB.prepare("SELECT id FROM records WHERE entity = 'customer' AND deleted_at IS NULL AND json_extract(data, '$.phone') = ? ORDER BY created_at LIMIT 1").bind(phone).first<{ id: string }>();
  return row ? getRec<Cust>(env.DB, row.id, "customer") : null;
}

export interface UserLite {
  id: string;
  name: string;
  role: string;
  phone: string;
}

export async function usersOf(env: Env): Promise<UserLite[]> {
  return (await env.DB.prepare("SELECT id, name, role, phone FROM users WHERE status = 'active' ORDER BY created_at").all<UserLite>()).results;
}

export const userName = (users: UserLite[], id: string | null | undefined) => users.find((u) => u.id === id)?.name ?? "";

/** "Sat 14 Nov", without the year when it's this year's. */
export const day = (date: string | null | undefined, today: string) => (date ? formatDate(date, { weekday: true, noYear: date.slice(0, 4) === today.slice(0, 4) }) : "");
/** "Sat 14 Nov at 12:30 pm". */
export const at = (when: string, today: string) => `${day(when.slice(0, 10), today)} at ${formatTime(when.slice(11, 16))}`;

/** Opening hours in a sentence: "Tuesday to Sunday, 11 am to 8:30 pm, closed on Mondays". */
export function hoursSentence(h: Hours): string {
  const names: Record<Weekday, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };
  const order: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
  const text = (d: Weekday) => (h[d] ?? []).map(([a, b]) => `${formatTime(a)} to ${formatTime(b)}`).join(" and ");
  // Rotate so the week starts on the first open day after a closed one (Tuesday when Monday is closed).
  const firstOpen = order.findIndex((d, i) => (h[d] ?? []).length && !(h[order[(i + 6) % 7]!] ?? []).length);
  const days = firstOpen > 0 ? [...order.slice(firstOpen), ...order.slice(0, firstOpen)] : order;
  const groups: { from: Weekday; to: Weekday; text: string }[] = [];
  for (const d of days) {
    const t = text(d);
    if (!t) continue;
    const last = groups[groups.length - 1];
    if (last && last.text === t && days.indexOf(d) === days.indexOf(last.to) + 1) last.to = d;
    else groups.push({ from: d, to: d, text: t });
  }
  const closed = order.filter((d) => !(h[d] ?? []).length);
  const open = groups.map((g) => (g.from === g.to ? `${names[g.from]}, ${g.text}` : `${names[g.from]} to ${names[g.to]}, ${g.text}`)).join("; ");
  if (!open) return "by appointment";
  return `${open}${closed.length && closed.length < 3 ? `, closed on ${closed.map((d) => `${names[d]}s`).join(" and ")}` : ""}`;
}

/** The open days in a few words: "Tuesday to Sunday". */
export function openDays(h: Hours): string {
  const s = hoursSentence(h);
  return s.split(",")[0] ?? s;
}

/** Is the studio open on a day? */
export const openOn = (h: Hours, date: string) => (h[weekdayKey(date)] ?? []).length > 0;

/** The day's opening time ("11:00"), or null when closed. */
export const opensAt = (h: Hours, date: string) => (h[weekdayKey(date)] ?? [])[0]?.[0] ?? null;

export const isDate = (v: unknown): v is string => typeof v === "string" && DATE.test(v);

/** "₹11,780 a gram". */
export const perGram = (paise: number) => `${money(paise)} a gram`;
