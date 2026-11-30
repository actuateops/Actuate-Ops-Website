// A pregnancy's dialogs: registering one (her week and due date worked out
// as the last period is typed), changing its details, recording an
// antenatal visit (blood pressure over the clinic's limit is pointed out
// before it's saved), recording the outcome, and booking a step of the
// clinic's schedule at a free time. The server checks everything again,
// including that no text states the baby's sex.

import { useId, useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { formatDate, formatTime } from "../../../shared/dates.ts";
import { duration as fmtDuration, money } from "../../../shared/format.ts";
import { BLOOD_GROUPS, DELIVERY_TYPES, PRESENTATIONS, RH, RISKS, SWELLING, URINE } from "../../../shared/products/obgyn/entities.ts";
import { bpHigh, datesOf, mentionsFoetalSex, SEX_REFUSED, type StepKind } from "../../../shared/products/obgyn/pregnancy.ts";
import { ApiError, patch, post } from "../../lib/api.ts";
import { useAction, useList } from "../../lib/data.ts";
import { useBoot } from "../../app/boot.tsx";
import { Dialog } from "../../components/Dialog.tsx";
import { Field, RefPicker, Select } from "../../components/fields.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Button, More, Note, Segmented } from "../../components/ui.tsx";
import { Icon } from "../../components/Icons.tsx";
import { SlotFinder } from "../clinic/BookDialog.tsx";
import { Facts, firstName, isRadiologist, isTreatingDoctor, numOrNull, numText, type Appt, type AncVisit, type Preg, type Provider, type Service, type Slot, type VisitRow } from "./kit.tsx";

const errorOf = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

/** Field errors from the server go beside their field; the rest under the form. */
function useErrors() {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  return {
    errors,
    formError,
    clear: () => (setErrors({}), setFormError(null)),
    set: (field: string, message: string) => setErrors({ [field]: message }),
    fail: (err: unknown, fields: string[], fallback: string) => {
      if (err instanceof ApiError && err.field && fields.includes(err.field)) setErrors({ [err.field]: err.message });
      else setFormError(errorOf(err, fallback));
    },
  };
}

function FormError({ text }: { text: string | null }) {
  return text ? (
    <p className="form-error" role="alert">
      {text}
    </p>
  ) : null;
}

// ---------- Her week and due date, worked out as you type ----------

/** The week, trimester and due date a last period (or a dating scan's due date) gives, today. */
export function DueDateBox({ lmp, eddScan, today }: { lmp: string; eddScan: string; today: string }) {
  if (lmp && lmp > today)
    return (
      <div className="og-calc" data-state="bad" aria-live="polite">
        <p>The last period can't be in the future. Check the date.</p>
      </div>
    );
  const d = lmp || eddScan ? datesOf({ lmp: lmp || null, edd_scan: eddScan || null }, today) : null;
  if (!d)
    return (
      <div className="og-calc" aria-live="polite">
        <p className="muted">Type the first day of her last period to see her week and due date.</p>
      </div>
    );
  const late = d.days > 320;
  return (
    <div className="og-calc" data-state={late ? "warn" : undefined} aria-live="polite">
      <span className="og-calc__weeks" aria-hidden="true">
        <strong>{d.short}</strong>
        <span>weeks</span>
      </span>
      <div className="og-calc__text">
        <p>
          <strong>{d.label}</strong> today, in the {["", "first", "second", "third"][d.trimester]} trimester.
        </p>
        <p>
          Due <strong>{formatDate(d.edd, { weekday: true })}</strong>, {d.by === "scan" ? "from the dating scan" : "280 days after her last period"}.
        </p>
        {late && <p className="og-calc__warn">That's more than 45 weeks ago. Check the date, or record how the pregnancy ended.</p>}
        <span className="og-calc__bar" aria-hidden="true">
          <span style={{ inlineSize: `${Math.min(100, d.progress * 100)}%` }} />
        </span>
      </div>
    </div>
  );
}

// ---------- Registering or changing a pregnancy ----------

export function PregnancyDialog({ open, onClose, patient, existing }: { open: boolean; onClose: () => void; patient?: { id: string; name: string }; existing?: Rec<Preg> }) {
  const title = existing ? `Change ${existing.data.patient_name}'s pregnancy` : patient ? `Register ${patient.name}'s pregnancy` : "Register a pregnancy";
  return (
    <Dialog open={open} onClose={onClose} title={title} size="large">
      {open && <PregnancyForm patient={patient} existing={existing} onClose={onClose} />}
    </Dialog>
  );
}

function PregnancyForm({ patient, existing, onClose }: { patient?: { id: string; name: string }; existing?: Rec<Preg>; onClose: () => void }) {
  const boot = useBoot();
  const nav = useNavigate();
  const toast = useToast();
  const base = useId();
  const e = existing?.data;
  const [patientId, setPatientId] = useState(patient?.id ?? e?.patient_id ?? "");
  const [lmp, setLmp] = useState(e?.lmp ?? "");
  const [eddScan, setEddScan] = useState(e?.edd_scan ?? "");
  const [g, setG] = useState({ gravida: numText(e?.gravida), para: numText(e?.para), living: numText(e?.living), abortions: numText(e?.abortions) });
  const [blood, setBlood] = useState(e?.blood_group ?? "");
  const [rh, setRh] = useState(e?.rh ?? "");
  const [risks, setRisks] = useState<string[]>(e?.risks ?? []);
  const [riskNote, setRiskNote] = useState(e?.risk_note ?? "");
  const [doctorId, setDoctorId] = useState(e?.doctor_id ?? "");
  const [birthPlan, setBirthPlan] = useState(e?.birth_plan ?? "");
  const [weekly, setWeekly] = useState(e?.weekly ?? false);
  const err = useErrors();
  const providers = useList<Provider>("provider", { limit: 100 });
  const doctors = (providers.data?.items ?? []).filter(isTreatingDoctor);
  const save = useAction((b: Record<string, unknown>) => (existing ? patch<Rec<Preg>>(`/obgyn/pregnancies/${existing.id}`, b) : post<Rec<Preg>>("/obgyn/pregnancies", b)));
  const id = (k: string) => `${base}-${k}`;

  const submit = async () => {
    err.clear();
    if (!existing && !patientId) return err.set("patient_id", "Choose the patient.");
    if (!lmp && !eddScan) return err.set("lmp", "Give the first day of her last period, or the due date from the dating scan.");
    if (lmp && lmp > boot.today) return err.set("lmp", "The last period can't be in the future.");
    if (mentionsFoetalSex(birthPlan) || mentionsFoetalSex(riskNote)) return err.set(mentionsFoetalSex(birthPlan) ? "birth_plan" : "risk_note", SEX_REFUSED);
    const body = {
      ...(existing ? {} : { patient_id: patientId }),
      lmp,
      edd_scan: eddScan,
      gravida: numOrNull(g.gravida),
      para: numOrNull(g.para),
      living: numOrNull(g.living),
      abortions: numOrNull(g.abortions),
      blood_group: blood,
      rh,
      risks,
      risk_note: riskNote.trim(),
      doctor_id: doctorId,
      birth_plan: birthPlan.trim(),
      weekly,
    };
    try {
      const r = await save.mutateAsync(body);
      if (existing) toast("Pregnancy details saved");
      else {
        toast(`Pregnancy registered: ${r.data.anc_no}, due ${formatDate(r.data.edd, { weekday: true })}`);
        nav(`/pregnancies/${r.id}`);
      }
      onClose();
    } catch (x) {
      err.fail(x, ["patient_id", "lmp", "edd_scan", "gravida", "para", "living", "abortions", "doctor_id", "birth_plan", "risk_note"], "Couldn't save the pregnancy.");
    }
  };

  const count = (k: keyof typeof g, label: string) => (
    <div className="field">
      <label className="field__label" htmlFor={id(k)}>
        {label}
      </label>
      <input id={id(k)} inputMode="numeric" value={g[k]} onChange={(ev) => setG({ ...g, [k]: ev.target.value.replace(/[^\d]/g, "") })} />
    </div>
  );

  return (
    <form
      className="dialog__body"
      onSubmit={(ev) => {
        ev.preventDefault();
        void submit();
      }}
    >
      <div className="form-grid">
        {!existing &&
          (patient ? (
            <div className="field field--read" data-wide>
              <span className="field__label">Patient</span>
              <span className="og-strong">{patient.name}</span>
            </div>
          ) : (
            <Field label="Patient" id={id("patient")} error={err.errors.patient_id} required wide>
              <RefPicker id={id("patient")} entity="patient" value={patientId} onChange={(v) => setPatientId(v)} placeholder="Search by name, mobile or patient no." autoFocus />
            </Field>
          ))}
        <Field label="First day of her last period" id={id("lmp")} error={err.errors.lmp} hint="Her due date is 280 days after it.">
          <input id={id("lmp")} type="date" value={lmp} max={boot.today} aria-describedby={err.errors.lmp ? `${id("lmp")}-err` : `${id("lmp")}-hint`} onChange={(ev) => setLmp(ev.target.value)} />
        </Field>
        <Field label="Due date from the dating scan" id={id("edd")} error={err.errors.edd_scan} hint="Only when the scan gives a different date. It's used instead.">
          <input id={id("edd")} type="date" value={eddScan} aria-describedby={`${id("edd")}-hint`} onChange={(ev) => setEddScan(ev.target.value)} />
        </Field>
        <div className="field" data-wide>
          <DueDateBox lmp={lmp} eddScan={eddScan} today={boot.today} />
        </div>
        <fieldset className="field og-fieldset" data-wide>
          <legend className="field__label">Her pregnancies so far</legend>
          <div className="og-gpla">
            {count("gravida", "Pregnancies, this one included")}
            {count("para", "Births after 28 weeks")}
            {count("living", "Living children")}
            {count("abortions", "Miscarriages or abortions")}
          </div>
        </fieldset>
        <Field label="Blood group" id={id("blood")}>
          <Select id={id("blood")} value={blood} options={BLOOD_GROUPS} onChange={setBlood} placeholder="Not known yet" />
        </Field>
        <Field label="Rh" id={id("rh")}>
          <Select id={id("rh")} value={rh} options={RH} onChange={setRh} placeholder="Not known yet" />
        </Field>
        <div className="field" data-wide>
          <span className="field__label" id={id("risks")}>
            Risk flags
          </span>
          <div className="chips" role="group" aria-labelledby={id("risks")} aria-describedby={id("risks-hint")}>
            {RISKS.map((o) => {
              const on = risks.includes(o.value);
              return (
                <button key={o.value} type="button" className="chip" aria-pressed={on} onClick={() => setRisks(on ? risks.filter((x) => x !== o.value) : [...risks, o.value])}>
                  {on && <Icon name="check" />}
                  {o.label}
                </button>
              );
            })}
          </div>
          <p className="field__hint" id={id("risks-hint")}>
            Rh negative, twins and an age of 35 or more on the due date are flagged on their own. Flags are for the doctor's review, not a diagnosis.
          </p>
        </div>
        <Field label="About the risks" id={id("riskNote")} error={err.errors.risk_note} wide>
          <input id={id("riskNote")} value={riskNote} maxLength={300} placeholder="For example: caesarean in 2023" onChange={(ev) => setRiskNote(ev.target.value)} />
        </Field>
        <Field label="Her doctor" id={id("doctor")} error={err.errors.doctor_id} hint={existing ? undefined : "Leave it, and the clinic's obstetrician is chosen."}>
          <select id={id("doctor")} value={doctorId} onChange={(ev) => setDoctorId(ev.target.value)}>
            <option value="">{existing ? "Choose a doctor" : "The clinic's obstetrician"}</option>
            {doctors.map((p) => (
              <option key={p.id} value={p.id}>
                {p.data.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="field og-more" data-wide>
          <More label="More details (birth plan, week-by-week notes)" open={!!(e?.birth_plan || e?.weekly) || !!err.errors.birth_plan}>
            <div className="form-grid">
              <Field label="Birth plan" id={id("plan")} error={err.errors.birth_plan} wide>
                <textarea id={id("plan")} rows={3} value={birthPlan} maxLength={4000} placeholder="What she hopes for, and who'll be with her" onChange={(ev) => setBirthPlan(ev.target.value)} />
              </Field>
              <div className="field" data-wide>
                <label className="check">
                  <input type="checkbox" checked={weekly} onChange={(ev) => setWeekly(ev.target.checked)} aria-describedby={id("weekly-hint")} />
                  <span>Week-by-week notes on WhatsApp</span>
                </label>
                <p className="field__hint" id={id("weekly-hint")}>
                  Only when she has asked for them. Each message just says a note is waiting on her page.
                </p>
              </div>
            </div>
          </More>
        </div>
      </div>
      <FormError text={err.formError} />
      <div className="dialog__actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" busy={save.isPending}>
          {existing ? "Save changes" : "Register the pregnancy"}
        </Button>
      </div>
    </form>
  );
}

// ---------- An antenatal visit ----------

export interface VisitTarget {
  id: string;
  patient_name: string;
  lmp: string;
  edd_scan: string;
  doctor: string;
}

export function VisitDialog({ open, onClose, pregnancy, existing, limit }: { open: boolean; onClose: () => void; pregnancy: VisitTarget; existing?: VisitRow | null; limit: { sys: number; dia: number } }) {
  return (
    <Dialog open={open} onClose={onClose} title={existing ? `Change the visit on ${formatDate(existing.data.date, { noYear: true })}` : `Visit for ${pregnancy.patient_name}`} size="large">
      {open && <VisitForm pregnancy={pregnancy} existing={existing ?? null} limit={limit} onClose={onClose} />}
    </Dialog>
  );
}

function VisitForm({ pregnancy, existing, limit, onClose }: { pregnancy: VisitTarget; existing: VisitRow | null; limit: { sys: number; dia: number }; onClose: () => void }) {
  const boot = useBoot();
  const toast = useToast();
  const nav = useNavigate();
  const base = useId();
  const v = existing?.data;
  const [f, setF] = useState({
    date: v?.date ?? boot.today,
    weight: numText(v?.weight),
    sys: numText(v?.bp_sys),
    dia: numText(v?.bp_dia),
    fundal: numText(v?.fundal_height),
    fhr: numText(v?.fhr),
    presentation: v?.presentation ?? "",
    swelling: v?.swelling || "none",
    protein: v?.urine_protein ?? "",
    sugar: v?.urine_sugar ?? "",
    notes: v?.notes ?? "",
    next: v?.next_visit ?? "",
    provider: v?.provider_id ?? boot.me?.link_id ?? "",
  });
  const set = (k: keyof typeof f) => (val: string) => setF({ ...f, [k]: val });
  const err = useErrors();
  const providers = useList<Provider>("provider", { limit: 100 });
  const save = useAction<Record<string, unknown>, { visit: Rec<AncVisit>; flag: { title: string } | null }>((b) =>
    existing ? patch<Rec<AncVisit>>(`/r/anc_visit/${existing.id}`, b).then((visit) => ({ visit, flag: null })) : post<{ visit: Rec<AncVisit>; flag: { title: string } | null }>("/obgyn/visits", { pregnancy_id: pregnancy.id, ...b }),
  );
  const id = (k: string) => `${base}-${k}`;
  const sys = numOrNull(f.sys);
  const dia = numOrNull(f.dia);
  const high = bpHigh(sys, dia, limit);
  const upsideDown = sys !== null && dia !== null && dia >= sys;
  const week = datesOf({ lmp: pregnancy.lmp || null, edd_scan: pregnancy.edd_scan || null }, f.date || boot.today)?.short ?? "";
  const first = firstName(pregnancy.patient_name);

  const submit = async () => {
    err.clear();
    if (!f.date || f.date > boot.today) return err.set("date", "A visit can't be recorded for a day still to come.");
    if (upsideDown) return err.set("bp_dia", "The lower number must be less than the upper one.");
    if (mentionsFoetalSex(f.notes)) return err.set("notes", SEX_REFUSED);
    const body = {
      date: f.date,
      weight: numOrNull(f.weight),
      bp_sys: sys,
      bp_dia: dia,
      fundal_height: numOrNull(f.fundal),
      fhr: numOrNull(f.fhr),
      presentation: f.presentation,
      swelling: f.swelling,
      urine_protein: f.protein,
      urine_sugar: f.sugar,
      notes: f.notes.trim(),
      next_visit: f.next,
      provider_id: f.provider,
    };
    try {
      const r = await save.mutateAsync(body);
      if (r.flag) toast(`Saved. Blood pressure ${sys}/${dia} is at or over the clinic's limit, so it's gone to ${pregnancy.doctor || "her doctor"} to review.`, "info", { label: "Open Needs a person", run: () => nav("/queue") });
      else toast(existing ? "Visit saved" : `Visit saved for ${first}${week ? ` at ${week} weeks` : ""}`);
      onClose();
    } catch (x) {
      err.fail(x, ["date", "weight", "bp_sys", "bp_dia", "fundal_height", "fhr", "notes", "next_visit"], "Couldn't save the visit.");
    }
  };

  const numberField = (k: keyof typeof f, label: string, field: string, unit?: string, wide?: boolean) => (
    <Field label={label} id={id(k)} error={err.errors[field]} wide={wide}>
      <span className={unit ? "suffix-input" : undefined}>
        <input id={id(k)} inputMode="decimal" value={f[k]} aria-invalid={err.errors[field] ? true : undefined} onChange={(ev) => set(k)(ev.target.value.replace(/[^\d.]/g, ""))} />
        {unit && <span aria-hidden="true">{unit}</span>}
      </span>
    </Field>
  );

  return (
    <form
      className="dialog__body"
      onSubmit={(ev) => {
        ev.preventDefault();
        void submit();
      }}
    >
      <p className="og-lead">
        {week ? (
          f.date === boot.today ? (
            <>
              {first} is <strong>{week} weeks</strong> today.
            </>
          ) : (
            <>
              {first} was <strong>{week} weeks</strong> on {formatDate(f.date, { weekday: true, noYear: true })}.
            </>
          )
        ) : null}{" "}
        Fill in what was checked and leave the rest empty.
      </p>
      <div className="form-grid">
        <Field label="Date of the visit" id={id("date")} error={err.errors.date}>
          <input id={id("date")} type="date" value={f.date} max={boot.today} onChange={(ev) => set("date")(ev.target.value)} />
        </Field>
        {numberField("weight", "Weight", "weight", "kg")}
        <div className="field" data-wide data-error={err.errors.bp_dia || err.errors.bp_sys ? true : undefined}>
          <span className="field__label" id={id("bp")}>
            Blood pressure
          </span>
          <div className="og-bp" role="group" aria-labelledby={id("bp")}>
            <label className="og-bp__part">
              <span className="sr-only">Upper number</span>
              <input inputMode="numeric" value={f.sys} placeholder="Upper" aria-invalid={err.errors.bp_sys ? true : undefined} onChange={(ev) => set("sys")(ev.target.value.replace(/[^\d]/g, ""))} />
            </label>
            <span aria-hidden="true" className="og-bp__slash">
              /
            </span>
            <label className="og-bp__part">
              <span className="sr-only">Lower number</span>
              <input inputMode="numeric" value={f.dia} placeholder="Lower" aria-invalid={err.errors.bp_dia || upsideDown ? true : undefined} onChange={(ev) => set("dia")(ev.target.value.replace(/[^\d]/g, ""))} />
            </label>
            <span className="og-bp__unit">mmHg</span>
          </div>
          {(err.errors.bp_dia || err.errors.bp_sys) && (
            <p className="field__error" role="alert">
              {err.errors.bp_dia || err.errors.bp_sys}
            </p>
          )}
          <div aria-live="polite">
            {high && !upsideDown ? (
              <Note tone="bad" icon="alert">
                {sys ?? "?"}/{dia ?? "?"} is at or over the clinic's limit of {limit.sys}/{limit.dia}. When you save, it goes to {pregnancy.doctor || "her doctor"} in Needs a person to review. It's a flag, not a diagnosis.
              </Note>
            ) : (
              <p className="field__hint">
                The clinic's limit is {limit.sys}/{limit.dia}: readings at or over it go to her doctor.
              </p>
            )}
          </div>
        </div>
        {numberField("fundal", "Fundal height", "fundal_height", "cm")}
        {numberField("fhr", "Baby's heartbeat", "fhr", "bpm")}
        <Field label="Urine protein" id={id("protein")}>
          <Select id={id("protein")} value={f.protein} options={URINE} onChange={set("protein")} placeholder="Not checked" />
        </Field>
        <Field label="Swelling" id={id("swelling")}>
          <Select id={id("swelling")} value={f.swelling} options={SWELLING} onChange={set("swelling")} required />
        </Field>
        <Field label="Notes" id={id("notes")} error={err.errors.notes} wide>
          <textarea id={id("notes")} rows={3} value={f.notes} maxLength={8000} placeholder="How she's feeling, the baby's movements, advice given" onChange={(ev) => set("notes")(ev.target.value)} />
        </Field>
        <div className="field og-more" data-wide>
          <More label="More details (presentation, urine sugar, next visit, seen by)" open={!!(v?.presentation || v?.urine_sugar || v?.next_visit)}>
            <div className="form-grid">
              <Field label="Presentation" id={id("presentation")}>
                <Select id={id("presentation")} value={f.presentation} options={PRESENTATIONS} onChange={set("presentation")} placeholder="Not checked" />
              </Field>
              <Field label="Urine sugar" id={id("sugar")}>
                <Select id={id("sugar")} value={f.sugar} options={URINE} onChange={set("sugar")} placeholder="Not checked" />
              </Field>
              <Field label="Next visit" id={id("next")} error={err.errors.next_visit}>
                <input id={id("next")} type="date" value={f.next} min={boot.today} onChange={(ev) => set("next")(ev.target.value)} />
              </Field>
              <Field label="Seen by" id={id("provider")}>
                <select id={id("provider")} value={f.provider} onChange={(ev) => set("provider")(ev.target.value)}>
                  <option value="">Not recorded</option>
                  {(providers.data?.items ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.data.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </More>
        </div>
      </div>
      <FormError text={err.formError} />
      <div className="dialog__actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" busy={save.isPending}>
          Save the visit
        </Button>
      </div>
    </form>
  );
}

// ---------- The outcome ----------

export function OutcomeDialog({ open, onClose, pregnancy }: { open: boolean; onClose: () => void; pregnancy: { id: string; patient_name: string } }) {
  return (
    <Dialog open={open} onClose={onClose} title={`How ${firstName(pregnancy.patient_name)}'s pregnancy ended`} size="medium">
      {open && <OutcomeForm pregnancy={pregnancy} onClose={onClose} />}
    </Dialog>
  );
}

function OutcomeForm({ pregnancy, onClose }: { pregnancy: { id: string; patient_name: string }; onClose: () => void }) {
  const boot = useBoot();
  const toast = useToast();
  const base = useId();
  const [status, setStatus] = useState<"delivered" | "ended">("delivered");
  const [date, setDate] = useState(boot.today);
  const [delivery, setDelivery] = useState("normal");
  const [babies, setBabies] = useState("1");
  const [weight, setWeight] = useState("");
  const [note, setNote] = useState("");
  const err = useErrors();
  const save = useAction((b: Record<string, unknown>) => post<Rec<Preg>>(`/obgyn/pregnancies/${pregnancy.id}/outcome`, b));
  const id = (k: string) => `${base}-${k}`;
  const first = firstName(pregnancy.patient_name);

  const submit = async () => {
    err.clear();
    if (!date || date > boot.today) return err.set("date", "Give the date, today or earlier.");
    if (status === "ended" && mentionsFoetalSex(note)) return err.set("note", SEX_REFUSED);
    try {
      await save.mutateAsync({ status, date, ...(status === "delivered" ? { delivery, babies: numOrNull(babies) ?? 1, baby_weight: numOrNull(weight) } : {}), note: note.trim() });
      toast(status === "delivered" ? `Birth recorded for ${first}. Her postnatal check is now in the schedule, about six weeks on.` : `Recorded that ${first}'s pregnancy ended`);
      onClose();
    } catch (x) {
      err.fail(x, ["status", "date", "delivery", "babies", "baby_weight"], "Couldn't record the outcome.");
    }
  };

  return (
    <form
      className="dialog__body"
      onSubmit={(ev) => {
        ev.preventDefault();
        void submit();
      }}
    >
      <div className="field">
        <span className="field__label">What happened</span>
        <Segmented
          label="What happened"
          value={status}
          onChange={setStatus}
          options={[
            { value: "delivered", label: "She gave birth" },
            { value: "ended", label: "It ended early" },
          ]}
        />
      </div>
      <div className="form-grid">
        <Field label={status === "delivered" ? "Date of the birth" : "Date it ended"} id={id("date")} error={err.errors.date}>
          <input id={id("date")} type="date" value={date} max={boot.today} onChange={(ev) => setDate(ev.target.value)} />
        </Field>
        {status === "delivered" && (
          <>
            <Field label="Delivery" id={id("delivery")} error={err.errors.delivery}>
              <Select id={id("delivery")} value={delivery} options={DELIVERY_TYPES} onChange={setDelivery} required />
            </Field>
            <Field label="Babies born" id={id("babies")} error={err.errors.babies}>
              <input id={id("babies")} inputMode="numeric" value={babies} onChange={(ev) => setBabies(ev.target.value.replace(/[^\d]/g, ""))} />
            </Field>
            <Field label="Baby's weight" id={id("weight")} error={err.errors.baby_weight}>
              <span className="suffix-input">
                <input id={id("weight")} inputMode="numeric" value={weight} placeholder="3100" onChange={(ev) => setWeight(ev.target.value.replace(/[^\d]/g, ""))} />
                <span aria-hidden="true">grams</span>
              </span>
            </Field>
          </>
        )}
        <Field label="Notes on the outcome" id={id("note")} error={err.errors.note} wide>
          <textarea id={id("note")} rows={3} value={note} maxLength={4000} placeholder={status === "delivered" ? "How mother and baby are" : "What happened, and the follow-up"} onChange={(ev) => setNote(ev.target.value)} />
        </Field>
      </div>
      {status === "delivered" && <p className="muted small">Her schedule moves on to the postnatal check, about six weeks after the birth.</p>}
      <FormError text={err.formError} />
      <div className="dialog__actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" busy={save.isPending}>
          Save the outcome
        </Button>
      </div>
    </form>
  );
}

// ---------- Booking a step of the schedule ----------

export interface StepToBook {
  name: string;
  kind: StepKind;
  service_id: string;
  window: { from: string; to: string };
  next_due?: string | null;
  every?: number | null;
  window_label?: string;
  weeks_label?: string;
}

/** "Book the anomaly scan", "Book the next visit". */
export function bookLabel(step: { name: string; kind: StepKind; every?: number | null }): string {
  if (step.kind === "visit" && step.every) return "Book the next visit";
  const n = step.name.trim();
  const lower = /^[A-Z][a-z]+\b/.test(n) && !/^(Tdap|Pap|Td)\b/.test(n) ? n[0]!.toLowerCase() + n.slice(1) : n;
  return `Book the ${lower}`;
}

export function BookStepDialog({ open, onClose, step, patient, doctorId }: { open: boolean; onClose: () => void; step: StepToBook | null; patient: { id: string; name: string }; doctorId?: string }) {
  return (
    <Dialog open={open && !!step} onClose={onClose} title={step ? `${bookLabel(step)} for ${firstName(patient.name)}` : "Book"} size="large">
      {open && step && <BookStep step={step} patient={patient} doctorId={doctorId} onClose={onClose} />}
    </Dialog>
  );
}

function BookStep({ step, patient, doctorId, onClose }: { step: StepToBook; patient: { id: string; name: string }; doctorId?: string; onClose: () => void }) {
  const boot = useBoot();
  const toast = useToast();
  const nav = useNavigate();
  const base = useId();
  const providers = useList<Provider>("provider", { limit: 100 });
  const services = useList<Service>("treatment", { limit: 300 });
  const all = (providers.data?.items ?? []).filter((p) => p.data.active !== false);
  const svc = services.data?.items.find((t) => t.id === step.service_id);
  // Who gives it: the ones the service names, else by kind (scans with the radiologist, tests and vaccines with the nurse).
  const named = svc?.data.providers?.length ? all.filter((p) => svc.data.providers!.includes(p.id)) : [];
  const byKind = step.kind === "scan" ? all.filter(isRadiologist) : step.kind === "test" || step.kind === "vaccine" ? all.filter((p) => p.data.specialty === "nurse") : all.filter((p) => isTreatingDoctor(p));
  const pool = named.length ? named : byKind.length ? byKind : all;
  const mine = doctorId && pool.some((p) => p.id === doctorId) ? doctorId : "";
  const [who, setWho] = useState<string | null>(null);
  const providerId = who ?? mine;
  const opens = step.next_due && step.next_due > step.window.from ? step.next_due : step.window.from;
  const [day, setDay] = useState(opens > boot.today ? opens : boot.today);
  const [chosen, setChosen] = useState<Slot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const book = useAction((s: Slot) => post<Rec<Appt>>("/clinic/appointments", { patient_id: patient.id, provider_id: s.provider_id, chair_id: s.chair_id ?? "", treatment_id: step.service_id || undefined, start: s.start, source: "staff" }));
  const nameOf = (pid: string) => all.find((p) => p.id === pid)?.data.name ?? "";
  // A step whose weeks have already gone is said once, up front; otherwise a time after its weeks gets a note.
  const ended = !step.every && step.window.to < boot.today;
  const late = !!chosen && !ended && !step.every && chosen.start.slice(0, 10) > step.window.to;
  const label = bookLabel(step);

  const what: ReactNode[] = [
    step.window_label ? <span key="w">{step.window_label}</span> : null,
    step.weeks_label ? <span key="k">{step.weeks_label}</span> : null,
    svc ? <span key="s">{`${svc.data.name}, ${fmtDuration(svc.data.duration)}, ${money(svc.data.price)}`}</span> : null,
  ].filter(Boolean);

  return (
    <div className="dialog__body">
      {what.length > 0 && (
        <p>
          <Facts items={what} />
        </p>
      )}
      {!step.service_id && <Note>This step has no service linked in Settings, so it's booked as a 30-minute consultation.</Note>}
      {ended && <Note tone="warn">Its weeks ended on {formatDate(step.window.to, { weekday: true, noYear: true })}, so book the soonest time that suits her, if the doctor still wants it done.</Note>}
      {pool.length > 1 ? (
        <div className="field og-who">
          <label className="field__label" htmlFor={`${base}-who`}>
            Who with
          </label>
          <select
            id={`${base}-who`}
            value={providerId}
            onChange={(ev) => {
              setWho(ev.target.value);
              setChosen(null);
            }}
          >
            <option value="">Anyone who gives it</option>
            {pool.map((p) => (
              <option key={p.id} value={p.id}>
                {p.data.name}
                {p.id === doctorId ? " (her doctor)" : ""}
              </option>
            ))}
          </select>
        </div>
      ) : pool[0] ? (
        <p className="muted">With {pool[0].data.name}.</p>
      ) : null}
      <SlotFinder
        day={day}
        onDay={(d) => {
          setDay(d);
          setChosen(null);
        }}
        today={boot.today}
        treatmentId={step.service_id || undefined}
        minutes={svc?.data.duration}
        providerId={providerId || undefined}
        providers={all}
        selected={chosen}
        onPick={(s) => {
          setChosen(s);
          setError(null);
        }}
      />
      <p className="og-chosen" aria-live="polite">
        {chosen ? (
          <>
            Chosen: <strong>{formatDate(chosen.start.slice(0, 10), { weekday: true, noYear: true })} at {formatTime(chosen.start)}</strong> with {nameOf(chosen.provider_id)}
          </>
        ) : (
          <span className="muted">Choose a free time, then book it.</span>
        )}
      </p>
      {late && <Note tone="warn">That's after this step's weeks end, on {formatDate(step.window.to, { weekday: true, noYear: true })}. Book it anyway if the doctor agrees.</Note>}
      <FormError text={error} />
      <div className="dialog__actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="primary"
          icon="calendar"
          busy={book.isPending}
          disabled={!chosen}
          onClick={async () => {
            if (!chosen) return;
            setError(null);
            try {
              const a = await book.mutateAsync(chosen);
              const when = `${formatDate(chosen.start.slice(0, 10), { weekday: true, noYear: true })} at ${formatTime(chosen.start)}`;
              toast(`Booked ${firstName(patient.name)}: ${a.data.treatment_name || step.name}, ${when}`, "info", { label: "Show in calendar", run: () => nav(`/calendar?day=${chosen.start.slice(0, 10)}&appt=${a.id}`) });
              onClose();
            } catch (x) {
              setError(errorOf(x, "Couldn't book it."));
            }
          }}
        >
          {label}
        </Button>
      </div>
    </div>
  );
}
