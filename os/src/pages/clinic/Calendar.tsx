// The clinic core's calendar: a column per provider (dentist, doctor) on a
// time grid drawn from the clinic's hours, or the week as a list. Choose a free time to book it, or
// an appointment to change it. The day, the view and the open appointment
// live in the address (?day=, ?view=week, ?appt=), so links can point at them.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useSearchParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { optionLabel } from "../../../shared/schema.ts";
import { addDays, dayName, formatDate, formatTime, hhmm, minutesOf, weekStart } from "../../../shared/dates.ts";
import { plural } from "../../../shared/format.ts";
import { useApi, useRec } from "../../lib/data.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { IconButton } from "../../components/IconButton.tsx";
import { Avatar, Badge, Button, Card, Empty, ErrorNote, Loading, PageHead, Segmented, Status } from "../../components/ui.tsx";
import { ApptDialog } from "./ApptDialog.tsx";
import { BookDialog, type BookPreset } from "./BookDialog.tsx";
import { DentistDot, clinicRanges, dentistRanges, dentistStyle, labelOf, overlaps, timeRange, useClinic, useNow, type Appt, type CalendarData, type Clinic, type Provider } from "./kit.tsx";
import "./clinic.css";

/** Pixels per minute on the grid, and the height of a closed stretch. */
const PX = 1.8;
const BREAK = 34;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

interface Seg {
  from: number;
  to: number;
  top: number;
}

const endMinutes = (a: Appt) => (a.end.slice(0, 10) === a.start.slice(0, 10) ? minutesOf(a.end.slice(11, 16)) : 1440);

/** The stretches of the day to draw: open hours plus any appointment outside them. Gaps over an hour fold into a thin band. */
function dayLayout(ranges: [string, string][], appts: Rec<Appt>[]) {
  const spans: [number, number][] = ranges.map(([a, z]) => [minutesOf(a), minutesOf(z)]);
  for (const a of appts) {
    const s = minutesOf(a.data.start.slice(11, 16));
    spans.push([s, Math.max(endMinutes(a.data), s + 15)]);
  }
  spans.sort((x, y) => x[0] - y[0]);
  const merged: [number, number][] = [];
  for (const [s0, e0] of spans) {
    const s = Math.floor(s0 / 60) * 60;
    const e = Math.min(1440, Math.ceil(e0 / 60) * 60);
    const last = merged.at(-1);
    if (last && s <= last[1] + 60) last[1] = Math.max(last[1], e);
    else merged.push([s, e]);
  }
  // A little room above the first hour (its label sits on the line) and below the last.
  let top = 10;
  const segs: Seg[] = merged.map(([from, to], i) => {
    if (i) top += BREAK;
    const seg = { from, to, top };
    top += (to - from) * PX;
    return seg;
  });
  const height = segs.length ? top + 12 : 0;
  const y = (m: number) => {
    for (const s of segs) {
      if (m < s.from) return s.top;
      if (m <= s.to) return s.top + (m - s.from) * PX;
    }
    return height;
  };
  /** Where "now" goes: on the grid, or in the middle of a closed band. */
  const yNow = (m: number): number | null => {
    if (!segs.length || m < segs[0]!.from || m > segs.at(-1)!.to) return null;
    for (const [i, s] of segs.entries()) {
      if (m >= s.from && m <= s.to) return s.top + (m - s.from) * PX;
      if (i && m < s.from) return s.top - BREAK / 2;
    }
    return null;
  };
  return { segs, height, y, yNow };
}

/** Side-by-side places for appointments that overlap (missed or finished ones can sit under a new booking). */
function lanes(appts: Rec<Appt>[]): Map<string, { lane: number; of: number }> {
  const sorted = [...appts].sort((a, b) => a.data.start.localeCompare(b.data.start) || b.data.end.localeCompare(a.data.end));
  const out = new Map<string, { lane: number; of: number }>();
  let cluster: { id: string; lane: number }[] = [];
  let ends: string[] = [];
  let clusterEnd = "";
  const flush = () => {
    for (const c of cluster) out.set(c.id, { lane: c.lane, of: ends.length });
    cluster = [];
    ends = [];
  };
  for (const a of sorted) {
    if (cluster.length && a.data.start >= clusterEnd) flush();
    if (!cluster.length) clusterEnd = a.data.end;
    let lane = ends.findIndex((e) => e <= a.data.start);
    if (lane === -1) {
      lane = ends.length;
      ends.push(a.data.end);
    } else ends[lane] = a.data.end;
    cluster.push({ id: a.id, lane });
    if (a.data.end > clusterEnd) clusterEnd = a.data.end;
  }
  flush();
  return out;
}

/** Up and down arrows move between a column's free times. */
function rove(e: KeyboardEvent<HTMLDivElement>) {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  const items = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("[data-slot]")];
  const i = items.indexOf(document.activeElement as HTMLButtonElement);
  if (i < 0) return;
  e.preventDefault();
  items[e.key === "ArrowDown" ? Math.min(items.length - 1, i + 1) : Math.max(0, i - 1)]?.focus();
}

const specialtyOf = (p: Provider, c: Clinic) => {
  const s = labelOf("provider", "specialty", p.specialty);
  return p.kind === "visiting" ? (s ? `Visiting ${s.toLowerCase()}` : "Visiting consultant") : s || c.W.provider;
};

export function Calendar() {
  const boot = useBoot();
  const can = useCan();
  const { w } = useClinic();
  const [params, setParams] = useSearchParams();
  const dayParam = params.get("day");
  const day = dayParam && DATE.test(dayParam) ? dayParam : boot.today;
  const view = params.get("view") === "week" ? "week" : "day";
  const apptId = params.get("appt");
  const edit = can("calendar", "edit");
  // The last day stays on screen while the next one loads, so moving day to day doesn't flash.
  const cal = useApi<CalendarData>(`/clinic/calendar?day=${day}`, { refetchInterval: 60_000, placeholderData: (prev) => prev });
  const from = weekStart(day);
  const week = useApi<{ from: string; appointments: Rec<Appt>[] }>(view === "week" ? `/clinic/week?from=${from}` : null, { refetchInterval: 60_000, placeholderData: (prev) => prev });
  const found = cal.data?.appointments.find((a) => a.id === apptId) ?? week.data?.appointments.find((a) => a.id === apptId);
  const fetched = useRec<Appt>("appointment", apptId && !found && !cal.isLoading ? apptId : null);
  const appt = found ?? (fetched.data?.id === apptId ? fetched.data : null) ?? null;
  const [book, setBook] = useState<BookPreset | null>(null);

  const go = (patch: Record<string, string | null>, replace = false) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "") next.delete(k);
      else next.set(k, v);
    }
    setParams(next, { replace });
  };

  // A link to an appointment on another day (from search or a chat) opens that day.
  const fetchedDay = fetched.data?.id === apptId ? fetched.data?.data.start.slice(0, 10) : undefined;
  useEffect(() => {
    if (view === "day" && fetchedDay && fetchedDay !== day) go({ day: fetchedDay }, true);
  }, [fetchedDay, day, view]); // eslint-disable-line react-hooks/exhaustive-deps

  const sameYear = day.slice(0, 4) === boot.today.slice(0, 4);
  const to = addDays(from, 6);
  const title =
    view === "week"
      ? `${from.slice(0, 7) === to.slice(0, 7) ? Number(from.slice(8)) : formatDate(from, { noYear: true })} to ${formatDate(to, { noYear: sameYear })}`
      : formatDate(day, { weekday: true, long: true, noYear: sameYear });
  const isToday = view === "day" ? day === boot.today : boot.today >= from && boot.today <= addDays(from, 6);

  return (
    <>
      <PageHead
        title="Calendar"
        sub={`Appointments by ${w.provider}. Choose a free time to book it, or an appointment to change it.`}
        actions={
          edit && (
            <Button variant="primary" icon="plus" onClick={() => setBook({ day: day >= boot.today && clinicRanges(cal.data?.hours, day).length ? day : undefined })}>
              Book appointment
            </Button>
          )
        }
      />

      <div className="dn-cal-bar">
        <div className="dn-cal-bar__nav">
          <IconButton icon="chevronLeft" label={view === "week" ? "Previous week" : "Previous day"} delay={800} onClick={() => go({ day: addDays(day, view === "week" ? -7 : -1), appt: null })} />
          <Button onClick={() => go({ day: null, appt: null })} disabled={day === boot.today}>
            Today
          </Button>
          <IconButton icon="chevronRight" label={view === "week" ? "Next week" : "Next day"} delay={800} onClick={() => go({ day: addDays(day, view === "week" ? 7 : 1), appt: null })} />
          <h2 className="dn-cal-bar__title" aria-live="polite">
            {title}
            {isToday && <Badge tone="brand">{view === "week" ? "This week" : "Today"}</Badge>}
          </h2>
        </div>
        <div className="dn-cal-bar__tools">
          <label className="sr-only" htmlFor="dn-goto">
            Go to a date
          </label>
          <input id="dn-goto" className="dn-cal-bar__date" type="date" value={day} onChange={(e) => e.target.value && go({ day: e.target.value, appt: null })} />
          <Segmented
            label="View"
            value={view}
            onChange={(v) => go({ view: v === "week" ? "week" : null })}
            options={[
              { value: "day", label: "Day" },
              { value: "week", label: "Week" },
            ]}
          />
        </div>
      </div>

      {cal.isLoading ? (
        <Loading />
      ) : cal.error || !cal.data ? (
        <ErrorNote error={cal.error} retry={() => void cal.refetch()} />
      ) : view === "day" ? (
        <DayView data={cal.data} edit={edit} onOpen={(id) => go({ appt: id })} onBook={(providerId, start) => setBook({ day, providerId, start })} onClosedNext={() => go({ day: addDays(day, 1) })} />
      ) : week.isLoading ? (
        <Loading />
      ) : week.error || !week.data ? (
        <ErrorNote error={week.error} retry={() => void week.refetch()} />
      ) : (
        <WeekView from={from} data={cal.data} appointments={week.data.appointments} onOpen={(id) => go({ appt: id })} onDay={(d) => go({ day: d, view: null })} />
      )}

      <ApptDialog
        appt={appt}
        providers={cal.data?.providers ?? []}
        chairs={cal.data?.chairs ?? []}
        onClose={() => go({ appt: null }, true)}
        onMoved={(r) => go({ day: view === "day" ? r.data.start.slice(0, 10) : day, appt: r.id }, true)}
      />
      <BookDialog open={!!book} onClose={() => setBook(null)} preset={book ?? {}} linkToCalendar={false} />
    </>
  );
}

// ---------- Day ----------

function DayView({ data, edit, onOpen, onBook, onClosedNext }: { data: CalendarData; edit: boolean; onOpen: (id: string) => void; onBook: (providerId: string, start: string) => void; onClosedNext: () => void }) {
  const boot = useBoot();
  const clinicWords = useClinic();
  const { w, W, statuses } = clinicWords;
  const now = useNow();
  const scroller = useRef<HTMLDivElement>(null);
  const day = data.day;
  const clinic = clinicRanges(data.hours, day);
  const shown = data.appointments.filter((a) => a.data.status !== "cancelled");
  const cancelled = data.appointments.filter((a) => a.data.status === "cancelled");
  const step = data.step || 15;

  // A column for each provider working that day, or with appointments on it.
  const known = new Set(data.providers.map((p) => p.id));
  const cols: Rec<Provider>[] = data.providers.filter((p) => dentistRanges(p.data, clinic, day).length > 0 || shown.some((a) => a.data.provider_id === p.id));
  const away = data.providers.filter((p) => !cols.includes(p));
  if (shown.some((a) => !known.has(a.data.provider_id)))
    cols.push({ id: "__other", entity: "provider", parent_id: null, ref_id: null, status: null, title: "", day: null, start_at: null, end_at: null, amount: null, created_at: "", updated_at: "", data: { name: "Not on the list", kind: "in_house", colour: "#94a3b8", active: false, hours: {} } });
  const apptsOf = (id: string) => shown.filter((a) => (id === "__other" ? !known.has(a.data.provider_id) : a.data.provider_id === id));

  const { segs, height, y, yNow } = useMemo(() => dayLayout(clinic, shown), [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const nowY = day === boot.today ? yNow(now.minutes) : null;

  // Open at the current time today, else at the first appointment.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const first = shown[0] ? y(minutesOf(shown[0].data.start.slice(11, 16))) : 0;
    el.scrollTop = Math.max(0, (nowY ?? first) - 90);
  }, [day]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!segs.length)
    return (
      <Card>
        <Empty icon="calendar" title="Closed" action={<Button icon="chevronRight" onClick={onClosedNext}>Next day</Button>}>
          <p>The clinic is closed on {dayName(day)}s. Choose another day to see its appointments or book one.</p>
        </Empty>
      </Card>
    );

  return (
    <>
      {(away.length > 0 || !clinic.length) && (
        <p className="dn-cal-note">
          {!clinic.length && <>The clinic is normally closed on {dayName(day)}s. </>}
          {away.length > 0 && <>Not in on this day: {away.map((p) => p.data.name).join(", ")}.</>}
        </p>
      )}
      <section className="card dn-cal" aria-label={`Appointments on ${formatDate(day, { weekday: true })}`}>
        {edit && day >= boot.today && <p className="sr-only">Each {w.provider}'s free times are buttons. Use the up and down arrow keys to move between them.</p>}
        <div className="dn-cal__scroll" ref={scroller}>
          <div className="dn-cal__grid" style={{ ["--cols" as string]: cols.length, ["--h" as string]: `${height}px`, ["--hour" as string]: `${60 * PX}px` }}>
            <div className="dn-cal__corner" aria-hidden="true" />
            {cols.map((p, i) => {
              const n = apptsOf(p.id).length;
              return (
                <div key={p.id} className="dn-cal__head" style={{ ...dentistStyle(p.data.colour), gridColumn: i + 2, gridRow: 1 }}>
                  <Avatar name={p.data.name} colour={p.data.colour} size={30} />
                  <div className="dn-cal__who">
                    <p className="dn-cal__name">{p.data.name}</p>
                    <p className="dn-cal__what">
                      {p.id === "__other" ? `${W.providers} since removed` : specialtyOf(p.data, clinicWords)} · {plural(n, "appointment")}
                    </p>
                  </div>
                </div>
              );
            })}
            <div className="dn-cal__gutter" aria-hidden="true">
              {segs.flatMap((s) => {
                const out = [];
                for (let h = s.from; h < s.to; h += 60)
                  out.push(
                    <span key={h} className="dn-cal__hour" style={{ top: y(h) }}>
                      {formatTime(hhmm(h))}
                    </span>,
                  );
                return out;
              })}
              {nowY !== null && (
                <span className="dn-cal__nowtag" style={{ top: nowY }}>
                  {formatTime(now.time)}
                </span>
              )}
            </div>
            {cols.map((p, i) => (
              <DentistColumn key={p.id} index={i} p={p} day={day} segs={segs} y={y} appts={apptsOf(p.id)} working={p.id === "__other" ? [] : dentistRanges(p.data, clinic, day)} step={step} edit={edit} onOpen={onOpen} onBook={onBook} />
            ))}
            <div className="dn-cal__overlay" aria-hidden="true">
              {segs.slice(1).map((s, i) => (
                <span key={s.from} className="dn-cal__break" style={{ top: s.top - BREAK, height: BREAK }}>
                  <span>
                    Closed from {formatTime(hhmm(segs[i]!.to))} to {formatTime(hhmm(s.from))}
                  </span>
                </span>
              ))}
              {nowY !== null && <span className="dn-cal__now" style={{ top: nowY }} />}
            </div>
          </div>
        </div>
      </section>

      {cancelled.length > 0 && (
        <Card title="Cancelled on this day" sub="Open one to book it again at a new time.">
          <ul className="list">
            {cancelled.map((a) => (
              <li key={a.id}>
                <span className="time">{formatTime(a.data.start)}</span>
                <div className="list__main">
                  <button type="button" className="dn-linkbtn list__title" onClick={() => onOpen(a.id)}>
                    {a.data.patient_name}
                  </button>
                  <span className="list__sub">
                    {a.data.treatment_name || "Consultation"} · {data.providers.find((p) => p.id === a.data.provider_id)?.data.name ?? `No ${w.provider}`}
                  </span>
                </div>
                <span className="list__end">
                  <Status options={statuses} value={a.data.status} />
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

function DentistColumn({
  index,
  p,
  day,
  segs,
  y,
  appts,
  working,
  step,
  edit,
  onOpen,
  onBook,
}: {
  index: number;
  p: Rec<Provider>;
  day: string;
  segs: Seg[];
  y: (m: number) => number;
  appts: Rec<Appt>[];
  working: [number, number][];
  step: number;
  edit: boolean;
  onOpen: (id: string) => void;
  onBook: (providerId: string, start: string) => void;
}) {
  const boot = useBoot();
  const now = useNow();
  const { statuses } = useClinic();
  // Shaded where this provider isn't working.
  const off: [number, number][] = [];
  for (const s of segs) {
    let t = s.from;
    for (const [a, z] of working) {
      if (z <= t || a >= s.to) continue;
      if (a > t) off.push([t, Math.min(a, s.to)]);
      t = Math.max(t, z);
    }
    if (t < s.to) off.push([t, s.to]);
  }
  // Free times to book, on the clinic's step.
  const slots: number[] = [];
  if (edit && day >= boot.today)
    for (const [a, z] of working)
      for (let t = a; t + step <= z; t += step) {
        if (day === boot.today && t + step <= now.minutes) continue;
        if (appts.some((x) => overlaps(x.data, t, t + step))) continue;
        slots.push(t);
      }
  const placed = lanes(appts);
  return (
    <div className="dn-cal__col" role="group" aria-label={`${p.data.name}: free times and appointments`} onKeyDown={rove} style={{ gridColumn: index + 2, gridRow: 2 }}>
      {segs.map((s) => (
        <span key={s.from} className="dn-cal__seg" style={{ top: s.top, height: (s.to - s.from) * PX }} aria-hidden="true" />
      ))}
      {off.map(([a, z]) => (
        <span key={a} className="dn-cal__off" style={{ top: y(a), height: y(z) - y(a) }} aria-hidden="true" />
      ))}
      {slots.map((t, i) => (
        <button key={t} type="button" data-slot className="dn-cal__slot" tabIndex={i === 0 ? 0 : -1} style={{ top: y(t), height: step * PX }} aria-label={`Book with ${p.data.name} at ${formatTime(hhmm(t))}`} onClick={() => onBook(p.id, hhmm(t))}>
          <span>{formatTime(hhmm(t))}</span>
        </button>
      ))}
      {appts.map((a) => {
        const top = y(minutesOf(a.data.start.slice(11, 16)));
        const h = Math.max(22, y(endMinutes(a.data)) - top - 2);
        const at = placed.get(a.id) ?? { lane: 0, of: 1 };
        const size = h < 44 ? "xs" : h < 62 ? "s" : "m";
        return (
          <button
            key={a.id}
            type="button"
            className="dn-block"
            data-status={a.data.status}
            data-size={size}
            style={{ top, height: h, left: `calc(${(at.lane / at.of) * 100}% + 3px)`, width: `calc(${100 / at.of}% - 6px)`, ...dentistStyle(p.data.colour) }}
            aria-label={`${a.data.patient_name}, ${a.data.treatment_name || "Consultation"}, ${timeRange(a.data.start, a.data.end)}, ${optionLabel(statuses, a.data.status)}`}
            onClick={() => onOpen(a.id)}
          >
            <span className="dn-block__name">{a.data.patient_name}</span>
            <span className="dn-block__meta">
              {formatTime(a.data.start)} · {a.data.treatment_name || "Consultation"}
            </span>
            {size === "m" && (
              <span className="dn-block__status" data-tone={statuses.find((o) => o.value === a.data.status)?.tone}>
                {optionLabel(statuses, a.data.status)}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

// ---------- Week ----------

function WeekView({ from, data, appointments, onOpen, onDay }: { from: string; data: CalendarData; appointments: Rec<Appt>[]; onOpen: (id: string) => void; onDay: (d: string) => void }) {
  const boot = useBoot();
  const { statuses } = useClinic();
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const dentist = (id: string) => data.providers.find((p) => p.id === id);
  return (
    <div className="dn-week">
      {days.map((d) => {
        const list = appointments.filter((a) => a.data.start.slice(0, 10) === d && a.data.status !== "cancelled").sort((a, b) => a.data.start.localeCompare(b.data.start));
        const open = clinicRanges(data.hours, d).length > 0;
        return (
          <Card
            key={d}
            className="dn-week__day"
            pad={false}
            title={
              <span className="dn-inline">
                {dayName(d)} {formatDate(d, { noYear: true })}
                {d === boot.today && <Badge tone="brand">Today</Badge>}
              </span>
            }
            sub={list.length ? plural(list.length, "appointment") : open ? "Nothing booked yet" : "Closed"}
            actions={
              (open || list.length > 0) && (
                <Button size="small" variant="quiet" icon="arrowRight" onClick={() => onDay(d)} aria-label={`Open ${dayName(d)} ${formatDate(d, { noYear: true })}`}>
                  Open day
                </Button>
              )
            }
          >
            {list.length > 0 && (
              <ul className="dn-week__list">
                {list.map((a) => {
                  const p = dentist(a.data.provider_id);
                  return (
                    <li key={a.id}>
                      <button type="button" className="dn-week__row" data-status={a.data.status} onClick={() => onOpen(a.id)}>
                        <span className="dn-week__time">{formatTime(a.data.start)}</span>
                        <DentistDot colour={p?.data.colour} />
                        <span className="dn-week__main">
                          <span className="dn-week__name">{a.data.patient_name}</span>
                          <span className="dn-week__sub">
                            {a.data.treatment_name || "Consultation"}
                            {p ? ` · ${p.data.name}` : ""}
                          </span>
                        </span>
                        <Status options={statuses} value={a.data.status} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        );
      })}
    </div>
  );
}
