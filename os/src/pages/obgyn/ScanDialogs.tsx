// Adding a scan (a scan in pregnancy gets its Form F straight away, and the
// dialog then says what the form still needs), and a scan's report: the
// findings and, optionally, the report file. Neither has a place for the
// baby's sex, and text that states it is refused before it's sent.

import { useId, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { formatDate, formatMonth } from "../../../shared/dates.ts";
import { SCAN_TYPES } from "../../../shared/products/obgyn/entities.ts";
import { mentionsFoetalSex, SEX_REFUSED } from "../../../shared/products/obgyn/pregnancy.ts";
import { ApiError, post, upload } from "../../lib/api.ts";
import { useAction, useList } from "../../lib/data.ts";
import { useBoot } from "../../app/boot.tsx";
import { Dialog } from "../../components/Dialog.tsx";
import { Field, RefPicker, Select } from "../../components/fields.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, KeyValues, Note } from "../../components/ui.tsx";
import { Icon } from "../../components/Icons.tsx";
import { Code, firstName, isRadiologist, type FormF, type Provider, type Scan, type ScanRow } from "./kit.tsx";

const NO_SEX = "Never the baby's sex: the PCPNDT Act forbids recording it, and it won't be saved.";

// ---------- Adding a scan ----------

export function AddScanDialog({ open, onClose, patient, pregnancyId, type }: { open: boolean; onClose: () => void; patient?: { id: string; name: string }; pregnancyId?: string; type?: string }) {
  return (
    <Dialog open={open} onClose={onClose} title={patient ? `Add a scan for ${patient.name}` : "Add a scan"} size="large">
      {open && <AddScan patient={patient} pregnancyId={pregnancyId} type={type} onClose={onClose} />}
    </Dialog>
  );
}

function AddScan({ patient, pregnancyId, type: preset, onClose }: { patient?: { id: string; name: string }; pregnancyId?: string; type?: string; onClose: () => void }) {
  const boot = useBoot();
  const nav = useNavigate();
  const base = useId();
  const providers = useList<Provider>("provider", { limit: 100 });
  const all = (providers.data?.items ?? []).filter((p) => p.data.active !== false);
  const radiologists = all.filter(isRadiologist);
  const [patientId, setPatientId] = useState(patient?.id ?? "");
  const [patientName, setPatientName] = useState(patient?.name ?? "");
  const [type, setType] = useState(preset ?? "");
  const [date, setDate] = useState(boot.today);
  const [provider, setProvider] = useState<string | null>(null);
  const [self, setSelf] = useState(false);
  const [referredBy, setReferredBy] = useState("");
  const [relative, setRelative] = useState("");
  const [findings, setFindings] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState<{ scan: Rec<Scan>; form_f: Rec<FormF> | null } | null>(null);
  const save = useAction((b: Record<string, unknown>) => post<{ scan: Rec<Scan>; form_f: Rec<FormF> | null }>("/obgyn/scans", b));
  const id = (k: string) => `${base}-${k}`;
  // Done by: the signed-in doctor when they scan, else the radiologist.
  const mine = boot.me?.link_id && all.some((p) => p.id === boot.me?.link_id && isRadiologist(p)) ? boot.me.link_id : "";
  const doneBy = provider ?? (mine || radiologists[0]?.id || "");

  if (done) {
    const f = done.form_f;
    const missing = f?.data.missing ?? [];
    return (
      <div className="dialog__body og-done">
        <p className="og-done__title">
          <Icon name="check" />
          Scan added for {done.scan.data.patient_name}
        </p>
        <p>
          {SCAN_TYPES.find((t) => t.value === done.scan.data.type)?.label ?? "Scan"} on {formatDate(done.scan.data.date, { weekday: true, noYear: true })}
          {done.scan.data.week ? `, at ${done.scan.data.week} weeks` : ""}.
        </p>
        {f ? (
          <Note tone={missing.length ? "warn" : "good"} icon={missing.length ? "alert" : "check"}>
            <p>
              Form F <Code value={f.data.ref_no} label="Form F number" /> is in {formatMonth(f.data.month)}'s register.
              {missing.length ? " It's incomplete until it has:" : " It's complete."}
            </p>
            {missing.length > 0 && (
              <ul className="og-missing">
                {missing.map((m) => (
                  <li key={m.field}>{m.label}</li>
                ))}
              </ul>
            )}
          </Note>
        ) : (
          <p className="muted">No Form F: she has no ongoing pregnancy on the clinic's records, so this scan isn't one the PCPNDT register needs.</p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Close</Button>
          {f && (
            <Button
              variant="primary"
              icon="arrowRight"
              onClick={() => {
                onClose();
                nav(`/scans/form-f/${f.id}`);
              }}
            >
              {missing.length ? "Finish the Form F" : "Open the Form F"}
            </Button>
          )}
        </div>
      </div>
    );
  }

  const submit = async () => {
    setErrors({});
    setFormError(null);
    if (!patientId) return setErrors({ patient_id: "Choose the patient." });
    if (!type) return setErrors({ type: "Choose the scan." });
    if (!date || date > boot.today) return setErrors({ date: "Give the date it was done, today or earlier." });
    if (mentionsFoetalSex(findings)) return setErrors({ findings: SEX_REFUSED });
    try {
      const r = await save.mutateAsync({ patient_id: patientId, ...(pregnancyId ? { pregnancy_id: pregnancyId } : {}), type, date, provider_id: doneBy, referred_by: self ? "Self" : referredBy.trim(), relative: relative.trim(), findings: findings.trim() });
      setDone(r);
    } catch (err) {
      if (err instanceof ApiError && err.field && ["patient_id", "pregnancy_id", "type", "date", "findings"].includes(err.field)) setErrors({ [err.field === "pregnancy_id" ? "type" : err.field]: err.message });
      else setFormError(err instanceof Error ? err.message : "Couldn't add the scan.");
    }
  };

  return (
    <form
      className="dialog__body"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <Note>A scan in pregnancy gets its Form F straight away, numbered in this month's PCPNDT register, with what's known filled in from her records.</Note>
      <div className="form-grid">
        {patient ? (
          <div className="field field--read" data-wide>
            <span className="field__label">Patient</span>
            <span className="og-strong">{patient.name}</span>
          </div>
        ) : (
          <Field label="Patient" id={id("patient")} error={errors.patient_id} required wide>
            <RefPicker
              id={id("patient")}
              entity="patient"
              value={patientId}
              onChange={(v, title) => {
                setPatientId(v);
                setPatientName(title);
              }}
              placeholder="Search by name, mobile or patient no."
              autoFocus
            />
          </Field>
        )}
        <Field label="Scan" id={id("type")} error={errors.type} required hint="Dating, NT, anomaly and growth scans belong to her pregnancy.">
          <Select id={id("type")} value={type} options={SCAN_TYPES} onChange={setType} describedBy={`${id("type")}-hint`} />
        </Field>
        <Field label="Date" id={id("date")} error={errors.date}>
          <input id={id("date")} type="date" value={date} max={boot.today} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Done by" id={id("by")}>
          <select id={id("by")} value={doneBy} onChange={(e) => setProvider(e.target.value)}>
            <option value="">Not recorded yet</option>
            {[...radiologists, ...all.filter((p) => !isRadiologist(p))].map((p) => (
              <option key={p.id} value={p.id}>
                {p.data.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Husband's or father's name" id={id("rel")} hint="Form F asks for it.">
          <input id={id("rel")} value={relative} maxLength={120} autoComplete="off" onChange={(e) => setRelative(e.target.value)} />
        </Field>
        <div className="field" data-wide>
          <label className="check">
            <input type="checkbox" checked={self} onChange={(e) => setSelf(e.target.checked)} />
            <span>She came on her own (self-referral)</span>
          </label>
        </div>
        {!self && (
          <Field label="Referred by" id={id("ref")} wide hint="The doctor's name and address, as Form F asks.">
            <input id={id("ref")} value={referredBy} maxLength={200} placeholder={`For example: Dr Meera Kulkarni, ${boot.brand.name}`} onChange={(e) => setReferredBy(e.target.value)} />
          </Field>
        )}
        <Field label="Findings (optional now)" id={id("findings")} error={errors.findings} wide hint={NO_SEX}>
          <textarea id={id("findings")} rows={4} value={findings} maxLength={8000} placeholder="Write the report now, or later from the scan list" onChange={(e) => setFindings(e.target.value)} />
        </Field>
      </div>
      {formError && (
        <p className="form-error" role="alert">
          {formError}
        </p>
      )}
      <div className="dialog__actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" busy={save.isPending}>
          {patientName ? `Add ${firstName(patientName)}'s scan` : "Add the scan"}
        </Button>
      </div>
    </form>
  );
}

// ---------- A scan's report ----------

export function ScanReportDialog({ scan, onClose, canEdit }: { scan: ScanRow | null; onClose: () => void; canEdit: boolean }) {
  return (
    <Dialog open={!!scan} onClose={onClose} title={scan ? `${scan.type_label} for ${scan.data.patient_name}` : "Scan"} size="large">
      {scan && <ScanReport key={scan.id} scan={scan} onClose={onClose} canEdit={canEdit} />}
    </Dialog>
  );
}

function ScanReport({ scan, onClose, canEdit }: { scan: ScanRow; onClose: () => void; canEdit: boolean }) {
  const boot = useBoot();
  const toast = useToast();
  const base = useId();
  const s = scan.data;
  const [findings, setFindings] = useState(s.findings);
  const [file, setFile] = useState<File | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const save = useAction(async () => {
    let report_file: string | undefined;
    if (file) {
      const form = new FormData();
      form.append("file", file);
      form.append("entity", "scan");
      form.append("entity_id", scan.id);
      report_file = (await upload<{ id: string }>("/files", form)).id;
    }
    return post<Rec<Scan>>(`/obgyn/scans/${scan.id}/report`, { findings: findings.trim(), ...(report_file ? { report_file } : {}) });
  });
  const f = scan.form_f;

  const facts = (
    <KeyValues
      items={[
        ["Date", `${formatDate(s.date, { weekday: true, noYear: s.date.slice(0, 4) === boot.today.slice(0, 4) })}${s.week ? `, at ${s.week} weeks` : ""}`],
        ["Done by", scan.doctor || null],
        ["Referred by", s.referred_by ? (/^self$/i.test(s.referred_by) ? "She came on her own" : s.referred_by) : null],
        [
          "Form F",
          f ? (
            <span className="og-ff">
              <Link to={`/scans/form-f/${f.id}`} className="dn-plainlink">
                {f.ref_no}
              </Link>
              {f.status === "complete" ? (
                <Badge tone="good" dot>
                  Complete
                </Badge>
              ) : (
                <Badge tone="warn" dot>
                  Incomplete: {f.missing.length} to add
                </Badge>
              )}
            </span>
          ) : null,
        ],
        [
          "Report file",
          s.report_file ? (
            <a href={`/api/files/${s.report_file}`} target="_blank" rel="noopener" className="dn-plainlink">
              Open the report file
            </a>
          ) : null,
        ],
      ]}
    />
  );

  if (!canEdit)
    return (
      <div className="dialog__body">
        {facts}
        <div>
          <p className="dn-subhead">Findings</p>
          {s.findings ? <p className="og-text">{s.findings}</p> : <p className="muted">The report isn't written yet.</p>}
        </div>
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
        if (!findings.trim() && !file) return setError("Write the findings, or attach the report file.");
        if (mentionsFoetalSex(findings)) return setError(SEX_REFUSED);
        try {
          await save.mutateAsync(undefined);
          toast(`Report saved for ${firstName(s.patient_name)}'s ${scan.type_label.toLowerCase()}`);
          onClose();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Couldn't save the report.");
        }
      }}
    >
      {facts}
      <Field label="Findings" id={`${base}-findings`} hint={NO_SEX} wide>
        <textarea id={`${base}-findings`} rows={6} value={findings} maxLength={8000} aria-describedby={`${base}-findings-hint`} onChange={(e) => setFindings(e.target.value)} />
      </Field>
      <div className="field">
        <span className="field__label" id={`${base}-file-label`}>
          {s.report_file ? "Replace the report file (optional)" : "Report file (optional)"}
        </span>
        {/* The browser's own file box, behind a button in the app's style. */}
        <input ref={picker} type="file" accept="application/pdf,image/*" hidden aria-labelledby={`${base}-file-label`} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <div className="og-file">
          <Button icon="upload" aria-describedby={`${base}-file-hint`} onClick={() => picker.current?.click()}>
            {file ? "Choose another file" : "Choose a file"}
          </Button>
          {file ? (
            <span className="og-file__name">
              {file.name}
              <Button
                size="small"
                variant="quiet"
                aria-label={`Remove ${file.name}`}
                onClick={() => {
                  setFile(null);
                  if (picker.current) picker.current.value = "";
                }}
              >
                Remove
              </Button>
            </span>
          ) : (
            <span className="muted small">No file chosen</span>
          )}
        </div>
        <p className="field__hint" id={`${base}-file-hint`}>
          A PDF or photo of the printed report, kept with the scan.
        </p>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog__actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" busy={save.isPending}>
          Save the report
        </Button>
      </div>
    </form>
  );
}
