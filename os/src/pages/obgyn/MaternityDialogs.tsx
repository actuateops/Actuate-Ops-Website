// The maternity home's dialogs: admitting a patient to a free bed (with a
// package billed as a draft and the deposit taken on it), moving her to
// another bed, taking a deposit, and discharging her with the summary the
// clinic's template fills in (a doctor can write their own).

import { useEffect, useId, useState } from "react";
import { useNavigate } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { formatDate, formatTime } from "../../../shared/dates.ts";
import { money } from "../../../shared/format.ts";
import { ADMIT_REASONS } from "../../../shared/products/obgyn/entities.ts";
import { mentionsFoetalSex } from "../../../shared/products/obgyn/pregnancy.ts";
import { api, patch, post } from "../../lib/api.ts";
import { useAction, useApi, useList } from "../../lib/data.ts";
import { useBoot } from "../../app/boot.tsx";
import { Dialog } from "../../components/Dialog.tsx";
import { Field, MoneyInput, RefPicker, Select } from "../../components/fields.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Button, Loading, Note } from "../../components/ui.tsx";
import { firstName, isTreatingDoctor, optionsOf, useAccess, useNow, type Admission, type BedBoard, type Invoice, type Provider, type Service } from "./kit.tsx";

const errorOf = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);
const MODES = optionsOf("payment", "mode");

/** Packages an admission can carry: deliveries and procedures (private room days are billed at discharge). */
export const packagesOf = (services: Rec<Service>[]) => services.filter((t) => t.data.active !== false && ["delivery", "procedure"].includes(t.data.category) && !/private room/i.test(t.data.name));

/** "Ward bed 1", "Labour room"; the kind in brackets only when the name doesn't say it ("Bed 7 (ward)"). */
const bedOption = (b: { name: string; kind_label: string }) => (b.name.toLowerCase().includes(b.kind_label.toLowerCase()) ? b.name : `${b.name} (${b.kind_label.toLowerCase()})`);

const packageFor = (reason: string, list: Rec<Service>[]) =>
  reason === "delivery" ? list.find((t) => /normal/i.test(t.data.name)) : reason === "caesarean" ? list.find((t) => /caesarean/i.test(t.data.name)) : reason === "surgery" ? list.find((t) => t.data.category === "procedure") : undefined;

// ---------- Admitting ----------

export function AdmitDialog({ open, onClose, patient, bed, pregnancyId }: { open: boolean; onClose: () => void; patient?: { id: string; name: string }; bed?: string; pregnancyId?: string }) {
  return (
    <Dialog open={open} onClose={onClose} title={patient ? `Admit ${patient.name}` : "Admit a patient"} size="large">
      {open && <AdmitForm patient={patient} bed={bed} pregnancyId={pregnancyId} onClose={onClose} />}
    </Dialog>
  );
}

function AdmitForm({ patient, bed: presetBed, pregnancyId, onClose }: { patient?: { id: string; name: string }; bed?: string; pregnancyId?: string; onClose: () => void }) {
  const a = useAccess();
  const now = useNow();
  const nav = useNavigate();
  const toast = useToast();
  const base = useId();
  const board = useApi<BedBoard>("/obgyn/beds");
  const services = useList<Service>("treatment", { limit: 300 });
  const providers = useList<Provider>("provider", { limit: 100 });
  const [patientId, setPatientId] = useState(patient?.id ?? "");
  const [bed, setBed] = useState(presetBed ?? "");
  const [reason, setReason] = useState("delivery");
  const [at, setAt] = useState(now.at);
  const [doctor, setDoctor] = useState("");
  const [pkg, setPkg] = useState<string | null>(null);
  const [deposit, setDeposit] = useState<number | null>(null);
  const [mode, setMode] = useState("upi");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const save = useAction((b: Record<string, unknown>) => post<{ admission: Rec<Admission>; invoice: Rec<Invoice> | null; payment: unknown }>("/obgyn/admissions", b));
  const id = (k: string) => `${base}-${k}`;
  const free = (board.data?.beds ?? []).filter((b) => b.free);
  const packages = packagesOf(services.data?.items ?? []);
  const packageId = pkg ?? packageFor(reason, packages)?.id ?? "";
  const chosenPkg = packages.find((t) => t.id === packageId);
  const bedId = bed || free[0]?.id || "";
  const doctors = (providers.data?.items ?? []).filter(isTreatingDoctor);

  if (board.isLoading) return <Loading label="Finding free beds" />;
  if (board.data && !board.data.beds.length)
    return (
      <div className="dialog__body">
        <Note tone="warn">The maternity home has no beds yet. The owner adds them in Settings, Clinic.</Note>
        <div className="dialog__actions">
          <Button onClick={onClose}>Close</Button>
        </div>
      </div>
    );

  return (
    <form
      className="dialog__body"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        if (!patientId) return setError("Choose the patient.");
        if (!bedId) return setError("Every bed is taken. Discharge or move someone first.");
        try {
          const r = await save.mutateAsync({
            patient_id: patientId,
            bed: bedId,
            reason,
            admitted_at: at,
            doctor_id: doctor,
            package_id: packageId,
            ...(pregnancyId ? { pregnancy_id: pregnancyId } : {}),
            ...(a.billEdit && packageId && deposit ? { deposit, deposit_mode: mode } : {}),
            notes: notes.trim(),
          });
          const bedName = free.find((b) => b.id === bedId)?.name ?? "the bed";
          toast(`Admitted ${firstName(r.admission.data.patient_name)} to ${bedName}${r.invoice ? `. The package is on a draft bill${deposit && a.billEdit ? ", with the deposit taken" : ""}.` : ""}`);
          onClose();
          nav(`/maternity/${r.admission.id}`);
        } catch (err) {
          setError(errorOf(err, "Couldn't admit her."));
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
          <Field label="Patient" id={id("p")} required wide>
            <RefPicker id={id("p")} entity="patient" value={patientId} onChange={(v) => setPatientId(v)} placeholder="Search by name, mobile or patient no." autoFocus />
          </Field>
        )}
        <Field label="Bed" id={id("bed")} required hint={free.length ? `${free.length} of ${board.data?.counts.total ?? free.length} beds free.` : undefined}>
          <select id={id("bed")} value={bedId} onChange={(e) => setBed(e.target.value)} aria-describedby={`${id("bed")}-hint`}>
            {!free.length && <option value="">Every bed is taken</option>}
            {free.map((b) => (
              <option key={b.id} value={b.id}>
                {bedOption(b)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Reason" id={id("reason")}>
          <Select
            id={id("reason")}
            value={reason}
            options={ADMIT_REASONS}
            required
            onChange={(v) => {
              setReason(v);
              setPkg(null);
            }}
          />
        </Field>
        <Field label="Admitted" id={id("at")}>
          <input id={id("at")} type="datetime-local" value={at} max={`${now.date}T23:59`} onChange={(e) => setAt(e.target.value)} />
        </Field>
        <Field label="Doctor" id={id("doctor")}>
          <select id={id("doctor")} value={doctor} onChange={(e) => setDoctor(e.target.value)}>
            <option value="">Her own doctor</option>
            {doctors.map((p) => (
              <option key={p.id} value={p.id}>
                {p.data.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Package" id={id("pkg")} wide hint={chosenPkg ? `${money(chosenPkg.data.price)}, billed as a draft bill when she's admitted.` : "Without one, nothing is billed now."}>
          <select id={id("pkg")} value={packageId} onChange={(e) => setPkg(e.target.value)} aria-describedby={`${id("pkg")}-hint`}>
            <option value="">No package</option>
            {packages.map((t) => (
              <option key={t.id} value={t.id}>
                {t.data.name} ({money(t.data.price)})
              </option>
            ))}
          </select>
        </Field>
        {a.billEdit && packageId && (
          <>
            <Field label="Deposit taken now" id={id("dep")} hint="Recorded as a payment on the package's bill.">
              <MoneyInput id={id("dep")} value={deposit} onChange={setDeposit} placeholder="20000" describedBy={`${id("dep")}-hint`} />
            </Field>
            <Field label="Paid by" id={id("mode")}>
              <Select id={id("mode")} value={mode} options={MODES} onChange={setMode} required />
            </Field>
          </>
        )}
        {!a.billEdit && packageId && (
          <p className="field muted small" data-wide>
            The front desk takes the deposit from her admission's page.
          </p>
        )}
        {/* How she came in is clinical, so it's for the clinical roles to write (and read on her admission). */}
        {a.clinical && (
          <Field label="Notes" id={id("notes")} wide>
            <textarea id={id("notes")} rows={2} value={notes} maxLength={4000} placeholder="How she came in" onChange={(e) => setNotes(e.target.value)} />
          </Field>
        )}
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog__actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" busy={save.isPending} disabled={!free.length}>
          Admit her
        </Button>
      </div>
    </form>
  );
}

// ---------- Moving beds ----------

export function MoveBedDialog({ admission, onClose }: { admission: Rec<Admission> | null; onClose: () => void }) {
  return (
    <Dialog open={!!admission} onClose={onClose} title={admission ? `Move ${admission.data.patient_name} to another bed` : "Move"} size="small">
      {admission && <MoveBed admission={admission} onClose={onClose} />}
    </Dialog>
  );
}

function MoveBed({ admission, onClose }: { admission: Rec<Admission>; onClose: () => void }) {
  const toast = useToast();
  const base = useId();
  const board = useApi<BedBoard>("/obgyn/beds");
  const [bed, setBed] = useState("");
  const [error, setError] = useState<string | null>(null);
  const move = useAction((b: string) => post<Rec<Admission>>(`/obgyn/admissions/${admission.id}/move`, { bed: b }));
  const free = (board.data?.beds ?? []).filter((b) => b.free);
  const current = board.data?.beds.find((b) => b.id === admission.data.bed);
  const to = bed || free[0]?.id || "";
  if (board.isLoading) return <Loading label="Finding free beds" />;
  return (
    <form
      className="dialog__body"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        if (!to) return setError("There's no free bed to move her to.");
        try {
          await move.mutateAsync(to);
          toast(`${firstName(admission.data.patient_name)} moved to ${free.find((b) => b.id === to)?.name ?? "the new bed"}`);
          onClose();
        } catch (err) {
          setError(errorOf(err, "Couldn't move her."));
        }
      }}
    >
      <p className="muted">{current ? `Her bed now: ${current.name}.` : ""} The bed she leaves is free straight away.</p>
      <Field label="Move to" id={`${base}-bed`}>
        <select id={`${base}-bed`} value={to} onChange={(e) => setBed(e.target.value)}>
          {!free.length && <option value="">No bed is free</option>}
          {free.map((b) => (
            <option key={b.id} value={b.id}>
              {bedOption(b)}
            </option>
          ))}
        </select>
      </Field>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog__actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" busy={move.isPending} disabled={!free.length}>
          Move her
        </Button>
      </div>
    </form>
  );
}

// ---------- A deposit ----------

export function DepositDialog({ admission, onClose }: { admission: Rec<Admission> | null; onClose: () => void }) {
  return (
    <Dialog open={!!admission} onClose={onClose} title={admission ? `Take a deposit from ${admission.data.patient_name}` : "Deposit"} size="small">
      {admission && <Deposit admission={admission} onClose={onClose} />}
    </Dialog>
  );
}

function Deposit({ admission, onClose }: { admission: Rec<Admission>; onClose: () => void }) {
  const toast = useToast();
  const base = useId();
  const services = useList<Service>("treatment", { limit: 300 });
  const packages = packagesOf(services.data?.items ?? []);
  const [pkg, setPkg] = useState(admission.data.package_id || "");
  const [amount, setAmount] = useState<number | null>(null);
  const [mode, setMode] = useState("upi");
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string | null>(null);
  const save = useAction(async (b: { amount: number; mode: string; reference: string }) => {
    if (!admission.data.package_id) await patch(`/r/admission/${admission.id}`, { package_id: pkg });
    return post(`/obgyn/admissions/${admission.id}/deposit`, b);
  });
  return (
    <form
      className="dialog__body"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        if (!pkg) return setError("Choose her package first: the deposit is taken on its bill.");
        if (!amount || amount <= 0) return setError("Give the amount.");
        try {
          await save.mutateAsync({ amount, mode, reference: reference.trim() });
          toast(`Deposit of ${money(amount)} recorded for ${firstName(admission.data.patient_name)}`);
          onClose();
        } catch (err) {
          setError(errorOf(err, "Couldn't record the deposit."));
        }
      }}
    >
      {!admission.data.package_id && (
        <Field label="Her package" id={`${base}-pkg`} hint="The deposit goes on the package's bill, made now as a draft.">
          <select id={`${base}-pkg`} value={pkg} onChange={(e) => setPkg(e.target.value)} aria-describedby={`${base}-pkg-hint`}>
            <option value="">Choose a package</option>
            {packages.map((t) => (
              <option key={t.id} value={t.id}>
                {t.data.name} ({money(t.data.price)})
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field label="Amount" id={`${base}-amt`}>
        <MoneyInput id={`${base}-amt`} value={amount} onChange={setAmount} />
      </Field>
      <Field label="Paid by" id={`${base}-mode`}>
        <Select id={`${base}-mode`} value={mode} options={MODES} onChange={setMode} required />
      </Field>
      <Field label="Reference (optional)" id={`${base}-ref`} hint="The UPI or card reference, for the receipt.">
        <input id={`${base}-ref`} value={reference} maxLength={60} onChange={(e) => setReference(e.target.value)} />
      </Field>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog__actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" busy={save.isPending}>
          Record the deposit
        </Button>
      </div>
    </form>
  );
}

// ---------- Discharge ----------

export function DischargeDialog({ admission, onClose }: { admission: Rec<Admission> | null; onClose: () => void }) {
  return (
    <Dialog open={!!admission} onClose={onClose} title={admission ? `Discharge ${admission.data.patient_name}` : "Discharge"} size="large">
      {admission && <Discharge admission={admission} onClose={onClose} />}
    </Dialog>
  );
}

function Discharge({ admission, onClose }: { admission: Rec<Admission>; onClose: () => void }) {
  const a = useAccess();
  const boot = useBoot();
  const now = useNow();
  const nav = useNavigate();
  const toast = useToast();
  const base = useId();
  const [at, setAt] = useState(now.at);
  const [summary, setSummary] = useState<string | null>(null);
  const [edited, setEdited] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The summary as it will read when she leaves at this time ("Discharged: Mon 30 Nov at 1:27 pm", her days in).
  // Only for the roles that read consultations: the front desk discharges without seeing it.
  const draft = useApi<{ summary: string; saved: string | null }>(a.notes ? `/obgyn/admissions/${admission.id}/summary?at=${encodeURIComponent(at)}` : null);
  useEffect(() => {
    // Follows the discharge time until the doctor starts writing in it.
    if (draft.data && !edited) setSummary(draft.data.saved || draft.data.summary);
  }, [draft.data, edited]);
  const go = useAction((b: { discharged_at: string; summary?: string }) => post<{ admission: Rec<Admission>; extra_invoice: Rec<Invoice> | null }>(`/obgyn/admissions/${admission.id}/discharge`, b));
  const first = firstName(admission.data.patient_name);
  const since = admission.data.admitted_at;
  return (
    <form
      className="dialog__body"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        if (!at || at < since) return setError("The discharge time must be after she was admitted.");
        // Untouched, the server fills the template in at the discharge time itself; changed, the doctor's words are kept.
        const own = a.notesEdit && edited && summary !== null && summary.trim() !== (draft.data?.summary ?? "").trim() ? summary.trim() : undefined;
        if (own && mentionsFoetalSex(own) && admission.data.reason !== "delivery" && admission.data.reason !== "caesarean") return setError("The summary can't mention the baby's sex before the birth. Take it out and try again.");
        try {
          const r = await go.mutateAsync({ discharged_at: at, ...(own ? { summary: own } : {}) });
          toast(
            `${first} is discharged and her bed is free${r.extra_invoice ? ". Her private room days are on a draft bill." : "."}`,
            "info",
            r.extra_invoice ? { label: "Open the bill", run: () => nav(`/billing/${r.extra_invoice!.id}`) } : undefined,
          );
          onClose();
        } catch (err) {
          setError(errorOf(err, "Couldn't discharge her."));
        }
      }}
    >
      <p className="muted">
        Admitted {formatDate(since.slice(0, 10), { weekday: true, noYear: since.slice(0, 4) === boot.today.slice(0, 4) })} at {formatTime(since)}. Discharging frees her bed and saves the summary with her admission.
      </p>
      <Field label="Discharged" id={`${base}-at`}>
        <input id={`${base}-at`} type="datetime-local" value={at} min={since} onChange={(e) => setAt(e.target.value)} />
      </Field>
      {a.notes && draft.isLoading && summary === null ? (
        <Loading label="Filling in the summary" />
      ) : a.notesEdit ? (
        <Field label="Discharge summary" id={`${base}-sum`} wide hint="Filled in from her records with the clinic's template (Settings, Clinic). Add the condition at discharge, medicines and advice before she goes.">
          <textarea
            id={`${base}-sum`}
            className="og-template"
            rows={16}
            value={summary ?? ""}
            maxLength={12000}
            aria-describedby={`${base}-sum-hint`}
            onChange={(e) => {
              setEdited(true);
              setSummary(e.target.value);
            }}
          />
        </Field>
      ) : (
        <>
          <Note>Only a doctor writes the discharge summary. Discharge her now and the summary from the clinic's template is saved; the doctor can add to it afterwards.</Note>
          {a.notes && draft.data && <pre className="og-summary">{draft.data.summary}</pre>}
        </>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog__actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" busy={go.isPending}>
          Discharge her
        </Button>
      </div>
    </form>
  );
}

/** Saves a doctor's changes to a discharged admission's summary. */
export function useSaveSummary(id: string) {
  return useAction((summary: string) => api(`/r/admission/${id}`, { method: "PATCH", json: { summary } }));
}
