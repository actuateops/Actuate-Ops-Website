// "What the stock says", for Reports: plain sentences with the figures the
// records give, and nothing estimated beyond simple arithmetic on them.
//   slow  pieces in stock over 180 days, by category, with their count and net weight
//   fast  what sold quickest in the last 90 days, by category and weight band (count, median days in stock)
//   low   categories with fewer pieces in stock than they sold in the last 90 days
// Amounts (at today's price) only for roles with billing, and only once
// today's rates are set; what the slow stock cost only for roles with costs.
// A piece's days in stock run from the day it was added to the catalogue.

import { CATEGORY_PLURAL } from "../../../../../shared/products/jewellery/entities.ts";
import { addDays, daysBetween } from "../../../../../shared/dates.ts";
import { money, num, plural } from "../../../../../shared/format.ts";
import { gramsShort } from "../../../../../shared/products/jewellery/pricing.ts";
import { listAll } from "../../../../db.ts";
import { todayOf } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import { currentRates, netOf, pricePiece, settingsOf, type Piece } from "../../core.ts";

export const SLOW_DAYS = 180;
export const RECENT_DAYS = 90;

export interface StockLine {
  kind: "slow" | "fast" | "low";
  text: string;
  /** The catalogue filtered to it. */
  link: string | null;
  category: string;
  count: number;
}

export interface StockSuggestions {
  slow: StockLine[];
  fast: StockLine[];
  low: StockLine[];
  /** A line for each list that has nothing in it, or about the figures. */
  empty: { slow: string; fast: string; low: string };
  notes: string[];
  shows: { amounts: boolean; costs: boolean };
}

const BANDS: { max: number; label: string }[] = [
  { max: 5000, label: "under 5 g" },
  { max: 20000, label: "5 to 20 g" },
  { max: 50000, label: "20 to 50 g" },
  { max: Infinity, label: "50 g and over" },
];

const catName = (k: string) => (k === "silver" ? "Silver pieces" : (CATEGORY_PLURAL[k] ?? "Other pieces"));
const link = (k: string) => `/catalogue?category=${encodeURIComponent(k)}`;
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : Math.round((s[m - 1]! + s[m]!) / 2);
};

export async function stockSuggestions(env: Env, rights: { amounts: boolean; costs: boolean }): Promise<StockSuggestions> {
  const today = todayOf(env);
  const since = addDays(today, -(RECENT_DAYS - 1));
  const [pieces, s, cur, costs] = await Promise.all([listAll<Piece>(env.DB, "piece", { limit: 2000 }), settingsOf(env), currentRates(env), rights.costs ? listAll<{ piece_id: string; amount: number }>(env.DB, "cost", { limit: 2000 }) : Promise.resolve([])]);
  const costOf = new Map(costs.map((c) => [c.data.piece_id, c.data.amount ?? 0]));
  const added = (p: (typeof pieces)[number]) => p.created_at.slice(0, 10);
  const inStock = pieces.filter((p) => p.data.status === "in_stock" || p.data.status === "reserved");
  const sold = pieces.filter((p) => p.data.status === "sold" && p.data.sold_on && p.data.sold_on >= since && p.data.sold_on <= today);
  const amounts = rights.amounts && cur.today;
  const notes: string[] = [];
  if (rights.amounts && !cur.today) notes.push("Today's rates aren't set yet, so the slow stock isn't valued. Set them and the amounts show here.");

  // Slow movers: in stock over 180 days, by category.
  const slowBy = new Map<string, typeof inStock>();
  for (const p of inStock) if (p.data.status === "in_stock" && daysBetween(added(p), today) > SLOW_DAYS) slowBy.set(p.data.category, [...(slowBy.get(p.data.category) ?? []), p]);
  const slow: StockLine[] = [...slowBy.entries()]
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    .map(([cat, list]) => {
      const net = list.reduce((t, p) => t + netOf(p.data), 0);
      const oldest = Math.max(...list.map((p) => daysBetween(added(p), today)));
      let text = `${catName(cat)}: ${plural(list.length, "piece has", "pieces have")} been in stock over ${SLOW_DAYS} days, ${gramsShort(net)} net in all, the oldest for ${num(oldest)} days.`;
      if (amounts) text += ` At today's price ${list.length === 1 ? "it's" : "they're"} ${money(list.reduce((t, p) => t + pricePiece(s, p.data, cur.rates).about, 0))}.`;
      if (rights.costs) {
        const known = list.filter((p) => costOf.has(p.id));
        if (known.length) text += ` ${known.length === list.length ? (list.length === 1 ? "It" : "They") : `${num(known.length)} of them with a cost price`} cost ${money(known.reduce((t, p) => t + (costOf.get(p.id) ?? 0), 0))}.`;
      }
      return { kind: "slow", text, link: link(cat), category: cat, count: list.length };
    });
  const oldestIn = inStock.length ? Math.max(...inStock.map((p) => daysBetween(added(p), today))) : 0;

  // Fastest sellers: by category and weight band, the median days from being added to being sold.
  const fastBy = new Map<string, { cat: string; band: string; days: number[] }>();
  for (const p of sold) {
    const band = BANDS.find((b) => netOf(p.data) < b.max)!.label;
    const key = `${p.data.category}|${band}`;
    const g = fastBy.get(key) ?? { cat: p.data.category, band, days: [] };
    g.days.push(Math.max(0, daysBetween(added(p), p.data.sold_on)));
    fastBy.set(key, g);
  }
  const fast: StockLine[] = [...fastBy.values()]
    .map((g) => ({ ...g, median: median(g.days) }))
    .sort((a, b) => b.days.length - a.days.length || a.median - b.median || a.cat.localeCompare(b.cat))
    .slice(0, 5)
    .map((g) => ({ kind: "fast", text: `${catName(g.cat)} ${g.band}: ${num(g.days.length)} sold in the last ${RECENT_DAYS} days, after a median of ${plural(g.median, "day")} in stock.`, link: link(g.cat), category: g.cat, count: g.days.length }));

  // Running low: fewer in stock than sold in the last 90 days.
  const soldBy = new Map<string, number>();
  for (const p of sold) soldBy.set(p.data.category, (soldBy.get(p.data.category) ?? 0) + 1);
  const low: StockLine[] = [...soldBy.entries()]
    .map(([cat, n]) => ({ cat, n, have: inStock.filter((p) => p.data.category === cat && p.data.status === "in_stock").length }))
    .filter((x) => x.have < x.n)
    .sort((a, b) => a.have / a.n - b.have / b.n || a.cat.localeCompare(b.cat))
    .map((x) => {
      const weeks = Math.round((x.have / x.n) * (RECENT_DAYS / 7));
      const text = x.have
        ? `${catName(x.cat)}: ${num(x.have)} in stock, and ${num(x.n)} sold in the last ${RECENT_DAYS} days. At that pace that's about ${plural(Math.max(1, weeks), "week")} of stock.`
        : `${catName(x.cat)}: none in stock, and ${num(x.n)} sold in the last ${RECENT_DAYS} days.`;
      return { kind: "low", text, link: link(x.cat), category: x.cat, count: x.have };
    });

  return {
    slow,
    fast,
    low,
    empty: {
      slow: inStock.length ? `No piece has been in stock over ${SLOW_DAYS} days. The longest in stock has been there ${plural(oldestIn, "day")}.` : "There's no stock yet.",
      fast: `Nothing from stock was sold in the last ${RECENT_DAYS} days.`,
      low: `No category has fewer pieces in stock than it sold in the last ${RECENT_DAYS} days.`,
    },
    notes,
    shows: { amounts, costs: rights.costs },
  };
}
