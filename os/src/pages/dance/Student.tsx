// One student: the main actions at the top (enrol, record an absence,
// book a make-up, send the fees), then their next classes, attendance this
// month, make-up credits, practice notes, fees (enrolments and invoices),
// shows and exams, and on the side who to contact, their batches and
// family. An instructor sees everything here but money.

import { useState } from "react";
import { Link, useParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { ENROLMENT_STATUSES, EXAM_RESULTS, STUDENT_STATUSES } from "../../../shared/products/dance/entities.ts";
import { formatDate, formatMonth, formatTime } from "../../../shared/dates.ts";
import { money, num, phone, plural, waLink } from "../../../shared/format.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { del, post } from "../../lib/api.ts";
import { useAction, useApi, useUserName } from "../../lib/data.ts";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { Icon } from "../../components/Icons.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, ButtonLink, Card, CopyButton, Empty, ErrorNote, KeyValues, Loading, Note, PageHead, Status, Table, type Column } from "../../components/ui.tsx";
import { ageLabel, Confirm, dayWord, labelOf, lower1, pct, placesWords, shortDate, statusesOf, timeRange, useLookups, type BatchLite, type Enrol, type Exam, type InvoiceRow, type Lookups, type Note as PracticeNote, type Session, type Student, type Trial } from "./common.tsx";
import { AbsenceDialog, EnrolDialog, MakeupDialog, NoteDialog } from "./StudentDialogs.tsx";

interface StudentView {
  student: Rec<Student>;
  age: number | null;
  minor: boolean;
  contact: { name: string; phone: string; relation: string };
  batches: BatchLite[];
  upcoming: (Session & { mark: string | null })[];
  attendance: { month: string; present: number; absent: number; excused: number; makeups: number; rate: number | null; recent: { id: string; date: string; batch: string; status: string; status_label: string; note: string }[] };
  credits: { id: string; missed: string; batch: string; until: string; options: Session[] }[];
  makeups: { id: string; date: string; batch: string; status: string }[];
  enrolments: Rec<Enrol>[];
  invoices: InvoiceRow[];
  balance: number | null;
  shows: { id: string; show_id: string; show: string; date: string; item: string; status: string; costume_fee?: number | null; billed?: boolean }[];
  exams: Rec<Exam>[];
  notes: Rec<PracticeNote>[];
  trials: Rec<Trial>[];
  family: { id: string; name: string; status: string }[];
}

type Dialogs = "enrol" | "absence" | "makeup" | "note" | "edit" | "remind" | null;

const MARK_TONE: Record<string, "good" | "bad" | "warn" | "info" | "brand"> = { present: "good", absent: "bad", excused: "warn", makeup: "info", booked: "brand" };

export function StudentPage() {
  const { id = "" } = useParams();
  const can = useCan();
  const q = useApi<StudentView>(`/dance/students/${id}`);
  const back = can("students") ? { to: "/students", label: "Students" } : { to: "/attendance?tab=students", label: "Your students" };
  if (q.isLoading)
    return (
      <>
        <PageHead title="Student" back={back} />
        <Loading />
      </>
    );
  if (q.error || !q.data)
    return (
      <>
        <PageHead title="Student" back={back} />
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );
  return <StudentBody key={id} v={q.data} back={back} />;
}

function StudentBody({ v, back }: { v: StudentView; back: { to: string; label: string } }) {
  const { today } = useBoot();
  const can = useCan();
  const toast = useToast();
  const [dialog, setDialog] = useState<Dialogs>(null);
  const st = v.student;
  const d = st.data;
  const money_ = v.balance !== null;
  const open = v.invoices.filter((i) => i.due > 0 && ["issued", "part_paid"].includes(i.status));
  const remind = useAction((ids: string[]) => post<{ sent: number }>("/dance/fees/remind", { invoice_ids: ids }));
  const first = d.name.split(/\s+/)[0] ?? d.name;
  const usable = v.credits.length;

  return (
    <>
      <PageHead
        back={back}
        title={d.name}
        sub={
          <span className="dn-headsub">
            <Status options={STUDENT_STATUSES} value={d.status} />
            <span>{[ageLabel(v.age), v.batches.map((b) => b.name).join(", ") || "Not in a batch yet", d.start_date ? `with the studio since ${formatDate(d.start_date, { noYear: false }).split(" ").slice(1).join(" ")}` : ""].filter(Boolean).join(" · ")}</span>
          </span>
        }
        actions={
          <>
            {can("fees", "edit") && d.status !== "left" && (
              <Button variant="primary" icon="plus" onClick={() => setDialog("enrol")}>
                Enrol
              </Button>
            )}
            {can("attendance", "edit") && v.batches.length > 0 && (
              <Button icon="clock" onClick={() => setDialog("absence")}>
                Record an absence
              </Button>
            )}
            {can("attendance", "edit") && usable > 0 && (
              <Button icon="calendar" onClick={() => setDialog("makeup")}>
                Book a make-up
              </Button>
            )}
            {can("fees", "edit") && open.length > 0 && (
              <Button icon="send" onClick={() => setDialog("remind")}>
                Send the fees
              </Button>
            )}
            {can("students", "edit") && (
              <Button variant="quiet" icon="edit" onClick={() => setDialog("edit")}>
                Edit details
              </Button>
            )}
          </>
        }
      >
        {v.contact.phone && (
          <p className="dn-contactline">
            <Icon name="phone" />
            <span>
              {v.minor ? (
                <>
                  <strong>{v.contact.name}</strong>
                  {v.contact.relation ? `, ${labelOf("student", "guardian_relation", v.contact.relation).toLowerCase()}` : ""}
                </>
              ) : (
                "Their own mobile"
              )}
            </span>
            <a href={`tel:${v.contact.phone}`} className="dn-tel">
              {phone(v.contact.phone)}
            </a>
            <CopyButton value={v.contact.phone} label="Copy the mobile number" />
          </p>
        )}
      </PageHead>
      {d.medical && (
        <Note tone="warn" icon="alert">
          <strong>Medical:</strong> {d.medical}
        </Note>
      )}
      <div className="dn-daygrid dn-daygrid--student">
        <div className="dn-col">
          <NextClasses v={v} today={today} />
          <AttendanceCard v={v} today={today} />
          <MakeupsCard v={v} today={today} />
          <NotesCard v={v} today={today} onAdd={can("attendance", "edit") ? () => setDialog("note") : undefined} />
          {money_ && <FeesCard v={v} today={today} />}
          <ShowsExams v={v} today={today} />
        </div>
        <div className="dn-col">
          <ContactCard v={v} />
          <Card title="Batches" sub={v.batches.length ? undefined : "Not in a batch yet."}>
            {v.batches.length ? (
              <ul className="list">
                {v.batches.map((b) => (
                  <li key={b.id}>
                    <div className="list__main">
                      <Link to={`/timetable/${b.id}`} className="list__title">
                        {b.name}
                      </Link>
                      <span className="list__sub">{[b.when_label, b.room_name, b.instructor].filter(Boolean).join(" · ")}</span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted dn-emptyline">{can("fees", "edit") ? "Enrol them on a fee plan to put them in a batch." : "The front desk puts them in a batch when they enrol."}</p>
            )}
          </Card>
          {v.family.length > 0 && (
            <Card title="Family" sub="Brothers and sisters on the same mobile number.">
              <ul className="list">
                {v.family.map((f) => (
                  <li key={f.id}>
                    <div className="list__main">
                      <Link to={`/students/${f.id}`} className="list__title">
                        {f.name}
                      </Link>
                    </div>
                    <span className="list__end">
                      <Status options={STUDENT_STATUSES} value={f.status} />
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <AboutCard v={v} />
          {v.trials.length > 0 && (
            <Card title="Free trials" sub="Trials booked on this mobile number.">
              <ul className="list">
                {v.trials.map((t) => (
                  <li key={t.id}>
                    <div className="list__main">
                      <span className="list__title">{t.data.child_name || t.data.name}</span>
                      <span className="list__sub">{[t.data.batch_name, shortDate(t.data.date, today, true)].join(" · ")}</span>
                    </div>
                    <span className="list__end">
                      <Badge tone={t.data.status === "joined" ? "good" : t.data.status === "no_show" ? "bad" : "info"}>{labelOf("trial", "status", t.data.status)}</Badge>
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>

      <EnrolDialog open={dialog === "enrol"} onClose={() => setDialog(null)} student={{ id: st.id, name: d.name, age: v.age, batches: v.batches.map((b) => b.id).filter((b) => !v.enrolments.some((e) => e.data.status === "active" && (e.data.batches ?? []).includes(b))), registration_billed: d.registration_billed }} />
      <AbsenceDialog open={dialog === "absence"} onClose={() => setDialog(null)} student={{ id: st.id, name: d.name, batches: v.batches }} />
      <MakeupDialog open={dialog === "makeup"} onClose={() => setDialog(null)} student={{ id: st.id, name: d.name }} />
      <NoteDialog open={dialog === "note"} onClose={() => setDialog(null)} student={{ id: st.id, name: d.name, batches: v.batches }} />
      <RecordDialog entity="student" id={st.id} open={dialog === "edit"} onClose={() => setDialog(null)} exclude={["styles", "level"]} title={`Edit ${d.name}'s details`} canDelete={false} />
      <Confirm
        open={dialog === "remind"}
        onClose={() => setDialog(null)}
        title="Send the fees on WhatsApp?"
        confirmLabel={`Send to ${v.contact.name.split(/\s+/)[0] ?? "them"}`}
        busy={remind.isPending}
        onConfirm={async () => {
          try {
            const r = await remind.mutateAsync(open.map((i) => i.id));
            toast(r.sent ? `Fee reminder sent to ${v.contact.name}` : "Already reminded today, so nothing was sent");
            setDialog(null);
          } catch (err) {
            toast(err instanceof Error ? err.message : "Couldn't send the reminder.", "error");
          }
        }}
      >
        <p>
          {v.contact.name} gets one WhatsApp message for {v.minor ? `${first}'s` : "their"} {plural(open.length, "open invoice")}, {money(open.reduce((t, i) => t + i.due, 0))} in all, each with its UPI link. Nobody gets the same reminder twice in a day.
        </p>
      </Confirm>
    </>
  );
}

function NextClasses({ v, today }: { v: StudentView; today: string }) {
  return (
    <Card title="Next classes" sub="The next two weeks, with any absence or make-up already marked." pad={false} className="dn-tlcard">
      {v.upcoming.length ? (
        <ul className="dn-lines">
          {v.upcoming.map((x) => (
            <li key={`${x.batch_id}-${x.date}`}>
              <div className="dn-line" data-static>
                <span className="dn-line__when">
                  <span className="dn-line__day">{dayWord(x.date, today)}</span>
                  <span className="muted small">{timeRange(x.start, x.end)}</span>
                </span>
                <span className="dn-line__main">
                  <span className="dn-line__line">{x.batch}</span>
                  <span className="muted small">{[x.room_name, x.instructor, x.note].filter(Boolean).join(" · ")}</span>
                </span>
                <span className="dn-line__end">
                  {x.status === "cancelled" || x.status === "holiday" ? <Badge tone="neutral">{x.status === "holiday" ? "Studio closed" : "Cancelled"}</Badge> : x.mark ? <Badge tone={MARK_TONE[x.mark] ?? "neutral"}>{x.mark === "excused" ? "Away, with notice" : labelOf("attendance", "status", x.mark)}</Badge> : null}
                </span>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted dn-padline">No classes in the next two weeks.</p>
      )}
    </Card>
  );
}

function AttendanceCard({ v, today }: { v: StudentView; today: string }) {
  const a = v.attendance;
  const monthName = formatMonth(a.month).split(" ")[0];
  return (
    <Card
      title={`Attendance in ${monthName}`}
      sub={a.rate === null ? "Nothing marked this month yet." : `${pct(a.rate)} of classes this month, make-ups included.`}
    >
      <dl className="dn-tally dn-tally--small">
        <div data-tone="good">
          <dt>Present</dt>
          <dd className="num">{num(a.present)}</dd>
        </div>
        <div data-tone="bad">
          <dt>Absent</dt>
          <dd className="num">{num(a.absent)}</dd>
        </div>
        <div data-tone="warn">
          <dt>Excused</dt>
          <dd className="num">{num(a.excused)}</dd>
        </div>
        <div data-tone="info">
          <dt>Make-ups</dt>
          <dd className="num">{num(a.makeups)}</dd>
        </div>
      </dl>
      {a.recent.length ? (
        <ul className="list dn-recent">
          {a.recent.slice(0, 10).map((r) => (
            <li key={r.id}>
              <span className="dn-at">{shortDate(r.date, today)}</span>
              <div className="list__main">
                <span className="list__title">{r.batch}</span>
                {r.note && <span className="list__sub">{r.note}</span>}
              </div>
              <span className="list__end">
                <Badge tone={MARK_TONE[r.status] ?? "neutral"}>{r.status_label}</Badge>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted dn-emptyline">Roll calls from the last three months show here.</p>
      )}
    </Card>
  );
}

function MakeupsCard({ v, today }: { v: StudentView; today: string }) {
  const can = useCan();
  const toast = useToast();
  const lookups = useLookups();
  const cancel = useAction((id: string) => del(`/dance/makeups/${id}`));
  const [busy, setBusy] = useState<string | null>(null);
  return (
    <Card
      title="Make-ups"
      sub={`Missed classes that can still be made up, and make-ups booked.${v.credits.length && can("attendance", "edit") ? " Book one with Book a make-up at the top." : ""}`}
    >
      {v.credits.length || v.makeups.length ? (
        <ul className="list">
          {v.credits.map((c) => (
            <li key={c.id}>
              <div className="list__main">
                <span className="list__title">Missed {c.batch}, {shortDate(c.missed, today, true)}</span>
                <span className="list__sub">{c.options.length ? `Make it up by ${shortDate(c.until, today, true)}. First fit: ${c.options[0]!.batch}, ${lower1(dayWord(c.options[0]!.date, today))} at ${formatTime(c.options[0]!.start)} (${placesWords(c.options[0]!.free).toLowerCase()})` : `Make it up by ${shortDate(c.until, today, true)}. No class with a free place fits yet.`}</span>
              </div>
              <span className="list__end">
                <Badge tone="info">To use</Badge>
              </span>
            </li>
          ))}
          {v.makeups.map((m) => (
            <li key={m.id}>
              <div className="list__main">
                <span className="list__title">Make-up in {m.batch}</span>
                <span className="list__sub">{dayWord(m.date, today)}</span>
              </div>
              <span className="list__end">
                <Badge tone={m.status === "makeup" ? "good" : "brand"}>{m.status === "makeup" ? "Came" : "Booked"}</Badge>
                {m.status === "booked" && can("attendance", "edit") && (
                  <Button
                    size="small"
                    variant="quiet"
                    busy={busy === m.id}
                    onClick={async () => {
                      setBusy(m.id);
                      try {
                        await cancel.mutateAsync(m.id);
                        toast("Make-up cancelled. The missed class can be made up again.");
                      } catch (err) {
                        toast(err instanceof Error ? err.message : "Couldn't cancel it.", "error");
                      } finally {
                        setBusy(null);
                      }
                    }}
                  >
                    Cancel the make-up
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted dn-emptyline">No missed classes to make up. {makeupRule(lookups.data?.makeup)}</p>
      )}
    </Card>
  );
}

/** The studio's make-up rule in a sentence, from Settings. */
function makeupRule(m: Lookups["makeup"] | undefined): string {
  if (!m) return "";
  if (!m.enabled) return "Make-up classes are switched off in Settings.";
  return `${m.absent_earns ? "A missed class" : "A class missed with notice"} can be made up in another batch of the same style and level ${m.window === "30_days" ? "within 30 days" : "in the same month"}, if there's one they can join.`;
}

function NotesCard({ v, today, onAdd }: { v: StudentView; today: string; onAdd?: () => void }) {
  const userName = useUserName();
  return (
    <Card
      title="Practice notes"
      sub="What to practise between classes. Shared notes show on the family's page."
      actions={
        onAdd && (
          <Button size="small" icon="plus" onClick={onAdd}>
            Add a practice note
          </Button>
        )
      }
    >
      {v.notes.length ? (
        <ul className="dn-pnotes">
          {v.notes.map((n) => (
            <li key={n.id} className="dn-pnote">
              <p className="dn-pnote__text">{n.data.text}</p>
              <p className="muted small">
                {[shortDate(n.data.date, today, true), n.data.batch_name, userName(n.data.author)].filter(Boolean).join(" · ")}
                {!n.data.shared && <Badge tone="neutral">Only the team sees it</Badge>}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted dn-emptyline">No practice notes yet. Instructors write them after class: what went well and what to practise.</p>
      )}
    </Card>
  );
}

function FeesCard({ v, today }: { v: StudentView; today: string }) {
  const can = useCan();
  const toast = useToast();
  const [ending, setEnding] = useState<{ e: Rec<Enrol>; status: "ended" | "paused" } | null>(null);
  const end = useAction((x: { id: string; status: string }) => post(`/dance/enrolments/${x.id}/end`, { status: x.status }));
  const batchName = (id: string) => v.batches.find((b) => b.id === id)?.name ?? "";
  const cols: Column<InvoiceRow>[] = [
    {
      key: "number",
      label: "Invoice",
      render: (i) => (
        <span className="dn-numcode">
          <Link to={`/billing/${i.id}`} className="dn-numcode__link">
            {i.number || "Draft"}
          </Link>
          {i.number && <CopyButton value={i.number} label={`Copy ${i.number}`} />}
        </span>
      ),
    },
    { key: "label", label: "For", render: (i) => i.label, wide: true },
    { key: "date", label: "Date", render: (i) => <span className="dn-nowrap">{shortDate(i.date, today)}</span> },
    { key: "total", label: "Amount", align: "end", render: (i) => <span className="num">{money(i.total)}</span> },
    { key: "due", label: "Still to pay", align: "end", render: (i) => (i.due ? <span className="num dn-due-amt">{money(i.due)}</span> : <span className="muted">Nothing</span>) },
    { key: "status", label: "Status", render: (i) => <Status options={statusesOf("invoice")} value={i.status} /> },
  ];
  return (
    <Card title="Fees" sub={v.balance ? `${money(v.balance)} to pay on open invoices.` : "Nothing to pay right now."}>
      <h3 className="dn-label">Enrolments</h3>
      {v.enrolments.length ? (
        <ul className="list">
          {v.enrolments.map((e) => (
            <li key={e.id} className="dn-wrapli">
              <div className="list__main">
                <span className="list__title">{e.data.plan_name}</span>
                <span className="list__sub">
                  {[
                    (e.data.batches ?? []).map(batchName).filter(Boolean).join(", "),
                    e.data.price !== null ? money(e.data.price) : "",
                    e.data.discount_pct ? `${e.data.discount_pct}% off${e.data.sibling ? " for a brother or sister" : ""}` : "",
                    e.data.classes_left !== null ? `${plural(e.data.classes_left, "class", "classes")} left${e.data.valid_until ? ` until ${shortDate(e.data.valid_until, today)}` : ""}` : "",
                    e.data.status === "active" && e.data.renews_on ? `next bill ${shortDate(e.data.renews_on, today)}` : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </div>
              <span className="list__end">
                <Status options={ENROLMENT_STATUSES} value={e.data.status} />
                {can("fees", "edit") && e.data.status === "active" && (
                  <>
                    <Button size="small" variant="quiet" onClick={() => setEnding({ e, status: "paused" })}>
                      Pause
                    </Button>
                    <Button size="small" variant="quiet" onClick={() => setEnding({ e, status: "ended" })}>
                      End
                    </Button>
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted dn-emptyline">Not enrolled on a fee plan yet.</p>
      )}
      <h3 className="dn-label dn-label--gap">Invoices</h3>
      <Table rows={v.invoices} columns={cols} caption="Invoices" empty={<p className="muted dn-emptyline">No invoices yet. Enrolling makes the first one.</p>} />
      <Confirm
        open={!!ending}
        onClose={() => setEnding(null)}
        title={ending?.status === "ended" ? "End this enrolment?" : "Pause this enrolment?"}
        confirmLabel={ending?.status === "ended" ? "End the enrolment" : "Pause the enrolment"}
        danger={ending?.status === "ended"}
        busy={end.isPending}
        onConfirm={async () => {
          if (!ending) return;
          try {
            await end.mutateAsync({ id: ending.e.id, status: ending.status });
            toast(ending.status === "ended" ? "Enrolment ended" : "Enrolment paused");
            setEnding(null);
          } catch (err) {
            toast(err instanceof Error ? err.message : "Couldn't change it.", "error");
          }
        }}
      >
        <p>{ending?.status === "ended" ? `No more fees on ${ending.e.data.plan_name}. They leave its batches unless another enrolment covers them. Invoices already made stay as they are.` : `The fee run skips ${ending?.e.data.plan_name ?? "it"} while it's paused. They stay in their batches.`}</p>
      </Confirm>
    </Card>
  );
}

function ShowsExams({ v, today }: { v: StudentView; today: string }) {
  const can = useCan();
  const fees = v.balance !== null;
  if (!v.shows.length && !v.exams.length)
    return (
      <Card title="Shows and exams">
        <p className="muted dn-emptyline">Not in a show or entered for an exam yet. Dancers are added on each show's page, and exam entries in Exams.</p>
      </Card>
    );
  return (
    <Card title="Shows and exams">
      {v.shows.length > 0 && (
        <>
          <h3 className="dn-label">Shows</h3>
          <ul className="list">
            {v.shows.map((s) => (
              <li key={s.id}>
                <div className="list__main">
                  {can("shows") ? (
                    <Link to={`/shows/${s.show_id}`} className="list__title">
                      {s.show}: {s.item}
                    </Link>
                  ) : (
                    <span className="list__title">
                      {s.show}: {s.item}
                    </span>
                  )}
                  <span className="list__sub">{[s.date ? shortDate(s.date, today, true) : "", fees && s.costume_fee ? `costume ${money(s.costume_fee)}` : ""].filter(Boolean).join(" · ")}</span>
                </div>
                <span className="list__end">
                  {fees && s.costume_fee ? <Badge tone={s.billed ? "good" : "neutral"}>{s.billed ? "Costume billed" : "Costume not billed"}</Badge> : null}
                  {s.status !== "in" && <Badge tone="neutral">Withdrawn</Badge>}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {v.exams.length > 0 && (
        <>
          <h3 className={`dn-label${v.shows.length ? " dn-label--gap" : ""}`}>Exams</h3>
          <ul className="list">
            {v.exams.map((e) => (
              <li key={e.id}>
                <div className="list__main">
                  <span className="list__title">
                    {e.data.style} {e.data.grade}
                  </span>
                  <span className="list__sub">{[e.data.board, e.data.exam_date ? shortDate(e.data.exam_date, today, true) : "", e.data.marks].filter(Boolean).join(" · ")}</span>
                </div>
                <span className="list__end">
                  <Status options={EXAM_RESULTS} value={e.data.status} />
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

function ContactCard({ v }: { v: StudentView }) {
  const d = v.student.data;
  const c = v.contact;
  const isSelf = !v.minor && c.name === d.name;
  return (
    <Card title={v.minor ? "Parent or guardian" : "Contact"} sub={v.minor ? "Every message about classes and fees goes to them." : undefined}>
      <p className="dn-contact__name">
        {c.name}
        {v.minor && c.relation ? <span className="muted"> ({labelOf("student", "guardian_relation", c.relation).toLowerCase()})</span> : isSelf ? <span className="muted"> (the dancer)</span> : null}
      </p>
      {c.phone && (
        <div className="dn-contact__phone">
          <a href={`tel:${c.phone}`} className="dn-tel">
            <Icon name="phone" />
            {phone(c.phone)}
          </a>
          <CopyButton value={c.phone} label="Copy the mobile number" />
          <a href={waLink(c.phone)} target="_blank" rel="noreferrer" className="dn-walink">
            WhatsApp
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </div>
      )}
      <KeyValues
        items={[
          ["Email", d.email],
          ["Messages in", d.language ? labelOf("student", "language", d.language) : ""],
          ["Emergency contact", d.emergency_name ? `${d.emergency_name}${d.emergency_phone ? `, ${phone(d.emergency_phone)}` : ""}` : d.emergency_phone ? phone(d.emergency_phone) : ""],
        ]}
      />
    </Card>
  );
}

function AboutCard({ v }: { v: StudentView }) {
  const d = v.student.data;
  const { today } = useBoot();
  return (
    <Card title="About">
      <KeyValues
        items={[
          ["Date of birth", d.dob ? formatDate(d.dob) : ""],
          ["Age", v.age !== null ? `${v.age}` : ""],
          ["Joined", d.start_date ? shortDate(d.start_date, today) : ""],
          ["Came from", d.source ? labelOf("student", "source", d.source) : ""],
          ["Costume size", d.costume_size ? labelOf("student", "costume_size", d.costume_size) : ""],
          ["Birthday wishes", d.birthday_wishes ? "Yes, on WhatsApp" : "No"],
          ["Left on", d.left_on ? shortDate(d.left_on, today) : ""],
        ]}
      />
      {d.notes && <p className="dn-pre dn-notesline">{d.notes}</p>}
    </Card>
  );
}
