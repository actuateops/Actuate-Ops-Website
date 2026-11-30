// The front desk's day: every appointment in time order with its next
// step, what's waiting, what came in, and the lab work and stock that need
// a look.

import { useState } from "react";
import { Link } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { APPOINTMENT_STATUSES } from "../../../shared/entities.ts";
import { formatDate, formatTime, relativeDay } from "../../../shared/dates.ts";
import { duration as fmtDuration, money, moneyShort, num, plural } from "../../../shared/format.ts";
import { useApi } from "../../lib/data.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { BarList } from "../../components/Charts.tsx";
import { Badge, Button, ButtonLink, Card, Empty, ErrorNote, Loading, PageHead, Segmented, Stat, StatGrid, Status } from "../../components/ui.tsx";
import { Icon } from "../../components/Icons.tsx";
import { BookDialog } from "../clinic/BookDialog.tsx";
import { AlertText, ApptActions, dentistStyle, labelOf, minutesBetween, unitText, useApptStatus, useNow, type Appt, type LabOrder, type Provider, type StockItem } from "./kit.tsx";
import "../clinic/clinic.css";
import "./dental.css";

interface TodayData {
  today: string;
  appointments: Rec<Appt>[];
  alerts: Record<string, string>;
  providers: Rec<Provider>[];
  counts: { total: number; waiting: number; inChair: number; done: number; noShow: number; unconfirmed: number };
  collected: number;
  byMode: [string, number][];
  labsDue: Rec<LabOrder>[];
  lowStock: Rec<StockItem>[];
  queue: { open: number; urgent: number };
  newPatients: number;
}

type Filter = "all" | "coming" | "here" | "finished";
const GROUPS: Record<Exclude<Filter, "all">, string[]> = {
  coming: ["booked", "confirmed"],
  here: ["arrived", "in_chair"],
  finished: ["done", "no_show"],
};

/** "UPI, cash and card": labels in a sentence, keeping UPI in capitals. */
const listWords = (xs: string[]) => {
  const w = xs.map((x) => (x === x.toUpperCase() ? x : x.toLowerCase()));
  return w.length <= 1 ? (w[0] ?? "") : `${w.slice(0, -1).join(", ")} and ${w.at(-1)}`;
};

export function Today() {
  const boot = useBoot();
  const can = useCan();
  const now = useNow();
  const q = useApi<TodayData>("/dental/today", { refetchInterval: 60_000 });
  const status = useApptStatus();
  const [filter, setFilter] = useState<Filter>("all");
  const [booking, setBooking] = useState(false);
  const edit = can("calendar", "edit");

  const head = (
    <PageHead
      title="Today"
      sub={`${formatDate(boot.today, { weekday: true, long: true, noYear: true })}. Everyone booked in today, who's here, and what needs a hand.`}
      actions={
        <>
          {can("calendar") && (
            <ButtonLink to="/calendar" icon="calendar">
              Open calendar
            </ButtonLink>
          )}
          {edit && (
            <Button variant="primary" icon="plus" onClick={() => setBooking(true)}>
              Book appointment
            </Button>
          )}
        </>
      }
    />
  );

  if (q.isLoading)
    return (
      <>
        {head}
        <Loading />
      </>
    );
  if (q.error || !q.data)
    return (
      <>
        {head}
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );

  const d = q.data;
  const c = d.counts;
  const providerOf = (id: string) => d.providers.find((p) => p.id === id);
  const appts = [...d.appointments].sort((a, b) => a.data.start.localeCompare(b.data.start));
  const shown = filter === "all" ? appts : appts.filter((a) => GROUPS[filter].includes(a.data.status));
  const nowIndex = filter === "all" ? shown.findIndex((a) => a.data.start > now.at) : -1;
  const count = (f: Exclude<Filter, "all">) => appts.filter((a) => GROUPS[f].includes(a.data.status)).length;
  const modes = d.byMode.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);

  return (
    <>
      {head}
      <StatGrid count={4}>
        <Stat label="Appointments today" value={num(c.total)} detail={[`${num(c.done)} done`, c.unconfirmed ? `${num(c.unconfirmed)} not confirmed` : ""].filter(Boolean).join(" · ")} to={can("calendar") ? `/calendar?day=${d.today}` : undefined} />
        <Stat label="Waiting or in the chair" value={num(c.waiting + c.inChair)} detail={`${num(c.waiting)} waiting, ${num(c.inChair)} in the chair`} tone={c.waiting > 0 ? "warn" : undefined} />
        <Stat label="Collected today" value={moneyShort(d.collected)} detail={modes.length ? `By ${listWords(modes.map(([m]) => labelOf("payment", "mode", m) || m))}` : "No payments yet today"} to={can("billing") ? "/billing" : undefined} />
        <Stat label="Needs a person" value={num(d.queue.open)} detail={d.queue.urgent ? `${num(d.queue.urgent)} urgent` : "Nothing urgent"} tone={d.queue.urgent ? "bad" : undefined} to="/queue" />
      </StatGrid>

      <div className="dn-today">
        <Card
          title="Appointments"
          sub={c.total ? `${plural(c.total, "appointment")} today, in time order.` : undefined}
          pad={false}
          actions={
            appts.length > 0 && (
              <Segmented
                label="Show"
                value={filter}
                onChange={setFilter}
                options={[
                  { value: "all", label: "All", count: appts.length },
                  { value: "coming", label: "To come", count: count("coming") },
                  { value: "here", label: "Here now", count: count("here") },
                  { value: "finished", label: "Finished", count: count("finished") },
                ]}
              />
            )
          }
        >
          {!appts.length ? (
            <Empty icon="calendar" title="No appointments today" action={edit ? <Button icon="plus" onClick={() => setBooking(true)}>Book appointment</Button> : undefined}>
              <p>Book one for a walk-in or a caller, or open the calendar to see the days ahead.</p>
            </Empty>
          ) : !shown.length ? (
            <Empty icon="check" title="Nobody here">
              <p>Choose All to see the whole day.</p>
            </Empty>
          ) : (
            <ol className="dn-day" aria-label="Today's appointments">
              {shown.map((a, i) => {
                const p = providerOf(a.data.provider_id);
                const alert = d.alerts[a.data.patient_id];
                return (
                  <li key={a.id} className="dn-day__row" data-status={a.data.status} style={dentistStyle(p?.data.colour)}>
                    {i === nowIndex && i > 0 && (
                      <span className="dn-now" role="presentation">
                        <span>Now, {formatTime(now.time)}</span>
                      </span>
                    )}
                    <Link to={`/calendar?day=${d.today}&appt=${a.id}`} className="dn-day__time" aria-label={`${formatTime(a.data.start)}: open in the calendar`}>
                      <span className="dn-day__start">{formatTime(a.data.start)}</span>
                      <span className="dn-day__len">{fmtDuration(minutesBetween(a.data.start, a.data.end))}</span>
                    </Link>
                    <span className="dn-day__bar" aria-hidden="true" />
                    <div className="dn-day__main">
                      <Link to={`/patients/${a.data.patient_id}`} className="list__title">
                        {a.data.patient_name}
                      </Link>
                      {alert && <AlertText text={alert} />}
                      <span className="list__sub">
                        {a.data.treatment_name || "Consultation"}
                        {p ? ` · ${p.data.name}` : ""}
                      </span>
                    </div>
                    <span className="dn-day__status">
                      <Status options={APPOINTMENT_STATUSES} value={a.data.status} />
                    </span>
                    {edit && <ApptActions appt={a} today={d.today} nowAt={now.at} api={status} />}
                  </li>
                );
              })}
            </ol>
          )}
        </Card>

        <div className="dn-side">
          <Card title="Lab work due back" sub="At the lab and due back by the day after tomorrow.">
            {!d.labsDue.length ? (
              <p className="muted">Nothing is due back from the lab in the next two days.</p>
            ) : (
              <ul className="list">
                {[...d.labsDue]
                  .sort((x, y) => x.data.due_on.localeCompare(y.data.due_on))
                  .map((l) => {
                    const late = !!l.data.due_on && l.data.due_on < d.today;
                    return (
                      <li key={l.id}>
                        <div className="list__main">
                          <Link to={`/patients/${l.data.patient_id}`} className="list__title">
                            {l.data.patient_name}
                          </Link>
                          <span className="list__sub">
                            {[labelOf("lab_order", "work", l.data.work), labelOf("lab_order", "material", l.data.material)].filter(Boolean).join(", ")}
                            {l.data.tooth ? ` (${l.data.tooth})` : ""} · {l.data.lab}
                          </span>
                        </div>
                        <span className="list__end">
                          {late ? <Badge tone="bad">Overdue</Badge> : <Badge tone={l.data.due_on === d.today ? "warn" : "neutral"}>{relativeDay(l.data.due_on, d.today)}</Badge>}
                        </span>
                      </li>
                    );
                  })}
              </ul>
            )}
            {can("lab") && (
              <Link to="/lab" className="dn-cardlink">
                All lab orders
                <Icon name="arrowRight" />
              </Link>
            )}
          </Card>

          <Card title="Low stock" sub="At or below the level you reorder at.">
            {!d.lowStock.length ? (
              <p className="muted">Everything is above its reorder level.</p>
            ) : (
              <ul className="list">
                {d.lowStock.map((s) => (
                  <li key={s.id}>
                    <div className="list__main">
                      <span className="list__title">{s.data.name}</span>
                      <span className="list__sub">
                        Reorder at {num(s.data.reorder_at ?? 0)}
                        {s.data.supplier ? ` · ${s.data.supplier}` : ""}
                      </span>
                    </div>
                    <span className="list__end">
                      <Badge tone={(s.data.qty ?? 0) <= 0 ? "bad" : "warn"}>{(s.data.qty ?? 0) <= 0 ? "None left" : `${unitText(s.data.qty ?? 0, s.data.unit)} left`}</Badge>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {can("stock") && (
              <Link to="/stock" className="dn-cardlink">
                All stock
                <Icon name="arrowRight" />
              </Link>
            )}
          </Card>

          <Card title="Collected today" sub={modes.length ? `${money(d.collected)} in all, by how patients paid.` : undefined}>
            <BarList items={modes.map(([m, v]) => ({ label: labelOf("payment", "mode", m) || m, value: v }))} format={(v) => money(v)} empty="No payments recorded yet today. They appear here as bills are paid." />
          </Card>
        </div>
      </div>

      <BookDialog open={booking} onClose={() => setBooking(false)} preset={{}} />
    </>
  );
}
