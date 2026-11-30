// The studio's day: the class on now (or next) with its roll call, every
// class today on a timeline, then free trials, who's away, birthdays,
// changes and holidays coming up, the show, fees this month and private
// work. An instructor sees their own classes only.

import { Fragment, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { formatDate, formatMonth, formatTime, weekdayKey } from "../../../shared/dates.ts";
import { money, moneyShort, num, plural } from "../../../shared/format.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { post } from "../../lib/api.ts";
import { useAction, useApi } from "../../lib/data.ts";
import { Icon } from "../../components/Icons.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, ButtonLink, Card, Empty, ErrorNote, Loading, Note, PageHead, Progress, Stat, StatGrid } from "../../components/ui.tsx";
import { autoNoticeWords, countdown, dayWord, fitStats, labelOf, lower1, RollBadge, rollTo, runs, shortDate, StateBadge, styleColour, timeRange, untilWords, useLocalNow, useLookups, type Holiday, type Rehearsal, type Session } from "./common.tsx";
import { TrialDialog } from "./TrialDialogs.tsx";

type DayState = "later" | "now" | "done" | "cancelled" | "holiday";

interface TodaySession extends Session {
  marked: number;
  state: DayState;
  label: string;
}

interface TrialRow {
  id: string;
  learner: string;
  age: number | null;
  booked_by: string;
  phone?: string;
  batch_id: string;
  batch: string;
  date: string;
  time: string;
  status: string;
  source: string;
}

interface TodayData {
  today: string;
  now: string;
  scope: "all" | "mine";
  sessions: TodaySession[];
  next: Session | null;
  trials: { today: TrialRow[]; tomorrow: TrialRow[]; to_follow_up: TrialRow[] };
  absences: { id: string; student_id: string; student: string; batch_id: string; batch: string; note: string }[];
  makeups: { id: string; student_id: string; student: string; batch_id: string; batch: string; status: string }[];
  birthdays: { id: string; name: string; age: number | null; wishes: boolean }[];
  changes: { id: string; batch_id: string; batch: string; date: string; kind: string; reason: string; cover: string; notified: boolean }[];
  holidays: Holiday[];
  show: { id: string; name: string; date: string; days_to_go: number; venue: string; next_rehearsal: Rehearsal | null } | null;
  queue: { open: number; urgent: number };
  unread: number;
  fees?: { month: string; billed: number; collected: number; outstanding: number; overdue: { count: number; amount: number }; run: { invoice_day: number; due_day: number; to_bill: number } };
  collected_today?: number;
  packs?: { id: string; student_id: string; student: string; plan: string; left: number | null; valid_until: string }[];
  private?: {
    lessons: { id: string; name: string; instructor: string; start: string; end: string; room: string; status: string }[];
    hires: { id: string; name: string; purpose: string; start: string; end: string; room: string; status: string }[];
    choreo: { id: string; customer: string; kind: string; kind_label: string; date: string; start: string; end: string; place: string; instructor: string }[];
  };
}

const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th"}`;

export function Today() {
  const boot = useBoot();
  const can = useCan();
  const [booking, setBooking] = useState(false);
  const q = useApi<TodayData>("/dance/today", { refetchInterval: 60_000 });
  const today = q.data?.today ?? boot.today;
  const mine = q.data?.scope === "mine";

  const head = (
    <PageHead
      title="Today"
      sub={`${formatDate(today, { weekday: true, long: true, noYear: true })}: ${mine ? "your classes and their roll calls, free trials in them and who's away." : "the day's classes and roll calls, free trials, who's away, fees this month and private work."}`}
      actions={
        <>
          {can("timetable") && (
            <ButtonLink to="/timetable" icon="calendar">
              Open the timetable
            </ButtonLink>
          )}
          {can("trials", "edit") && (
            <Button variant="primary" icon="plus" onClick={() => setBooking(true)}>
              Book a free trial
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
  return (
    <>
      {head}
      <TodayBody d={q.data} />
      <TrialDialog open={booking} onClose={() => setBooking(false)} />
    </>
  );
}

function TodayBody({ d }: { d: TodayData }) {
  const can = useCan();
  const now = useLocalNow();
  const lookups = useLookups();
  const today = d.today;
  const mine = d.scope === "mine";
  const canRoll = can("attendance", "edit");
  const live = d.sessions.filter((x) => runs(x));
  const current = live.find((x) => x.state === "now") ?? null;
  const nextToday = live.find((x) => x.state === "later") ?? null;
  const pending = live.filter((x) => x.state === "done" && x.marked < x.enrolled);
  const awayIn = (batchId: string) => d.absences.filter((a) => a.batch_id === batchId).length;

  const stats: ReactNode[] = [
    <Stat key="classes" label={mine ? "Your classes today" : "Classes today"} value={num(live.length)} detail={live.length ? `${num(live.filter((x) => x.state === "done").length)} done, ${num(live.filter((x) => x.state !== "done").length)} still to come` : "No classes today"} to={can("timetable") ? "/timetable" : undefined} />,
    <Stat key="rolls" label="Roll calls to take" value={num(pending.length)} tone={pending.length ? "warn" : undefined} detail={pending.length ? pending.map((x) => x.batch).join(", ") : live.some((x) => x.state === "done") ? "Every finished class is marked" : "None yet: classes still to come"} to={can("attendance") ? "/attendance" : undefined} />,
    <Stat key="trials" label={mine ? "Free trials in your classes" : "Free trials today"} value={num(d.trials.today.length)} detail={d.trials.tomorrow.length ? `${num(d.trials.tomorrow.length)} tomorrow` : "None tomorrow"} to={can("trials") ? "/trials" : undefined} />,
  ];
  if (can("queue")) stats.push(<Stat key="queue" label="Needs a person" value={num(d.queue.open)} tone={d.queue.urgent ? "bad" : undefined} detail={d.queue.urgent ? `${num(d.queue.urgent)} urgent` : d.queue.open ? "Drafts and messages to look at" : "Nothing waiting"} to="/queue" />);
  if (d.fees) {
    stats.push(<Stat key="collected" label={`Fees collected in ${formatMonth(d.fees.month).split(" ")[0]}`} value={moneyShort(d.fees.collected)} detail={d.fees.billed ? `Of ${moneyShort(d.fees.billed)} billed this month` : "Nothing billed this month yet"} to="/fees" />);
    stats.push(<Stat key="overdue" label="Fees overdue" value={moneyShort(d.fees.overdue.amount)} tone={d.fees.overdue.count ? "warn" : undefined} detail={d.fees.overdue.count ? `On ${plural(d.fees.overdue.count, "family invoice")} past the due date` : "Nothing overdue"} to="/fees?tab=overdue" />);
  }
  if (stats.length < 4) stats.push(<Stat key="away" label={mine ? "Away from your classes" : "Away today"} value={num(d.absences.length)} detail={d.makeups.length ? `${plural(d.makeups.length, "make-up")} booked in` : "No make-ups booked in"} />);

  return (
    <>
      <NowCard d={d} current={current} next={nextToday} canRoll={canRoll} awayIn={awayIn} now={now} />
      {pending.length > 0 && canRoll && (
        <Note tone="warn">
          {pending.length === 1 ? "A roll call from earlier today is still to take: " : `${num(pending.length)} roll calls from earlier today are still to take: `}
          {pending.map((x, i) => (
            <Fragment key={x.batch_id}>
              {i > 0 ? ", " : ""}
              <Link to={rollTo(x.batch_id, x.date)}>
                {x.batch} at {formatTime(x.start)}
              </Link>
            </Fragment>
          ))}
          .
        </Note>
      )}
      <StatGrid count={fitStats(stats).length}>{fitStats(stats)}</StatGrid>
      <div className="dn-daygrid">
        <div className="dn-col">
          <Card title={mine ? "Your classes today" : "Classes today"} sub={live.length ? `${plural(live.length, "class", "classes")} in time order. Take each roll call during or after the class.` : undefined} pad={false} className="dn-tlcard">
            {d.sessions.length ? (
              <Timeline sessions={d.sessions} now={now} today={today} canRoll={canRoll} awayIn={awayIn} colour={(id) => styleColour(lookups.data, id)} />
            ) : (
              <Empty icon="calendar" title={mine ? "You have no classes today" : "No classes today"}>
                <p>{d.next ? `The next ${mine ? "one you teach" : "class"} is ${d.next.batch}, ${lower1(dayWord(d.next.date, today))} at ${formatTime(d.next.start)}.` : "Classes come from each batch's days and times in the timetable."}</p>
              </Empty>
            )}
          </Card>
          <TrialsCard d={d} />
          {/* Fees sit under the classes so the two columns end near each other. */}
          {d.fees && <FeesCard d={d} />}
        </div>
        <div className="dn-col">
          <PeopleCard d={d} />
          <ComingUp d={d} />
          {d.private && <PrivateCard d={d} />}
        </div>
      </div>
    </>
  );
}

/** The class on now, or the next one, big: when it is, who's in it and the roll call. */
function NowCard({ d, current, next, canRoll, awayIn, now }: { d: TodayData; current: TodaySession | null; next: TodaySession | null; canRoll: boolean; awayIn: (id: string) => number; now: ReturnType<typeof useLocalNow> }) {
  const x = current ?? next;
  const today = d.today;
  if (!x) {
    const left = d.sessions.filter((s) => runs(s)).length;
    const upcoming = d.next;
    return (
      <section className="card dn-hero" data-pad data-state="quiet" aria-labelledby="dn-hero-title">
        <div className="dn-hero__main">
          <p className="dn-hero__flag">{left ? "Today's classes are over" : d.scope === "mine" ? "No classes for you today" : "No classes today"}</p>
          <h2 id="dn-hero-title" className="dn-hero__title">
            {upcoming ? `Next: ${upcoming.batch}` : "Nothing more on the timetable this week"}
          </h2>
          {upcoming && (
            <p className="muted">
              {dayWord(upcoming.date, today)}, {timeRange(upcoming.start, upcoming.end)} · {upcoming.room_name} · {upcoming.instructor}
            </p>
          )}
        </div>
        {upcoming && (
          <div className="dn-hero__actions">
            <ButtonLink to={`/timetable/${upcoming.batch_id}`} icon="arrowRight">
              Open the batch
            </ButtonLink>
          </div>
        )}
      </section>
    );
  }
  const on = x.state === "now";
  const away = awayIn(x.batch_id);
  const facts: [string, number][] = [
    ["Students", x.enrolled],
    ["Free trials", x.trials],
    ["Make-ups", x.makeups],
    ["Away", away],
  ];
  return (
    <section className="card dn-hero" data-pad data-state={on ? "now" : "next"} aria-labelledby="dn-hero-title">
      <div className="dn-hero__main">
        <p className="dn-hero__flag">
          {on && <span className="dn-pulse" aria-hidden="true" />}
          {on ? `On now, until ${formatTime(x.end)}` : `Next class, ${untilWords(x.start, now)}`}
        </p>
        <h2 id="dn-hero-title" className="dn-hero__title">
          {x.batch}
        </h2>
        <p className="muted">
          {timeRange(x.start, x.end)} · {x.room_name} · {x.instructor}
        </p>
        {x.note && <p className="dn-hero__note">{x.note}</p>}
      </div>
      <dl className="dn-hero__facts">
        {facts.map(([k, v]) => (
          <div key={k} className="dn-hero__fact">
            <dt>{k}</dt>
            <dd className="num">{num(v)}</dd>
          </div>
        ))}
      </dl>
      <div className="dn-hero__actions">
        {canRoll && (
          <ButtonLink to={rollTo(x.batch_id, x.date)} variant="primary" icon="checklist">
            Take the roll call
          </ButtonLink>
        )}
        <ButtonLink to={`/timetable/${x.batch_id}`} icon="arrowRight">
          Open the batch
        </ButtonLink>
      </div>
    </section>
  );
}

/** Today's classes in time order, with a line at the current time. */
function Timeline({ sessions, now, today, canRoll, awayIn, colour }: { sessions: TodaySession[]; now: ReturnType<typeof useLocalNow>; today: string; canRoll: boolean; awayIn: (id: string) => number; colour: (style: string) => string }) {
  const nowShown = now.date === today;
  const marker = nowShown ? sessions.findIndex((x) => x.start > now.time) : -1;
  const at = marker === -1 ? sessions.length : marker;
  const nowLine = nowShown ? (
    <li key="now" className="dn-tl__now" aria-label={`Now, ${formatTime(now.time)}`}>
      <span className="dn-tl__time">{formatTime(now.time)}</span>
      <span className="dn-tl__rail" aria-hidden="true">
        <span className="dn-tl__nowdot" />
      </span>
      <span className="dn-tl__nowline" aria-hidden="true">
        <span>Now</span>
      </span>
    </li>
  ) : null;
  return (
    <ol className="dn-tl">
      {sessions.map((x, i) => {
        const off = !runs(x);
        const away = awayIn(x.batch_id);
        const taken = x.enrolled > 0 && x.marked >= x.enrolled;
        const chips = [x.trials ? plural(x.trials, "free trial") : "", x.makeups ? plural(x.makeups, "make-up") : "", away ? `${num(away)} away` : ""].filter(Boolean);
        return (
          <Fragment key={`${x.batch_id}-${x.start}`}>
            {i === at ? nowLine : null}
            <li className="dn-tl__item" data-state={x.state}>
              <span className="dn-tl__time">
                <span className="dn-tl__start">{formatTime(x.start)}</span>
                <span className="dn-tl__endtime">to {formatTime(x.end)}</span>
              </span>
              <span className="dn-tl__rail" aria-hidden="true">
                <span className="dn-tl__dot">{x.state === "done" && <Icon name="check" />}</span>
              </span>
              <div className="dn-tl__body" style={{ ["--dn-style" as string]: colour(x.style) }}>
                <p className="dn-tl__title">
                  <Link to={`/timetable/${x.batch_id}`}>{x.batch}</Link>
                  <StateBadge state={x.state} />
                </p>
                <p className="dn-tl__sub">{[x.room_name, x.instructor, `${plural(x.enrolled, "student")}`].join(" · ")}</p>
                {x.note && <p className="dn-tl__note">{x.note}</p>}
                {chips.length > 0 && !off && (
                  <p className="dn-chips">
                    {chips.map((c) => (
                      <span key={c} className="dn-chip">
                        {c}
                      </span>
                    ))}
                  </p>
                )}
              </div>
              <div className="dn-tl__end">
                <RollBadge marked={x.marked} expected={x.enrolled} state={x.state} />
                {canRoll && !off && (
                  <ButtonLink to={rollTo(x.batch_id, x.date)} size="small" variant={!taken && x.state !== "later" ? "primary" : "secondary"}>
                    {taken ? "Open the roll call" : "Take the roll call"}
                  </ButtonLink>
                )}
              </div>
            </li>
          </Fragment>
        );
      })}
      {at === sessions.length ? nowLine : null}
    </ol>
  );
}

function TrialsCard({ d }: { d: TodayData }) {
  const can = useCan();
  const today = d.today;
  const row = (t: TrialRow, when?: string) => (
    <li key={t.id}>
      <div className="list__main">
        <span className="list__title">
          {t.learner}
          {t.age !== null ? <span className="muted">, {t.age >= 18 ? "adult" : t.age}</span> : null}
        </span>
        <span className="list__sub">{[`${t.batch} at ${formatTime(t.time)}`, when, t.booked_by !== t.learner ? `booked by ${t.booked_by}` : "", labelOf("trial", "source", t.source)].filter(Boolean).join(" · ")}</span>
      </div>
      <span className="list__end">
        <Badge tone={t.status === "booked" ? "info" : t.status === "no_show" ? "bad" : "brand"}>{labelOf("trial", "status", t.status)}</Badge>
      </span>
    </li>
  );
  const total = d.trials.today.length + d.trials.tomorrow.length + d.trials.to_follow_up.length;
  return (
    <Card title="Free trials" sub={d.scope === "mine" ? "Trial visitors in your classes today and tomorrow." : "Who's coming for a trial today and tomorrow, and yesterday's to follow up."} actions={can("trials") && <ButtonLink to="/trials" size="small">All free trials</ButtonLink>}>
      {total ? (
        <div className="dn-split">
          <section aria-labelledby="dn-tr-today">
            <h3 id="dn-tr-today" className="dn-label">
              Today
            </h3>
            {d.trials.today.length ? <ul className="list">{d.trials.today.map((t) => row(t))}</ul> : <p className="muted dn-emptyline">No free trials today.</p>}
          </section>
          <section aria-labelledby="dn-tr-tomorrow">
            <h3 id="dn-tr-tomorrow" className="dn-label">
              Tomorrow
            </h3>
            {d.trials.tomorrow.length ? <ul className="list">{d.trials.tomorrow.map((t) => row(t))}</ul> : <p className="muted dn-emptyline">None booked for tomorrow yet.</p>}
          </section>
          {d.trials.to_follow_up.length > 0 && (
            <section aria-labelledby="dn-tr-follow">
              <h3 id="dn-tr-follow" className="dn-label">
                To follow up from yesterday
              </h3>
              <ul className="list">{d.trials.to_follow_up.map((t) => row(t, shortDate(t.date, today, true)))}</ul>
              <p className="muted small">A follow-up goes on WhatsApp at 11 am the day after a trial. Join them from Free trials when they say yes.</p>
            </section>
          )}
        </div>
      ) : (
        <Empty icon="spark" title="No free trials today or tomorrow">
          <p>Trials booked on WhatsApp, the website or at the desk show here on the day, with who booked them.</p>
        </Empty>
      )}
    </Card>
  );
}

function PeopleCard({ d }: { d: TodayData }) {
  return (
    <Card title="Who's away today" sub="Absences with notice, make-up classes booked in, and birthdays.">
      <div className="dn-split">
        <section aria-labelledby="dn-away">
          <h3 id="dn-away" className="dn-label">
            Away, with notice
          </h3>
          {d.absences.length ? (
            <ul className="list">
              {d.absences.map((a) => (
                <li key={a.id}>
                  <div className="list__main">
                    <Link to={`/students/${a.student_id}`} className="list__title">
                      {a.student}
                    </Link>
                    <span className="list__sub">{[a.batch, a.note].filter(Boolean).join(" · ")}</span>
                  </div>
                  <span className="list__end">
                    <Badge tone="warn">Excused</Badge>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted dn-emptyline">Nobody has said they'll miss a class today. When a parent tells the studio, on WhatsApp or at the desk, they show here.</p>
          )}
        </section>
        <section aria-labelledby="dn-makeups">
          <h3 id="dn-makeups" className="dn-label">
            Make-ups booked in
          </h3>
          {d.makeups.length ? (
            <ul className="list">
              {d.makeups.map((m) => (
                <li key={m.id}>
                  <div className="list__main">
                    <Link to={`/students/${m.student_id}`} className="list__title">
                      {m.student}
                    </Link>
                    <span className="list__sub">Joining {m.batch}</span>
                  </div>
                  <span className="list__end">
                    <Badge tone={m.status === "makeup" ? "good" : "brand"}>{m.status === "makeup" ? "Came" : "Booked"}</Badge>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted dn-emptyline">No make-up classes today.</p>
          )}
        </section>
        <section aria-labelledby="dn-bdays">
          <h3 id="dn-bdays" className="dn-label">
            Birthdays
          </h3>
          {d.birthdays.length ? (
            <ul className="list">
              {d.birthdays.map((b) => (
                <li key={b.id}>
                  <Icon name="gift" className="icon dn-gift" />
                  <div className="list__main">
                    <Link to={`/students/${b.id}`} className="list__title">
                      {b.name}
                    </Link>
                    <span className="list__sub">{[b.age !== null ? `${b.age} today` : "", b.wishes ? "Wishes go on WhatsApp at 9 am" : "No WhatsApp wishes (their choice)"].filter(Boolean).join(" · ")}</span>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted dn-emptyline">No birthdays today.</p>
          )}
        </section>
      </div>
    </Card>
  );
}

function ComingUp({ d }: { d: TodayData }) {
  const can = useCan();
  const toast = useToast();
  const today = d.today;
  const notify = useAction((id: string) => post<{ notified: number }>(`/dance/class-changes/${id}/notify`));
  const [busy, setBusy] = useState<string | null>(null);
  const canTell = can("timetable", "edit");
  const lookups = useLookups();
  const now = useLocalNow();
  // When the 9 am message would go on its own, from the class's usual start (late in the day when unknown).
  const autoOf = (c: TodayData["changes"][number]) => autoNoticeWords(c.date, lookups.data?.batches.find((b) => b.id === c.batch_id)?.slots.find((s) => s.day === weekdayKey(c.date))?.start ?? "23:59", now);
  const kindWords = (c: TodayData["changes"][number]) => (c.kind === "cancelled" ? `Cancelled${c.reason ? `: ${c.reason}` : ""}` : c.kind === "cover" ? `${c.cover || "Another instructor"} takes it${c.reason ? `: ${c.reason}` : ""}` : `New time or room${c.reason ? `: ${c.reason}` : ""}`);
  return (
    <Card title="Coming up" sub="Class changes in the next week, holidays in the next month, and the next show." actions={can("timetable") && <ButtonLink to="/timetable" size="small">Timetable</ButtonLink>}>
      <div className="dn-split">
        <section aria-labelledby="dn-changes">
          <h3 id="dn-changes" className="dn-label">
            Class changes
          </h3>
          {d.changes.length ? (
            <ul className="list">
              {d.changes.map((c) => (
                <li key={c.id} className="dn-wrapli">
                  <div className="list__main">
                    <Link to={`/timetable/${c.batch_id}`} className="list__title">
                      {c.batch}, {lower1(dayWord(c.date, today))}
                    </Link>
                    <span className="list__sub">
                      {kindWords(c)}
                      {!c.notified && canTell && ` · ${autoOf(c) ? `goes on its own ${autoOf(c)}` : "too soon to go on its own"}`}
                    </span>
                  </div>
                  <span className="list__end">
                    {c.notified ? (
                      <Badge tone="good">Families told</Badge>
                    ) : canTell ? (
                      <Button
                        size="small"
                        icon="send"
                        busy={busy === c.id}
                        aria-describedby="dn-tell-why"
                        onClick={async () => {
                          setBusy(c.id);
                          try {
                            const r = await notify.mutateAsync(c.id);
                            toast(r.notified ? `Told ${plural(r.notified, "family", "families")} on WhatsApp` : "Everyone had already been told");
                          } catch (err) {
                            toast(err instanceof Error ? err.message : "Couldn't send the messages.", "error");
                          } finally {
                            setBusy(null);
                          }
                        }}
                      >
                        Tell the families
                      </Button>
                    ) : (
                      <Badge tone="warn">Families not told yet</Badge>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted dn-emptyline">No cancelled, covered or moved classes in the next seven days.</p>
          )}
          {d.changes.some((c) => !c.notified) && canTell && (
            <p className="muted small" id="dn-tell-why">
              Telling the families now sends each family in the batch the WhatsApp message, for more notice. Nobody is told twice.
            </p>
          )}
        </section>
        <section aria-labelledby="dn-hols">
          <h3 id="dn-hols" className="dn-label">
            Holidays
          </h3>
          {d.holidays.length ? (
            <ul className="list">
              {d.holidays.map((h) => (
                <li key={h.date}>
                  <div className="list__main">
                    <span className="list__title">{h.name.charAt(0).toUpperCase() + h.name.slice(1)}</span>
                    <span className="list__sub">{h.end && h.end !== h.date ? `${shortDate(h.date, today, true)} to ${shortDate(h.end, today, true)}` : shortDate(h.date, today, true)}: the studio is closed</span>
                  </div>
                  <span className="list__end">
                    <span className="dn-soon">{countdown(h.date, today)}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted dn-emptyline">No holidays in the next 30 days.</p>
          )}
        </section>
        {d.show && (
          <section aria-labelledby="dn-show" className="dn-showbox">
            <h3 id="dn-show" className="dn-label">
              The next show
            </h3>
            <div className="dn-countdown">
              <span className="dn-countdown__n num">{num(Math.max(0, d.show.days_to_go))}</span>
              <span className="dn-countdown__of">{d.show.days_to_go === 1 ? "day to go" : "days to go"}</span>
            </div>
            <p className="dn-showbox__name">{can("shows") ? <Link to={`/shows/${d.show.id}`}>{d.show.name}</Link> : d.show.name}</p>
            <p className="muted small">{[formatDate(d.show.date, { weekday: true, noYear: d.show.date.slice(0, 4) === today.slice(0, 4) }), d.show.venue].filter(Boolean).join(" · ")}</p>
            {d.show.next_rehearsal && (
              <p className="small">
                Next rehearsal: {lower1(dayWord(d.show.next_rehearsal.date, today))}, {timeRange(d.show.next_rehearsal.start, d.show.next_rehearsal.end)}
                {d.show.next_rehearsal.place ? `, ${d.show.next_rehearsal.place}` : ""}
              </p>
            )}
          </section>
        )}
      </div>
    </Card>
  );
}

function FeesCard({ d }: { d: TodayData }) {
  const f = d.fees!;
  const monthName = formatMonth(f.month).split(" ")[0] ?? "";
  const packs = d.packs ?? [];
  return (
    <Card title={`Fees for ${monthName}`} sub="Billed, collected and overdue, and class packs about to run out." actions={<ButtonLink to="/fees" size="small">Open fees</ButtonLink>}>
      <div className="dn-feebar">
        <p className="dn-feebar__nums">
          <span className="num dn-big">{money(f.collected)}</span>
          <span className="muted"> collected of {money(f.billed)} billed</span>
        </p>
        {f.billed > 0 && <Progress value={f.collected} max={f.billed} label={`Fees collected for ${monthName}`} />}
        <p className="muted small">
          {[d.collected_today ? `${money(d.collected_today)} came in today` : "No payments yet today", f.overdue.count ? `${money(f.overdue.amount)} overdue on ${plural(f.overdue.count, "family invoice")}` : "nothing overdue"].join("; ")}.
        </p>
        <p className="muted small">
          Invoices go out on the {ordinal(f.run.invoice_day)} of each month at 8 am and are due by the {ordinal(f.run.due_day)}.{" "}
          {f.run.to_bill ? `${plural(f.run.to_bill, "enrolment")} still to bill for ${monthName}.` : `Everything for ${monthName} is billed.`}
        </p>
      </div>
      <h3 className="dn-label dn-label--gap">Class packs running out</h3>
      {packs.length ? (
        <ul className="list">
          {packs.map((p) => (
            <li key={p.id}>
              <div className="list__main">
                <Link to={`/students/${p.student_id}`} className="list__title">
                  {p.student}
                </Link>
                <span className="list__sub">{[p.plan, p.valid_until ? `valid until ${shortDate(p.valid_until, d.today)}` : ""].filter(Boolean).join(", ")}</span>
              </div>
              <span className="list__end">
                <Badge tone={(p.left ?? 0) <= 0 ? "bad" : "warn"}>{(p.left ?? 0) <= 0 ? "No classes left" : `${plural(p.left ?? 0, "class", "classes")} left`}</Badge>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted dn-emptyline">No class packs with two classes or a week left. Packs show here before they run out, and families get a reminder on Mondays.</p>
      )}
    </Card>
  );
}

function PrivateCard({ d }: { d: TodayData }) {
  const p = d.private!;
  const today = d.today;
  const total = p.lessons.length + p.hires.length + p.choreo.length;
  return (
    <Card title="Private work" sub="Private lessons and studio hire today, and choreography sessions today and tomorrow." actions={<ButtonLink to="/private" size="small">Private and wedding</ButtonLink>}>
      {total ? (
        <ul className="list">
          {p.lessons.map((l) => (
            <li key={l.id}>
              <span className="dn-at">{formatTime(l.start)}</span>
              <div className="list__main">
                <Link to="/private?tab=lessons" className="list__title">
                  Private lesson: {l.name}
                </Link>
                <span className="list__sub">{[timeRange(l.start, l.end), l.instructor, l.room].filter(Boolean).join(" · ")}</span>
              </div>
            </li>
          ))}
          {p.hires.map((h) => (
            <li key={h.id}>
              <span className="dn-at">{formatTime(h.start)}</span>
              <div className="list__main">
                <Link to="/private?tab=hire" className="list__title">
                  Studio hire: {h.name}
                </Link>
                <span className="list__sub">{[timeRange(h.start, h.end), h.room, h.purpose].filter(Boolean).join(" · ")}</span>
              </div>
              {h.status === "enquiry" && (
                <span className="list__end">
                  <Badge tone="info">To confirm</Badge>
                </span>
              )}
            </li>
          ))}
          {p.choreo.map((c) => (
            <li key={`${c.id}-${c.date}-${c.start}`}>
              <span className="dn-at">{formatTime(c.start)}</span>
              <div className="list__main">
                <Link to={`/private/choreo/${c.id}`} className="list__title">
                  {c.kind_label}: {c.customer}
                </Link>
                <span className="list__sub">{[dayWord(c.date, today), timeRange(c.start, c.end), c.place, c.instructor].filter(Boolean).join(" · ")}</span>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Empty icon="sparkles" title="No private work today">
          <p>Private lessons, studio hire and sangeet or first dance sessions show here on their day.</p>
        </Empty>
      )}
      {p.choreo.length > 0 && <p className="muted small dn-foot">Each choreography session gets a WhatsApp reminder at 5 pm the day before.</p>}
    </Card>
  );
}
