// Lab tests and vaccines: ordering a test, marking the sample taken,
// entering a result (abnormal goes to the doctor), a doctor marking it seen,
// and recording a vaccine as given. The next step for a test sits in a slot
// of its own width, so a list of tests lines up and never jumps.

import { useId, useState } from "react";
import type { Rec } from "../../../shared/schema.ts";
import { formatDate } from "../../../shared/dates.ts";
import { LAB_TESTS, VACCINES } from "../../../shared/products/obgyn/entities.ts";
import { post } from "../../lib/api.ts";
import { useAction } from "../../lib/data.ts";
import { useBoot } from "../../app/boot.tsx";
import { Dialog } from "../../components/Dialog.tsx";
import { Field, RefPicker, Select } from "../../components/fields.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, KeyValues } from "../../components/ui.tsx";
import { firstName, numOrNull, useAccess, type Lab, type LabRow, type Vax } from "./kit.tsx";

const errorOf = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

// ---------- Ordering a test ----------

export function OrderTestDialog({ open, onClose, patient }: { open: boolean; onClose: () => void; patient?: { id: string; name: string } }) {
  return (
    <Dialog open={open} onClose={onClose} title={patient ? `Order a test for ${patient.name}` : "Order a test"} size="medium">
      {open && <OrderTest patient={patient} onClose={onClose} />}
    </Dialog>
  );
}

function OrderTest({ patient, onClose }: { patient?: { id: string; name: string }; onClose: () => void }) {
  const boot = useBoot();
  const toast = useToast();
  const base = useId();
  const [patientId, setPatientId] = useState(patient?.id ?? "");
  const [test, setTest] = useState("");
  const [lab, setLab] = useState("");
  const [sampled, setSampled] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const save = useAction((b: Record<string, unknown>) => post<Rec<Lab>>("/obgyn/labs", b));
  return (
    <form
      className="dialog__body"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        if (!patientId) return setError("Choose the patient.");
        if (!test) return setError("Choose the test.");
        try {
          const r = await save.mutateAsync({ patient_id: patientId, test, date: boot.today, lab: lab.trim(), ...(sampled ? { sample_on: boot.today } : {}) });
          toast(`${LAB_TESTS.find((t) => t.value === test)?.label ?? "Test"} ordered for ${firstName(r.data.patient_name)}${sampled ? ", sample taken" : ""}`);
          onClose();
        } catch (err) {
          setError(errorOf(err, "Couldn't order the test."));
        }
      }}
    >
      <div className="form-grid">
        {patient ? (
          <div className="field field--read" data-wide>
            <span className="field__label">Patient</span>
            <span className="og-strong">{patient.name}</span>
          </div>
        ) : (
          <Field label="Patient" id={`${base}-p`} required wide>
            <RefPicker id={`${base}-p`} entity="patient" value={patientId} onChange={(v) => setPatientId(v)} placeholder="Search by name, mobile or patient no." autoFocus />
          </Field>
        )}
        <Field label="Test" id={`${base}-t`} required>
          <Select id={`${base}-t`} value={test} options={LAB_TESTS} onChange={setTest} />
        </Field>
        <Field label="Lab" id={`${base}-l`} hint="Where the sample goes, if not the clinic's own.">
          <input id={`${base}-l`} value={lab} maxLength={120} onChange={(e) => setLab(e.target.value)} />
        </Field>
        <div className="field" data-wide>
          <label className="check">
            <input type="checkbox" checked={sampled} onChange={(e) => setSampled(e.target.checked)} />
            <span>The sample was taken today</span>
          </label>
        </div>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog__actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" busy={save.isPending}>
          Order the test
        </Button>
      </div>
    </form>
  );
}

// ---------- A result ----------

export function ResultDialog({ lab, onClose }: { lab: LabRow | null; onClose: () => void }) {
  return (
    <Dialog open={!!lab} onClose={onClose} title={lab ? `${lab.test_label} for ${lab.data.patient_name}` : "Result"} size="medium">
      {lab && <ResultForm key={lab.id} lab={lab} onClose={onClose} />}
    </Dialog>
  );
}

function ResultForm({ lab, onClose }: { lab: LabRow; onClose: () => void }) {
  const boot = useBoot();
  const toast = useToast();
  const base = useId();
  const l = lab.data;
  const [result, setResult] = useState(l.result);
  const [value, setValue] = useState(l.value === null || l.value === undefined ? "" : String(l.value));
  const [unit, setUnit] = useState(l.unit);
  const [abnormal, setAbnormal] = useState(l.abnormal);
  const [on, setOn] = useState(l.result_on || boot.today);
  const [error, setError] = useState<string | null>(null);
  const save = useAction((b: Record<string, unknown>) => post<Rec<Lab>>(`/obgyn/labs/${lab.id}/result`, b));
  return (
    <form
      className="dialog__body"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        if (!result.trim() && numOrNull(value) === null) return setError("Write the result, or its value.");
        try {
          await save.mutateAsync({ result: result.trim(), value: numOrNull(value), unit: unit.trim(), abnormal, result_on: on });
          toast(abnormal ? `Result saved and sent to the doctor: ${firstName(l.patient_name)}'s ${lab.test_label.toLowerCase()} is marked abnormal.` : `Result saved for ${firstName(l.patient_name)}`);
          onClose();
        } catch (err) {
          setError(errorOf(err, "Couldn't save the result."));
        }
      }}
    >
      <KeyValues
        items={[
          ["Ordered", formatDate(l.date, { weekday: true, noYear: l.date.slice(0, 4) === boot.today.slice(0, 4) })],
          ["Sample taken", l.sample_on ? formatDate(l.sample_on, { weekday: true, noYear: l.sample_on.slice(0, 4) === boot.today.slice(0, 4) }) : null],
          ["Lab", l.lab || null],
        ]}
      />
      <div className="form-grid">
        <Field label="Result" id={`${base}-r`} wide>
          <textarea id={`${base}-r`} rows={3} value={result} maxLength={4000} placeholder="As the report gives it" onChange={(e) => setResult(e.target.value)} />
        </Field>
        <Field label="Value (optional)" id={`${base}-v`}>
          <input id={`${base}-v`} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d.]/g, ""))} />
        </Field>
        <Field label="Unit" id={`${base}-u`}>
          <input id={`${base}-u`} value={unit} maxLength={20} placeholder="g/dL, mg/dL, mIU/L" onChange={(e) => setUnit(e.target.value)} />
        </Field>
        <Field label="Result in on" id={`${base}-d`}>
          <input id={`${base}-d`} type="date" value={on} max={boot.today} onChange={(e) => setOn(e.target.value)} />
        </Field>
        <div className="field" data-wide>
          <label className="check">
            <input type="checkbox" checked={abnormal} onChange={(e) => setAbnormal(e.target.checked)} aria-describedby={`${base}-a`} />
            <span>Abnormal: send it to the doctor</span>
          </label>
          <p className="field__hint" id={`${base}-a`}>
            It goes to her doctor in Needs a person and stays on Today until a doctor marks it seen.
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
        <Button type="submit" variant="primary" busy={save.isPending}>
          Save the result
        </Button>
      </div>
    </form>
  );
}

// ---------- A test's next step ----------

/** The next step for a test: Sample taken, Enter the result, Mark as seen (a doctor's), in fixed slots. */
export function LabActions({ lab, onResult }: { lab: LabRow; onResult: (l: LabRow) => void }) {
  const a = useAccess();
  const boot = useBoot();
  const toast = useToast();
  const sample = useAction(() => post(`/obgyn/labs/${lab.id}/result`, { sample_on: boot.today }));
  const seen = useAction(() => post(`/obgyn/labs/${lab.id}/review`));
  const s = lab.data.status;
  const who = firstName(lab.data.patient_name);
  const run = async (m: typeof sample, said: string) => {
    try {
      await m.mutateAsync(undefined);
      toast(said);
    } catch (err) {
      toast(errorOf(err, "That didn't work."), "error");
    }
  };
  if (!a.labsEdit) return null;
  // Seen by the doctor: nothing left to do, so no empty slots (a phone's stacked row then has no "Next step" line).
  if (s === "reviewed") return null;
  return (
    <div className="dn-acts og-acts">
      <span className="dn-acts__main">
        {s === "ordered" && (
          <Button size="small" busy={sample.isPending} aria-label={`Sample taken: ${who}'s ${lab.test_label.toLowerCase()}`} onClick={(e) => (e.stopPropagation(), void run(sample, `Sample taken for ${who}'s ${lab.test_label.toLowerCase()}`))}>
            Sample taken
          </Button>
        )}
        {s === "sample" && (
          <Button size="small" variant="primary" aria-label={`Enter the result: ${who}'s ${lab.test_label.toLowerCase()}`} onClick={(e) => (e.stopPropagation(), onResult(lab))}>
            Enter the result
          </Button>
        )}
        {s === "result" && a.doctor && (
          <Button size="small" variant={lab.data.abnormal ? "primary" : "secondary"} busy={seen.isPending} aria-label={`Mark ${who}'s ${lab.test_label.toLowerCase()} as seen by the doctor`} onClick={(e) => (e.stopPropagation(), void run(seen, `Marked as seen by the doctor${lab.data.abnormal ? `. ${who}'s item in Needs a person is closed.` : ""}`))}>
            Mark as seen
          </Button>
        )}
      </span>
      <span className="dn-acts__side">
        {(s === "ordered" || s === "result") && (
          <Button size="small" variant="quiet" aria-label={`${s === "result" ? "Change" : "Enter"} the result: ${who}'s ${lab.test_label.toLowerCase()}`} onClick={(e) => (e.stopPropagation(), onResult(lab))}>
            {s === "result" ? "Change" : "Result"}
          </Button>
        )}
      </span>
    </div>
  );
}

// ---------- Vaccines ----------

/** A vaccine due now: from the schedule (Tdap in pregnancy), or a dose recorded as due (HPV). */
export interface VaccineDue {
  source: "schedule" | "dose";
  id?: string;
  pregnancy_id: string;
  patient_id: string;
  patient_name: string;
  vaccine: string;
  vaccine_label: string;
  dose?: number | null;
  status: string;
  due_by: string;
  due_label: string;
  week_label?: string;
  booked?: { start: string } | null;
}

/** A dose recorded for a day still to come (the second HPV dose, six months on): coming up, not due yet. */
export const isLater = (v: VaccineDue, today: string) => v.source === "dose" && !!v.due_by && v.due_by > today;

/** A due vaccine's status, with a dot like every other status: overdue, booked, due, or later (its day hasn't come). */
export function VaccineDueBadge({ status, later }: { status: string; later?: boolean }) {
  if (status === "overdue")
    return (
      <Badge tone="bad" dot>
        Overdue
      </Badge>
    );
  if (status === "booked")
    return (
      <Badge tone="info" dot>
        Booked
      </Badge>
    );
  if (later) return <Badge>Later</Badge>;
  return (
    <Badge tone="warn" dot>
      Due
    </Badge>
  );
}

export function GivenDialog({ due, onClose }: { due: VaccineDue | null; onClose: () => void }) {
  return (
    <Dialog open={!!due} onClose={onClose} title={due ? `${due.vaccine_label}${due.dose ? `, dose ${due.dose}` : ""} for ${due.patient_name}` : "Vaccine"} size="small">
      {due && <Given key={`${due.patient_id}-${due.vaccine}`} due={due} onClose={onClose} />}
    </Dialog>
  );
}

function Given({ due, onClose }: { due: VaccineDue; onClose: () => void }) {
  const boot = useBoot();
  const toast = useToast();
  const base = useId();
  const [on, setOn] = useState(boot.today);
  const [batch, setBatch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const save = useAction((b: { given_on: string; batch: string }) =>
    due.source === "dose" && due.id ? post<{ vaccine: Rec<Vax>; next: Rec<Vax> | null }>(`/obgyn/vaccines/${due.id}/given`, b) : post<{ vaccine: Rec<Vax>; next: Rec<Vax> | null }>("/obgyn/vaccines", { patient_id: due.patient_id, vaccine: due.vaccine, pregnancy_id: due.pregnancy_id, dose: due.dose ?? 1, ...b }),
  );
  return (
    <form
      className="dialog__body"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        if (!on || on > boot.today) return setError("Give the date it was given, today or earlier.");
        try {
          const r = await save.mutateAsync({ given_on: on, batch: batch.trim() });
          toast(r.next ? `Recorded. The next ${due.vaccine_label} dose is due on ${formatDate(r.next.data.due_on, { noYear: true })}.` : `${due.vaccine_label} recorded as given to ${firstName(due.patient_name)}`);
          onClose();
        } catch (err) {
          setError(errorOf(err, "Couldn't record it."));
        }
      }}
    >
      <p className="muted">Due {due.due_label}.</p>
      <Field label="Given on" id={`${base}-on`}>
        <input id={`${base}-on`} type="date" value={on} max={boot.today} onChange={(e) => setOn(e.target.value)} />
      </Field>
      <Field label="Batch no." id={`${base}-b`} hint="From the vial, for the record.">
        <input id={`${base}-b`} value={batch} maxLength={40} autoComplete="off" onChange={(e) => setBatch(e.target.value)} />
      </Field>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog__actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" busy={save.isPending}>
          Record as given
        </Button>
      </div>
    </form>
  );
}

export function RecordVaccineDialog({ open, onClose, patient }: { open: boolean; onClose: () => void; patient?: { id: string; name: string } }) {
  return (
    <Dialog open={open} onClose={onClose} title={patient ? `Record a vaccine for ${patient.name}` : "Record a vaccine"} size="medium">
      {open && <RecordVaccine patient={patient} onClose={onClose} />}
    </Dialog>
  );
}

function RecordVaccine({ patient, onClose }: { patient?: { id: string; name: string }; onClose: () => void }) {
  const boot = useBoot();
  const toast = useToast();
  const base = useId();
  const [patientId, setPatientId] = useState(patient?.id ?? "");
  const [vaccine, setVaccine] = useState("");
  const [dose, setDose] = useState("1");
  const [on, setOn] = useState(boot.today);
  const [batch, setBatch] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const save = useAction((b: Record<string, unknown>) => post<{ vaccine: Rec<Vax>; next: Rec<Vax> | null }>("/obgyn/vaccines", b));
  return (
    <form
      className="dialog__body"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        if (!patientId) return setError("Choose the patient.");
        if (!vaccine) return setError("Choose the vaccine.");
        if (!on || on > boot.today) return setError("Give the date it was given, today or earlier.");
        try {
          const r = await save.mutateAsync({ patient_id: patientId, vaccine, dose: numOrNull(dose) ?? 1, given_on: on, batch: batch.trim(), notes: notes.trim() });
          toast(r.next ? `Recorded. The next dose is due on ${formatDate(r.next.data.due_on, { noYear: true })}.` : "Vaccine recorded");
          onClose();
        } catch (err) {
          setError(errorOf(err, "Couldn't record it."));
        }
      }}
    >
      <div className="form-grid">
        {patient ? (
          <div className="field field--read" data-wide>
            <span className="field__label">Patient</span>
            <span className="og-strong">{patient.name}</span>
          </div>
        ) : (
          <Field label="Patient" id={`${base}-p`} required wide>
            <RefPicker id={`${base}-p`} entity="patient" value={patientId} onChange={(v) => setPatientId(v)} placeholder="Search by name, mobile or patient no." autoFocus />
          </Field>
        )}
        <Field label="Vaccine" id={`${base}-v`} required>
          <Select id={`${base}-v`} value={vaccine} options={VACCINES} onChange={setVaccine} />
        </Field>
        <Field label="Dose" id={`${base}-d`}>
          <input id={`${base}-d`} inputMode="numeric" value={dose} onChange={(e) => setDose(e.target.value.replace(/[^\d]/g, ""))} />
        </Field>
        <Field label="Given on" id={`${base}-on`}>
          <input id={`${base}-on`} type="date" value={on} max={boot.today} onChange={(e) => setOn(e.target.value)} />
        </Field>
        <Field label="Batch no." id={`${base}-b`}>
          <input id={`${base}-b`} value={batch} maxLength={40} autoComplete="off" onChange={(e) => setBatch(e.target.value)} />
        </Field>
        <Field label="Notes" id={`${base}-n`} wide>
          <input id={`${base}-n`} value={notes} maxLength={300} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </div>
      <p className="muted small">After a first HPV dose, the second is put in as due six months later.</p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog__actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" busy={save.isPending}>
          Record the vaccine
        </Button>
      </div>
    </form>
  );
}
