// Free trials at the desk: booking one into a class with a free place
// (POST /api/dance/trials), and joining after a trial that went well: the
// student, their enrolment and the first invoice (POST /trials/:id/join).

import { useEffect, useId, useState } from "react";
import { useNavigate } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { RELATIONS, TRIAL_SOURCES } from "../../../shared/products/dance/entities.ts";
import { formatTime } from "../../../shared/dates.ts";
import { money, plural } from "../../../shared/format.ts";
import { useBoot } from "../../app/boot.tsx";
import { ApiError, post, qs } from "../../lib/api.ts";
import { useAction, useApi } from "../../lib/data.ts";
import { Dialog } from "../../components/Dialog.tsx";
import { Field, Select } from "../../components/fields.tsx";
import { Icon } from "../../components/Icons.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Button, Loading, Note, Segmented } from "../../components/ui.tsx";
import { dayWord, lower1, NumberInput, placesWords, timeRange, useLookups, type BatchLite, type Session, type Trial } from "./common.tsx";

interface Options {
  items: { batch: BatchLite; sessions: Session[] }[];
}

type Days = "" | "weekdays" | "weekends";

/** Book a free trial: who it's for, then a class with a free place in the next three weeks. */
export function TrialDialog({ open, onClose, onBooked }: { open: boolean; onClose: () => void; onBooked?: (t: Rec<Trial>) => void }) {
  return open ? <TrialForm onClose={onClose} onBooked={onBooked} /> : null;
}

function TrialForm({ onClose, onBooked }: { onClose: () => void; onBooked?: (t: Rec<Trial>) => void }) {
  const { today } = useBoot();
  const toast = useToast();
  const lookups = useLookups();
  const base = useId();
  const [v, setV] = useState({ name: "", phone: "", child_name: "", age: null as number | null, style: "", days: "" as Days, source: "walk_in", notes: "", send: true });
  const [pick, setPick] = useState<Session | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const opts = useApi<Options>(`/dance/trials/options${qs({ age: v.age ?? undefined, style: v.style, days: v.days })}`, { placeholderData: (p) => p });
  const book = useAction((b: Record<string, unknown>) => post<{ trial: Rec<Trial>; session: Session; sent: boolean }>("/dance/trials", b));
  const set = (patch: Partial<typeof v>) => setV((x) => ({ ...x, ...patch }));

  // A class that no longer fits the filters isn't kept chosen.
  useEffect(() => {
    if (pick && opts.data && !opts.data.items.some((o) => o.sessions.some((s) => s.batch_id === pick.batch_id && s.date === pick.date))) setPick(null);
  }, [opts.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async () => {
    setErrors({});
    setFormError(null);
    if (!pick) return setErrors({ batch_id: "Choose a class for the trial." });
    try {
      const r = await book.mutateAsync({ name: v.name, phone: v.phone, child_name: v.child_name, age: v.age ?? undefined, batch_id: pick.batch_id, date: pick.date, source: v.source, notes: v.notes, send: v.send });
      const who = r.trial.data.child_name || r.trial.data.name;
      toast(`Free trial booked for ${who}: ${r.session.batch}, ${lower1(dayWord(r.session.date, today))} at ${formatTime(r.session.start)}.${r.sent ? " The confirmation is on its way on WhatsApp." : ""}`);
      onBooked?.(r.trial);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.field && ["name", "phone", "age", "child_name"].includes(err.field)) setErrors({ [err.field]: err.message });
      else if (err instanceof ApiError && err.field && ["date", "batch_id"].includes(err.field)) setErrors({ batch_id: err.message });
      else setFormError(err instanceof Error ? err.message : "Couldn't book the trial.");
    }
  };

  const id = (k: string) => `${base}-${k}`;
  const items = opts.data?.items ?? [];
  return (
    <Dialog open onClose={onClose} title="Book a free trial" description="One free class in a batch that suits them. Only classes in the next three weeks with a free place are offered." size="large">
      <form
        className="dialog__body"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <fieldset className="dn-fieldset">
          <legend className="dn-legend-title">Who it's for</legend>
          <div className="form-grid">
            <Field label="Booked by" id={id("name")} required error={errors.name} hint="The parent for a child, or the dancer.">
              <input id={id("name")} value={v.name} autoComplete="name" onChange={(e) => set({ name: e.target.value })} aria-invalid={!!errors.name || undefined} />
            </Field>
            <Field label="Mobile" id={id("phone")} required error={errors.phone} hint="The confirmation and reminder go to this number.">
              <input id={id("phone")} type="tel" inputMode="tel" autoComplete="tel" placeholder="98450 12345" value={v.phone} onChange={(e) => set({ phone: e.target.value })} aria-invalid={!!errors.phone || undefined} />
            </Field>
            <Field label="Child's name" id={id("child")} error={errors.child_name} hint="Leave it empty when the class is for the person booking.">
              <input id={id("child")} value={v.child_name} onChange={(e) => set({ child_name: e.target.value })} />
            </Field>
            <Field label="Age" id={id("age")} error={errors.age} hint="Classes for other ages are left out.">
              <NumberInput id={id("age")} value={v.age} min={2} max={90} onChange={(n) => set({ age: n })} invalid={!!errors.age} />
            </Field>
          </div>
        </fieldset>

        <fieldset className="dn-fieldset">
          <legend className="dn-legend-title">Choose a class</legend>
          <div className="dn-filterrow">
            <div className="field">
              <label htmlFor={id("style")} className="field__label">
                Style
              </label>
              <Select id={id("style")} value={v.style} placeholder="Any style" options={(lookups.data?.styles ?? []).map((s) => ({ value: s.id, label: s.label }))} onChange={(x) => set({ style: x })} />
            </div>
            <div className="field">
              <span className="field__label" id={id("days-l")}>
                Days
              </span>
              <Segmented<Days>
                label="Days"
                value={v.days}
                onChange={(x) => set({ days: x })}
                options={[
                  { value: "", label: "Any day" },
                  { value: "weekdays", label: "Weekdays" },
                  { value: "weekends", label: "Weekends" },
                ]}
              />
            </div>
          </div>
          {errors.batch_id && (
            <p className="field__error" role="alert">
              {errors.batch_id}
            </p>
          )}
          {opts.isLoading ? (
            <Loading label="Finding classes" />
          ) : !items.length ? (
            <Note tone="neutral">No open batch fits{v.age !== null ? ` a ${v.age >= 18 ? "grown-up" : `${v.age}-year-old`}` : ""}{v.style ? ` in ${lookups.data?.styles.find((s) => s.id === v.style)?.label ?? v.style}` : ""}{v.days ? ` on ${v.days}` : ""}. Try another style or any day.</Note>
          ) : (
            <ul className="dn-options" aria-busy={opts.isFetching || undefined}>
              {items.map((o) => (
                <li key={o.batch.id} className="dn-option">
                  <div className="dn-option__head">
                    <p className="dn-option__name">{o.batch.name}</p>
                    <p className="muted small">{[o.batch.ages_label, o.batch.when_label, o.batch.instructor, o.batch.room_name].filter(Boolean).join(" · ")}</p>
                  </div>
                  {o.sessions.length ? (
                    <div className="dn-option__times" role="group" aria-label={`Classes of ${o.batch.name}`}>
                      {o.sessions.map((s) => {
                        const on = pick?.batch_id === s.batch_id && pick.date === s.date;
                        return (
                          <button key={s.date} type="button" className="choice dn-timechoice" aria-pressed={on} onClick={() => setPick(s)}>
                            <span className="dn-timechoice__day">
                              {on && <Icon name="check" />}
                              {dayWord(s.date, today)}
                            </span>
                            <span className="muted small">
                              {formatTime(s.start)} · {placesWords(s.free)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="muted small">No class with a free place in the next three weeks.</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </fieldset>

        <div className="form-grid">
          <div className="field">
            <label htmlFor={id("source")} className="field__label">
              How they found the studio
            </label>
            <Select id={id("source")} required value={v.source} options={TRIAL_SOURCES} onChange={(x) => set({ source: x })} />
          </div>
          <Field label="Notes (optional)" id={id("notes")}>
            <input id={id("notes")} value={v.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Anything the instructor should know" />
          </Field>
          <div className="field" data-wide>
            <label className="check">
              <input type="checkbox" checked={v.send} onChange={(e) => set({ send: e.target.checked })} aria-describedby={id("send-h")} />
              <span>Send the confirmation on WhatsApp</span>
            </label>
            <p className="field__hint" id={id("send-h")}>
              With the day, time and address. A reminder goes at 6 pm the evening before, and a follow-up the day after.
            </p>
          </div>
        </div>
        {pick && (
          <p className="dn-pickline" aria-live="polite">
            <Icon name="calendar" />
            {pick.batch}, {lower1(dayWord(pick.date, today))}, {timeRange(pick.start, pick.end)}, with {pick.instructor}
          </p>
        )}
        {formError && (
          <p className="form-error" role="alert">
            {formError}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={book.isPending}>
            Book the free trial
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** After a trial: the student (with their parent's contact), the enrolment and the first invoice. */
export function JoinDialog({ trial, onClose }: { trial: Rec<Trial> | null; onClose: () => void }) {
  return trial ? <JoinForm trial={trial} onClose={onClose} /> : null;
}

function JoinForm({ trial, onClose }: { trial: Rec<Trial>; onClose: () => void }) {
  const { today } = useBoot();
  const nav = useNavigate();
  const toast = useToast();
  const lookups = useLookups();
  const base = useId();
  const t = trial.data;
  const child = !!t.child_name;
  const batch = lookups.data?.batches.find((b) => b.id === t.batch_id);
  const plans = (lookups.data?.plans ?? []).filter((p) => p.status !== "archived" && p.data.kind !== "trial");
  const [v, setV] = useState({ plan_id: "", batches: [t.batch_id], age: t.age, dob: "", relation: "guardian", start: today, sibling: "auto", bill: true });
  const [error, setError] = useState<string | null>(null);
  const join = useAction((b: Record<string, unknown>) => post<{ student: Rec<{ name: string }>; invoice: Rec<{ number: string }> | null }>(`/dance/trials/${trial.id}/join`, b));
  useEffect(() => {
    if (!v.plan_id && batch?.plan_id) setV((x) => ({ ...x, plan_id: batch.plan_id }));
  }, [batch?.plan_id]); // eslint-disable-line react-hooks/exhaustive-deps
  const id = (k: string) => `${base}-${k}`;
  const plan = plans.find((p) => p.id === v.plan_id);
  const open = (lookups.data?.batches ?? []).filter((b) => b.status !== "closed");
  return (
    <Dialog open onClose={onClose} title={`Join ${t.child_name || t.name}`} description={`${child ? `${t.child_name}'s contact is ${t.name}, on ${t.phone}. ` : ""}Makes the student, puts them in their batches and, if you choose, makes the first invoice.`} size="medium">
      <form
        className="dialog__body"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          try {
            const r = await join.mutateAsync({ plan_id: v.plan_id, batches: v.batches, age: v.age ?? undefined, dob: v.dob || undefined, start: v.start, relation: child ? v.relation : undefined, sibling: v.sibling === "auto" ? undefined : v.sibling === "yes", bill: v.bill });
            toast(`${r.student.data.name} joined${r.invoice ? `. Invoice ${r.invoice.data.number} is ready to send.` : "."}`);
            onClose();
            nav(`/students/${r.student.id}`);
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't join them.");
          }
        }}
      >
        <div className="form-grid">
          <div className="field" data-wide>
            <label htmlFor={id("plan")} className="field__label">
              Fee plan <span className="field__req">(needed)</span>
            </label>
            <Select id={id("plan")} value={v.plan_id} options={plans.map((p) => ({ value: p.id, label: `${p.data.name}${p.data.price !== undefined ? `, ${money(p.data.price)}` : ""}` }))} onChange={(x) => setV({ ...v, plan_id: x })} />
            {plan?.data.about && <p className="field__hint">{plan.data.about}</p>}
          </div>
          <div className="field" data-wide>
            <span className="field__label" id={id("b-l")}>
              Batches
            </span>
            <div className="chips" role="group" aria-labelledby={id("b-l")}>
              {open.map((b) => {
                const on = v.batches.includes(b.id);
                return (
                  <button key={b.id} type="button" className="chip" aria-pressed={on} onClick={() => setV({ ...v, batches: on ? v.batches.filter((x) => x !== b.id) : [...v.batches, b.id] })}>
                    {on && <Icon name="check" />}
                    {b.name}
                    <span className="muted"> · {b.free <= 0 ? "full" : `${b.free} free`}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <Field label="Date of birth" id={id("dob")} hint="For birthday wishes and the right batch as they grow.">
            <input id={id("dob")} type="date" value={v.dob} max={today} onChange={(e) => setV({ ...v, dob: e.target.value })} />
          </Field>
          <Field label="Age" id={id("age")} hint="If the date of birth isn't known.">
            <NumberInput id={id("age")} value={v.age} min={2} max={90} onChange={(n) => setV({ ...v, age: n })} />
          </Field>
          {child && (
            <div className="field">
              <label htmlFor={id("rel")} className="field__label">
                {t.name} is their
              </label>
              <Select id={id("rel")} required value={v.relation} options={RELATIONS} onChange={(x) => setV({ ...v, relation: x })} />
            </div>
          )}
          <Field label="Starts on" id={id("start")}>
            <input id={id("start")} type="date" value={v.start} onChange={(e) => setV({ ...v, start: e.target.value })} />
          </Field>
          <div className="field">
            <label htmlFor={id("sib")} className="field__label">
              Brother or sister discount
            </label>
            <Select
              id={id("sib")}
              required
              value={v.sibling}
              options={[
                { value: "auto", label: "Work it out from the family" },
                { value: "yes", label: "Yes" },
                { value: "no", label: "No" },
              ]}
              onChange={(x) => setV({ ...v, sibling: x })}
            />
            <p className="field__hint">Worked out: yes when a brother or sister on the same number is already learning here.</p>
          </div>
          <div className="field" data-wide>
            <label className="check">
              <input type="checkbox" checked={v.bill} onChange={(e) => setV({ ...v, bill: e.target.checked })} aria-describedby={id("bill-h")} />
              <span>Make the first invoice now</span>
            </label>
            <p className="field__hint" id={id("bill-h")}>
              The first month (or the pack) with the registration fee. It's issued, not sent: open it to send it on WhatsApp.
            </p>
          </div>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={join.isPending}>
            Join them
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** "Bollywood kids today at 4:30 pm" for a trial. */
export const trialWhen = (t: Pick<Trial, "batch_name" | "date" | "time">, today: string) => `${t.batch_name}, ${lower1(dayWord(t.date, today))}${t.time ? ` at ${formatTime(t.time)}` : ""}`;

/** "2 free trials" etc. */
export const trialCount = (n: number) => plural(n, "free trial");
