// What Jewellery OS's pages share: its records as the API sends them, the
// studio's settings, weights in grams (kept in milligrams), codes with a
// copy icon beside them, a price breakdown, an order's stage tracker,
// today's rate board and a few small inputs.

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import type { Option, Rec } from "../../../shared/schema.ts";
import { optionLabel } from "../../../shared/schema.ts";
import { daysBetween, formatDate, formatTime, localNow } from "../../../shared/dates.ts";
import { money } from "../../../shared/format.ts";
import { grams, gramsShort, isPurity, metalName, purityLabel, type Breakdown } from "../../../shared/products/jewellery/pricing.ts";
import { STONE_TYPES } from "../../../shared/products/jewellery/entities.ts";
import { upload } from "../../lib/api.ts";
import { useApi } from "../../lib/data.ts";
import { Icon, type IconName } from "../../components/Icons.tsx";
import { CopyButton } from "../../components/ui.tsx";
import { MoneyInput, Select } from "../../components/fields.tsx";

// ---------- Records ----------

export interface Money {
  amount: number;
  label: string;
}

export interface StoneRow {
  id?: string;
  type: string;
  count: number | null;
  carat: number | null;
  weight: number | null;
  /** Paise for the whole line. Never sent to the workshop. */
  value?: number | null;
  note: string;
}

export interface Occasion {
  id?: string;
  what: string;
  date: string;
  who: string;
  sent: string;
}

export interface Cust {
  name: string;
  phone: string;
  email: string;
  pan: string;
  form60: boolean;
  ring_size: string;
  preferences: string;
  occasions: Occasion[] | null;
  greetings: boolean;
  language: string;
  address: string;
  source: string;
  notes: string;
}

export interface Piece {
  tag: string;
  name: string;
  category: string;
  style: string;
  purity: string;
  gross: number;
  stone_weight: number | null;
  net: number | null;
  making_kind: string;
  making_pct: number | null;
  making_amount: number | null;
  wastage: number | null;
  stones: StoneRow[] | null;
  hallmarked: boolean;
  huid: string;
  certificate: string;
  occasions: string[] | null;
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

export interface StageDate {
  done?: string;
  planned?: string;
  by?: string;
  note?: string;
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

export interface Order {
  number: string;
  customer_id: string;
  customer_name: string;
  title: string;
  kind: string;
  category: string;
  style: string;
  brief: string;
  purity: string;
  weight_min: number | null;
  weight_max: number | null;
  making_kind: string;
  making_pct: number | null;
  making_amount: number | null;
  wastage: number | null;
  stones: StoneRow[] | null;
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
  work: string[] | null;
  details: string;
  size_from: string;
  size_to: string;
  quote?: number | null;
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
  speciality: string[] | null;
  rates: { id: string; work: string; unit: string; rate: number }[] | null;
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
  purity: string;
  metal_issued: number;
  stones: StoneRow[] | null;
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

export interface OldGoldItem {
  id?: string;
  desc: string;
  gross: number | null;
  less: number | null;
  purity: string;
  fineness: number | null;
}

export interface OldGold {
  number: string;
  customer_id: string;
  customer_name: string;
  date: string;
  items: OldGoldItem[];
  method: string;
  deduction: number | null;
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
  instalments: { id: string; n: number; due: string; paid_on: string; amount: number | null; mode: string; reference: string }[];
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
  mode: string;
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

export interface Inv {
  number: string;
  party_id: string;
  party_name: string;
  party_phone: string;
  date: string;
  due_date: string;
  status: string;
  paid: number | null;
  link_id?: string;
  items: { id: string; desc: string; qty: number; rate: number; tax: number }[];
}

export interface Pay {
  invoice_id: string;
  receipt?: string;
  date: string;
  amount: number;
  mode: string;
  reference: string;
  note: string;
}

// ---------- Views the API builds ----------

export interface RateItem {
  purity: string;
  label: string;
  about: string;
  per_gram: Money;
  change: number | null;
  change_label: string;
}

export interface RatesCard {
  date: string;
  date_label: string;
  today: boolean;
  items: RateItem[];
  note: string;
}

export interface StageStep {
  key: string;
  label: string;
  state: "done" | "now" | "next";
  date: string | null;
  date_label: string;
}

export interface RepairView {
  id: string;
  number: string;
  item: string;
  work: string[];
  work_label: string;
  received_label: string;
  ready_by: string;
  ready_by_label: string;
  status: string;
  status_label: string;
  quote?: Money | null;
  weight_in_label: string;
  weight_out_label: string;
}

export interface PlanView {
  id: string;
  number: string;
  scheme: string;
  monthly: Money;
  months: number;
  paid_count: number;
  paid: Money;
  bonus: Money;
  worth: Money;
  maturity: string;
  maturity_label: string;
  next: { n: number; due: string; due_label: string; amount: Money } | null;
  status: string;
  status_label: string;
  instalments: { n: number; due: string; due_label: string; paid: boolean; paid_label: string }[];
}

export interface PurityBalance {
  purity: string;
  label: string;
  out: number;
  short: number;
  total: number;
  total_label: string;
  fine: number;
}

export interface CraftsmanBalance {
  craftsman_id: string;
  name: string;
  speciality: string[];
  open: number;
  overdue: number;
  purities: PurityBalance[];
  fine_gold: number;
  fine_gold_label: string;
}

export interface BillChecks {
  pan: { needed: boolean; ok: boolean; on_file: string | null; limit: number; text: string };
  cash: { so_far: number; left: number; limit: number; text: string };
}

export interface MakingRule {
  kind: "percent" | "per_gram" | "flat";
  value: number;
}

type Hours = Partial<Record<"mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun", [string, string][]>>;

export interface JewellerySettings {
  purities: string[];
  making: Record<string, MakingRule>;
  styles: Record<"plain" | "studio" | "polki", [number, number]>;
  wastage: number;
  hallmark: number;
  old_gold_deduction: number;
  gst: { jewellery: number; job_work: number };
  hours: Hours;
  consult: { hours: Hours; minutes: number; host: string; video: boolean };
  advance_pct: number;
  order_weeks: [number, number];
  repair_days: [number, number];
  pan_limit: number;
  cash_limit: number;
  plan: { months: number; bonus_months: number; note: string };
  team: { name: string; title: string; about: string }[];
}

/** GET /api/jewellery/settings: the studio's pricing settings, read-only, and the lists forms use. */
export interface SettingsView {
  settings: JewellerySettings;
  purities: Option[];
  categories: Option[];
  styles: Option[];
  specialities: Option[];
  occasions: Option[];
  pay_modes: Option[];
  stages: Option[];
}

export function useJwSettings() {
  return useApi<SettingsView>("/jewellery/settings", { staleTime: 5 * 60_000 });
}

/** The purities the studio sells, in order (all six until the settings say otherwise). */
export function useSoldPurities(): Option[] {
  const s = useJwSettings();
  const all = s.data?.purities ?? [];
  const sold = s.data?.settings.purities;
  return sold ? all.filter((p) => sold.includes(p.value)) : all;
}

// ---------- Words and numbers ----------

/** "10.250 g", or a dash. */
export const g3 = (mg: number | null | undefined) => (mg || mg === 0 ? grams(mg) : "–");
/** "10.25 g", or a dash. */
export const gs = (mg: number | null | undefined) => (mg || mg === 0 ? gramsShort(mg) : "–");
/** "22K", "Silver". */
export const pLabel = (k: string | null | undefined) => purityLabel(k ?? "") || "";
/** "22K gold", "Silver". */
export const metalLabel = (k: string | null | undefined) => (isPurity(k) ? metalName(k) : "");

/** "Sat 14 Nov", without the year when it's this year's. */
export const dayLabel = (date: string | null | undefined, today: string) => (date ? formatDate(date, { weekday: true, noYear: date.slice(0, 4) === today.slice(0, 4) }) : "");
/** "14 Nov", or "14 Nov 2025". */
export const shortDay = (date: string | null | undefined, today: string) => (date ? formatDate(date, { noYear: date.slice(0, 4) === today.slice(0, 4) }) : "");
/** "Sat 14 Nov at 12:30 pm". */
export const atLabel = (when: string, today: string) => `${dayLabel(when.slice(0, 10), today)} at ${formatTime(when.slice(11, 16))}`;

/** A stored UTC time (set at, approved at) as the studio's local time: "10:05 am". */
export function timeOf(iso: string | null | undefined, tz: string): string {
  const d = new Date(iso ?? "");
  if (!iso || Number.isNaN(d.getTime())) return "";
  return formatTime(localNow(tz, d).time);
}

/** A stored UTC time as the studio's local day: "2026-11-29". */
export function localDay(iso: string | null | undefined, tz: string): string {
  const d = new Date(iso ?? "");
  if (!iso || Number.isNaN(d.getTime())) return "";
  return localNow(tz, d).date;
}

/** A due date in words: "Due today", "Due tomorrow", "Due Fri 4 Dec", "3 days late". */
export function dueWords(date: string | null | undefined, today: string, done = false): string {
  if (!date) return "No date set";
  const n = daysBetween(today, date);
  if (done) return `Due ${dayLabel(date, today)}`;
  if (n < 0) return `${-n} ${n === -1 ? "day" : "days"} late`;
  if (n === 0) return "Due today";
  if (n === 1) return "Due tomorrow";
  return `Due ${dayLabel(date, today)}`;
}

export const labelOf = (options: Option[], v: unknown) => optionLabel(options, v);
export const stoneLabel = (t: string) => optionLabel(STONE_TYPES, t);

const STONE_WORDS: Record<string, [string, string]> = {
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

/** "38 diamonds (1.52 ct), 22 rubies (4.4 ct)" for a stones list. */
export function stonesShort(stones: StoneRow[] | null | undefined): string {
  return (stones ?? [])
    .filter((s) => s.type)
    .map((s) => {
      const n = s.count ?? 0;
      const [one, many] = STONE_WORDS[s.type] ?? STONE_WORDS.other!;
      const size = s.carat ? `${s.carat} ct` : s.weight ? gramsShort(s.weight) : "";
      return `${n ? `${n} ${n === 1 ? one : many}` : many}${size ? ` (${size})` : ""}`;
    })
    .join(", ");
}

/** "Due Tue 22 Dec" for the middle of a sentence: "due Tue 22 Dec", "3 days late". */
export const dueLower = (date: string | null | undefined, today: string, done = false) => {
  const s = dueWords(date, today, done);
  return s.charAt(0).toLowerCase() + s.slice(1);
};

/** A promised day in words: "Today", "Tomorrow", "Fri 4 Dec", or "Sun 29 Nov, 1 day late". */
export function whenWords(date: string | null | undefined, today: string, done = false): string {
  if (!date) return "No date set";
  const n = daysBetween(today, date);
  if (!done && n < 0) return `${dayLabel(date, today)}, ${-n} ${n === -1 ? "day" : "days"} late`;
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  return dayLabel(date, today);
}

export const firstWord = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/** A record's link, if it has an id. */
export const to = (path: string, id: string | null | undefined) => (id ? `${path}/${id}` : null);

// ---------- Small pieces ----------

/** A code (a tag, a HUID, an order number) with a copy icon beside it. */
export function Code({ value, what, plain }: { value: string | null | undefined; what: string; plain?: boolean }) {
  if (!value) return <span className="muted">–</span>;
  return (
    <span className="jw-code" data-plain={plain || undefined}>
      <code>{value}</code>
      <CopyButton value={value} label={`Copy the ${what} ${value}`} />
    </span>
  );
}

/** Weight typed in grams (up to 3 decimals), kept in milligrams. */
export function GramsInput({ id, value, onChange, placeholder = "0.000", describedBy, invalid, label }: { id: string; value: number | null | undefined; onChange: (mg: number | null) => void; placeholder?: string; describedBy?: string; invalid?: boolean; label?: string }) {
  const show = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(Math.round(v) / 1000));
  const [text, setText] = useState(show(value));
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current) {
      last.current = value;
      setText(show(value));
    }
  }, [value]);
  const bad = text.trim() !== "" && !/^\d+(\.\d{0,3})?$/.test(text.trim().replace(/,/g, ""));
  return (
    <span className="suffix-input jw-unit" data-invalid={invalid || bad || undefined}>
      <input
        id={id}
        inputMode="decimal"
        value={text}
        placeholder={placeholder}
        aria-label={label}
        aria-describedby={describedBy}
        aria-invalid={invalid || bad || undefined}
        onChange={(e) => {
          const t = e.target.value;
          setText(t);
          const clean = t.trim().replace(/,/g, "");
          if (clean === "") {
            last.current = null;
            onChange(null);
          } else if (/^\d+(\.\d{0,3})?$/.test(clean)) {
            const mg = Math.round(Number(clean) * 1000);
            last.current = mg;
            onChange(mg);
          }
        }}
      />
      <span aria-hidden="true">g</span>
    </span>
  );
}

/** A plain number (count, percent, carats) that keeps what's typed while the value stays a number or null. */
export function NumInput({ id, value, onChange, placeholder, describedBy, label, suffix, invalid }: { id: string; value: number | null | undefined; onChange: (v: number | null) => void; placeholder?: string; describedBy?: string; label?: string; suffix?: string; invalid?: boolean }) {
  const [text, setText] = useState(value === null || value === undefined ? "" : String(value));
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current) {
      last.current = value;
      setText(value === null || value === undefined ? "" : String(value));
    }
  }, [value]);
  const bad = text.trim() !== "" && !Number.isFinite(Number(text.replace(/,/g, "")));
  const input = (
    <input
      id={id}
      inputMode="decimal"
      value={text}
      placeholder={placeholder}
      aria-label={label}
      aria-describedby={describedBy}
      aria-invalid={invalid || bad || undefined}
      onChange={(e) => {
        const t = e.target.value;
        setText(t);
        const n = t.trim() === "" ? null : Number(t.replace(/,/g, ""));
        if (n === null || Number.isFinite(n)) {
          last.current = n;
          onChange(n);
        }
      }}
    />
  );
  return suffix ? (
    <span className="suffix-input jw-unit">
      {input}
      <span aria-hidden="true">{suffix}</span>
    </span>
  ) : (
    input
  );
}

/** Stones as rows: what, how many, carats and (where money may be seen) the line's price. */
export function StonesEditor({ value, onChange, withValue = true, label = "Stones" }: { value: StoneRow[]; onChange: (v: StoneRow[]) => void; withValue?: boolean; label?: string }) {
  const base = useId();
  const set = (i: number, patch: Partial<StoneRow>) => onChange(value.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <div className="jw-stones" role="group" aria-label={label}>
      {value.map((r, i) => (
        <div key={r.id ?? i} className="jw-stones__row" data-money={withValue || undefined}>
          <span className="jw-stones__cell">
            <label className="jw-stones__label" htmlFor={`${base}-t${i}`}>
              Stone
            </label>
            <Select id={`${base}-t${i}`} value={r.type} options={STONE_TYPES} onChange={(v) => set(i, { type: v })} required />
          </span>
          <span className="jw-stones__cell">
            <label className="jw-stones__label" htmlFor={`${base}-c${i}`}>
              Count
            </label>
            <NumInput id={`${base}-c${i}`} value={r.count} onChange={(v) => set(i, { count: v })} placeholder="1" />
          </span>
          <span className="jw-stones__cell">
            <label className="jw-stones__label" htmlFor={`${base}-k${i}`}>
              Carats
            </label>
            <NumInput id={`${base}-k${i}`} value={r.carat} onChange={(v) => set(i, { carat: v })} placeholder="0.25" />
          </span>
          {withValue && (
            <span className="jw-stones__cell">
              <label className="jw-stones__label" htmlFor={`${base}-v${i}`}>
                Price (all of them)
              </label>
              <MoneyInput id={`${base}-v${i}`} value={r.value ?? null} onChange={(v) => set(i, { value: v })} />
            </span>
          )}
          <button type="button" className="items__remove jw-stones__remove" aria-label={`Remove stone row ${i + 1}`} onClick={() => onChange(value.filter((_, j) => j !== i))}>
            <Icon name="close" />
          </button>
        </div>
      ))}
      <button type="button" className="btn" data-variant="quiet" data-size="small" onClick={() => onChange([...value, { id: Math.random().toString(36).slice(2, 12), type: "diamond", count: 1, carat: null, weight: null, value: null, note: "" }])}>
        <span className="btn__label">
          <Icon name="plus" />
          {value.length ? "Add another stone" : "Add stones"}
        </span>
      </button>
    </div>
  );
}

/** A price as the calculator works it out: each line with how it's worked out, GST, the total and the rounded figure. */
export function BreakdownView({ b, caption, rateLine, panNote, compact }: { b: Breakdown; caption?: string; rateLine?: ReactNode; panNote?: ReactNode; compact?: boolean }) {
  return (
    <div className="jw-breakdown" data-compact={compact || undefined}>
      {rateLine && <p className="jw-breakdown__rate">{rateLine}</p>}
      <table className="jw-breakdown__table">
        {caption && <caption className="sr-only">{caption}</caption>}
        <tbody>
          {b.lines.map((l) => (
            <tr key={l.key}>
              <th scope="row">
                <span className="jw-breakdown__label">{l.label}</span>
                {!compact && <span className="jw-breakdown__basis">{l.basis}</span>}
              </th>
              <td className="num">{l.amount_label}</td>
            </tr>
          ))}
          <tr className="jw-breakdown__sub">
            <th scope="row">Before GST</th>
            <td className="num">{money(b.value)}</td>
          </tr>
          {b.gst.map((g) => (
            <tr key={g.rate}>
              <th scope="row">
                <span className="jw-breakdown__label">{g.label}</span>
              </th>
              <td className="num">{g.tax_label}</td>
            </tr>
          ))}
          <tr className="jw-breakdown__total">
            <th scope="row">Total</th>
            <td className="num">{b.total_label}</td>
          </tr>
        </tbody>
      </table>
      <p className="jw-breakdown__about">
        <span>{b.about_label}</span>
        <span className="muted small">to the rupee</span>
      </p>
      {panNote}
    </div>
  );
}

/** An order's stages: what's done (and when), where it is, what's next (with planned dates). Compact: a row of dots with the current stage named under it. */
export function StageTracker({ steps, label = "Stages", compact }: { steps: StageStep[]; label?: string; compact?: boolean }) {
  const now = steps.findIndex((s) => s.state === "now");
  const cur = steps[now];
  return (
    <div className="jw-stages-wrap" data-compact={compact || undefined}>
      <ol className="jw-stages" aria-label={label}>
        {steps.map((s, i) => (
          <li key={s.key} className="jw-stage" data-state={s.state} aria-current={s.state === "now" ? "step" : undefined}>
            <span className="jw-stage__dot" aria-hidden="true">
              {s.state === "done" ? <Icon name="check" /> : i + 1}
            </span>
            <span className="jw-stage__text">
              <span className="jw-stage__label">{s.label}</span>
              <span className="jw-stage__date">{s.date_label || (s.state === "next" ? "Not planned yet" : s.state === "done" ? "Done" : "")}</span>
            </span>
            <span className="sr-only">{s.state === "done" ? ", done" : s.state === "now" ? ", where it is now" : i > now ? ", still to come" : ""}</span>
          </li>
        ))}
      </ol>
      {compact && cur && (
        <p className="jw-stages__now" aria-hidden="true">
          <strong>{cur.label}</strong>
          {cur.date_label ? ` · ${cur.date_label}` : ""}
          <span className="muted"> · stage {now + 1} of {steps.length}</span>
        </p>
      )}
    </div>
  );
}

/** Today's rates as the studio's board: a gram of each purity, and how it moved since the last rates. */
export function RateBoard({ card, compact }: { card: RatesCard; compact?: boolean }) {
  if (!card.items.length) return <p className="muted">No rates have been set yet.</p>;
  return (
    <ul className="jw-board" data-compact={compact || undefined} aria-label={`Rates a gram, ${card.date_label || "not set"}`}>
      {card.items.map((r) => {
        const dir = r.change === null || r.change === 0 ? "same" : r.change > 0 ? "up" : "down";
        return (
          <li key={r.purity} className="jw-board__item">
            <span className="jw-board__name">{r.label}</span>
            <span className="jw-board__rate num">{r.per_gram.label}</span>
            <span className="jw-board__move" data-dir={dir}>
              {dir === "up" ? "▲ " : dir === "down" ? "▼ " : ""}
              {r.change_label || "First rates set"}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** The metal a craftsman holds, by purity: out on open jobs, and anything short on jobs received. */
export function MetalHeld({ purities, label }: { purities: PurityBalance[]; label: string }) {
  return (
    <ul className="jw-holders__metal" aria-label={label}>
      {purities.map((p) => (
        <li key={p.purity}>
          <span>{p.label}</span>
          {p.out > 0 && <span className="num">{g3(p.out)} out</span>}
          {p.short > 0 && <span className="jw-short">{g3(p.short)} short</span>}
        </li>
      ))}
    </ul>
  );
}

/** A link that looks like a button and opens in a new tab. */
export function ExtButton({ href, icon, children, size = "normal", describedBy }: { href: string; icon?: IconName; children: ReactNode; size?: "small" | "normal"; describedBy?: string }) {
  return (
    <a className="btn" data-size={size} href={href} target="_blank" rel="noreferrer" aria-describedby={describedBy}>
      <span className="btn__label">
        {icon && <Icon name={icon} />}
        {children}
      </span>
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

/** A heading link for a record on lists: its title, linked when there's somewhere to go. */
export function RecLink({ to: href, children }: { to: string | null; children: ReactNode }) {
  return href ? (
    <Link className="list__title" to={href}>
      {children}
    </Link>
  ) : (
    <span className="list__title">{children}</span>
  );
}

/** Uploads a file onto a record (a piece's photo, an order's design or brief photo). */
export async function uploadTo(entity: string, entityId: string, file: File): Promise<{ id: string; name: string; type: string }> {
  const f = new FormData();
  f.set("file", file);
  f.set("entity", entity);
  f.set("entity_id", entityId);
  return upload<{ id: string; name: string; type: string }>("/files", f);
}

export const isImage = (type: string) => /^image\//.test(type);

/** The data of a record, typed. */
export type R<T> = Rec<T>;
