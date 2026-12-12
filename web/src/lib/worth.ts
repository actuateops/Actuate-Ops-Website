// "What's it worth?": a first estimate of what a repetitive task costs a
// business today, and roughly what software and AI could give back. Shared
// by the page (the starting figures, so the section reads without
// JavaScript) and the browser (scripts/worth.ts).
//
// The assumptions are deliberately simple, and the page shows them:
// - time today = items a month × minutes each
// - an hour of the team's time = monthly cost ÷ 176 working hours (22 × 8)
// - what could come back = half to three quarters of that time; the rest
//   stays with people (approvals, exceptions, anything that matters)
// Running costs and our price are left out; the Sprint measures both.
// Every figure is rounded so an estimate never looks more precise than it is.

export interface WorthPreset {
  id: string;
  /** Chip label: "Quote requests". */
  label: string;
  /** Plural noun for the sentence: "We handle about 400 quote requests a month." */
  unit: string;
  volume: number;
  minutes: number;
  /** Monthly cost of the person who does the task today, in rupees. */
  salary: number;
  /** What stays with a person for this task, as a sentence. */
  stays: string;
}

export interface WorthInput {
  volume: number;
  minutes: number;
  salary: number;
}

export const WORTH_ASSUMPTIONS = { workingHours: 176, hoursPerDay: 8, low: 0.5, high: 0.75 } as const;

export const WORTH_LIMITS = {
  volume: { min: 1, max: 100_000 },
  minutes: { min: 1, max: 480 },
  salary: { min: 1_000, max: 1_000_000 },
} as const;

/** The most working-day squares drawn; anything above is "+N more days". */
export const MAX_DAY_CELLS = 66;

const whole = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 });

/** Indian digit grouping: 120000 → "1,20,000". */
export const groupDigits = (n: number) => whole.format(n);

/** Digits only, so "35,000" and "₹ 35000" both read as 35000. Nothing usable gives null. */
export function parseWhole(text: string): number | null {
  const digits = text.replace(/\D/g, "");
  if (!digits) return null;
  const n = Number(digits);
  return Number.isSafeInteger(n) ? n : null;
}

export const clampTo = (n: number, { min, max }: { min: number; max: number }) => Math.min(max, Math.max(min, Math.round(n)));

/** How wide a number field should be for what's in it: a digit is about 1ch, a comma about a third. */
export function fieldWidth(value: string): string {
  const commas = (value.match(/,/g) ?? []).length;
  return `${(Math.max(1, value.length - commas) + commas * 0.36 + 0.15).toFixed(2)}ch`;
}

/** Reads the three inputs, keeping each inside its limits. Any missing one gives null. */
export function readInput(raw: { volume: string; minutes: string; salary: string }): WorthInput | null {
  const volume = parseWhole(raw.volume);
  const minutes = parseWhole(raw.minutes);
  const salary = parseWhole(raw.salary);
  if (volume === null || minutes === null || salary === null) return null;
  return {
    volume: clampTo(volume, WORTH_LIMITS.volume),
    minutes: clampTo(minutes, WORTH_LIMITS.minutes),
    salary: clampTo(salary, WORTH_LIMITS.salary),
  };
}

export interface Estimate {
  /** Hours a month the task takes today. */
  hours: number;
  /** Cost of an hour of the team's time. */
  hourly: number;
  /** What those hours cost a month. */
  cost: number;
  backLow: number;
  backHigh: number;
  /** What the hours that could come back are worth a month. */
  worthLow: number;
  worthHigh: number;
}

export function estimate({ volume, minutes, salary }: WorthInput): Estimate {
  const hours = (volume * minutes) / 60;
  const hourly = salary / WORTH_ASSUMPTIONS.workingHours;
  const backLow = hours * WORTH_ASSUMPTIONS.low;
  const backHigh = hours * WORTH_ASSUMPTIONS.high;
  return { hours, hourly, cost: hours * hourly, backLow, backHigh, worthLow: backLow * hourly, worthHigh: backHigh * hourly };
}

/** Rounds to a step that suits the size: 7, 65, 340, 2,500. */
function nice(n: number): number {
  if (n < 20) return Math.round(n);
  if (n < 200) return Math.round(n / 5) * 5;
  if (n < 2000) return Math.round(n / 10) * 10;
  return Math.round(n / 100) * 100;
}

/** Hours as a figure: "<1", "7", "1,250". */
export function hoursFigure(n: number): string {
  return n < 1 ? "<1" : groupDigits(nice(n));
}

/** A range of hours: "50–75", or a single figure when both ends round the same. */
export function hoursRange(lo: number, hi: number): string {
  const a = hoursFigure(lo);
  const b = hoursFigure(hi);
  return a === b ? a : `${a}–${b}`;
}

/** Hours in a sentence: "under an hour", "about an hour", "100 hours". */
function hoursPhrase(n: number): string {
  if (n < 1) return "under an hour";
  return nice(n) === 1 ? "about an hour" : `${hoursFigure(n)} hours`;
}

/** Rupees: "less than ₹50", "₹850", "₹20,500", "₹1.2 lakh", "₹3.4 crore". */
export function rupees(n: number): string {
  if (n < 50) return "less than ₹50";
  if (n >= 1e7) return `₹${oneDecimal.format(n / 1e7)} crore`;
  if (n >= 1e5) return `₹${oneDecimal.format(n / 1e5)} lakh`;
  const step = n < 1000 ? 50 : 500;
  return `₹${groupDigits(Math.round(n / step) * step)}`;
}

/** A range of rupees: "₹10,000–₹15,000", "₹1.2–1.8 lakh", "₹85,000–₹1.3 lakh". */
export function rupeeRange(lo: number, hi: number): string {
  const a = rupees(lo);
  const b = rupees(hi);
  if (a === b) return a;
  if (lo < 50) return `up to ${b}`;
  for (const unit of [" crore", " lakh"]) {
    if (a.endsWith(unit) && b.endsWith(unit)) return `${a.slice(0, -unit.length)}–${b.slice(1)}`;
  }
  return `${a}–${b}`;
}

/** The time as something an owner can picture: working days, or people full time. */
export function timeInWords(hours: number): string {
  if (hours < WORTH_ASSUMPTIONS.hoursPerDay) return "less than a working day";
  const people = hours / WORTH_ASSUMPTIONS.workingHours;
  if (people >= 1) {
    const p = people < 10 ? Math.round(people * 2) / 2 : Math.round(people);
    return p === 1 ? "about one person working full time" : `about ${oneDecimal.format(p)} people working full time`;
  }
  const days = Math.round(hours / WORTH_ASSUMPTIONS.hoursPerDay);
  return days === 1 ? "about one working day" : `about ${days} working days`;
}

export interface DayCells {
  /** Squares drawn, one per working day, at most MAX_DAY_CELLS. */
  total: number;
  /** How many of them come back at the low estimate... */
  back: number;
  /** ...and how many more at the high one. The rest stays with people. */
  maybe: number;
  /** Working days not drawn. */
  more: number;
}

export function dayCells(hours: number): DayCells {
  const days = Math.max(1, Math.round(hours / WORTH_ASSUMPTIONS.hoursPerDay));
  const total = Math.min(days, MAX_DAY_CELLS);
  const back = Math.round(total * WORTH_ASSUMPTIONS.low);
  const maybe = Math.round(total * WORTH_ASSUMPTIONS.high) - back;
  return { total, back, maybe, more: days - total };
}

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Everything the result card shows, as finished text. */
export interface WorthView {
  /** Hours a month today, as a figure. */
  hours: string;
  today: string;
  /** Hours a month that could come back, as a range. */
  back: string;
  worth: string;
  cells: DayCells;
  /** Starts the "Talk to us" message. */
  summary: string;
  /** Starts the WhatsApp message. */
  whatsapp: string;
  /** For screen readers, after the visitor stops typing. */
  spoken: string;
}

export function describe(task: Pick<WorthPreset, "unit">, input: WorthInput, singular?: string): WorthView {
  const e = estimate(input);
  const perMonth = rupees(e.cost);
  const today = `That's ${timeInWords(e.hours)}, costing about ${perMonth} a month.`;
  const monthRange = rupeeRange(e.worthLow, e.worthHigh);
  const yearRange = rupeeRange(e.worthLow * 12, e.worthHigh * 12);
  const back = hoursRange(e.backLow, e.backHigh);
  const summary =
    `${singular ? `We're ${singular}. ` : ""}${capitalise(task.unit)}: about ${groupDigits(input.volume)} a month, ` +
    `${input.minutes} ${input.minutes === 1 ? "minute" : "minutes"} each, so roughly ${hoursPhrase(e.hours)} a month.`;
  const spokenRange = (s: string) => s.replace("–", " to ");
  return {
    hours: hoursFigure(e.hours),
    today,
    back,
    worth: `Worth about ${monthRange} a month, or ${yearRange} a year.`,
    cells: dayCells(e.hours),
    summary,
    whatsapp: `Hi Actuate Ops. ${summary} Could we talk about it?`,
    spoken:
      `Today ${hoursPhrase(e.hours)} a month, costing about ${perMonth}. ` +
      `${e.backHigh < 1 ? "Under an hour" : `${spokenRange(back)} hours`} a month could come back, worth about ${spokenRange(monthRange)} a month.`,
  };
}
