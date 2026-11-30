// The clinic's day: the diary in time order with each pregnant patient's
// week (and her risk flags, for clinical roles), who's waiting and for which
// doctor, the schedule's steps that are overdue or due and not booked
// (scans first), due dates in the next two weeks, flags for the doctor,
// the maternity home's beds, and the Form F and PCPNDT reminders. Each part
// shows only when the signed-in role may see it.

import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { formatDate, formatTime } from "../../../shared/dates.ts";
import { duration as fmtDuration, num, plural } from "../../../shared/format.ts";
import { reportDue, type StepKind } from "../../../shared/products/obgyn/pregnancy.ts";
import { post } from "../../lib/api.ts";
import { useAction, useApi, useList } from "../../lib/data.ts";
import { useBoot, useCan, useIsAdmin } from "../../app/boot.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, ButtonLink, Card, Empty, ErrorNote, Loading, Note, PageHead, Segmented, Stat, StatGrid, Status } from "../../components/ui.tsx";
import { BookDialog } from "../clinic/BookDialog.tsx";
import { OgIcon } from "./icons.tsx";
import { BookStepDialog, type StepToBook } from "./PregnancyDialogs.tsx";
import { AlertText, ApptActions, CardLink, RiskBadges, WeekBadge, dentistStyle, kindNote, minutesBetween, shortName, useAccess, useApptStatus, useClinic, useNow, type Appt, type Provider } from "./kit.tsx";
import "../clinic/clinic.css";
import "./obgyn.css";

interface DiaryRow {
  id: string;
  start: string;
  end: string;
  patient_id: string;
  patient_name: string;
  provider_id: string;
  doctor: string;
  chair_id: string;
  room: string;
  treatment_id: string;
  treatment_name: string;
  status: string;
  alert: string;
  pregnancy: { id: string; week_label: string; trimester: number; high_risk: boolean; risk_labels: string[] } | null;
}

interface DueStep {
  pregnancy_id: string;
  patient_id: string;
  patient_name: string;
  week_label: string;
  step_id: string;
  step: string;
  kind: StepKind;
  status: "overdue" | "due";
  due_by: string;
  due_by_label: string;
  days_late: number;
  service_id: string;
  high_risk: boolean;
}

interface TodayData {
  today: string;
  queue: { open: number; urgent: number };
  diary: DiaryRow[];
  counts: { total: number; waiting: number; with_doctor: number; done: number; no_show: number; unconfirmed: number };
  pregnancies: { ongoing: number; first: number; second: number; third: number; high_risk: number };
  overdue: DueStep[];
  due_now: DueStep[];
  due_soon: { pregnancy_id: string; patient_id: string; patient_name: string; edd: string; edd_label: string; days_to_go: number; week_label: string; risk_labels: string[]; high_risk: boolean; doctor: string; admitted: boolean }[];
  maternity: { beds: number; occupied: number; patients: { admission_id: string; patient_id: string; patient_name: string; bed_label: string; reason_label: string; since: string; since_label: string; days: number; doctor: string }[] } | null;
  labs: { abnormal: { id: string; patient_id: string; patient_name: string; test_label: string; result: string; result_on_label: string }[]; waiting: number } | null;
  bp_flags: { visit_id: string; pregnancy_id: string; patient_name: string; bp: string; date_label: string; week_label: string }[];
  form_f: {
    month: string;
    month_label: string;
    filled: number;
    incomplete: number;
    report: { month: string; month_label: string; forms: number; incomplete: number; due_label: string; days_left: number; sent: boolean; sent_on: string | null };
    registration: { reg_no: string; valid_until: string; expiring: boolean };
  } | null;
}

interface ScheduleStepDef {
  id: string;
  every: number | null;
  from: number;
  to: number;
}

type Filter = "all" | "coming" | "here" | "finished";
const GROUPS: Record<Exclude<Filter, "all">, string[]> = { coming: ["booked", "confirmed"], here: ["arrived", "in_chair"], finished: ["done", "no_show"] };

/** A diary row as the clinic core's appointment pieces read it. */
const asAppt = (r: DiaryRow) => ({ id: r.id, data: { patient_id: r.patient_id, patient_name: r.patient_name, provider_id: r.provider_id, chair_id: r.chair_id, treatment_id: r.treatment_id, treatment_name: r.treatment_name, start: r.start, end: r.end, status: r.status, source: "", notes: "" } }) as unknown as Rec<Appt>;

export function Today() {
  const boot = useBoot();
  const can = useCan();
  const a = useAccess();
  const now = useNow();
  const { statuses } = useClinic();
  const q = useApi<TodayData>("/obgyn/today", { refetchInterval: 60_000 });
  const providers = useList<Provider>("provider", { limit: 100 });
  const schedule = useApi<{ steps: ScheduleStepDef[] }>("/obgyn/schedule");
  const status = useApptStatus();
  const [filter, setFilter] = useState<Filter>("all");
  const [booking, setBooking] = useState(false);
  const [stepFor, setStepFor] = useState<DueStep | null>(null);

  const head = (
    <PageHead
      title="Today"
      sub={`${formatDate(boot.today, { weekday: true, long: true, noYear: true })}. Who's booked in, who's here and what's due in the schedule.`}
      actions={
        <>
          {a.calendar && (
            <ButtonLink to="/calendar" icon="calendar">
              Open calendar
            </ButtonLink>
          )}
          {a.book && (
            <Button variant="primary" icon="plus" onClick={() => setBooking(true)}>
              Book appointment
            </Button>
          )}
        </>
      }
    />
  );

  const stepToBook = useMemo<StepToBook | null>(() => {
    if (!stepFor) return null;
    const def = schedule.data?.steps.find((s) => s.id === stepFor.step_id);
    // Today's list only knows when it's due by; booking starts from today.
    return { name: stepFor.step, kind: stepFor.kind, service_id: stepFor.service_id, every: def?.every ?? null, window: { from: boot.today, to: stepFor.due_by }, window_label: stepFor.status === "overdue" ? `Was due by ${stepFor.due_by_label}` : `Due by ${stepFor.due_by_label}`, weeks_label: `${stepFor.week_label} weeks today` };
  }, [stepFor, schedule.data, boot.today]);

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
  const colourOf = (id: string) => providers.data?.items.find((p) => p.id === id)?.data.colour;
  const diary = [...d.diary].sort((x, y) => x.start.localeCompare(y.start));
  const shown = filter === "all" ? diary : diary.filter((r) => GROUPS[filter].includes(r.status));
  const nowIndex = filter === "all" ? shown.findIndex((r) => r.start > now.at) : -1;
  const count = (f: Exclude<Filter, "all">) => diary.filter((r) => GROUPS[f].includes(r.status)).length;
  const here = diary.filter((r) => r.status === "arrived" || r.status === "in_chair");

  return (
    <>
      {head}
      <Reminders d={d} />
      <StatGrid count={4}>
        <Stat label="Appointments today" value={num(c.total)} detail={[`${num(c.done)} done`, c.unconfirmed ? `${num(c.unconfirmed)} not confirmed` : ""].filter(Boolean).join(" · ")} to={a.calendar ? `/calendar?day=${d.today}` : undefined} />
        <Stat label="Here now" value={num(c.waiting + c.with_doctor)} detail={`${num(c.waiting)} waiting, ${num(c.with_doctor)} with the doctor`} tone={c.waiting > 0 ? "warn" : undefined} />
        {/* Risk flags are clinical detail: the front desk sees the count of pregnancies and who's due, not how many are high risk. */}
        <Stat label="Ongoing pregnancies" value={num(d.pregnancies.ongoing)} detail={[a.clinical ? `${num(d.pregnancies.high_risk)} high risk` : "", `${num(d.due_soon.length)} due in two weeks`].filter(Boolean).join(" · ")} to="/pregnancies" />
        <Stat label="Needs a person" value={num(d.queue.open)} detail={d.queue.urgent ? `${num(d.queue.urgent)} urgent` : "Nothing urgent"} tone={d.queue.urgent ? "bad" : undefined} to={can("queue") ? "/queue" : undefined} />
      </StatGrid>

      <div className="og-today">
        <div className="og-stack">
          <Card
            title="The diary"
            sub={c.total ? `${plural(c.total, "appointment")} today, in time order.` : undefined}
            pad={false}
            actions={
              diary.length > 0 && (
                <Segmented
                  label="Show"
                  value={filter}
                  onChange={setFilter}
                  options={[
                    { value: "all", label: "All", count: diary.length },
                    { value: "coming", label: "To come", count: count("coming") },
                    { value: "here", label: "Here now", count: count("here") },
                    { value: "finished", label: "Finished", count: count("finished") },
                  ]}
                />
              )
            }
          >
            {!diary.length ? (
              <Empty icon="calendar" title="No appointments today" action={a.book ? <Button icon="plus" onClick={() => setBooking(true)}>Book appointment</Button> : undefined}>
                <p>Book one for a walk-in or a caller, or open the calendar to see the days ahead.</p>
              </Empty>
            ) : !shown.length ? (
              <Empty icon="check" title="Nobody here">
                <p>Choose All to see the whole day.</p>
              </Empty>
            ) : (
              <ol className="og-day" aria-label="Today's appointments">
                {shown.map((r, i) => (
                  <li key={r.id} className="og-day__row" data-status={r.status} style={dentistStyle(colourOf(r.provider_id))}>
                    {i === nowIndex && i > 0 && (
                      <span className="og-now" role="presentation">
                        <span>Now, {formatTime(now.time)}</span>
                      </span>
                    )}
                    <Link to={`/calendar?day=${d.today}&appt=${r.id}`} className="og-day__time" aria-label={`${formatTime(r.start)}: open in the calendar`}>
                      <span className="og-day__start">{formatTime(r.start)}</span>
                      <span className="og-day__len">{fmtDuration(minutesBetween(r.start, r.end))}</span>
                    </Link>
                    <span className="og-day__bar" aria-hidden="true" />
                    <div className="og-day__main">
                      <span className="og-day__who">
                        <Link to={r.pregnancy ? `/pregnancies/${r.pregnancy.id}` : `/patients/${r.patient_id}`} className="list__title">
                          {r.patient_name}
                        </Link>
                        {r.pregnancy && <WeekBadge label={r.pregnancy.week_label} />}
                        {r.pregnancy && <RiskBadges labels={r.pregnancy.risk_labels} compact />}
                      </span>
                      {r.alert && <AlertText text={r.alert} />}
                      {/* What for and with whom, as Dental's diary has it; the room shows once she's here (Waiting room) and in the calendar. */}
                      <span className="list__sub">{[r.treatment_name || "Consultation", r.doctor].filter(Boolean).join(" · ")}</span>
                    </div>
                    <span className="og-day__status">
                      <Status options={statuses} value={r.status} />
                    </span>
                    {a.book && <ApptActions appt={asAppt(r)} today={d.today} nowAt={now.at} api={status} />}
                  </li>
                ))}
              </ol>
            )}
          </Card>

          <DueCard d={d} canBook={a.book} onBook={setStepFor} />
        </div>

        <div className="og-stack">
          <Card title="Waiting room" sub="Who's here, and which doctor they're for.">
            {!here.length ? (
              <p className="muted">{a.book ? "Nobody is waiting. Mark patients as Arrived in the diary when they come in." : "Nobody is waiting right now."}</p>
            ) : (
              <ul className="list">
                {here.map((r) => (
                  <li key={r.id}>
                    <div className="list__main">
                      <Link to={`/patients/${r.patient_id}`} className="list__title">
                        {r.patient_name}
                      </Link>
                      <span className="list__sub">
                        {r.status === "in_chair" ? `With ${r.doctor}` : `Waiting for ${r.doctor}`}
                        {r.room ? ` · ${r.room}` : ""} · booked for {formatTime(r.start)}
                      </span>
                    </div>
                    <span className="list__end">
                      <Badge tone={r.status === "in_chair" ? "brand" : "warn"} dot>
                        {r.status === "in_chair" ? `With ${shortName(r.doctor)}` : "Waiting"}
                      </Badge>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {(a.visits || a.labs) && <DoctorCard d={d} />}

          <Card title="Due in the next two weeks" sub="Due dates from today to two weeks on.">
            {!d.due_soon.length ? (
              <p className="muted">Nobody is due in the next two weeks.</p>
            ) : (
              <ul className="list">
                {d.due_soon.map((p) => (
                  <li key={p.pregnancy_id}>
                    <div className="list__main">
                      <span className="og-day__who">
                        <Link to={`/pregnancies/${p.pregnancy_id}`} className="list__title">
                          {p.patient_name}
                        </Link>
                        <RiskBadges labels={p.risk_labels} compact />
                      </span>
                      <span className="list__sub">
                        Due {p.edd_label} · {p.week_label} weeks
                      </span>
                    </div>
                    <span className="list__end">{p.admitted ? <Badge tone="good">Admitted</Badge> : <Badge tone={p.days_to_go <= 3 ? "warn" : "neutral"}>{p.days_to_go < 0 ? `${plural(-p.days_to_go, "day")} past` : p.days_to_go === 0 ? "Due today" : `In ${plural(p.days_to_go, "day")}`}</Badge>}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {d.maternity && <MaternityCard m={d.maternity} />}
          {d.form_f && <FormFCard f={d.form_f} today={d.today} />}
        </div>
      </div>

      <BookDialog open={booking} onClose={() => setBooking(false)} preset={{}} />
      {stepFor && <BookStepDialog open onClose={() => setStepFor(null)} step={stepToBook} patient={{ id: stepFor.patient_id, name: stepFor.patient_name }} />}
    </>
  );
}

// ---------- The schedule: overdue and due now ----------

function DueCard({ d, canBook, onBook }: { d: TodayData; canBook: boolean; onBook: (s: DueStep) => void }) {
  const [show, setShow] = useState<"overdue" | "due">(d.overdue.length ? "overdue" : "due");
  const rows = show === "overdue" ? d.overdue : d.due_now;
  const total = d.overdue.length + d.due_now.length;
  return (
    <Card
      title="Due in the schedule"
      sub="Steps of each pregnancy's schedule that are overdue, or due now with nothing booked. Scans first."
      pad={false}
      actions={
        total > 0 && (
          <Segmented
            label="Show"
            value={show}
            onChange={setShow}
            options={[
              { value: "overdue", label: "Overdue", count: d.overdue.length },
              { value: "due", label: "Due now", count: d.due_now.length },
            ]}
          />
        )
      }
    >
      {!total ? (
        <Empty icon="check" title="Nothing overdue or waiting to be booked">
          <p>A step shows here when its weeks open and nothing is booked for it, or when its weeks pass without it being done.</p>
        </Empty>
      ) : !rows.length ? (
        <Empty icon="check" title={show === "overdue" ? "Nothing overdue" : "Nothing else due now"}>
          <p>{show === "overdue" ? "Every step whose weeks have passed is done or booked." : "Everything due now is booked."}</p>
        </Empty>
      ) : (
        <ul className="og-due">
          {rows.map((s) => (
            <li key={`${s.pregnancy_id}-${s.step_id}`} className="og-due__row" data-status={s.status}>
              <span className="og-due__kind" aria-hidden="true">
                <OgIcon name={s.kind} />
              </span>
              <div className="og-due__main">
                <span className="og-day__who">
                  <Link to={`/pregnancies/${s.pregnancy_id}`} className="list__title">
                    {s.patient_name}
                  </Link>
                  <WeekBadge label={s.week_label} />
                  <RiskBadges labels={[]} high={s.high_risk} compact />
                </span>
                <span className="list__sub">
                  {s.step}
                  {kindNote(s.step, s.kind) && <span className="og-dim"> ({kindNote(s.step, s.kind).toLowerCase()})</span>} · {s.status === "overdue" ? `was due by ${s.due_by_label}` : `due by ${s.due_by_label}`}
                </span>
              </div>
              <span className="og-due__badge">{s.status === "overdue" ? <Badge tone="bad">{s.days_late ? `${plural(s.days_late, "day")} late` : "Overdue"}</Badge> : <Badge tone="brand">Due now</Badge>}</span>
              <span className="og-due__act">
                {canBook && (
                  <Button size="small" variant={s.status === "overdue" ? "primary" : "secondary"} aria-label={`Book ${s.step} for ${s.patient_name}`} onClick={() => onBook(s)}>
                    Book
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// ---------- For the doctor ----------

function DoctorCard({ d }: { d: TodayData }) {
  const a = useAccess();
  const toast = useToast();
  const seen = useAction((id: string) => post(`/obgyn/labs/${id}/review`));
  const labs = d.labs?.abnormal ?? [];
  const flags = a.visits ? d.bp_flags : [];
  return (
    <Card title="For the doctor" sub="Blood pressure at or over the clinic's limit in the last week, and results marked abnormal. Flags for review, not a diagnosis.">
      {!flags.length && !labs.length ? (
        <p className="muted">Nothing to review. Readings and results that need a doctor's eye show here.</p>
      ) : (
        <ul className="list">
          {flags.map((f) => (
            <li key={f.visit_id}>
              <span className="og-flag" aria-hidden="true">
                <OgIcon name="pulse" />
              </span>
              <div className="list__main">
                <Link to={`/pregnancies/${f.pregnancy_id}?tab=visits`} className="list__title">
                  {f.patient_name}
                </Link>
                <span className="list__sub">
                  Blood pressure {f.bp} at {f.week_label} weeks, {f.date_label}
                </span>
              </div>
              <span className="list__end">
                <Badge tone="bad">{f.bp}</Badge>
              </span>
            </li>
          ))}
          {labs.map((l) => (
            <li key={l.id} className="og-labrow" data-act={a.doctor || undefined}>
              <span className="og-flag" aria-hidden="true">
                <OgIcon name="test" />
              </span>
              <div className="list__main">
                <Link to={`/patients/${l.patient_id}?tab=tests`} className="list__title">
                  {l.patient_name}
                </Link>
                <span className="list__sub">
                  {/* The result as the lab wrote it, without its full stop before the date. */}
                  {l.test_label}: {l.result.trim().replace(/[.\s]+$/, "") || "marked abnormal"} · {l.result_on_label}
                </span>
              </div>
              <span className="list__end">
                {a.doctor ? (
                  <Button
                    size="small"
                    busy={seen.isPending && seen.variables === l.id}
                    aria-label={`Mark ${l.patient_name}'s ${l.test_label.toLowerCase()} as seen by the doctor`}
                    onClick={async () => {
                      try {
                        await seen.mutateAsync(l.id);
                        toast(`Marked as seen. ${l.patient_name}'s item in Needs a person is closed.`);
                      } catch (err) {
                        toast(err instanceof Error ? err.message : "Couldn't mark it seen.", "error");
                      }
                    }}
                  >
                    Mark as seen
                  </Button>
                ) : (
                  <Badge tone="bad">Abnormal</Badge>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {d.labs && d.labs.waiting > 0 && <CardLink to="/labs">{plural(d.labs.waiting, "test")} waiting for results</CardLink>}
    </Card>
  );
}

// ---------- The maternity home ----------

function MaternityCard({ m }: { m: NonNullable<TodayData["maternity"]> }) {
  const admin = useIsAdmin();
  return (
    <Card title="Maternity home" sub={m.beds ? `${m.occupied} of ${plural(m.beds, "bed")} taken.` : undefined}>
      {!m.beds ? (
        <p className="muted">{admin ? "No beds are set up yet. Add the maternity home's beds in Settings, Clinic." : "No beds are set up yet. The owner adds them in Settings."}</p>
      ) : !m.patients.length ? (
        <p className="muted">Every bed is free.</p>
      ) : (
        <ul className="list">
          {m.patients.map((p) => (
            <li key={p.admission_id}>
              <span className="og-flag" aria-hidden="true">
                <OgIcon name="bed" />
              </span>
              <div className="list__main">
                <Link to={`/maternity/${p.admission_id}`} className="list__title">
                  {p.patient_name}
                </Link>
                <span className="list__sub">
                  {p.bed_label} · {p.reason_label} · since {p.since_label}
                </span>
              </div>
              <span className="list__end">
                <Badge tone="brand">{p.days ? `Day ${p.days + 1}` : "Day 1"}</Badge>
              </span>
            </li>
          ))}
        </ul>
      )}
      {m.beds > 0 && <CardLink to="/maternity">Open the bed board</CardLink>}
    </Card>
  );
}

// ---------- Form F ----------

function FormFCard({ f, today }: { f: NonNullable<TodayData["form_f"]>; today: string }) {
  const r = f.report;
  return (
    <Card title="Form F register" sub={`${f.month_label}: ${plural(f.filled, "form")} so far, one for every scan in pregnancy.`}>
      <ul className="list">
        <li>
          <div className="list__main">
            <span className="list__title">{f.month_label}</span>
            <span className="list__sub">Report due by {formatDate(reportDue(f.month), { weekday: true, noYear: true })}</span>
          </div>
          <span className="list__end">{f.incomplete ? <Badge tone="warn">{f.incomplete} incomplete</Badge> : f.filled ? <Badge tone="good">All complete</Badge> : <Badge>No forms yet</Badge>}</span>
        </li>
        <li>
          <div className="list__main">
            <span className="list__title">{r.month_label}'s report</span>
            <span className="list__sub">{r.sent ? `Sent to the Appropriate Authority${r.sent_on ? ` on ${formatDate(r.sent_on, { noYear: r.sent_on.slice(0, 4) === today.slice(0, 4) })}` : ""}` : `Due by ${r.due_label}`}</span>
          </div>
          <span className="list__end">{r.sent ? <Badge tone="good">Sent</Badge> : <Badge tone={r.days_left < 0 ? "bad" : "warn"}>Not sent</Badge>}</span>
        </li>
      </ul>
      <CardLink to={`/scans/register?month=${f.month}`}>Open the register</CardLink>
    </Card>
  );
}

/** The Form F report near the 5th, and the PCPNDT registration, at the top of the day. */
function Reminders({ d }: { d: TodayData }) {
  const admin = useIsAdmin();
  const f = d.form_f;
  if (!f) return null;
  const notes: ReactNode[] = [];
  const r = f.report;
  const forms = r.forms ? `${plural(r.forms, "form")}, ${r.incomplete ? `${r.incomplete} still incomplete: finish ${r.incomplete === 1 ? "it" : "them"} first` : "all complete"}` : "no forms that month";
  if (!r.sent && r.days_left < 0)
    notes.push(
      <Note key="late" tone="bad">
        {r.month_label}'s Form F report was due with the Appropriate Authority on {r.due_label} and isn't marked as sent ({forms}). <Link to={`/scans/report?month=${r.month}`}>Open the report</Link>
      </Note>,
    );
  else if (!r.sent && r.days_left <= 7)
    notes.push(
      <Note key="due" tone="warn">
        {r.month_label}'s Form F report is due with the Appropriate Authority by {r.due_label}: {forms}. <Link to={`/scans/report?month=${r.month}`}>Open the report</Link>
      </Note>,
    );
  else if (Number(d.today.slice(8, 10)) >= 25 && f.incomplete > 0)
    notes.push(
      <Note key="month" tone="info">
        {f.month_label}'s Form F report is due by {formatDate(reportDue(f.month), { weekday: true, noYear: true })}. {f.incomplete === 1 ? "One form in the register is" : `${f.incomplete} forms in the register are`} still incomplete. <Link to={`/scans/register?month=${f.month}`}>{f.incomplete === 1 ? "Finish it in the register" : "Finish them in the register"}</Link>
      </Note>,
    );
  const reg = f.registration;
  if (!reg.reg_no)
    notes.push(
      <Note key="reg" tone="warn">
        The clinic's PCPNDT registration number isn't in Settings. It goes on every Form F and the monthly report. {admin ? <Link to="/settings/clinic">Add it in Settings</Link> : "Ask the owner to add it."}
      </Note>,
    );
  else if (reg.valid_until && reg.valid_until < d.today)
    notes.push(
      <Note key="reg" tone="bad">
        The clinic's PCPNDT registration ({reg.reg_no}) ended on {formatDate(reg.valid_until)}. Scans in pregnancy need a valid registration: renew it with the Appropriate Authority. {admin && <Link to="/settings/clinic">Update it in Settings</Link>}
      </Note>,
    );
  else if (reg.expiring)
    notes.push(
      <Note key="reg" tone="warn">
        The clinic's PCPNDT registration ({reg.reg_no}) ends on {formatDate(reg.valid_until)}, {plural(Math.max(0, Math.round((Date.parse(reg.valid_until) - Date.parse(d.today)) / 86_400_000)), "day")} from now. Renew it with the Appropriate Authority before then. {admin && <Link to="/settings/clinic">Update the date in Settings</Link>}
      </Note>,
    );
  if (!notes.length) return null;
  return <div className="og-notes">{notes}</div>;
}
