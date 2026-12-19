// Loyalty points' settings (Settings → Loyalty, key "jewellery_loyalty"):
// on or off, points earned per ₹100 of a bill's value before GST, on the
// making and stones only or on the whole value, what a point is worth when
// used, the most of a bill points can pay, when points expire and the
// smallest balance that can be used. `started` is the day the programme
// began: bills paid in full before it never earn points.
import { getSetting } from "../../../../db.ts";
import { todayOf } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import { bad } from "../../../../http.ts";
import { modulesOf } from "../../../../settings.ts";

export const LOYALTY_KEY = "jewellery_loyalty";

export interface LoyaltySettings {
  on: boolean;
  /** Points for each ₹100 of the base, before GST. Up to two decimals. */
  per_100: number;
  /** "making": making charges and stones only. "value": the bill's whole value before GST. */
  basis: "making" | "value";
  /** What one point is worth when it's used, in paise. */
  point_value: number;
  /** The most of a bill's total that points can pay, in per cent. */
  max_pct: number;
  /** Months after which unused points expire; 0 for never. */
  expiry_months: number;
  /** The smallest balance a customer needs before they can use points. */
  min_balance: number;
  /** The day the programme began (YYYY-MM-DD), or "" for no limit. */
  started: string;
}

export const DEFAULT_LOYALTY: LoyaltySettings = { on: true, per_100: 1, basis: "making", point_value: 100, max_pct: 10, expiry_months: 24, min_balance: 0, started: "" };

export async function loyaltyOf(env: Env): Promise<LoyaltySettings> {
  const s = await getSetting<Partial<LoyaltySettings>>(env.DB, LOYALTY_KEY, {});
  return { ...DEFAULT_LOYALTY, ...s };
}

/** The module is on for this install (Settings → Modules). */
export async function marketingOn(env: Env): Promise<boolean> {
  const on = await modulesOf(env);
  return !on || on.includes("marketing");
}

/** Points are earned and used: the module is on and so are points. */
export async function pointsLive(env: Env): Promise<LoyaltySettings | null> {
  if (!(await marketingOn(env))) return null;
  const s = await loyaltyOf(env);
  return s.on ? s : null;
}

function num(v: unknown, label: string, lo: number, hi: number, field: string, whole = true): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n < lo || n > hi || (whole && !Number.isInteger(n))) throw bad(`${label} must be ${whole ? "a whole number" : "a number"} from ${lo} to ${hi}.`, field);
  return n;
}

/** Checks what Settings → Loyalty saves; anything not sent keeps its current value. */
export async function validateLoyalty(env: Env, v: Record<string, unknown>): Promise<LoyaltySettings> {
  const cur = await loyaltyOf(env);
  const pick = <K extends keyof LoyaltySettings>(k: K) => (v[k] === undefined ? cur[k] : v[k]);
  const basis = pick("basis");
  if (basis !== "making" && basis !== "value") throw bad("Choose what points are earned on: making and stones, or the whole value.", "basis");
  const per = num(pick("per_100"), "Points for each ₹100", 0.01, 100, "per_100", false);
  if (Math.round(per * 100) !== per * 100) throw bad("Points for each ₹100 can have two decimals at most, like 0.5 or 1.25.", "per_100");
  const pointValue = num(pick("point_value"), "What a point is worth (in paise)", 1, 100_000, "point_value");
  const on = pick("on") === true;
  // The programme starts the first time it's saved switched on.
  const started = on && !cur.started ? todayOf(env) : cur.started;
  return {
    on,
    per_100: per,
    basis,
    point_value: pointValue,
    max_pct: num(pick("max_pct"), "The most of a bill points can pay", 1, 100, "max_pct"),
    expiry_months: num(pick("expiry_months"), "Months before points expire", 0, 120, "expiry_months"),
    min_balance: num(pick("min_balance"), "The smallest balance to use", 0, 1_000_000, "min_balance"),
    started,
  };
}
