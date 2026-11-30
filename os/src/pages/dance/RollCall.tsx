// The roll call for one class, made for a phone at the studio door: tap
// present, absent or excused for each student (medical notes beside their
// name), mark the make-up and trial visitors, then save. Missed classes
// earn make-up credits where another batch can take them, and class packs
// count down as it's saved.

import { useEffect, useId, useMemo, useState } from "react";
import { Link, useBlocker, useParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { formatDate, formatTime } from "../../../shared/dates.ts";
import { num, plural } from "../../../shared/format.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { put } from "../../lib/api.ts";
import { useAction, useApi } from "../../lib/data.ts";
import { Icon } from "../../components/Icons.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, ButtonLink, Empty, ErrorNote, Loading, Note, PageHead, Segmented } from "../../components/ui.tsx";
import { ageLabel, classState, Confirm, dayWord, labelOf, lower1, StateBadge, timeRange, useLocalNow, type Session } from "./common.tsx";

type Mark = "present" | "absent" | "excused";
type Visit = "present" | "absent";
type TrialMark = "attended" | "no_show";

interface RollStudent {
  id: string;
  name: string;
  age: number | null;
  minor: boolean;
  medical: string;
  status: string;
  pack_left: number | null;
  credits: number;
  attendance: { id: string; status: string; note: string } | null;
}

interface RollData {
  session: Session;
  can_mark: boolean;
  /** What missing this class earns: the batches it can be made up in, or that it can't be. */
  makeup_rule: string;
  students: RollStudent[];
  makeups: { id: string; student_id: string; name: string; age: number | null; from_batch: string; missed_date: string; status: string }[];
  trials: { id: string; name: string; age: number | null; booked_by: string; status: string; source: string }[];
  summary: { expected: number; marked: number; present: number; absent: number; excused: number; makeups: number; trials: number };
  mine: boolean;
}

const MARKS: [Mark, string][] = [
  ["present", "Present"],
  ["absent", "Absent"],
  ["excused", "Excused"],
];

const asMark = (s: string | undefined): Mark | null => (s === "present" || s === "absent" || s === "excused" ? s : null);
const asVisit = (s: string): Visit | null => (s === "makeup" ? "present" : s === "absent" ? "absent" : null);
const asTrial = (s: string): TrialMark | null => (s === "attended" || s === "joined" || s === "not_joined" ? "attended" : s === "no_show" ? "no_show" : null);

export function RollCall() {
  const { batch = "", date = "" } = useParams();
  const q = useApi<RollData>(`/dance/sessions/${batch}/${date}`);
  const head = <PageHead title="Roll call" back={{ to: "/", label: "Today" }} />;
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
  return <Roll key={`${batch}/${date}`} data={q.data} />;
}

function Roll({ data }: { data: RollData }) {
  const boot = useBoot();
  const can = useCan();
  const toast = useToast();
  const now = useLocalNow();
  const qc = useQueryClient();
  const base = useId();
  const x = data.session;
  const today = boot.today;
  const edit = can("attendance", "edit") && data.can_mark;
  const state = classState(x, now);

  // What the server has; taps on this screen sit on top until they're saved.
  const server = useMemo(
    () => ({
      marks: Object.fromEntries(data.students.map((s) => [s.id, asMark(s.attendance?.status)])) as Record<string, Mark | null>,
      notes: Object.fromEntries(data.students.map((s) => [s.id, s.attendance?.note ?? ""])) as Record<string, string>,
      visits: Object.fromEntries(data.makeups.map((m) => [m.id, asVisit(m.status)])) as Record<string, Visit | null>,
      trials: Object.fromEntries(data.trials.map((t) => [t.id, asTrial(t.status)])) as Record<string, TrialMark | null>,
    }),
    [data],
  );
  const [tapMarks, setTapMarks] = useState<Record<string, Mark>>({});
  const [tapNotes, setTapNotes] = useState<Record<string, string>>({});
  const [tapVisits, setTapVisits] = useState<Record<string, Visit>>({});
  const [tapTrials, setTapTrials] = useState<Record<string, TrialMark>>({});
  const [show, setShow] = useState<"all" | "left">("all");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const save = useAction((b: Record<string, unknown>) => put<RollData>(`/dance/sessions/${x.batch_id}/${x.date}`, b));

  const markOf = (id: string) => tapMarks[id] ?? server.marks[id] ?? null;
  const noteOf = (id: string) => tapNotes[id] ?? server.notes[id] ?? "";
  const visitOf = (id: string) => tapVisits[id] ?? server.visits[id] ?? null;
  const trialOf = (id: string) => tapTrials[id] ?? server.trials[id] ?? null;

  const changedMarks = data.students.filter((s) => markOf(s.id) && (markOf(s.id) !== server.marks[s.id] || noteOf(s.id) !== (server.notes[s.id] ?? "")));
  const changedVisits = data.makeups.filter((m) => visitOf(m.id) && visitOf(m.id) !== server.visits[m.id]);
  const changedTrials = data.trials.filter((t) => trialOf(t.id) && trialOf(t.id) !== server.trials[t.id] && ["booked", "attended", "no_show"].includes(t.status));
  const changes = changedMarks.length + changedVisits.length + changedTrials.length;
  const dirty = changes > 0;

  const counts = { present: 0, absent: 0, excused: 0, unmarked: 0 };
  for (const s of data.students) {
    const m = markOf(s.id);
    if (m) counts[m]++;
    else counts.unmarked++;
  }
  const visitors = data.makeups.filter((m) => visitOf(m.id) === "present").length + data.trials.filter((t) => trialOf(t.id) === "attended").length;

  // Leaving with taps not saved asks first.
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [dirty]);

  const restPresent = () => setTapMarks((t) => ({ ...t, ...Object.fromEntries(data.students.filter((s) => !markOf(s.id)).map((s) => [s.id, "present" as Mark])) }));

  const submit = async () => {
    try {
      const r = await save.mutateAsync({
        marks: changedMarks.map((s) => ({ student_id: s.id, status: markOf(s.id), ...(markOf(s.id) === "excused" || noteOf(s.id) ? { note: noteOf(s.id) } : {}) })),
        makeups: changedVisits.map((m) => ({ id: m.id, status: visitOf(m.id) })),
        trials: changedTrials.map((t) => ({ id: t.id, status: trialOf(t.id) })),
      });
      qc.setQueryData(["api", `/dance/sessions/${x.batch_id}/${x.date}`], r);
      setTapMarks({});
      setTapNotes({});
      setTapVisits({});
      setTapTrials({});
      setSavedAt(formatTime(now.time));
      toast(`Roll call saved: ${num(r.summary.present)} present, ${num(r.summary.absent)} absent${r.summary.excused ? `, ${num(r.summary.excused)} excused` : ""}.`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't save the roll call. Try again.", "error");
    }
  };

  const list = show === "left" ? data.students.filter((s) => !markOf(s.id)) : data.students;
  const dw = dayWord(x.date, today);
  const dateWords = ["Today", "Tomorrow", "Yesterday"].includes(dw) ? `${dw}, ${formatDate(x.date, { weekday: true, noYear: true })}` : formatDate(x.date, { weekday: true, noYear: x.date.slice(0, 4) === today.slice(0, 4) });

  return (
    <div className="dn-roll">
      <PageHead
        back={{ to: "/", label: "Today" }}
        title={`Roll call: ${x.batch}`}
        sub={
          <span className="dn-headsub">
            <StateBadge state={state} />
            <span>{[`${dateWords}, ${timeRange(x.start, x.end)}`, x.room_name, x.instructor].join(" · ")}</span>
          </span>
        }
        actions={
          <ButtonLink to={`/timetable/${x.batch_id}`} icon="arrowRight" size="small">
            Open the batch
          </ButtonLink>
        }
      />

      {x.note && <Note tone={x.status === "changed" ? "info" : "warn"}>{x.note}</Note>}
      {!data.can_mark && (
        <Note tone="neutral">
          {x.status === "holiday" || x.status === "cancelled" ? `There's no class ${lower1(dw)}${x.note ? ` (${x.note})` : ""}, so there's nothing to mark. Below is who would have come.` : `This class is ${lower1(dw)}. The roll call opens on the day; below is who's expected.`}
        </Note>
      )}

      <section className="card dn-rollhead" data-pad aria-label="Marked so far">
        <dl className="dn-tally">
          <div data-tone="good">
            <dt>Present</dt>
            <dd className="num">{num(counts.present)}</dd>
          </div>
          <div data-tone="bad">
            <dt>Absent</dt>
            <dd className="num">{num(counts.absent)}</dd>
          </div>
          <div data-tone="warn">
            <dt>Excused</dt>
            <dd className="num">{num(counts.excused)}</dd>
          </div>
          <div>
            <dt>Not marked</dt>
            <dd className="num">{num(counts.unmarked)}</dd>
          </div>
        </dl>
        <p className="muted small">
          {plural(data.students.length, "student")} in the batch
          {data.makeups.length ? `, ${plural(data.makeups.length, "make-up")}` : ""}
          {data.trials.length ? `, ${plural(data.trials.length, "free trial")}` : ""}. Excused means they told the studio first. {data.makeup_rule}
        </p>
      </section>

      <section className="card dn-rolllist" aria-labelledby={`${base}-students`}>
        <header className="dn-rolllist__head">
          <h2 id={`${base}-students`} className="card__title">
            Students
          </h2>
          <div className="dn-rolllist__tools">
            <Segmented<"all" | "left">
              label="Show"
              value={show}
              onChange={setShow}
              options={[
                { value: "all", label: "Everyone", count: data.students.length },
                { value: "left", label: "Not marked", count: counts.unmarked },
              ]}
            />
            {edit && counts.unmarked > 0 && (
              <Button size="small" icon="check" onClick={restPresent}>
                Mark the rest present
              </Button>
            )}
          </div>
        </header>
        {!data.students.length ? (
          <Empty icon="users" title="No students in this batch yet">
            <p>Students join a batch when they're enrolled. Make-up and trial visitors are listed below.</p>
          </Empty>
        ) : !list.length ? (
          <p className="muted dn-padline">Everyone is marked. Save the roll call when you're ready.</p>
        ) : (
          <ul className="dn-pupils">
            {list.map((s) => {
              const m = markOf(s.id);
              const medId = `${base}-med-${s.id}`;
              return (
                <li key={s.id} className="dn-pupil" data-mark={m ?? undefined}>
                  <div className="dn-pupil__who">
                    <p className="dn-pupil__name">
                      <Link to={`/students/${s.id}`}>{s.name}</Link>
                    </p>
                    <p className="dn-pupil__meta">
                      {[ageLabel(s.age), s.status === "trial" ? "On trial" : ""].filter(Boolean).join(" · ")}
                      {s.pack_left !== null && <Badge tone={s.pack_left <= 2 ? "warn" : "neutral"}>{s.pack_left <= 0 ? "Pack used up" : `${plural(s.pack_left, "class", "classes")} left in the pack`}</Badge>}
                      {s.credits > 0 && <Badge tone="info">{plural(s.credits, "make-up")} to use</Badge>}
                    </p>
                    {s.medical && (
                      <p className="dn-medical" id={medId}>
                        <Icon name="alert" />
                        <span>
                          <span className="sr-only">Medical note: </span>
                          {s.medical}
                        </span>
                      </p>
                    )}
                  </div>
                  {edit ? (
                    <fieldset className="dn-mark" aria-describedby={s.medical ? medId : undefined}>
                      <legend className="sr-only">{s.name}</legend>
                      {MARKS.map(([k, label]) => (
                        <label key={k} className="dn-mark__opt" data-kind={k}>
                          <input type="radio" name={`${base}-m-${s.id}`} value={k} checked={m === k} onChange={() => setTapMarks((t) => ({ ...t, [s.id]: k }))} />
                          <span>
                            <Icon name={k === "present" ? "check" : k === "absent" ? "close" : "clock"} />
                            {label}
                          </span>
                        </label>
                      ))}
                    </fieldset>
                  ) : (
                    <span className="dn-pupil__read">{m ? <Badge tone={m === "present" ? "good" : m === "absent" ? "bad" : "warn"}>{labelOf("attendance", "status", m)}</Badge> : <span className="muted small">Not marked</span>}</span>
                  )}
                  {edit && m === "excused" && (
                    <input className="dn-pupil__note" aria-label={`Why ${s.name} is away (optional)`} placeholder="Why they're away (optional)" value={noteOf(s.id)} maxLength={200} onChange={(e) => setTapNotes((t) => ({ ...t, [s.id]: e.target.value }))} />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {(data.makeups.length > 0 || data.trials.length > 0) && (
        <section className="card dn-rolllist" aria-labelledby={`${base}-visitors`}>
          <header className="dn-rolllist__head">
            <h2 id={`${base}-visitors`} className="card__title">
              Visitors
            </h2>
            <p className="muted small">{visitors ? `${plural(visitors, "visitor")} came so far.` : "Make-up students from other batches, and free trials."}</p>
          </header>
          <ul className="dn-pupils">
            {data.makeups.map((mk) => {
              const v = visitOf(mk.id);
              return (
                <li key={mk.id} className="dn-pupil" data-mark={v ?? undefined}>
                  <div className="dn-pupil__who">
                    <p className="dn-pupil__name">
                      <Link to={`/students/${mk.student_id}`}>{mk.name}</Link>
                      <Badge tone="brand">Make-up</Badge>
                    </p>
                    <p className="dn-pupil__meta">{[ageLabel(mk.age), mk.from_batch ? `Missed ${mk.from_batch}${mk.missed_date ? ` on ${formatDate(mk.missed_date, { weekday: true, noYear: true })}` : ""}` : ""].filter(Boolean).join(" · ")}</p>
                  </div>
                  {edit ? (
                    <fieldset className="dn-mark dn-mark--two">
                      <legend className="sr-only">{mk.name}, make-up</legend>
                      {(
                        [
                          ["present", "Came"],
                          ["absent", "Didn't come"],
                        ] as [Visit, string][]
                      ).map(([k, label]) => (
                        <label key={k} className="dn-mark__opt" data-kind={k}>
                          <input type="radio" name={`${base}-v-${mk.id}`} value={k} checked={v === k} onChange={() => setTapVisits((t) => ({ ...t, [mk.id]: k }))} />
                          <span>
                            <Icon name={k === "present" ? "check" : "close"} />
                            {label}
                          </span>
                        </label>
                      ))}
                    </fieldset>
                  ) : (
                    <span className="dn-pupil__read">{v ? <Badge tone={v === "present" ? "good" : "bad"}>{v === "present" ? "Came" : "Didn't come"}</Badge> : <span className="muted small">Booked</span>}</span>
                  )}
                </li>
              );
            })}
            {data.trials.map((t) => {
              const v = trialOf(t.id);
              const settled = t.status === "joined" || t.status === "not_joined";
              return (
                <li key={t.id} className="dn-pupil" data-mark={v === "attended" ? "present" : v === "no_show" ? "absent" : undefined}>
                  <div className="dn-pupil__who">
                    <p className="dn-pupil__name">
                      <span>{t.name}</span>
                      <Badge tone="info">Free trial</Badge>
                    </p>
                    <p className="dn-pupil__meta">{[ageLabel(t.age), t.booked_by !== t.name ? `Booked by ${t.booked_by}` : "", labelOf("trial", "source", t.source)].filter(Boolean).join(" · ")}</p>
                  </div>
                  {edit && !settled ? (
                    <fieldset className="dn-mark dn-mark--two">
                      <legend className="sr-only">{t.name}, free trial</legend>
                      {(
                        [
                          ["attended", "Came"],
                          ["no_show", "Didn't come"],
                        ] as [TrialMark, string][]
                      ).map(([k, label]) => (
                        <label key={k} className="dn-mark__opt" data-kind={k === "attended" ? "present" : "absent"}>
                          <input type="radio" name={`${base}-t-${t.id}`} value={k} checked={v === k} onChange={() => setTapTrials((tt) => ({ ...tt, [t.id]: k }))} />
                          <span>
                            <Icon name={k === "attended" ? "check" : "close"} />
                            {label}
                          </span>
                        </label>
                      ))}
                    </fieldset>
                  ) : (
                    <span className="dn-pupil__read">
                      <Badge tone={t.status === "joined" ? "good" : t.status === "no_show" ? "bad" : t.status === "booked" ? "info" : "brand"}>{labelOf("trial", "status", t.status)}</Badge>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {edit && (
        <div className="dn-rollbar" role="region" aria-label="Save the roll call" data-dirty={dirty || undefined}>
          <div className="dn-rollbar__text">
            <p className="dn-rollbar__count" aria-live="polite">
              {num(counts.present)} present · {num(counts.absent)} absent · {num(counts.excused)} excused
              {counts.unmarked ? ` · ${num(counts.unmarked)} not marked` : ""}
            </p>
            <p className="dn-rollbar__state" data-dirty={dirty || undefined}>
              <span className="dn-rollbar__dot" aria-hidden="true" />
              {dirty ? `${plural(changes, "change")} not saved yet` : savedAt ? `Saved at ${savedAt}` : data.summary.marked ? "Saved earlier. Change a mark and save again." : "Tap a mark for each student, then save."}
            </p>
          </div>
          <Button variant="primary" icon="check" busy={save.isPending} disabled={!dirty} onClick={() => void submit()}>
            Save the roll call
          </Button>
        </div>
      )}

      <Confirm open={blocker.state === "blocked"} onClose={() => blocker.reset?.()} title="Leave without saving?" confirmLabel="Leave without saving" danger onConfirm={() => blocker.proceed?.()}>
        <p>{plural(changes, "mark")} on this roll call {changes === 1 ? "isn't" : "aren't"} saved yet. Leave now and {changes === 1 ? "it's" : "they're"} lost.</p>
      </Confirm>
    </div>
  );
}
