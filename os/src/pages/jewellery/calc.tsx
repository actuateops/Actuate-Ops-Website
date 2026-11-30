// The price calculator: a piece described (metal, weight, making, wastage,
// stones, hallmarking, the customer's own metal) priced by the server's one
// set of rules (POST /api/jewellery/price) at today's rate, or at an
// order's locked rate. The same form sits on its own page, in bills and in
// orders, so every price anyone quotes agrees with the bill.

import { useEffect, useId, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { money, moneyShort } from "../../../shared/format.ts";
import { gramsShort, makingLabel, type Breakdown } from "../../../shared/products/jewellery/pricing.ts";
import { CATEGORIES, STYLES } from "../../../shared/products/jewellery/entities.ts";
import { ApiError, post } from "../../lib/api.ts";
import { Field, MoneyInput, Select } from "../../components/fields.tsx";
import { Note } from "../../components/ui.tsx";
import { BreakdownView, dayLabel, GramsInput, NumInput, StonesEditor, useJwSettings, useSoldPurities, type JewellerySettings, type StoneRow } from "./common.tsx";

export interface CalcInput {
  purity: string;
  /** Net metal weight, milligrams. */
  net: number | null;
  category: string;
  style: string;
  making_kind: "default" | "percent" | "per_gram" | "flat";
  making_pct: number | null;
  /** Paise: a gram, or for the piece. */
  making_amount: number | null;
  /** Percent of the weight; null for the studio's usual. */
  wastage: number | null;
  stones: StoneRow[];
  /** Pieces to hallmark; 0 for none. */
  hallmark_pieces: number;
  own_metal: boolean;
}

/** The worked example: a 10 g 22K chain at 10% making. */
export const EXAMPLE: CalcInput = { purity: "k22", net: 10_000, category: "chain", style: "plain", making_kind: "percent", making_pct: 10, making_amount: null, wastage: null, stones: [], hallmark_pieces: 0, own_metal: false };

export interface PriceResult {
  breakdown: Breakdown;
  /** The rates' day, or null when an order's locked rate was used. */
  rate_date: string | null;
  today_rates: boolean;
  pan_needed: boolean;
}

/** A value once it has stopped changing for a moment (typing doesn't call the server on every key). */
export function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value);
  const key = JSON.stringify(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return v;
}

/** What the server's calculator sends for a described piece. */
export const priceBody = (i: CalcInput, rate?: number | null) =>
  i.net && i.net > 0
    ? {
        purity: i.purity,
        net: i.net,
        category: i.category,
        style: i.style,
        making_kind: i.making_kind,
        making_pct: i.making_kind === "percent" ? i.making_pct : null,
        making_amount: i.making_kind === "per_gram" || i.making_kind === "flat" ? i.making_amount : null,
        wastage: i.wastage,
        stones: i.stones.filter((s) => s.type).map((s) => ({ type: s.type, count: s.count ?? 0, carat: s.carat, weight: s.weight, value: s.value ?? 0, note: s.note ?? "" })),
        hallmark_pieces: i.hallmark_pieces,
        own_metal: i.own_metal,
        ...(rate ? { rate } : {}),
      }
    : null;

/** The breakdown for a described piece, worked out by the server as it's typed. */
export function usePrice(body: Record<string, unknown> | null) {
  const b = useDebounced(body);
  return useQuery<PriceResult, ApiError>({ queryKey: ["api", "/jewellery/price", b], queryFn: () => post<PriceResult>("/jewellery/price", b), enabled: !!b, placeholderData: keepPreviousData, retry: false, staleTime: 30_000 });
}

/** "The usual for chains: 10%", from the studio's settings. */
export function usualMaking(s: JewellerySettings | undefined, category: string, style: string): string {
  if (!s) return "The studio's usual making";
  if (style === "polki") {
    const [lo, hi] = s.styles.polki;
    return `Polki and temple work: ${Math.round(((lo + hi) / 2) * 100) / 100}% (the middle of ${lo} to ${hi}%)`;
  }
  const rule = s.making[category] ?? s.making.other;
  const name = CATEGORIES.find((c) => c.value === category)?.label.toLowerCase() ?? "pieces";
  return rule ? `The usual for ${name === "other" ? "other pieces" : name.endsWith("s") ? name : `${name}s`}: ${makingLabel(rule)}` : "The studio's usual making";
}

const MAKING_CHOICES = (usual: string) => [
  { value: "default", label: usual },
  { value: "percent", label: "A percentage of the metal value" },
  { value: "per_gram", label: "An amount a gram" },
  { value: "flat", label: "One amount for the piece" },
];

/** The form: what the piece is, and how it's charged. */
export function CalcFields({ value, onChange, compact, idPrefix }: { value: CalcInput; onChange: (v: CalcInput) => void; compact?: boolean; idPrefix?: string }) {
  const auto = useId();
  const id = idPrefix ?? auto;
  const s = useJwSettings().data?.settings;
  const purities = useSoldPurities();
  const set = <K extends keyof CalcInput>(k: K, v: CalcInput[K]) => onChange({ ...value, [k]: v });
  const gold = !["silver", "platinum"].includes(value.purity);
  const usual = usualMaking(s, value.category, value.style);
  return (
    <div className="jw-calc" data-compact={compact || undefined}>
      <div className="form-grid">
        <Field label="Metal" id={`${id}-metal`} required>
          <Select id={`${id}-metal`} value={value.purity} options={purities} onChange={(v) => set("purity", v)} required />
        </Field>
        <Field label="Net weight" id={`${id}-net`} required hint="The metal only, without stones. Up to 3 decimals: 10.250.">
          <GramsInput id={`${id}-net`} value={value.net} onChange={(v) => set("net", v)} describedBy={`${id}-net-hint`} placeholder="10.000" />
        </Field>
        <Field label="Piece" id={`${id}-cat`}>
          <Select id={`${id}-cat`} value={value.category} options={CATEGORIES} onChange={(v) => set("category", v || "other")} required />
        </Field>
        <Field label="Work" id={`${id}-style`} hint={s ? `Plain ${s.styles.plain[0]} to ${s.styles.plain[1]}%, studio designs ${s.styles.studio[0]} to ${s.styles.studio[1]}%, polki and temple ${s.styles.polki[0]} to ${s.styles.polki[1]}%.` : undefined}>
          <Select id={`${id}-style`} value={value.style} options={STYLES} onChange={(v) => set("style", v || "studio")} required describedBy={`${id}-style-hint`} />
        </Field>
        <Field label="Making charges" id={`${id}-mk`}>
          <Select id={`${id}-mk`} value={value.making_kind} options={MAKING_CHOICES(usual)} onChange={(v) => set("making_kind", (v || "default") as CalcInput["making_kind"])} required />
        </Field>
        {value.making_kind === "percent" ? (
          <Field label="Making %" id={`${id}-mp`}>
            <NumInput id={`${id}-mp`} value={value.making_pct} onChange={(v) => set("making_pct", v)} suffix="%" placeholder="12" />
          </Field>
        ) : value.making_kind === "per_gram" || value.making_kind === "flat" ? (
          <Field label={value.making_kind === "per_gram" ? "Making a gram" : "Making for the piece"} id={`${id}-ma`}>
            <MoneyInput id={`${id}-ma`} value={value.making_amount} onChange={(v) => set("making_amount", v)} />
          </Field>
        ) : (
          <div className="field jw-calc__usual">
            <span className="field__label">Making used</span>
            <p className="muted">{usual.split(": ")[1] ?? usual}</p>
          </div>
        )}
        <Field label="Wastage" id={`${id}-w`} hint={s ? `Charged on the weight at the same rate. Leave empty for the studio's usual (${s.wastage}%).` : undefined}>
          <NumInput id={`${id}-w`} value={value.wastage} onChange={(v) => set("wastage", v)} suffix="%" placeholder={s ? String(s.wastage) : "0"} describedBy={`${id}-w-hint`} />
        </Field>
        <Field label="Pieces to hallmark" id={`${id}-h`} hint={gold ? (s ? `${money(s.hallmark)} a piece. 0 for none.` : "0 for none.") : "Only gold is hallmarked here."}>
          <NumInput id={`${id}-h`} value={gold ? value.hallmark_pieces : 0} onChange={(v) => set("hallmark_pieces", Math.max(0, Math.round(v ?? 0)))} placeholder="0" describedBy={`${id}-h-hint`} />
        </Field>
        <div className="field" data-wide>
          <label className="check">
            <input type="checkbox" checked={value.own_metal} onChange={(e) => set("own_metal", e.target.checked)} aria-describedby={`${id}-own-hint`} />
            <span>Made from the customer's own metal (job work)</span>
          </label>
          <p className="field__hint" id={`${id}-own-hint`}>
            No metal value is charged; making is billed as job work{s ? ` at ${s.gst.job_work}% GST` : ""}.
          </p>
        </div>
        <div className="field" data-wide>
          <span className="field__label">Stones</span>
          <StonesEditor value={value.stones} onChange={(v) => set("stones", v)} />
        </div>
      </div>
    </div>
  );
}

/** The breakdown for a calculator's input, with the rate it used and the PAN note above the limit. */
export function CalcResult({ input, rate, lockedOn, today, title = "Price" }: { input: CalcInput; rate?: number | null; lockedOn?: string; today: string; title?: string }) {
  const s = useJwSettings().data?.settings;
  const body = priceBody(input, rate);
  const q = usePrice(body);
  if (!body)
    return (
      <div className="jw-calc-out jw-calc-out--empty">
        <p className="muted">Enter the net weight and the price appears here, line by line.</p>
      </div>
    );
  if (q.error && !q.data)
    return (
      <div className="jw-calc-out">
        <Note tone="warn">{q.error.message}</Note>
      </div>
    );
  if (!q.data)
    return (
      <div className="jw-calc-out jw-calc-out--empty">
        <p className="muted">Working it out…</p>
      </div>
    );
  const r = q.data;
  const b = r.breakdown;
  const when = rate ? `locked on ${dayLabel(lockedOn, today) || "the order"}` : r.rate_date === today ? `today's rate (${dayLabel(today, today)})` : `the rate of ${dayLabel(r.rate_date, today)}`;
  return (
    <div className="jw-calc-out" aria-busy={q.isFetching || undefined}>
      <p className="sr-only" role="status" aria-live="polite">
        {q.isFetching ? "Working out the price" : `${title}: ${b.about_label}`}
      </p>
      {!rate && !r.today_rates && <Note tone="warn">Today's rates aren't set yet, so this uses the last rates the studio set. Set today's rates before quoting a customer.</Note>}
      {q.error && <Note tone="warn">{q.error.message}</Note>}
      <BreakdownView
        b={b}
        caption={`${title} breakdown`}
        rateLine={
          <>
            {b.own_metal ? "The customer's own metal" : b.purity_label} at <strong>{b.rate_label}</strong>, {when}
          </>
        }
        panNote={
          r.pan_needed ? (
            <Note tone="warn" icon="shield">
              Above {moneyShort(s?.pan_limit ?? 20_000_000)} the bill needs the customer's PAN, or Form 60 if they have none, and cash of {moneyShort(s?.cash_limit ?? 20_000_000)} or more can't be taken on one bill.
            </Note>
          ) : null
        }
      />
    </div>
  );
}

/** The breakdown as a message to paste into WhatsApp: the same words the assistant uses. */
export function breakdownText(b: Breakdown, input: CalcInput, when: string): string {
  const word = (label: string) => (label.split(",")[0] ?? label).toLowerCase();
  const parts = b.lines.map((l) => (l.key === "metal" ? `${word(l.label)} ${l.label.split(", ")[1] ?? ""} = ${l.amount_label}` : `${word(l.label)} ${l.amount_label}`));
  const gst = b.gst.map((g) => `GST of ${g.tax_label} (${g.label.replace(/^GST /, "")})`);
  const what = CATEGORIES.find((c) => c.value === input.category)?.label.toLowerCase() ?? "piece";
  const head = `A ${gramsShort(b.net)} ${b.purity_label} ${what === "other" ? "piece" : what} at ${b.making_label} making, at ${when}`;
  return `${head}: ${[...parts, ...gst].join(", ")}. ${b.about_label}. The final price depends on the exact weight and design.`;
}
