// One batch: when and where it meets, its students (with medical notes for
// the instructor), the next classes with places left, recent roll calls
// and attendance, and free trials booked into it.

import { useState } from "react";
import { Link, useParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { BATCH_STATUSES } from "../../../shared/products/dance/entities.ts";
import { addDays, formatTime } from "../../../shared/dates.ts";
import { num, phone, plural } from "../../../shared/format.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { useApi } from "../../lib/data.ts";
import { Icon } from "../../components/Icons.tsx";
import { Badge, Button, ButtonLink, Card, Empty, ErrorNote, KeyValues, Loading, PageHead, Stat, StatGrid, Status } from "../../components/ui.tsx";
import { BatchDialog } from "./BatchDialog.tsx";
import { ClassDialog } from "./ClassDialog.tsx";
import { ageLabel, classState, dayWord, labelOf, lower1, orWords, pct, placesWords, RollBadge, rollTo, runs, StateBadge, timeRange, useLocalNow, type BatchLite, type Session } from "./common.tsx";

interface BatchView {
  batch: Rec<{ name: string; about: string; online_trials: boolean; status: string; starts_on: string; ends_on: string }>;
  summary: BatchLite;
  plan: { id: string; name: string; label: string } | null;
  students: { id: string; name: string; age: number | null; minor: boolean; status: string; start_date: string; medical: string; phone?: string; contact?: string }[];
  upcoming: Session[];
  recent: Session[];
  attendance: { from: string; to: string; marked: number; present: number; rate: number | null };
  trials: { id: string; learner: string; age: number | null; date: string; status: string }[];
}

interface Rolls {
  sessions: (Session & { done: boolean; marked: number; present: number; absent: number; excused: number; makeups: number })[];
}

export function BatchPage() {
  const { id = "" } = useParams();
  const q = useApi<BatchView>(`/dance/batches/${id}`);
  const back = { to: "/timetable", label: "Timetable" };
  if (q.isLoading)
    return (
      <>
        <PageHead title="Batch" back={back} />
        <Loading />
      </>
    );
  if (q.error || !q.data)
    return (
      <>
        <PageHead title="Batch" back={back} />
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );
  return <BatchBody key={id} v={q.data} />;
}

function BatchBody({ v }: { v: BatchView }) {
  const boot = useBoot();
  const { today } = boot;
  const can = useCan();
  const now = useLocalNow();
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState<Session | null>(null);
  const b = v.summary;
  // As teaches() and batchIsMine() in worker/products/dance/api.ts: an
  // instructor sees every batch, but its students and roll calls only when
  // it's theirs (or, for one class, when they cover it).
  const me = boot.me?.link_id ?? "";
  const ownBatch = can("students") || (!!me && b.instructor_id === me);
  const teaches = (x: Pick<Session, "instructor_id" | "batch_instructor_id">) => can("students") || (!!me && (x.instructor_id === me || x.batch_instructor_id === me));
  const rolls = useApi<Rolls>(can("attendance") && ownBatch ? `/dance/attendance?from=${addDays(today, -27)}&to=${today}&batch=${b.id}` : null);
  const todays = [...v.upcoming, ...v.recent].find((x) => x.date === today && runs(x)) ?? null;
  const next = v.upcoming.find((x) => runs(x) && (x.date > today || classState(x, now) !== "done")) ?? null;
  const front = v.students.some((s) => s.phone !== undefined);
  const medical = v.students.filter((s) => s.medical).length;

  return (
    <>
      <PageHead
        back={{ to: "/timetable", label: "Timetable" }}
        title={b.name}
        sub={
          <span className="dn-headsub">
            {b.status !== "open" && <Status options={BATCH_STATUSES} value={b.status} />}
            <span>{[b.style_label, b.level_label, b.ages_label, b.when_label, b.room_name, b.instructor].filter(Boolean).join(" · ")}</span>
          </span>
        }
        actions={
          <>
            {todays && can("attendance", "edit") && teaches(todays) && (
              <ButtonLink to={rollTo(b.id, today)} variant="primary" icon="checklist">
                {classState(todays, now) === "done" ? "Open today's roll call" : "Take today's roll call"}
              </ButtonLink>
            )}
            {can("timetable", "edit") && (
              <Button icon="edit" onClick={() => setEditing(true)}>
                Change the batch
              </Button>
            )}
          </>
        }
      />
      <StatGrid count={4}>
        <Stat label="Students" value={`${num(b.students)} of ${num(b.capacity)}`} detail={placesWords(b.free)} />
        <Stat label="Attendance, last four weeks" value={v.attendance.rate === null ? "Not yet" : pct(v.attendance.rate)} detail={v.attendance.marked ? `${num(v.attendance.present)} present of ${num(v.attendance.marked)} marked` : "Shows once roll calls are taken"} />
        <Stat label="Next class" value={next ? (next.date === today ? formatTime(next.start) : dayWord(next.date, today)) : "None"} detail={next ? `${next.date === today ? "Today" : formatTime(next.start)}, ${next.room_name}${next.instructor_id !== next.batch_instructor_id ? `, ${next.instructor} covering` : ""}` : "No classes in the next three weeks"} />
        <Stat label="Free trials booked" value={num(v.trials.filter((t) => t.status === "booked").length)} detail={v.trials.length ? `Next: ${v.trials[0]!.learner}, ${lower1(dayWord(v.trials[0]!.date, today))}` : "None coming up"} to={can("trials") ? "/trials" : undefined} />
      </StatGrid>
      <div className="dn-daygrid">
        <div className="dn-col">
          <Card title="Next classes" sub={ownBatch ? `The next three weeks. Choose one to see who's coming${orWords([can("attendance", "edit") ? "take its roll call" : can("attendance") ? "open its roll call" : "", can("timetable", "edit") ? "change it" : ""])}.` : "The next three weeks, with the places left."} pad={false} className="dn-tlcard">
            {v.upcoming.length ? (
              <ul className="dn-lines">
                {v.upcoming.map((x) => {
                  const st = classState(x, now);
                  return (
                    <li key={`${x.date}-${x.start}`}>
                      <button type="button" className="dn-line" onClick={() => setOpen({ ...x, mine: teaches(x) })} data-state={st}>
                        <span className="dn-line__when">
                          <span className="dn-line__day">{dayWord(x.date, today)}</span>
                          <span className="muted small">{timeRange(x.start, x.end)}</span>
                        </span>
                        <span className="dn-line__main">
                          <span className="dn-line__line">{[x.room_name, x.instructor_id !== x.batch_instructor_id ? `${x.instructor} covering` : "", plural(x.enrolled, "student")].filter(Boolean).join(" · ")}</span>
                          {x.note && <span className="muted small">{x.note}</span>}
                        </span>
                        <span className="dn-line__end">
                          {runs(x) ? (
                            <>
                              {x.trials > 0 && <span className="dn-chip dn-chip--info">{plural(x.trials, "trial")}</span>}
                              {x.makeups > 0 && <span className="dn-chip">{plural(x.makeups, "make-up")}</span>}
                              <span className="dn-places" data-full={x.free <= 0 || undefined}>
                                {placesWords(x.free)}
                              </span>
                            </>
                          ) : (
                            <StateBadge state={st} />
                          )}
                          <Icon name="chevronRight" />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <Empty icon="calendar" title="No classes in the next three weeks">
                <p>{b.status === "open" ? "Add days and times to the batch and its classes appear here." : "The batch is paused or closed, so it has no classes."}</p>
              </Empty>
            )}
          </Card>
          {can("attendance") && ownBatch && (
            <Card title="Recent roll calls" sub="The last four weeks, newest first." pad={false} className="dn-tlcard">
              {rolls.isLoading ? (
                <Loading />
              ) : rolls.data?.sessions.length ? (
                <ul className="dn-lines">
                  {rolls.data.sessions.map((x) => (
                    <li key={`${x.date}-${x.start}`}>
                      <Link to={rollTo(x.batch_id, x.date)} className="dn-line">
                        <span className="dn-line__when">
                          <span className="dn-line__day">{dayWord(x.date, today)}</span>
                          <span className="muted small">{formatTime(x.start)}</span>
                        </span>
                        <span className="dn-line__main">
                          <span className="dn-line__line">{x.marked ? `${num(x.present)} present, ${num(x.absent)} absent${x.excused ? `, ${num(x.excused)} excused` : ""}${x.makeups ? `, ${plural(x.makeups, "make-up")}` : ""}` : "Not marked yet"}</span>
                        </span>
                        <span className="dn-line__end">
                          <RollBadge marked={x.marked} expected={x.enrolled} state={x.done ? "done" : "now"} />
                          <Icon name="chevronRight" />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted dn-padline">No classes in the last four weeks.</p>
              )}
            </Card>
          )}
        </div>
        <div className="dn-col">
          {ownBatch && (
          <Card title="Students" sub={v.students.length ? `${plural(v.students.length, "student")}${medical ? `, ${plural(medical, "medical note")} to know` : ""}.` : undefined}>
            {v.students.length ? (
              <ul className="list">
                {v.students.map((s) => (
                  <li key={s.id} className="dn-wrapli">
                    <div className="list__main">
                      <Link to={`/students/${s.id}`} className="list__title">
                        {s.name}
                      </Link>
                      <span className="list__sub">{[ageLabel(s.age), front && s.contact && s.contact !== s.name ? `contact ${s.contact}` : "", front && s.phone ? phone(s.phone) : ""].filter(Boolean).join(" · ")}</span>
                      {s.medical && (
                        <span className="dn-medical dn-medical--small">
                          <Icon name="alert" />
                          <span>{s.medical}</span>
                        </span>
                      )}
                    </div>
                    {s.status !== "active" && (
                      <span className="list__end">
                        <Badge tone={s.status === "trial" ? "info" : "warn"}>{labelOf("student", "status", s.status)}</Badge>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <Empty icon="users" title="No students yet">
                <p>Students join the batch when they're enrolled from their page, or after a free trial.</p>
              </Empty>
            )}
          </Card>
          )}
          <Card title="Free trials" sub="Booked into this batch's next classes.">
            {v.trials.length ? (
              <ul className="list">
                {v.trials.map((t) => (
                  <li key={t.id}>
                    <div className="list__main">
                      <span className="list__title">{t.learner}</span>
                      <span className="list__sub">{[ageLabel(t.age), dayWord(t.date, today)].filter(Boolean).join(" · ")}</span>
                    </div>
                    <span className="list__end">
                      <Badge tone={t.status === "booked" ? "info" : t.status === "no_show" ? "bad" : "brand"}>{labelOf("trial", "status", t.status)}</Badge>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted dn-emptyline">No free trials booked into this batch.</p>
            )}
          </Card>
          <Card title="About the batch">
            <KeyValues
              items={[
                ["Meets", b.when_label],
                ["Room", b.room_name],
                ["Instructor", b.instructor],
                ["Ages", b.ages_label],
                ["Places", num(b.capacity)],
                ["Fee plan", can("fees") && v.plan ? `${v.plan.name}: ${v.plan.label}` : ""],
                ["Free trials online", v.batch.data.online_trials ? "Yes, on the website and WhatsApp" : "No, only at the desk"],
              ]}
            />
            {v.batch.data.about && <p className="dn-pre dn-notesline">{v.batch.data.about}</p>}
          </Card>
        </div>
      </div>
      <ClassDialog x={open} onClose={() => setOpen(null)} />
      <BatchDialog id={b.id} open={editing} onClose={() => setEditing(false)} />
    </>
  );
}
