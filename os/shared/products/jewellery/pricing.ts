// Jewellery OS's price calculator: one set of rules for the back office,
// bills, WhatsApp and the website. Weights are whole milligrams, rates are
// paise a gram and money is whole paise. Each amount is rounded to the paisa
// where it's worked out, and GST is worked out line by line, the way the
// invoice works it out, so a quote and the bill made from it always agree.
//
// The worked example: a 10 g 22K chain at 10% making, with 22K at ₹11,780:
// gold 10 × ₹11,780 = ₹1,17,800; making ₹11,780; GST 3% on ₹1,29,580 =
// ₹3,887.40; about ₹1,33,467.

import { money } from "../../format.ts";

export type PurityKey = "k24" | "k22" | "k18" | "k14" | "silver" | "platinum";
export type Metal = "gold" | "silver" | "platinum";

export interface PurityDef {
  key: PurityKey;
  /** "22K", "Silver". */
  label: string;
  metal: Metal;
  /** Parts per thousand of pure metal: 916 for 22K. */
  fineness: number;
  /** "91.6% pure". */
  about: string;
  /** In Hindi, for replies to Hindi messages. */
  hi: string;
}

export const PURITIES: PurityDef[] = [
  { key: "k24", label: "24K", metal: "gold", fineness: 999, about: "99.9% pure", hi: "24 कैरेट" },
  { key: "k22", label: "22K", metal: "gold", fineness: 916, about: "91.6% pure", hi: "22 कैरेट" },
  { key: "k18", label: "18K", metal: "gold", fineness: 750, about: "75% pure", hi: "18 कैरेट" },
  { key: "k14", label: "14K", metal: "gold", fineness: 585, about: "58.5% pure", hi: "14 कैरेट" },
  { key: "silver", label: "Silver", metal: "silver", fineness: 925, about: "92.5% pure", hi: "चाँदी" },
  { key: "platinum", label: "Platinum", metal: "platinum", fineness: 950, about: "95% pure", hi: "प्लैटिनम" },
];

export const PURITY_KEYS: PurityKey[] = PURITIES.map((p) => p.key);
export const isPurity = (v: unknown): v is PurityKey => typeof v === "string" && (PURITY_KEYS as string[]).includes(v);
export const purityOf = (k: PurityKey): PurityDef => PURITIES.find((p) => p.key === k)!;
export const purityLabel = (k: string | null | undefined) => (isPurity(k) ? purityOf(k).label : "");
/** "22K gold", "Silver", "Platinum". */
export const metalName = (k: PurityKey) => (purityOf(k).metal === "gold" ? `${purityOf(k).label} gold` : purityOf(k).label);

const METAL_WORD: Record<Metal, string> = { gold: "Gold", silver: "Silver", platinum: "Platinum" };
export const metalWord = (k: PurityKey) => METAL_WORD[purityOf(k).metal];

/** Paise a gram for each purity, set by the studio each morning. */
export type Rates = Record<PurityKey, number>;

// ---------- Weights ----------

const trimZeros = (s: string) => s.replace(/\.?0+$/, "");

/** Grams to 3 decimals, as stock and bills show them: 10250 → "10.250 g". */
export const grams = (mg: number) => `${(Math.round(mg) / 1000).toFixed(3)} g`;

/** Grams as people say them: 10000 → "10 g", 1800 → "1.8 g", 10250 → "10.25 g". */
export const gramsShort = (mg: number) => `${trimZeros((Math.round(mg) / 1000).toFixed(3))} g`;

/** Grams as typed ("10.25", "10,250") to milligrams, or null. */
export function parseGrams(v: unknown): number | null {
  const s = typeof v === "number" ? String(v) : typeof v === "string" ? v.replace(/,/g, "").replace(/\s*(g|gm|gms|grams?)$/i, "").trim() : "";
  if (!/^\d+(\.\d{1,3})?$/.test(s)) return null;
  const mg = Math.round(Number(s) * 1000);
  return mg > 0 && mg <= 10_000_000 ? mg : null;
}

/** 1 carat is 200 mg. */
export const CARAT_MG = 200;

// ---------- Making charges ----------

export interface MakingRule {
  /** A percentage of the metal value, an amount a gram, or one amount for the piece. */
  kind: "percent" | "per_gram" | "flat";
  /** Percent (10, 12.5) for "percent"; paise for "per_gram" and "flat". */
  value: number;
}

export const pctLabel = (n: number) => `${trimZeros(n.toFixed(2))}%`;

/** "10%", "₹350 a gram", "₹2,500". */
export function makingLabel(m: MakingRule): string {
  if (m.kind === "percent") return pctLabel(m.value);
  if (m.kind === "per_gram") return `${money(m.value)} a gram`;
  return money(m.value);
}

export function makingAmount(m: MakingRule, net: number, metalValue: number): number {
  if (m.kind === "percent") return Math.round((metalValue * m.value) / 100);
  if (m.kind === "per_gram") return Math.round((net * m.value) / 1000);
  return Math.round(m.value);
}

// ---------- Stones ----------

export interface StoneLine {
  /** diamond, polki, kundan, ruby, emerald, sapphire, pearl, cz, other. */
  type: string;
  count: number;
  /** Total carats in the line, for diamonds and gemstones. */
  carat?: number | null;
  /** Total weight in milligrams, when it's weighed instead. */
  weight?: number | null;
  /** The line's price in paise (every stone in it). */
  value: number;
  note?: string;
}

const STONE_NAMES: Record<string, [string, string]> = {
  diamond: ["diamond", "diamonds"],
  polki: ["polki stone", "polki stones"],
  kundan: ["kundan stone", "kundan stones"],
  ruby: ["ruby", "rubies"],
  emerald: ["emerald", "emeralds"],
  sapphire: ["sapphire", "sapphires"],
  pearl: ["pearl", "pearls"],
  cz: ["CZ stone", "CZ stones"],
  other: ["stone", "stones"],
};

const NUMBER_WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const countWord = (n: number) => (n >= 0 && n <= 10 ? NUMBER_WORDS[n]! : String(n));

/** "one diamond", "five diamonds and two rubies". */
export function stonesText(stones: StoneLine[] | null | undefined): string {
  const by = new Map<string, number>();
  for (const s of stones ?? []) by.set(STONE_NAMES[s.type] ? s.type : "other", (by.get(STONE_NAMES[s.type] ? s.type : "other") ?? 0) + Math.max(0, Math.round(s.count || 0)));
  const parts = [...by.entries()].filter(([, n]) => n > 0).map(([t, n]) => `${countWord(n)} ${STONE_NAMES[t]![n === 1 ? 0 : 1]}`);
  return parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** The stones' weight in milligrams: weighed, else from carats. */
export const stonesWeight = (stones: StoneLine[] | null | undefined) => (stones ?? []).reduce((s, x) => s + (x.weight && x.weight > 0 ? Math.round(x.weight) : x.carat && x.carat > 0 ? Math.round(x.carat * CARAT_MG) : 0), 0);
export const stonesValue = (stones: StoneLine[] | null | undefined) => (stones ?? []).reduce((s, x) => s + Math.max(0, Math.round(x.value || 0)), 0);

// ---------- The calculator ----------

export interface GstRates {
  /** On jewellery: metal, making, stones and hallmarking. 3%. */
  jewellery: number;
  /** On making charges for job work on a customer's own metal. 5%. */
  job_work: number;
}

export interface PriceInput {
  purity: PurityKey;
  /** Net metal weight in milligrams (gross less stones). */
  net: number;
  /** Paise a gram for the purity: today's, or the rate locked on an order. */
  rate: number;
  making: MakingRule;
  /** Percent of the net weight charged as wastage, at the same rate. */
  wastage?: number | null;
  stones?: StoneLine[] | null;
  /** Hallmarking: pieces × the charge for each (paise). */
  hallmark?: { pieces: number; each: number } | null;
  /** Made from the customer's own metal: no metal value, and making is job work. */
  own_metal?: boolean;
  gst: GstRates;
}

export interface PriceLine {
  key: "metal" | "wastage" | "making" | "stones" | "hallmark";
  /** "Gold, 10 g × ₹11,780", "Making, 10%". */
  label: string;
  /** How it's worked out, exactly: "10.000 g of 22K at ₹11,780 a gram". */
  basis: string;
  amount: number;
  amount_label: string;
  /** GST on this line, percent. */
  gst: number;
  /** GST on this line in paise. */
  tax: number;
}

export interface GstLine {
  rate: number;
  /** The value it's charged on. */
  on: number;
  tax: number;
  /** "GST 3% on ₹1,29,580". */
  label: string;
  tax_label: string;
}

export interface Breakdown {
  purity: PurityKey;
  purity_label: string;
  metal: Metal;
  net: number;
  /** "10.000 g". */
  net_label: string;
  rate: number;
  /** "₹11,780 a gram". */
  rate_label: string;
  making: MakingRule;
  making_label: string;
  own_metal: boolean;
  lines: PriceLine[];
  gst: GstLine[];
  /** Before GST. */
  value: number;
  tax: number;
  total: number;
  /** To the paisa: "₹1,33,467.40". */
  total_label: string;
  /** To the rupee. */
  about: number;
  /** "About ₹1,33,467". */
  about_label: string;
}

export function priceIt(i: PriceInput): Breakdown {
  const p = purityOf(i.purity);
  const net = Math.max(0, Math.round(i.net));
  const rate = Math.max(0, Math.round(i.rate));
  const own = i.own_metal === true;
  const metalValue = Math.round((net * rate) / 1000);
  const lines: PriceLine[] = [];
  const add = (key: PriceLine["key"], label: string, basis: string, amount: number, gst: number) => {
    lines.push({ key, label, basis, amount, amount_label: money(amount), gst, tax: Math.round((amount * gst) / 100) });
  };
  const word = METAL_WORD[p.metal];
  if (!own) {
    add("metal", `${word}, ${gramsShort(net)} × ${money(rate)}`, `${grams(net)} of ${p.label} at ${money(rate)} a gram`, metalValue, i.gst.jewellery);
    const w = i.wastage ?? 0;
    if (w > 0) {
      const wmg = Math.round((net * w) / 100);
      add("wastage", `Wastage, ${pctLabel(w)}`, `${grams(wmg)} at ${money(rate)} a gram`, Math.round((wmg * rate) / 1000), i.gst.jewellery);
    }
  }
  const making = makingAmount(i.making, net, metalValue);
  const makingBasis = i.making.kind === "percent" ? `${pctLabel(i.making.value)} of ${money(metalValue)}${own ? ` (your own ${word.toLowerCase()} at ${money(rate)} a gram)` : ""}` : i.making.kind === "per_gram" ? `${grams(net)} at ${money(i.making.value)} a gram` : "One charge for the piece";
  add("making", own ? `Making on your own ${word.toLowerCase()}, ${makingLabel(i.making)}` : `Making, ${makingLabel(i.making)}`, makingBasis, making, own ? i.gst.job_work : i.gst.jewellery);
  const stones = stonesValue(i.stones);
  if (stones > 0) {
    const text = stonesText(i.stones);
    add("stones", text ? `Stones, ${text}` : "Stones", text ? `${text[0]!.toUpperCase()}${text.slice(1)}, priced each` : "Priced each", stones, i.gst.jewellery);
  }
  const pieces = Math.max(0, Math.round(i.hallmark?.pieces ?? 0));
  const each = Math.max(0, Math.round(i.hallmark?.each ?? 0));
  if (pieces > 0 && each > 0) add("hallmark", `Hallmarking, ${pieces} ${pieces === 1 ? "piece" : "pieces"}`, `${pieces} × ${money(each)}`, pieces * each, i.gst.jewellery);
  const rates = [...new Set(lines.map((l) => l.gst))].sort((a, b) => a - b);
  const gst = rates
    .map((r) => {
      const these = lines.filter((l) => l.gst === r);
      const on = these.reduce((s, l) => s + l.amount, 0);
      const tax = these.reduce((s, l) => s + l.tax, 0);
      return { rate: r, on, tax, label: `GST ${pctLabel(r)} on ${money(on)}`, tax_label: money(tax) };
    })
    .filter((g) => g.on > 0 && g.rate > 0);
  const value = lines.reduce((s, l) => s + l.amount, 0);
  const tax = lines.reduce((s, l) => s + l.tax, 0);
  const total = value + tax;
  const about = Math.round(total / 100) * 100;
  return {
    purity: p.key,
    purity_label: p.label,
    metal: p.metal,
    net,
    net_label: grams(net),
    rate,
    rate_label: `${money(rate)} a gram`,
    making: i.making,
    making_label: makingLabel(i.making),
    own_metal: own,
    lines,
    gst,
    value,
    tax,
    total,
    total_label: money(total),
    about,
    about_label: `About ${money(about)}`,
  };
}

/** What one gram more or less adds or saves, with its making and GST: for "can it be lighter?". */
export function perGramAll(rate: number, makingPct: number, gstPct: number): number {
  const metal = rate;
  const making = Math.round((metal * makingPct) / 100);
  return Math.round(((metal + making) * (100 + gstPct)) / 100);
}

/** A catalogue price, to the nearest ₹100 ("about ₹35,800"). */
export const roundHundred = (paise: number) => Math.round(paise / 10_000) * 10_000;

// ---------- Old gold ----------

export interface OldGoldItem {
  desc?: string;
  /** Gross weight, milligrams. */
  gross: number;
  /** Less for stones, lac or dirt, milligrams. */
  less?: number | null;
  /** The purity it tests at. */
  purity: PurityKey;
  /** What the test read, parts per thousand (the purity's own if not given). */
  fineness?: number | null;
}

export interface OldGoldLine {
  desc: string;
  gross: number;
  less: number;
  net: number;
  purity: PurityKey;
  purity_label: string;
  fineness: number;
  /** Pure metal in it, milligrams. */
  fine: number;
  rate: number;
  value: number;
  /** "20 g at ₹11,780". */
  label: string;
}

export interface OldGoldValue {
  lines: OldGoldLine[];
  gross: number;
  net: number;
  fine: number;
  /** At today's rates, before the melting deduction. */
  value: number;
  deduction_pct: number;
  deduction: number;
  /** What it's worth towards a bill or an order. */
  total: number;
  value_label: string;
  deduction_label: string;
  total_label: string;
}

/** Old gold at today's rate for the purity it tests at, less the melting deduction. */
export function valueOldGold(items: OldGoldItem[], rates: Rates, deductionPct: number): OldGoldValue {
  const lines = items.map((it) => {
    const gross = Math.max(0, Math.round(it.gross));
    const less = Math.min(gross, Math.max(0, Math.round(it.less ?? 0)));
    const net = gross - less;
    const fineness = it.fineness && it.fineness > 0 && it.fineness <= 999 ? Math.round(it.fineness) : purityOf(it.purity).fineness;
    const rate = rates[it.purity] ?? 0;
    return { desc: it.desc ?? "", gross, less, net, purity: it.purity, purity_label: purityOf(it.purity).label, fineness, fine: Math.round((net * fineness) / 1000), rate, value: Math.round((net * rate) / 1000), label: `${gramsShort(net)} at ${money(rate)}` };
  });
  const value = lines.reduce((s, l) => s + l.value, 0);
  const pct = Math.max(0, Math.min(50, deductionPct));
  const deduction = Math.round((value * pct) / 100);
  return {
    lines,
    gross: lines.reduce((s, l) => s + l.gross, 0),
    net: lines.reduce((s, l) => s + l.net, 0),
    fine: lines.reduce((s, l) => s + l.fine, 0),
    value,
    deduction_pct: pct,
    deduction,
    total: value - deduction,
    value_label: money(value),
    deduction_label: `−${money(deduction)}`,
    total_label: money(value - deduction),
  };
}

/** Old gold a gram, after the melting deduction. */
export const oldGoldPerGram = (rate: number, deductionPct: number) => Math.round((rate * (100 - deductionPct)) / 100);

// ---------- Ring sizes (Indian) ----------

/** Indian ring sizes by the inside circumference in millimetres; the diameter follows from it. */
const CIRCUMFERENCES = [41.0, 42.0, 43.0, 44.2, 45.5, 46.8, 47.4, 48.7, 50.0, 50.6, 51.2, 51.8, 53.1, 54.4, 55.7, 57.0, 58.3, 58.9, 60.2, 61.0, 61.6, 62.8, 64.0, 64.6, 65.9, 67.2, 67.8, 69.1, 70.4, 71.0];

export interface RingSize {
  /** Indian size. */
  size: number;
  /** Inside diameter, mm. */
  diameter: number;
  /** Inside circumference, mm. */
  circumference: number;
}

export const RING_SIZES: RingSize[] = CIRCUMFERENCES.map((c, i) => ({ size: i + 1, circumference: c, diameter: Math.round((c / Math.PI) * 10) / 10 }));

/** The Indian size for a ring's inside diameter or a finger's circumference (in mm), or a size's measurements. Null when it's off the chart. */
export function ringSize(q: { diameter?: number | null; circumference?: number | null; size?: number | null }): RingSize | null {
  if (q.size) return RING_SIZES.find((r) => r.size === Math.round(q.size!)) ?? null;
  const by = q.diameter ? "diameter" : q.circumference ? "circumference" : null;
  if (!by) return null;
  const v = (q[by] ?? 0) as number;
  const first = RING_SIZES[0]![by];
  const last = RING_SIZES[RING_SIZES.length - 1]![by];
  const step = by === "diameter" ? 0.4 : 1.3;
  if (v < first - step || v > last + step) return null;
  return [...RING_SIZES].sort((a, b) => Math.abs(a[by] - v) - Math.abs(b[by] - v))[0]!;
}

// ---------- Large bills ----------

/** Bills above ₹2 lakh need the customer's PAN, or Form 60 if they have none. */
export const PAN_LIMIT = 20_000_000;
/** Cash of ₹2 lakh or more on one bill isn't accepted. */
export const CASH_LIMIT = 20_000_000;

export const needsPan = (total: number, limit = PAN_LIMIT) => total > limit;

/** How much more cash one bill can take: the total in cash must stay under the limit. */
export const cashLeft = (cashSoFar: number, limit = CASH_LIMIT) => Math.max(0, limit - 1 - cashSoFar);
