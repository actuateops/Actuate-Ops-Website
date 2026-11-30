// Booking an appointment: the patient (or a new one), the service, the
// provider, the time and the room (a treatment, a dentist and a chair on
// Dental OS), with a finder for free times. Clashes are pointed out as
// you choose; the server checks again and says so if the time was just taken.

import { useEffect, useId, useState } from "react";
import { useNavigate } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { addDays, addMinutes, dayName, formatDate, formatTime, hhmm, minutesOf } from "../../../shared/dates.ts";
import { duration as fmtDuration } from "../../../shared/format.ts";
import { ApiError, post, qs } from "../../lib/api.ts";
import { useAction, useApi } from "../../lib/data.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { Dialog } from "../../components/Dialog.tsx";
import { Field, RefPicker } from "../../components/fields.tsx";
import { IconButton } from "../../components/IconButton.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Button, ErrorNote, Loading, Note } from "../../components/ui.tsx";
import { LIVE, clinicRanges, dayLabel, dentistRanges, dentistStyle, overlaps, shortName, useClinic, useNow, type Appt, type CalendarData, type Patient, type Provider, type Slot } from "./kit.tsx";
import "./clinic.css";

// ---------- Free times ----------

const PARTS: [string, number, number][] = [
  ["Morning", 0, 12 * 60],
  ["Afternoon", 12 * 60, 17 * 60],
  ["Evening", 17 * 60, 24 * 60],
];

/** Free times on a day from the slots endpoint, as buttons by part of the day. */
export function SlotFinder({
  day,
  onDay,
  today,
  treatmentId,
  minutes,
  providerId,
  exclude,
  providers,
  selected,
  onPick,
}: {
  day: string;
  onDay: (d: string) => void;
  today: string;
  treatmentId?: string;
  minutes?: number;
  providerId?: string;
  exclude?: string;
  providers: Rec<Provider>[];
  selected?: Slot | null;
  onPick: (s: Slot) => void;
}) {
  const { w } = useClinic();
  const q = useApi<{ slots: Slot[] }>(`/clinic/slots${qs({ day, treatment_id: treatmentId, duration: minutes, provider_id: providerId, exclude })}`);
  const slots = q.data?.slots ?? [];
  const nameOf = (id: string) => providers.find((p) => p.id === id)?.data.name ?? `a ${w.provider}`;
  const colourOf = (id: string) => providers.find((p) => p.id === id)?.data.colour;
  const anyDentist = !providerId;
  return (
    <div className="dn-finder">
      <div className="dn-finder__head">
        <IconButton icon="chevronLeft" label="Previous day" disabled={day <= today} onClick={() => onDay(addDays(day, -1))} delay={800} />
        <p className="dn-finder__day" aria-live="polite">
          {dayLabel(day, today)}
        </p>
        <IconButton icon="chevronRight" label="Next day" onClick={() => onDay(addDays(day, 1))} delay={800} />
      </div>
      {q.isLoading ? (
        <Loading label="Finding free times" />
      ) : q.error ? (
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      ) : !slots.length ? (
        <div className="dn-finder__none">
          <p className="muted">{day < today ? "That day has passed." : `No free times on ${dayName(day)}, ${formatDate(day, { noYear: true })}.`}</p>
          <Button size="small" icon="chevronRight" onClick={() => onDay(addDays(day < today ? today : day, day < today ? 0 : 1))}>
            {day < today ? "Go to today" : "Try the next day"}
          </Button>
        </div>
      ) : (
        PARTS.map(([label, from, to]) => {
          const part = slots.filter((s) => {
            const m = minutesOf(s.start.slice(11, 16));
            return m >= from && m < to;
          });
          if (!part.length) return null;
          return (
            <div key={label} className="dn-finder__part" role="group" aria-label={label}>
              <p className="dn-finder__label">{label}</p>
              <div className="dn-finder__slots">
                {part.map((s) => {
                  const on = !!selected && selected.start === s.start && selected.provider_id === s.provider_id;
                  return (
                    <button
                      key={`${s.start}${s.provider_id}`}
                      type="button"
                      className="dn-slot"
                      aria-pressed={on}
                      aria-label={`${formatTime(s.start)} with ${nameOf(s.provider_id)}`}
                      style={dentistStyle(colourOf(s.provider_id))}
                      onClick={() => onPick(s)}
                    >
                      {anyDentist && <span className="dn-dot" aria-hidden="true" />}
                      {formatTime(s.start)}
                      {anyDentist && <span className="dn-slot__who">{shortName(nameOf(s.provider_id))}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}

// ---------- The booking form ----------

export interface BookPreset {
  day?: string;
  providerId?: string;
  /** HH:MM */
  start?: string;
  patient?: { id: string; name: string };
}

/** The first day from `from` (within a week) that the clinic is open. */
export function nextOpenDay(hours: CalendarData["hours"] | undefined, from: string): string {
  for (let i = 0; i < 7; i++) {
    const d = addDays(from, i);
    if (clinicRanges(hours, d).length) return d;
  }
  return from;
}

export function BookDialog({ open, onClose, preset, linkToCalendar = true }: { open: boolean; onClose: () => void; preset: BookPreset; linkToCalendar?: boolean }) {
  return (
    <Dialog open={open} onClose={onClose} title="Book appointment" size="large">
      {open && <BookForm preset={preset} onClose={onClose} linkToCalendar={linkToCalendar} />}
    </Dialog>
  );
}

function BookForm({ preset, onClose, linkToCalendar }: { preset: BookPreset; onClose: () => void; linkToCalendar: boolean }) {
  const boot = useBoot();
  const can = useCan();
  const now = useNow();
  const toast = useToast();
  const nav = useNavigate();
  const base = useId();
  const { w, W } = useClinic();
  const [date, setDate] = useState(preset.day ?? boot.today);
  const [providerId, setProviderId] = useState(preset.providerId ?? "");
  const [start, setStart] = useState(preset.start ?? "");
  const [treatmentId, setTreatmentId] = useState("");
  const [chairId, setChairId] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [patientId, setPatientId] = useState(preset.patient?.id ?? "");
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newError, setNewError] = useState<string | null>(null);
  const [finder, setFinder] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const cal = useApi<CalendarData>(`/clinic/calendar?day=${date}`);
  const addPatient = useAction((b: { name: string; phone: string }) => post<Rec<Patient>>("/r/patient", b));
  const book = useAction((b: Record<string, unknown>) => post<Rec<Appt>>("/clinic/appointments", b));

  // Opened without a day: the next day the clinic is open.
  const [settled, setSettled] = useState(!!preset.day);
  useEffect(() => {
    if (settled || !cal.data) return;
    setSettled(true);
    const d = nextOpenDay(cal.data.hours, date);
    if (d !== date) setDate(d);
  }, [settled, cal.data, date]);

  const data = cal.data;
  const providers = data?.providers ?? [];
  const chairs = data?.chairs ?? [];
  const treatments = data?.treatments ?? [];
  const clinic = clinicRanges(data?.hours, date);
  const step = data?.step || 15;
  const treatment = treatments.find((t) => t.id === treatmentId);
  const minutes = treatment?.data.duration ?? 30;

  // Times on the clinic's step, inside its hours that day.
  const times: string[] = [];
  for (const [a, z] of clinic) for (let t = minutesOf(a); t + step <= minutesOf(z); t += step) times.push(hhmm(t));
  if (start && !times.includes(start)) times.push(start);
  times.sort();

  const working = providers.filter((p) => dentistRanges(p.data, clinic, date).length > 0);
  const live = (data?.appointments ?? []).filter((a) => LIVE.includes(a.data.status));
  const freeFor = (pid: string, t: number) => {
    const p = providers.find((x) => x.id === pid);
    return (
      !!p &&
      dentistRanges(p.data, clinic, date).some(([a, z]) => t >= a && t + minutes <= z) &&
      !live.some((a) => a.data.provider_id === pid && overlaps(a.data, t, t + minutes)) &&
      (!chairs.length || chairs.some((c) => !live.some((a) => a.data.chair_id === c.id && overlaps(a.data, t, t + minutes))))
    );
  };

  // Until they're chosen: a provider signed in books for themselves; otherwise
  // the earliest free time (from now, today) with an in-house provider first.
  const mine = boot.me?.link_id && working.some((p) => p.id === boot.me?.link_id) ? boot.me.link_id : "";
  const order = [...new Set([...working.filter((p) => p.data.kind !== "visiting"), ...working].map((p) => p.id))];
  const later = date === boot.today ? times.filter((t) => minutesOf(t) >= now.minutes) : times;
  let dentist = providerId;
  let time = start;
  if (!time) {
    // A chosen provider keeps their own first free time; a signed-in one with none left falls back to anyone.
    const firstFor = (ids: string[]) => {
      for (const t of later) {
        const d = ids.find((pid) => freeFor(pid, minutesOf(t)));
        if (d) return { t, d };
      }
      return null;
    };
    const hit = dentist ? firstFor([dentist]) : ((mine ? firstFor([mine]) : null) ?? firstFor(order));
    if (hit) {
      time = hit.t;
      dentist = hit.d;
    }
    time ||= later[0] ?? times[0] ?? "";
  }
  if (!dentist) dentist = order.find((pid) => !!time && freeFor(pid, minutesOf(time))) ?? order[0] ?? providers[0]?.id ?? "";
  const doctor = providers.find((p) => p.id === dentist);

  const s0 = time ? minutesOf(time) : 0;
  const s1 = s0 + minutes;
  const busyWith = time ? live.find((a) => a.data.provider_id === dentist && overlaps(a.data, s0, s1)) : undefined;
  const chairFree = (id: string) => !live.some((a) => a.data.chair_id === id && overlaps(a.data, s0, s1));
  const autoChair = chairs.find((c) => chairFree(c.id))?.id ?? chairs[0]?.id ?? "";
  const chair = chairId ?? autoChair;
  const chairTaken = !!time && !!chair && !chairFree(chair);
  const offHours = !!doctor && !!time && !dentistRanges(doctor.data, clinic, date).some(([a, z]) => s0 >= a && s1 <= z);

  const pick = (s: Slot) => {
    setDate(s.start.slice(0, 10));
    setStart(s.start.slice(11, 16));
    setProviderId(s.provider_id);
    setChairId(s.chair_id ?? null);
    setFinder(false);
    setErrors({});
  };

  const createPatient = async () => {
    setNewError(null);
    if (!newName.trim()) return setNewError("Enter the patient's name.");
    try {
      const r = await addPatient.mutateAsync({ name: newName.trim(), phone: newPhone.trim() });
      setPatientId(r.id);
      setAdding(false);
      setNewName("");
      setNewPhone("");
      toast(`${r.data.name} added as a patient`);
    } catch (err) {
      setNewError(err instanceof Error ? err.message : "Couldn't add the patient.");
    }
  };

  const submit = async () => {
    setErrors({});
    setFormError(null);
    if (!patientId) return setErrors({ patient_id: "Choose the patient, or add a new one." });
    if (!dentist) return setErrors({ provider_id: `Choose the ${w.provider}.` });
    if (!time) return setErrors({ start: "Choose a time." });
    try {
      const a = await book.mutateAsync({ patient_id: patientId, provider_id: dentist, chair_id: chair, treatment_id: treatmentId, start: `${date}T${time}`, notes: notes.trim(), source: "staff" });
      const when = `${formatDate(date, { weekday: true, noYear: true })} at ${formatTime(time)}`;
      toast(`Booked ${a.data.patient_name} for ${when}`, "info", linkToCalendar ? { label: "Show in calendar", run: () => nav(`/calendar?day=${date}&appt=${a.id}`) } : undefined);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.field && ["patient_id", "provider_id", "start", "end", "chair_id"].includes(err.field)) setErrors({ [err.field === "end" ? "start" : err.field]: err.message });
      else setFormError(err instanceof Error ? err.message : "Couldn't book the appointment.");
    }
  };

  const id = (k: string) => `${base}-${k}`;
  const closed = !!data && !clinic.length;

  return (
    <form
      className="dialog__body"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className="form-grid">
        {preset.patient ? (
          <div className="field field--read" data-wide>
            <span className="field__label">Patient</span>
            <span className="dn-strong">{preset.patient.name}</span>
          </div>
        ) : (
          <Field label="Patient" id={id("patient")} error={errors.patient_id} required wide>
            <div className="dn-patient-pick">
              <RefPicker id={id("patient")} entity="patient" value={patientId} onChange={(v) => setPatientId(v)} placeholder="Search by name, mobile or patient no." autoFocus />
              {can("patients", "edit") && (
                <Button variant="quiet" icon={adding ? "close" : "plus"} aria-expanded={adding} onClick={() => setAdding((a) => !a)}>
                  New patient
                </Button>
              )}
            </div>
          </Field>
        )}
        {adding && !preset.patient && (
          <div className="dn-quick" data-wide>
            <p className="dn-quick__title">New patient</p>
            <div className="form-grid">
              <Field label="Name" id={id("new-name")} required>
                <input id={id("new-name")} value={newName} autoComplete="off" onChange={(e) => setNewName(e.target.value)} />
              </Field>
              <Field label="Mobile" id={id("new-phone")} hint="Reminders and the booking confirmation go here on WhatsApp.">
                <input id={id("new-phone")} type="tel" inputMode="tel" value={newPhone} placeholder="98450 12345" aria-describedby={`${id("new-phone")}-hint`} onChange={(e) => setNewPhone(e.target.value)} />
              </Field>
            </div>
            {newError && (
              <p className="form-error" role="alert">
                {newError}
              </p>
            )}
            <div className="dn-quick__actions">
              <Button onClick={() => setAdding(false)}>Cancel</Button>
              <Button variant="primary" busy={addPatient.isPending} onClick={() => void createPatient()}>
                Add patient
              </Button>
            </div>
          </div>
        )}
        <Field label={W.service} id={id("treatment")} hint={treatment ? `${fmtDuration(minutes)} ${w.inRoom}` : "Without one, 30 minutes are booked as a consultation."}>
          <select id={id("treatment")} value={treatmentId} aria-describedby={`${id("treatment")}-hint`} onChange={(e) => setTreatmentId(e.target.value)}>
            <option value="">Not decided yet</option>
            {treatments.map((t) => (
              <option key={t.id} value={t.id}>
                {t.data.name} ({fmtDuration(t.data.duration)})
              </option>
            ))}
          </select>
        </Field>
        <Field label={W.provider} id={id("dentist")} error={errors.provider_id}>
          <select id={id("dentist")} value={dentist} onChange={(e) => setProviderId(e.target.value)}>
            {providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.data.name}
                {working.some((w) => w.id === p.id) ? "" : " (not in that day)"}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Date" id={id("date")}>
          <input
            id={id("date")}
            type="date"
            value={date}
            onChange={(e) => {
              if (!e.target.value) return;
              setDate(e.target.value);
              setStart("");
              setChairId(null);
            }}
          />
        </Field>
        <Field label="Time" id={id("time")} error={errors.start} hint={time ? `Ends ${formatTime(addMinutes(`${date}T${time}`, minutes))}` : undefined}>
          <select
            id={id("time")}
            value={time}
            disabled={!times.length}
            aria-describedby={errors.start ? `${id("time")}-err` : `${id("time")}-hint`}
            onChange={(e) => {
              setStart(e.target.value);
              setChairId(null);
            }}
          >
            {!times.length && <option value="">{closed ? "Closed that day" : "No times"}</option>}
            {times.map((t) => (
              <option key={t} value={t}>
                {formatTime(t)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={W.room} id={id("chair")} error={errors.chair_id}>
          <select id={id("chair")} value={chair} onChange={(e) => setChairId(e.target.value)}>
            <option value="">{`No ${w.room}`}</option>
            {chairs.map((c) => (
              <option key={c.id} value={c.id}>
                {c.data.name}
                {time && !chairFree(c.id) ? " (taken then)" : ""}
              </option>
            ))}
          </select>
        </Field>
        <div className="field dn-finder-field">
          <span className="field__label" aria-hidden="true">
            &nbsp;
          </span>
          <Button icon="clock" aria-expanded={finder} onClick={() => setFinder((f) => !f)}>
            {finder ? "Hide free times" : "Find a free time"}
          </Button>
        </div>
        {finder && (
          <div className="field" data-wide>
            <SlotFinder
              day={date < boot.today ? boot.today : date}
              onDay={(d) => {
                setDate(d);
                setStart("");
                setChairId(null);
              }}
              today={boot.today}
              treatmentId={treatmentId || undefined}
              minutes={minutes}
              providerId={providerId || undefined}
              providers={providers}
              selected={time ? { start: `${date}T${time}`, end: "", provider_id: dentist, chair_id: null } : null}
              onPick={pick}
            />
            <p className="field__hint">{providerId ? `Free times for ${doctor?.data.name ?? `this ${w.provider}`}. Choose another ${w.provider} above to see theirs.` : `Free times with any ${w.provider}.`}</p>
          </div>
        )}
        <Field label="Notes" id={id("notes")} wide>
          <textarea id={id("notes")} rows={2} value={notes} maxLength={8000} placeholder={`Anything the ${w.provider} should know`} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </div>
      {cal.isLoading && <Loading label="Loading the day" />}
      {cal.error && <ErrorNote error={cal.error} retry={() => void cal.refetch()} />}
      {closed && (
        <Note tone="warn">
          The clinic is closed on {dayName(date)}s. Choose another date, or use Find a free time.
        </Note>
      )}
      {busyWith && (
        <Note tone="warn">
          {doctor?.data.name ?? `The ${w.provider}`} already has {busyWith.data.patient_name} from {formatTime(busyWith.data.start)} to {formatTime(busyWith.data.end)}. Choose another time or {w.provider}.
        </Note>
      )}
      {!busyWith && offHours && !closed && <Note tone="warn">{doctor?.data.name} isn't working at that time.</Note>}
      {!busyWith && chairTaken && (
        <Note tone="warn">
          That {w.room} is taken then. Choose another {w.room}.
        </Note>
      )}
      {formError && (
        <p className="form-error" role="alert">
          {formError}
        </p>
      )}
      <div className="dialog__actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" busy={book.isPending} disabled={!data}>
          Book appointment
        </Button>
      </div>
    </form>
  );
}
