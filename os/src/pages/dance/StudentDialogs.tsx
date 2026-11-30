// What the front desk and instructors do for one student: enrol them on a
// fee plan (with the first invoice), record an absence (and book the
// make-up it earns), book a make-up from a missed class, and write a
// practice note for the family.

import { useId, useState } from "react";
import { formatDate, formatTime } from "../../../shared/dates.ts";
import { money, plural } from "../../../shared/format.ts";
import { useBoot } from "../../app/boot.tsx";
import { post } from "../../lib/api.ts";
import { useAction, useApi } from "../../lib/data.ts";
import { Dialog } from "../../components/Dialog.tsx";
import { Field, MoneyInput, Select } from "../../components/fields.tsx";
import { Icon } from "../../components/Icons.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Button, Loading, More, Note } from "../../components/ui.tsx";
import { dayWord, lower1, NumberInput, placesWords, timeRange, useLookups, type BatchLite, type Session } from "./common.tsx";

/** "Wed 2 Dec, 4:30 pm" for a class offered as a make-up. */
const classWords = (s: Session, today: string) => `${dayWord(s.date, today)}, ${formatTime(s.start)}`;

// ---------- Enrol ----------

type EnrolStudent = { id: string; name: string; age?: number | null; batches: string[]; registration_billed: boolean };

export function EnrolDialog({ open, onClose, student }: { open: boolean; onClose: () => void; student: EnrolStudent }) {
  return open ? <EnrolForm onClose={onClose} student={student} /> : null;
}

/** "ages 10 to 14", "adults", "ages 7 and up", for a batch outside the student's age. */
const agesShort = (b: Pick<BatchLite, "age_min" | "age_max">) =>
  b.age_min !== null && b.age_min >= 18 ? "adults" : b.age_min !== null && b.age_max !== null ? `ages ${b.age_min} to ${b.age_max}` : b.age_min !== null ? `ages ${b.age_min} and up` : b.age_max !== null ? `up to age ${b.age_max}` : "all ages";

/** Does a batch suit a student of this age (unknown ages suit every batch)? */
const suits = (b: Pick<BatchLite, "age_min" | "age_max">, age: number | null | undefined) => age === null || age === undefined || ((b.age_min === null || age >= b.age_min) && (b.age_max === null || age <= b.age_max));

function EnrolForm({ onClose, student }: { onClose: () => void; student: EnrolStudent }) {
  const { today } = useBoot();
  const toast = useToast();
  const lookups = useLookups();
  const base = useId();
  const plans = (lookups.data?.plans ?? []).filter((p) => p.status !== "archived" && p.data.kind !== "trial");
  // Batches for the student's age first; the rest show their ages so a mismatch is plain.
  const batches = (lookups.data?.batches ?? []).filter((b) => b.status !== "closed").sort((a, b) => Number(suits(b, student.age)) - Number(suits(a, student.age)));
  const [v, setV] = useState({ plan_id: "", batches: student.batches, start: today, sibling: "auto", discount_pct: null as number | null, price: null as number | null, bill: true, registration: !student.registration_billed, notes: "" });
  const [error, setError] = useState<string | null>(null);
  const enrol = useAction((b: Record<string, unknown>) => post<{ enrolment: { id: string }; invoice: { id: string; amount: number | null; data: { number: string } } | null }>("/dance/enrolments", b));
  const plan = plans.find((p) => p.id === v.plan_id);
  const reg = lookups.data?.fees?.registration ?? 0;
  const f = (k: string) => `${base}-${k}`;
  return (
    <Dialog open onClose={onClose} title={`Enrol ${student.name}`} description="Puts them in their batches on a fee plan. The fee run bills each month from then on." size="medium">
      <form
        className="dialog__body"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          if (!v.plan_id) return setError("Choose the fee plan.");
          try {
            const r = await enrol.mutateAsync({ student_id: student.id, plan_id: v.plan_id, batches: v.batches, start: v.start, sibling: v.sibling === "auto" ? undefined : v.sibling === "yes", discount_pct: v.sibling === "no" && v.discount_pct ? v.discount_pct : undefined, price: v.price ?? undefined, bill: v.bill, registration: v.registration, notes: v.notes });
            toast(r.invoice ? `${student.name} is enrolled. Invoice ${r.invoice.data.number} for ${money(r.invoice.amount)} is ready to send.` : `${student.name} is enrolled.`);
            onClose();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't enrol them.");
          }
        }}
      >
        <div className="form-grid">
          <div className="field" data-wide>
            <label htmlFor={f("plan")} className="field__label">
              Fee plan <span className="field__req">(needed)</span>
            </label>
            <Select id={f("plan")} value={v.plan_id} options={plans.map((p) => ({ value: p.id, label: `${p.data.name}${p.data.price !== undefined ? `, ${money(p.data.price)}` : ""}` }))} onChange={(x) => setV({ ...v, plan_id: x })} />
            {plan?.data.about && <p className="field__hint">{plan.data.about}</p>}
          </div>
          <div className="field" data-wide>
            <span className="field__label" id={f("b-l")}>
              Batches the plan covers
            </span>
            <div className="chips" role="group" aria-labelledby={f("b-l")}>
              {batches.map((b) => {
                const on = v.batches.includes(b.id);
                return (
                  <button key={b.id} type="button" className="chip" aria-pressed={on} onClick={() => setV({ ...v, batches: on ? v.batches.filter((x) => x !== b.id) : [...v.batches, b.id] })}>
                    {on && <Icon name="check" />}
                    {b.name}
                    <span className="muted"> · {!suits(b, student.age) ? agesShort(b) : b.free <= 0 && !student.batches.includes(b.id) ? "full" : b.short_label}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <Field label="Starts on" id={f("start")}>
            <input id={f("start")} type="date" value={v.start} onChange={(e) => setV({ ...v, start: e.target.value })} />
          </Field>
          <div className="field">
            <label htmlFor={f("sib")} className="field__label">
              Brother or sister discount
            </label>
            <Select
              id={f("sib")}
              required
              value={v.sibling}
              options={[
                { value: "auto", label: "Work it out from the family" },
                { value: "yes", label: `Yes${lookups.data?.fees ? `, ${lookups.data.fees.sibling_pct}% off` : ""}` },
                { value: "no", label: "No" },
              ]}
              onChange={(x) => setV({ ...v, sibling: x })}
            />
          </div>
          <div className="field" data-wide>
            <label className="check">
              <input type="checkbox" checked={v.bill} onChange={(e) => setV({ ...v, bill: e.target.checked })} aria-describedby={f("bill-h")} />
              <span>Make the first invoice now</span>
            </label>
            <p className="field__hint" id={f("bill-h")}>
              This month (or the pack or quarter), issued today. Leave it off to bill it in the next fee run.
            </p>
          </div>
          {v.bill && !student.registration_billed && reg > 0 && (
            <div className="field" data-wide>
              <label className="check">
                <input type="checkbox" checked={v.registration} onChange={(e) => setV({ ...v, registration: e.target.checked })} />
                <span>Add the registration fee of {money(reg)}</span>
              </label>
            </div>
          )}
          <div className="field" data-wide>
            <More label="More details (another price, a discount, notes)">
              <div className="form-grid">
                <Field label="Price" id={f("price")} hint={plan?.data.price !== undefined ? `Empty: the plan's ${money(plan.data.price)}.` : "Empty: the plan's price."}>
                  <MoneyInput id={f("price")} value={v.price} onChange={(p) => setV({ ...v, price: p })} placeholder={plan?.data.price !== undefined ? String(plan.data.price / 100) : undefined} />
                </Field>
                {v.sibling === "no" && (
                  <Field label="Another discount (%)" id={f("pct")}>
                    <NumberInput id={f("pct")} value={v.discount_pct} min={0} max={100} onChange={(n) => setV({ ...v, discount_pct: n })} />
                  </Field>
                )}
                <Field label="Notes" id={f("notes")} wide>
                  <input id={f("notes")} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} />
                </Field>
              </div>
            </More>
          </div>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={enrol.isPending}>
            Enrol them
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

// ---------- An absence ----------

interface Excused {
  attendance: { id: string; data: { batch_name: string; date: string; credit_until: string } };
  session: Session;
  options: Session[];
  /** Null when it can be made up (perhaps once a place frees up), or why it can't. */
  why: "off" | "not_earned" | "too_late" | "limit" | "no_class" | null;
}

export function AbsenceDialog({ open, onClose, student }: { open: boolean; onClose: () => void; student: { id: string; name: string; batches: BatchLite[] } }) {
  return open ? <AbsenceForm onClose={onClose} student={student} /> : null;
}

function AbsenceForm({ onClose, student }: { onClose: () => void; student: { id: string; name: string; batches: BatchLite[] } }) {
  const { today } = useBoot();
  const toast = useToast();
  const base = useId();
  const [v, setV] = useState({ date: today, batch_id: "", note: "" });
  const [done, setDone] = useState<Excused | null>(null);
  const [pick, setPick] = useState<Session | null>(null);
  const [error, setError] = useState<string | null>(null);
  const excuse = useAction((b: Record<string, unknown>) => post<Excused>("/dance/attendance/excuse", b));
  const book = useAction((b: Record<string, unknown>) => post("/dance/makeups", b));
  const f = (k: string) => `${base}-${k}`;
  if (done) {
    const credit = done.attendance.data.credit_until;
    const by = credit ? formatDate(credit, { weekday: true, noYear: true }) : "";
    return (
      <Dialog open onClose={onClose} title={`${student.name} will miss ${done.session.batch}`} size="medium">
        <div className="dialog__body">
          <Note tone="good">
            Marked excused for {done.session.batch}, {lower1(dayWord(done.session.date, today))} at {formatTime(done.session.start)}.{credit && !done.why ? ` It can be made up by ${by}.` : ""}
          </Note>
          {done.options.length ? (
            <>
              <p className="dn-label">Book the make-up now</p>
              <div className="dn-option__times" role="group" aria-label="Classes for the make-up">
                {done.options.map((s) => {
                  const on = pick?.batch_id === s.batch_id && pick.date === s.date;
                  return (
                    <button key={`${s.batch_id}-${s.date}`} type="button" className="choice dn-timechoice" aria-pressed={on} onClick={() => setPick(s)}>
                      <span className="dn-timechoice__day">
                        {on && <Icon name="check" />}
                        {s.batch}
                      </span>
                      <span className="muted small">
                        {classWords(s, today)} · {placesWords(s.free)}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="muted small">Make-ups are in another batch of the same style and level, with a free place, before the time to make it up runs out.</p>
            </>
          ) : (
            <p className="muted">
              {!credit || done.why === "off" || done.why === "not_earned"
                ? "This absence doesn't earn a make-up under the studio's rule."
                : done.why === "limit"
                  ? "They've had this month's make-up classes already, so this one can't be made up."
                  : done.why
                    ? `There's no other class of the same style and level they can join by ${by}, so this one can't be made up.`
                    : `Every class it could be made up in by ${by} is full for now. Book one later from their page if a place comes up.`}
            </p>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog__actions">
            <Button onClick={onClose}>{done.options.length ? "Not now" : "Done"}</Button>
            {done.options.length > 0 && (
              <Button
                variant="primary"
                busy={book.isPending}
                onClick={async () => {
                  setError(null);
                  if (!pick) return setError("Choose a class for the make-up.");
                  try {
                    await book.mutateAsync({ student_id: student.id, credit_id: done.attendance.id, batch_id: pick.batch_id, date: pick.date });
                    toast(`Make-up booked: ${pick.batch}, ${lower1(dayWord(pick.date, today))} at ${formatTime(pick.start)}`);
                    onClose();
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Couldn't book the make-up.");
                  }
                }}
              >
                Book the make-up
              </Button>
            )}
          </div>
        </div>
      </Dialog>
    );
  }
  return (
    <Dialog open onClose={onClose} title={`Record an absence for ${student.name}`} description="For a class they'll miss and told the studio about. It's marked excused, with a make-up if there's a class left to make it up in." size="small">
      <form
        className="dialog__body"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          try {
            const r = await excuse.mutateAsync({ student_id: student.id, date: v.date, batch_id: v.batch_id || undefined, note: v.note });
            setDone(r);
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't record the absence.");
          }
        }}
      >
        <Field label="The day they'll miss" id={f("date")}>
          <input id={f("date")} type="date" value={v.date} min={today} onChange={(e) => setV({ ...v, date: e.target.value })} />
        </Field>
        {student.batches.length > 1 && (
          <div className="field">
            <label htmlFor={f("batch")} className="field__label">
              Class
            </label>
            <Select id={f("batch")} value={v.batch_id} placeholder="Their class that day" options={student.batches.map((b) => ({ value: b.id, label: `${b.name} (${b.short_label})` }))} onChange={(x) => setV({ ...v, batch_id: x })} />
          </div>
        )}
        <Field label="Why (optional)" id={f("note")} hint="The instructor sees it on the roll call.">
          <input id={f("note")} value={v.note} maxLength={200} placeholder="Unwell, exams, a family function" onChange={(e) => setV({ ...v, note: e.target.value })} />
        </Field>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={excuse.isPending}>
            Record the absence
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

// ---------- A make-up ----------

interface Credits {
  credits: { id: string; missed: string; batch: string; until: string; options: Session[] }[];
}

export function MakeupDialog({ open, onClose, student }: { open: boolean; onClose: () => void; student: { id: string; name: string } }) {
  return open ? <MakeupForm onClose={onClose} student={student} /> : null;
}

function MakeupForm({ onClose, student }: { onClose: () => void; student: { id: string; name: string } }) {
  const { today } = useBoot();
  const toast = useToast();
  const q = useApi<Credits>(`/dance/students/${student.id}/makeups`);
  const [pick, setPick] = useState<{ credit: string; s: Session } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const book = useAction((b: Record<string, unknown>) => post("/dance/makeups", b));
  const credits = q.data?.credits ?? [];
  return (
    <Dialog open onClose={onClose} title={`Book a make-up for ${student.name}`} description="A missed class can be made up in another batch of the same style and level, with a free place, before the credit runs out." size="medium">
      <div className="dialog__body">
        {q.isLoading ? (
          <Loading />
        ) : !credits.length ? (
          <p className="muted">No missed classes to make up right now.</p>
        ) : (
          credits.map((c) => (
            <section key={c.id} className="dn-credit" aria-label={`Missed ${c.batch} on ${formatDate(c.missed, { weekday: true, noYear: true })}`}>
              <p className="dn-credit__title">
                Missed {c.batch}, {formatDate(c.missed, { weekday: true, noYear: true })}
              </p>
              <p className="muted small">Make it up by {formatDate(c.until, { weekday: true, noYear: true })}</p>
              {c.options.length ? (
                <div className="dn-option__times" role="group" aria-label="Classes that fit">
                  {c.options.map((s) => {
                    const on = pick?.credit === c.id && pick.s.batch_id === s.batch_id && pick.s.date === s.date;
                    return (
                      <button key={`${s.batch_id}-${s.date}`} type="button" className="choice dn-timechoice" aria-pressed={on} onClick={() => setPick({ credit: c.id, s })}>
                        <span className="dn-timechoice__day">
                          {on && <Icon name="check" />}
                          {s.batch}
                        </span>
                        <span className="muted small">
                          {classWords(s, today)} · {placesWords(s.free)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="muted small">No class with a free place fits before then.</p>
              )}
            </section>
          ))
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          {credits.some((c) => c.options.length) && (
            <Button
              variant="primary"
              busy={book.isPending}
              onClick={async () => {
                setError(null);
                if (!pick) return setError("Choose a class for the make-up.");
                try {
                  await book.mutateAsync({ student_id: student.id, credit_id: pick.credit, batch_id: pick.s.batch_id, date: pick.s.date });
                  toast(`Make-up booked: ${pick.s.batch}, ${lower1(dayWord(pick.s.date, today))}, ${timeRange(pick.s.start, pick.s.end)}`);
                  onClose();
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Couldn't book the make-up.");
                }
              }}
            >
              Book the make-up
            </Button>
          )}
        </div>
      </div>
    </Dialog>
  );
}

// ---------- A practice note ----------

export function NoteDialog({ open, onClose, student }: { open: boolean; onClose: () => void; student: { id: string; name: string; batches: BatchLite[] } }) {
  return open ? <NoteForm onClose={onClose} student={student} /> : null;
}

function NoteForm({ onClose, student }: { onClose: () => void; student: { id: string; name: string; batches: BatchLite[] } }) {
  const toast = useToast();
  const base = useId();
  const [v, setV] = useState({ text: "", batch_id: student.batches.length === 1 ? student.batches[0]!.id : "", shared: true });
  const [error, setError] = useState<string | null>(null);
  const add = useAction((b: Record<string, unknown>) => post(`/dance/students/${student.id}/notes`, b));
  const f = (k: string) => `${base}-${k}`;
  return (
    <Dialog open onClose={onClose} title={`A practice note for ${student.name}`} description="What to practise before the next class. Families see shared notes on their page." size="small">
      <form
        className="dialog__body"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          try {
            await add.mutateAsync({ text: v.text, batch_id: v.batch_id || undefined, shared: v.shared });
            toast("Practice note saved");
            onClose();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't save the note.");
          }
        }}
      >
        <Field label="Note" id={f("text")} required>
          <textarea id={f("text")} rows={4} value={v.text} maxLength={2000} placeholder="Keep the arms strong in the second verse." onChange={(e) => setV({ ...v, text: e.target.value })} />
        </Field>
        {student.batches.length > 0 && (
          <div className="field">
            <label htmlFor={f("batch")} className="field__label">
              Batch
            </label>
            <Select id={f("batch")} value={v.batch_id} placeholder="Not about one batch" options={student.batches.map((b) => ({ value: b.id, label: b.name }))} onChange={(x) => setV({ ...v, batch_id: x })} />
          </div>
        )}
        <label className="check">
          <input type="checkbox" checked={v.shared} onChange={(e) => setV({ ...v, shared: e.target.checked })} />
          <span>Show it on the family's page</span>
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={add.isPending}>
            Save the note
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** "2 make-ups to use" for the student's header. */
export const creditWords = (n: number) => plural(n, "make-up");
