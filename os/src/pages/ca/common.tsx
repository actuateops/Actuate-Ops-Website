// Shared pieces for the CA OS pages: the shapes of the records the Worker
// sends, labels taken from the entity definitions, days-left wording, and a
// few controls several pages use (month steps, a table with groups and row
// selection, a runner that shows the server's own message when a change is
// refused).

import "./ca.css";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";
import type { Option, Rec, Tone } from "../../../shared/schema.ts";
import { optionLabel } from "../../../shared/schema.ts";
import { entity } from "../../../shared/entities.ts";
import { failed, type Check } from "../../../shared/checks.ts";
import { daysBetween, formatDate, formatMonth, formatTime, localNow, nextMonth, prevMonth } from "../../../shared/dates.ts";
import { plural } from "../../../shared/format.ts";
import { ApiError } from "../../lib/api.ts";
import { useRefresh, useUserName } from "../../lib/data.ts";
import { useToast } from "../../components/Toast.tsx";
import { Icon, type IconName } from "../../components/Icons.tsx";
import { Badge, Button } from "../../components/ui.tsx";

// ---------- Record shapes (as the Worker keeps them) ----------

export interface Gstin {
  id: string;
  gstin: string;
  trade_name: string;
  filing: string;
}

export interface Client {
  code: string;
  name: string;
  kind: string;
  pan: string;
  gstins: Gstin[];
  tan: string;
  cin: string;
  contact: string;
  phone: string;
  email: string;
  language: string;
  services: string[];
  audit: boolean;
  fee: number | null;
  assignee: string;
  group: string;
  address: string;
  notes: string;
  status: string;
}

export interface Comp {
  client_id: string;
  client_name: string;
  form: string;
  service: string;
  period: string;
  gstin: string;
  due: string;
  assignee: string;
  status: string;
  reviewed_by: string;
  filed_on: string;
  ack: string;
  notes: string;
}

export interface RegisterRow {
  date: string;
  number: string;
  party: string;
  gstin: string;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  cess: number;
  total: number;
}

export interface Doc {
  client_id: string;
  client_name: string;
  period: string;
  filename: string;
  file_id: string;
  source: string;
  kind: string;
  party: string;
  gstin: string;
  number: string;
  date: string;
  place: string;
  taxable: number | null;
  cgst: number | null;
  sgst: number | null;
  igst: number | null;
  cess: number | null;
  total: number | null;
  rows: RegisterRow[] | null;
  confidence: number | null;
  checks: Check[] | null;
  read_by: string;
  note: string;
  status: string;
}

export interface NoticeSummary {
  authority?: string;
  form?: string;
  period?: string;
  demand?: number | null;
  reply_by?: string | null;
  summary?: string;
  actions?: string[];
  /** "rules", or the model's name. */
  by?: string | null;
  /** When it was made (ISO, UTC). */
  at?: string;
}

export interface Notice {
  client_id: string;
  client_name: string;
  authority: string;
  form: string;
  ref_no: string;
  period: string;
  issued_on: string;
  due_on: string;
  demand: number | null;
  text: string;
  summary: NoticeSummary | null;
  assignee: string;
  notes: string;
  status: string;
}

export interface Dsc {
  client_id: string;
  client_name: string;
  holder: string;
  kind: string;
  provider: string;
  issued_on: string;
  expires_on: string;
  location: string;
  notes: string;
}

export interface Task {
  title: string;
  parent_entity: string;
  parent_id: string;
  parent_name: string;
  due: string;
  assignee: string;
  priority: string;
  status: string;
  details: string;
  checklist: { id: string; text: string; done: boolean }[];
  period: string;
  minutes: number | null;
}

export interface Timesheet {
  client_id: string;
  client_name: string;
  user_id: string;
  date: string;
  minutes: number;
  note: string;
}

export interface Invoice {
  number: string;
  party_name: string;
  date: string;
  due_date: string;
  paid: number | null;
  status: string;
}

// ---------- Labels ----------

/** Due items that still need someone (everything but filed and not needed). */
export const OPEN = ["pending", "waiting", "in_progress", "review", "approved"];
export const isOpen = (status: string | null | undefined) => OPEN.includes(status ?? "");

export const optionsOf = (ent: string, key: string): Option[] => entity(ent)?.fields.find((f) => f.key === key)?.options ?? [];
export const statusesOf = (ent: string): Option[] => entity(ent)?.statuses ?? [];
export const labelOf = (ent: string, key: string, value: unknown): string => optionLabel(optionsOf(ent, key), value);

/** "CA Kavita Mehra" → "Kavita". */
export const firstName = (name: string) => name.replace(/^(ca|dr|mr|mrs|ms)\.?\s+/i, "").split(/\s+/)[0] || name;

/** Documents sent in the first 20 days of a month are usually for the month before (as the Worker decides). */
export const periodFor = (today: string) => (Number(today.slice(8, 10)) <= 20 ? prevMonth(today.slice(0, 7)) : today.slice(0, 7));

export const MONTH_RE = /^\d{4}-\d{2}$/;

/** A date near today: "Today", "Tomorrow", else "Mon 1 Dec" (the year only when it isn't this one). */
export const shortDate = (date: string, today: string) => formatDate(date, { noYear: date.slice(0, 4) === today.slice(0, 4) });

/** How far a date is: "3 days left", "Due today", "2 days overdue", "Expired". */
export function daysWord(n: number, past: "overdue" | "late" | "expired" = "overdue"): string {
  if (n < 0) {
    if (past === "expired") return "Expired";
    return `${plural(-n, "day")} ${past}`;
  }
  if (n === 0) return past === "expired" ? "Expires today" : "Due today";
  if (n === 1) return "1 day left";
  return `${n} days left`;
}

/** Days left as a badge: red when it's within `within` days or past. */
export function DaysLeft({ date, today, within, past = "overdue" }: { date: string; today: string; within: number; past?: "overdue" | "late" | "expired" }) {
  if (!date) return null;
  const n = daysBetween(today, date);
  return <Badge tone={n <= within ? "bad" : "neutral"}>{daysWord(n, past)}</Badge>;
}

/** An ISO time as the install's local date and time: "27 Nov 2026 at 10:42 am". */
export function stampText(iso: string | null | undefined, tz: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const l = localNow(tz, d);
  return `${formatDate(l.date)} at ${formatTime(l.time)}`;
}

/** Failed checks as a warning, or nothing when they all pass. */
export function ChecksBadge({ checks, status }: { checks: Check[] | null | undefined; status?: string | null }) {
  if (status === "new" && !checks?.length) return <Badge tone="info">Being read</Badge>;
  if (!checks?.length) return <span className="muted">Not checked</span>;
  const n = failed(checks).length;
  if (!n) return <Badge tone="good">Checks pass</Badge>;
  return <Badge tone="warn">{n === 1 ? "1 check failed" : `${n} checks failed`}</Badge>;
}

/** A staff member's name, or "Not assigned". */
export function Who({ id, mine }: { id: string | null | undefined; mine?: boolean }) {
  const name = useUserName();
  if (mine) return <Badge tone="brand">Yours</Badge>;
  const n = name(id);
  return n ? <span className="ca-who">{n}</span> : <span className="ca-who muted">Not assigned</span>;
}

export const errorText = (err: unknown) => (err instanceof ApiError || err instanceof Error ? err.message : "Something went wrong. Try again.");

/**
 * Runs a change: the button for `key` shows it's working, the server's own
 * message appears as a toast if it's refused (a partner's sign-off, a
 * missing field), and everything on screen is fetched again afterwards.
 */
export function useRun() {
  const toast = useToast();
  const refresh = useRefresh();
  const [working, setWorking] = useState<ReadonlySet<string>>(() => new Set());
  const mark = (key: string, on: boolean) =>
    setWorking((w) => {
      const next = new Set(w);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
  async function run<T>(key: string, fn: () => Promise<T>, done?: string | ((r: T) => string | null | undefined)): Promise<T | undefined> {
    mark(key, true);
    try {
      const r = await fn();
      const msg = typeof done === "function" ? done(r) : done;
      if (msg) toast(msg);
      return r;
    } catch (err) {
      toast(errorText(err), "error");
      return undefined;
    } finally {
      await refresh().catch(() => undefined);
      mark(key, false);
    }
  }
  return { run, busy: (key: string) => working.has(key), working: working.size > 0 };
}

/** A value that settles after typing stops (for searches). */
export function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

// ---------- Controls ----------

/** A link that looks like a button and can carry a description (Explained). */
export function LinkBtn({ to, icon, children, variant = "secondary", size = "normal", describedBy }: { to: string; icon?: IconName; children: ReactNode; variant?: "primary" | "secondary" | "quiet"; size?: "small" | "normal"; describedBy?: string }) {
  return (
    <Link to={to} className="btn" data-variant={variant} data-size={size} aria-describedby={describedBy}>
      <span className="btn__label">
        {icon && <Icon name={icon} />}
        {children}
      </span>
    </Link>
  );
}

/** A file download that looks like a button. */
export function DownloadBtn({ href, icon = "download", children, describedBy, size = "normal" }: { href: string; icon?: IconName; children: ReactNode; describedBy?: string; size?: "small" | "normal" }) {
  return (
    <a href={href} download className="btn" data-variant="secondary" data-size={size} aria-describedby={describedBy}>
      <span className="btn__label">
        <Icon name={icon} />
        {children}
      </span>
    </a>
  );
}

/** Back and forward through months or weeks. The label keeps its width, so the arrows stay put. */
export function Stepper({ label, value, prevLabel, nextLabel, onPrev, onNext, onReset, resetLabel, atReset, size = "month" }: { label: string; value: string; prevLabel: string; nextLabel: string; onPrev: () => void; onNext: () => void; onReset: () => void; resetLabel: string; atReset: boolean; size?: "month" | "week" }) {
  return (
    <div className="ca-step" role="group" aria-label={label}>
      <button type="button" className="icon-button" aria-label={prevLabel} title={prevLabel} onClick={onPrev}>
        <Icon name="chevronLeft" />
      </button>
      <span className="ca-step__value" data-size={size} aria-live="polite">
        {value}
      </span>
      <button type="button" className="icon-button" aria-label={nextLabel} title={nextLabel} onClick={onNext}>
        <Icon name="chevronRight" />
      </button>
      <Button size="small" variant="quiet" disabled={atReset} onClick={onReset}>
        {resetLabel}
      </Button>
    </div>
  );
}

export function MonthNav({ month, onChange, home, homeLabel = "This month", label = "Month" }: { month: string; onChange: (m: string) => void; home: string; homeLabel?: string; label?: string }) {
  return (
    <Stepper
      label={label}
      value={formatMonth(month)}
      prevLabel={`Previous month, ${formatMonth(prevMonth(month))}`}
      nextLabel={`Next month, ${formatMonth(nextMonth(month))}`}
      onPrev={() => onChange(prevMonth(month))}
      onNext={() => onChange(nextMonth(month))}
      onReset={() => onChange(home)}
      resetLabel={homeLabel}
      atReset={month === home}
    />
  );
}

/** Months to choose from, newest first: a few ahead and a year and a half back. */
export function MonthSelect({ id, value, onChange, today, back = 18, ahead = 1, placeholder, describedBy }: { id: string; value: string; onChange: (m: string) => void; today: string; back?: number; ahead?: number; placeholder?: string; describedBy?: string }) {
  const months: string[] = [];
  let m = today.slice(0, 7);
  for (let i = 0; i < ahead; i++) m = nextMonth(m);
  for (let i = 0; i <= ahead + back; i++) {
    months.push(m);
    m = prevMonth(m);
  }
  if (value && !months.includes(value)) months.push(value);
  months.sort((a, b) => b.localeCompare(a));
  return (
    <select id={id} value={value} aria-describedby={describedBy} onChange={(e) => onChange(e.target.value)}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {months.map((x) => (
        <option key={x} value={x}>
          {formatMonth(x)}
        </option>
      ))}
    </select>
  );
}

/** A status you can change in place, shown in its colour. */
export function StatusSelect({ value, options, onChange, label, disabled }: { value: string; options: Option[]; onChange: (v: string) => void; label: string; disabled?: boolean }) {
  const tone: Tone = options.find((o) => o.value === value)?.tone ?? "neutral";
  return (
    <select className="ca-status" data-tone={tone} aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

// ---------- A table with groups, row selection and a totals row ----------

export interface Col<T> {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
  align?: "end";
  /** Hidden on narrow screens. */
  wide?: boolean;
  width?: string;
}

export interface Group<T> {
  key: string;
  label?: ReactNode;
  late?: boolean;
  rows: T[];
}

/**
 * The kit's table look (stacked cards on a phone) with what grouped lists
 * need: a heading row per group (a due date), a checkbox per row for bulk
 * changes, highlighted rows, and an optional totals row.
 */
export function GroupTable<T extends { id: string }>({
  groups,
  columns,
  caption,
  selected,
  onSelect,
  rowLabel,
  to,
  mine,
  foot,
  stale,
}: {
  groups: Group<T>[];
  columns: Col<T>[];
  caption: string;
  selected?: ReadonlySet<string>;
  onSelect?: (ids: string[], on: boolean) => void;
  rowLabel?: (row: T) => string;
  to?: (row: T) => string;
  mine?: (row: T) => boolean;
  foot?: ReactNode;
  stale?: boolean;
}) {
  const selectable = !!onSelect && !!selected;
  const all = groups.flatMap((g) => g.rows);
  const on = all.filter((r) => selected?.has(r.id)).length;
  const span = columns.length + (selectable ? 1 : 0);
  return (
    <div className="table-wrap ca-table-wrap" data-stale={stale || undefined}>
      <table className="table ca-table" data-select={selectable || undefined}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {selectable && (
              <th scope="col" className="ca-check">
                <input
                  type="checkbox"
                  aria-label="Select all shown"
                  checked={all.length > 0 && on === all.length}
                  ref={(el) => {
                    if (el) el.indeterminate = on > 0 && on < all.length;
                  }}
                  onChange={(e) => onSelect!(all.map((r) => r.id), e.target.checked)}
                />
              </th>
            )}
            {columns.map((c) => (
              <th key={c.key} scope="col" data-align={c.align} data-wide={c.wide || undefined} style={c.width ? { width: c.width } : undefined}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        {groups.map((g) => (
          <tbody key={g.key}>
            {g.label && (
              <tr className="ca-group" data-late={g.late || undefined}>
                <th scope="rowgroup" colSpan={span}>
                  {g.label}
                </th>
              </tr>
            )}
            {g.rows.map((r) => (
              <tr key={r.id} data-selected={selected?.has(r.id) || undefined} data-mine={mine?.(r) || undefined}>
                {selectable && (
                  <td className="ca-check">
                    <input type="checkbox" aria-label={`Select ${rowLabel ? rowLabel(r) : "this row"}`} checked={selected!.has(r.id)} onChange={(e) => onSelect!([r.id], e.target.checked)} />
                  </td>
                )}
                {columns.map((c, i) => {
                  const content = c.render(r);
                  // One wrapper per cell, so a cell with two lines stays together when rows become cards on a phone.
                  return (
                    <td key={c.key} className={i === 0 ? "ca-first" : undefined} data-align={c.align} data-wide={c.wide || undefined} data-label={c.label}>
                      {content === null || content === undefined || content === false ? null : i === 0 && to ? (
                        <Link to={to(r)} className="table__link ca-cell">
                          {content}
                        </Link>
                      ) : (
                        <div className="ca-cell">{content}</div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        ))}
        {foot && <tfoot>{foot}</tfoot>}
      </table>
    </div>
  );
}

/** Rows grouped by a key, in key order. */
export function groupBy<T>(rows: T[], key: (r: T) => string, desc = false): [string, T[]][] {
  const m = new Map<string, T[]>();
  for (const r of rows) {
    const k = key(r);
    const list = m.get(k);
    if (list) list.push(r);
    else m.set(k, [r]);
  }
  return [...m].sort(([a], [b]) => (desc ? b.localeCompare(a) : a.localeCompare(b)));
}

/** Adds or removes ids from a selection. */
export const toggleIds = (set: ReadonlySet<string>, ids: string[], on: boolean): Set<string> => {
  const next = new Set(set);
  for (const id of ids) {
    if (on) next.add(id);
    else next.delete(id);
  }
  return next;
};

/** How a document arrived, as a short sentence: "Sent on WhatsApp". */
export const cameBy = (source: string | null | undefined): string =>
  ({ whatsapp: "Sent on WhatsApp", upload: "Sent through the upload link", email: "Sent by email", staff: "Added by staff" } as Record<string, string>)[source ?? ""] ?? "";

/** A heading for a group of due items: "Today, Sun 29 Nov". */
export function dayLabel(date: string, today: string): string {
  const n = daysBetween(today, date);
  const day = formatDate(date, { weekday: true, noYear: date.slice(0, 4) === today.slice(0, 4) });
  if (n === 0) return `Today, ${day}`;
  if (n === 1) return `Tomorrow, ${day}`;
  if (n === -1) return `Yesterday, ${day}`;
  return day;
}

export type { Rec };
