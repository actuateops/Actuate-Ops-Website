// What Event OS's pages share: the records as the app reads them, labels
// for stored values, date wording, the run sheet timeline, and small pieces
// (date tiles, link buttons, a confirm dialog).

import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { optionLabel } from "../../../shared/schema.ts";
import { entity } from "../../../shared/entities.ts";
import { daysBetween, formatDate, formatTime, localNow, relativeDay, type LocalNow } from "../../../shared/dates.ts";
import { useBoot } from "../../app/boot.tsx";
import { patch } from "../../lib/api.ts";
import { useAction, useList } from "../../lib/data.ts";
import { Dialog } from "../../components/Dialog.tsx";
import { Icon, type IconName } from "../../components/Icons.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Button } from "../../components/ui.tsx";
import "./events.css";

// ---------- Records ----------

export interface Enq {
  name: string;
  phone: string;
  email: string;
  event_type: string;
  date: string;
  city: string;
  venue: string;
  guests: number | null;
  budget: number | null;
  source: string;
  message: string;
  follow_up: string;
  owner: string;
  lost_reason: string;
  notes: string;
  status: string;
}

export interface Fn {
  id: string;
  name: string;
  date: string;
  start: string;
  end: string;
  venue: string;
}

export interface Ev {
  name: string;
  customer_id: string;
  customer_name: string;
  type: string;
  start: string;
  end: string;
  city: string;
  venue: string;
  guests: number | null;
  budget: number | null;
  functions: Fn[] | null;
  owner: string;
  enquiry_id: string;
  notes: string;
  status: string;
}

export interface PropItem {
  id: string;
  section: string;
  desc: string;
  qty: number | null;
  unit: string;
  cost: number | null;
  price: number | null;
}

export interface Prop {
  number: string;
  enquiry_id: string;
  event_id: string;
  customer_name: string;
  title: string;
  event_type: string;
  date: string;
  guests: number | null;
  items: PropItem[] | null;
  discount: number | null;
  tax: number | null;
  terms: string;
  valid_until: string;
  accepted_name: string;
  accepted_at: string;
  status: string;
}

export interface Guest {
  event_id: string;
  name: string;
  phone: string;
  side: string;
  pax: number;
  functions: string[] | null;
  room: string;
  arrival: string;
  departure: string;
  pickup: boolean;
  dietary: string;
  notes: string;
  checked_in: Record<string, string> | null;
  nudged_at: string;
  status: string;
}

export interface Booking {
  event_id: string;
  vendor_id: string;
  vendor_name: string;
  service: string;
  function_id: string;
  amount: number;
  paid: number | null;
  due_on: string;
  notes: string;
  status: string;
}

export interface Vendor {
  name: string;
  category: string;
  contact: string;
  phone: string;
  email: string;
  city: string;
  rates: string;
  rating: string;
  gstin: string;
  upi: string;
  notes: string;
}

export interface Run {
  event_id: string;
  function_id: string;
  at: string;
  title: string;
  owner: string;
  vendor_id: string;
  notes: string;
  done: boolean;
}

export interface Task {
  title: string;
  parent_entity: string;
  parent_id: string;
  due: string;
  assignee: string;
  priority: string;
  status: string;
  details: string;
}

export interface Pkg {
  name: string;
  section: string;
  unit: string;
  cost: number | null;
  price: number;
  notes: string;
}

export interface Inv {
  number: string;
  party_name: string;
  link_id: string;
  date: string;
  due_date: string;
  items: { desc: string; qty: number; rate: number; tax: number }[] | null;
  paid: number | null;
  status: string;
}

export interface Payout {
  booking_id: string;
  event_id: string;
  vendor_name: string;
  date: string;
  amount: number;
  mode: string;
  reference: string;
}

export interface Expense {
  event_id: string;
  date: string;
  category: string;
  amount: number;
  note: string;
}

/** GET /api/events/events/:id: everything about one event. */
export interface EventView {
  event: Rec<Ev>;
  run: Rec<Run>[];
  tasks: Rec<Task>[];
  guests: { total: number; people: number; yes: number; maybe: number; no: number; waiting: number; rooms: number; pickups: number; checkedIn: number };
  money: {
    contract: number;
    plannedCost: number | null;
    invoiced: number;
    received: number;
    dueFromCustomer: number;
    vendorCost: number;
    paidOut: number;
    owedToVendors: number;
    expenses: number;
    margin: number;
    marginPct: number | null;
    cash: number;
    invoices: Rec<Inv>[];
    bookings: Rec<Booking>[];
    payouts: Rec<Payout>[];
    expensesList: Rec<Expense>[];
  };
}

// ---------- Labels for stored values ----------

const optionsOf = (ent: string, key: string) => entity(ent)?.fields.find((f) => f.key === key)?.options;
export const statusesOf = (ent: string) => entity(ent)?.statuses ?? [];
export const labelOf = (ent: string, key: string, v: unknown) => optionLabel(optionsOf(ent, key), v);
export const typeLabel = (v: unknown) => labelOf("event", "type", v);
export const sourceLabel = (v: unknown) => labelOf("enquiry", "source", v);
export const categoryLabel = (v: unknown) => labelOf("vendor", "category", v);
export const sideLabel = (v: unknown) => labelOf("guest", "side", v);
export const sectionLabel = (v: unknown) => labelOf("package", "section", v);
export const modeLabel = (v: unknown) => labelOf("payout", "mode", v);
export const expenseLabel = (v: unknown) => labelOf("expense", "category", v);
export const ratingLabel = (v: unknown) => labelOf("vendor", "rating", v);

/** Enquiry stages still in play. */
export const OPEN_STAGES = ["new", "contacted", "proposal"];

// ---------- Numbers and dates in words ----------

/** "Due today" → "due today", for the middle of a sentence. */
export const lower1 = (s: string) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);

/** 0.234 → "23%". */
export function pct(x: number | null | undefined): string {
  if (x === null || x === undefined || !Number.isFinite(x)) return "";
  const n = Math.round(x * 100);
  return `${n < 0 ? "−" : ""}${Math.abs(n)}%`;
}

const sameYear = (d: string, today: string) => d.slice(0, 4) === today.slice(0, 4);

/** "13 Dec" this year, "13 Dec 2027" otherwise. */
export const shortDate = (d: string, today: string, weekday = false) => formatDate(d, { noYear: sameYear(d, today), weekday });

/** "13 to 15 Dec", "30 Dec to 2 Jan 2027", or one day. */
export function dateRange(start: string, end: string | null | undefined, today: string, weekday = false): string {
  if (!start) return "";
  const last = end && end > start ? end : null;
  if (!last) return shortDate(start, today, weekday);
  const oneYear = start.slice(0, 4) === last.slice(0, 4);
  const noYear = oneYear && sameYear(start, today);
  if (oneYear && start.slice(5, 7) === last.slice(5, 7)) return `${weekday ? formatDate(start, { weekday: true, noYear: true }) : Number(start.slice(8, 10))} to ${formatDate(last, { noYear, weekday })}`;
  if (oneYear) return `${formatDate(start, { noYear: true, weekday })} to ${formatDate(last, { noYear, weekday })}`;
  return `${formatDate(start, { weekday })} to ${formatDate(last, { weekday })}`;
}

/** "4 pm to 8 pm". */
export function timeRange(start?: string | null, end?: string | null): string {
  if (!start) return "";
  return end ? `${formatTime(start)} to ${formatTime(end)}` : formatTime(start);
}

/** Where an event is in time: "In 18 days", "Tomorrow", "Today", "Day 2 of 3", "20 days ago". */
export function countdown(start: string, end: string | null | undefined, today: string): string {
  const last = end && end > start ? end : start;
  if (start <= today && today <= last) return start === last ? "Today" : `Day ${daysBetween(start, today) + 1} of ${daysBetween(start, last) + 1}`;
  const n = daysBetween(today, start);
  if (n === 1) return "Tomorrow";
  if (n > 1) return n <= 45 ? `In ${n} days` : n <= 120 ? `In ${Math.round(n / 7)} weeks` : `In ${Math.round(n / 30)} months`;
  const ago = daysBetween(last, today);
  if (ago === 1) return "Yesterday";
  return ago <= 45 ? `${ago} days ago` : ago <= 120 ? `${Math.round(ago / 7)} weeks ago` : `${Math.round(ago / 30)} months ago`;
}

export const isOn = (start: string, end: string | null | undefined, today: string) => start <= today && today <= (end && end > start ? end : start);

/** A due date in words: "Due today", "Due Tue 2 Dec", "Overdue since 25 Nov". */
export function dueWords(date: string, today: string, verb = "Due"): string {
  if (!date) return "";
  const n = daysBetween(today, date);
  if (n === 0) return `${verb} today`;
  if (n === 1) return `${verb} tomorrow`;
  if (n < 0) return `Overdue since ${shortDate(date, today)}`;
  return `${verb} ${shortDate(date, today, true)}`;
}

/** A follow-up date in words. */
export function followWords(date: string, today: string): string {
  if (!date) return "";
  const n = daysBetween(today, date);
  if (n === 0) return "Follow up today";
  if (n === 1) return "Follow up tomorrow";
  if (n < 0) return `Follow-up was due ${shortDate(date, today)}`;
  return `Follow up ${shortDate(date, today, true)}`;
}

/** A stored UTC time (created, accepted) as the install's local day and time. */
export function localStamp(iso: string, tz: string, today: string): string {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return "";
  const l = localNow(tz, d);
  return `${relativeDay(l.date, today)}, ${formatTime(l.time)}`;
}

/** A stored UTC time for the middle of a sentence: "today at 9:10 pm", "on Sat 20 Aug at 9:10 pm". */
export function atWords(iso: string, tz: string, today: string): string {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return "";
  const l = localNow(tz, d);
  const day = relativeDay(l.date, today);
  return `${/^(Today|Yesterday|Tomorrow)$/.test(day) ? day.toLowerCase() : `on ${day}`} at ${formatTime(l.time)}`;
}

/** The install's local date of a stored UTC time. */
export function localDay(iso: string, tz: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : localNow(tz, d).date;
}

/** The wall-clock time where the business is, kept up to date. */
export function useLocalNow(): LocalNow {
  const { tz } = useBoot();
  const [now, setNow] = useState(() => localNow(tz));
  useEffect(() => {
    const t = window.setInterval(() => setNow(localNow(tz)), 30_000);
    return () => window.clearInterval(t);
  }, [tz]);
  return now;
}

/** Values changed on this screen, shown until the server's copy catches up. */
export function useLocalValues<V>(server: Record<string, V>) {
  const [local, setLocal] = useState<Record<string, V>>({});
  useEffect(() => {
    setLocal((l) => {
      const keep = Object.keys(l).filter((k) => !Object.is(server[k], l[k]));
      return keep.length === Object.keys(l).length ? l : Object.fromEntries(keep.map((k) => [k, l[k] as V]));
    });
  }, [server]);
  return {
    get: (id: string): V | undefined => (id in local ? local[id] : server[id]),
    set: (id: string, v: V) => setLocal((l) => ({ ...l, [id]: v })),
    drop: (id: string) =>
      setLocal((l) => {
        const n = { ...l };
        delete n[id];
        return n;
      }),
  };
}

/**
 * Saves a choice once it settles, so a keyboard arrowing through a date or
 * a select sends one change, not one per step. A change still waiting when
 * the page closes is sent then.
 */
export function useSettled<T>(fn: (v: T) => void, ms = 600) {
  const timer = useRef<number | undefined>(undefined);
  const pending = useRef<{ v: T } | null>(null);
  const latest = useRef(fn);
  useEffect(() => {
    latest.current = fn;
  });
  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      if (pending.current) latest.current(pending.current.v);
    },
    [],
  );
  return (v: T) => {
    pending.current = { v };
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      pending.current = null;
      latest.current(v);
    }, ms);
  };
}

/** Vendor names by id (for run sheets, which keep only the id). */
export function useVendorNames(enabled: boolean) {
  const list = useList<Vendor>("vendor", { limit: 500, sort: "title" }, enabled);
  const names = useMemo(() => new Map((list.data?.items ?? []).map((v) => [v.id, v.data.name])), [list.data]);
  return (id: string | null | undefined) => (id ? (names.get(id) ?? "") : "");
}

// ---------- Small pieces ----------

/** A calendar tile: month over day. */
export function DateTile({ date, tone }: { date: string; tone?: "live" }) {
  const month = formatDate(date).split(" ")[1] ?? "";
  return (
    <span className="ev-date" data-tone={tone} aria-hidden="true">
      <span className="ev-date__m">{month}</span>
      <span className="ev-date__d">{Number(date.slice(8, 10))}</span>
    </span>
  );
}

/** A link that looks like a button, with an optional description. */
export function LinkBtn({ to, icon, children, variant = "secondary", size = "normal", describedBy, external }: { to: string; icon?: IconName; children: ReactNode; variant?: "primary" | "secondary" | "quiet"; size?: "small" | "normal"; describedBy?: string; external?: boolean }) {
  const inner = (
    <span className="btn__label">
      {icon && <Icon name={icon} />}
      {children}
    </span>
  );
  if (/^(tel|mailto):/.test(to))
    return (
      <a className="btn" data-variant={variant} data-size={size} href={to} aria-describedby={describedBy}>
        {inner}
      </a>
    );
  return external ? (
    <a className="btn" data-variant={variant} data-size={size} href={to} target="_blank" rel="noreferrer" aria-describedby={describedBy}>
      {inner}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  ) : (
    <Link className="btn" data-variant={variant} data-size={size} to={to} aria-describedby={describedBy}>
      {inner}
    </Link>
  );
}

/** A number box that keeps what's typed ("1.", "") while the value stays a number or null. */
export function NumberInput({ id, value, onChange, placeholder, describedBy, label }: { id: string; value: number | null | undefined; onChange: (v: number | null) => void; placeholder?: string; describedBy?: string; label?: string }) {
  const [text, setText] = useState(value === null || value === undefined ? "" : String(value));
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current) {
      last.current = value;
      setText(value === null || value === undefined ? "" : String(value));
    }
  }, [value]);
  return (
    <input
      id={id}
      inputMode="decimal"
      value={text}
      placeholder={placeholder}
      aria-label={label}
      aria-describedby={describedBy}
      aria-invalid={text.trim() !== "" && !Number.isFinite(Number(text.replace(/,/g, ""))) ? true : undefined}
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
}

/** A count beside a tab's name. */
export function Count({ n }: { n: number }) {
  return n ? <span className="ev-count">{n}</span> : null;
}

/** A yes/no question with what happens spelled out. */
export function Confirm({ open, onClose, title, children, confirmLabel, onConfirm, busy, danger }: { open: boolean; onClose: () => void; title: string; children: ReactNode; confirmLabel: string; onConfirm: () => void; busy?: boolean; danger?: boolean }) {
  return (
    <Dialog open={open} onClose={onClose} title={title} size="small">
      <div className="dialog__body">
        {children}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant={danger ? "danger" : "primary"} busy={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

/** A vendor's rating as stars, with its words for screen readers. */
export function Stars({ value }: { value: string }) {
  const n = Number(value) || 0;
  if (!n) return <span className="muted">Not rated</span>;
  return (
    <span className="ev-stars" title={ratingLabel(value)}>
      <span aria-hidden="true">
        {[1, 2, 3, 4, 5].map((i) => (
          <Icon key={i} name="star" className={i <= n ? "icon ev-star ev-star--on" : "icon ev-star"} />
        ))}
      </span>
      <span className="sr-only">
        {ratingLabel(value)} ({n} of 5)
      </span>
    </span>
  );
}

// ---------- The run sheet as a timeline ----------

/**
 * A day's run sheet: done items ticked, a line at the current time (when
 * it's today), what's happening now and the next item picked out.
 */
export function RunTimeline({ items, nowAt, editable, vendorName, onOpen, empty }: { items: Rec<Run>[]; nowAt: string | null; editable: boolean; vendorName?: (id: string) => string; onOpen?: (r: Rec<Run>) => void; empty?: ReactNode }) {
  const toast = useToast();
  const sorted = useMemo(() => [...items].sort((a, b) => a.data.at.localeCompare(b.data.at)), [items]);
  const server = useMemo(() => Object.fromEntries(items.map((r) => [r.id, r.data.done === true])), [items]);
  const local = useLocalValues(server);
  const tick = useAction((v: { id: string; done: boolean }) => patch(`/r/runsheet/${v.id}`, { done: v.done }));
  if (!sorted.length) return <>{empty ?? null}</>;

  const done = (r: Rec<Run>) => local.get(r.id) === true;
  const firstLater = nowAt ? sorted.findIndex((r) => r.data.at > nowAt) : -1;
  // The now line sits before the first item that's still to come.
  const marker = nowAt ? (firstLater === -1 ? sorted.length : firstLater) : -1;
  const current = marker - 1;
  const next = nowAt ? sorted.findIndex((r, i) => i >= marker && !done(r)) : -1;

  const set = (r: Rec<Run>, v: boolean) => {
    local.set(r.id, v);
    tick.mutate(
      { id: r.id, done: v },
      {
        onError: (err) => {
          local.drop(r.id);
          toast(err.message || "Couldn't save that. Try again.", "error");
        },
      },
    );
  };

  const nowLine = nowAt ? (
    <li key="now" className="ev-run__now">
      <span className="ev-run__time">
        <span className="sr-only">Now, </span>
        {formatTime(nowAt)}
      </span>
      <span className="ev-run__rail" aria-hidden="true">
        <span className="ev-run__nowdot" />
      </span>
      <span className="ev-run__nowline" aria-hidden="true">
        <span>Now</span>
      </span>
    </li>
  ) : null;

  return (
    <ol className="ev-run">
      {sorted.map((r, i) => {
        const isDone = done(r);
        const tag = !nowAt || isDone ? null : i === next ? "Next" : i === current ? "Now" : i < marker ? "Not ticked off" : null;
        const who = [r.data.owner, vendorName?.(r.data.vendor_id)].filter(Boolean).join(" · ");
        return (
          <Fragment key={r.id}>
            {i === marker ? nowLine : null}
            <li className="ev-run__item" data-done={isDone || undefined} data-tag={tag === "Next" ? "next" : tag === "Now" ? "now" : tag ? "late" : undefined}>
            <span className="ev-run__time">{formatTime(r.data.at)}</span>
            <span className="ev-run__rail" aria-hidden="true">
              <span className="ev-run__dot">{isDone && <Icon name="check" />}</span>
            </span>
            <div className="ev-run__body">
              <p className="ev-run__title">
                {onOpen ? (
                  <button type="button" className="ev-linklike" onClick={() => onOpen(r)}>
                    {r.data.title}
                  </button>
                ) : (
                  r.data.title
                )}
                {tag && <span className="ev-run__tag">{tag}</span>}
              </p>
              {(who || r.data.notes) && <p className="ev-run__sub">{[who, r.data.notes].filter(Boolean).join(". ")}</p>}
            </div>
            {editable ? (
              <label className="ev-tick" title={isDone ? "Done. Untick to undo." : "Tick when it's done"}>
                <input type="checkbox" checked={isDone} onChange={(e) => set(r, e.target.checked)} />
                <span className="sr-only">
                  Done: {formatTime(r.data.at)} {r.data.title}
                </span>
              </label>
            ) : (
              <span className="ev-tick ev-tick--read">{isDone ? "Done" : ""}</span>
            )}
            </li>
          </Fragment>
        );
      })}
      {marker === sorted.length ? nowLine : null}
    </ol>
  );
}
