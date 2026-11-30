// One Form F, as the PCPNDT Act lays it out: the woman (section A), the
// pregnancy and the procedure (section B) and the two declarations (section
// C), with what's still missing listed beside it (above it on a narrow
// screen) and checked again as you type. For a role that may fill it in,
// each missing part is a button that takes you to it. The form has no
// place for the baby's sex.

import { useId, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import type { Option, Rec } from "../../../shared/schema.ts";
import { optionLabel } from "../../../shared/schema.ts";
import { formatDate, formatMonth } from "../../../shared/dates.ts";
import { phone as fmtPhone, plural } from "../../../shared/format.ts";
import { SCAN_TYPES } from "../../../shared/products/obgyn/entities.ts";
import { formFMissing, mentionsFoetalSex, SEX_REFUSED } from "../../../shared/products/obgyn/pregnancy.ts";
import { patch, post } from "../../lib/api.ts";
import { useAction, useApi, useList } from "../../lib/data.ts";
import { useBoot, useIsAdmin } from "../../app/boot.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, Card, ErrorNote, HelpButton, KeyValues, Loading, Note, PageHead } from "../../components/ui.tsx";
import { Icon } from "../../components/Icons.tsx";
import { Code, Facts, firstName, numOrNull, numText, useAccess, type FormF, type Missing, type Provider, type Scan } from "./kit.tsx";
import "../clinic/clinic.css";
import "./obgyn.css";

interface FormFData {
  form: Rec<FormF>;
  scan: Rec<Scan> | null;
  missing: Missing[];
  complete: boolean;
  clinic: { name: string; address: string; phone: string; reg_no: string; valid_until: string; authority: string; machines: string };
  declarations: { woman: string; doctor: string };
  options: { indications: Option[]; procedures: Option[] };
}

/** The parts of the form a person fills in (the declarations are recorded on their own). */
interface Edits {
  patient_name: string;
  age: string;
  relative: string;
  address: string;
  phone: string;
  living_children: string;
  self_referred: boolean;
  referred_by: string;
  lmp: string;
  weeks: string;
  indication: string;
  indication_note: string;
  procedure: string;
  procedure_date: string;
  result: string;
  doctor_id: string;
}

const editsOf = (f: FormF): Edits => ({
  patient_name: f.patient_name,
  age: numText(f.age),
  relative: f.relative,
  address: f.address,
  phone: f.phone,
  living_children: numText(f.living_children),
  self_referred: f.self_referred,
  referred_by: f.referred_by,
  lmp: f.lmp,
  weeks: numText(f.weeks),
  indication: f.indication,
  indication_note: f.indication_note,
  procedure: f.procedure,
  procedure_date: f.procedure_date,
  result: f.result,
  doctor_id: f.doctor_id,
});

const bodyOf = (e: Edits) => ({ ...e, age: numOrNull(e.age), weeks: numOrNull(e.weeks), living_children: numOrNull(e.living_children), referred_by: e.self_referred ? "" : e.referred_by });

export function FormFPage() {
  const { id = "" } = useParams();
  const q = useApi<FormFData>(`/obgyn/form-f/${id}`);
  const back = { to: "/scans/register", label: "Form F register" };
  if (q.isLoading)
    return (
      <>
        <PageHead title="Form F" back={back} />
        <Loading />
      </>
    );
  if (q.error || !q.data)
    return (
      <>
        <PageHead title="Form F" back={back} />
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );
  return <FormFView d={q.data} />;
}

function FormFView({ d }: { d: FormFData }) {
  const boot = useBoot();
  const a = useAccess();
  const toast = useToast();
  const base = useId();
  const f = d.form.data;
  const [e, setE] = useState<Edits>(() => editsOf(f));
  const [saved, setSaved] = useState<Edits>(() => editsOf(f));
  const [error, setError] = useState<string | null>(null);
  const providers = useList<Provider>("provider", { limit: 100 });
  const save = useAction((b: Record<string, unknown>) => patch<Rec<FormF>>(`/obgyn/form-f/${d.form.id}`, b));
  const edit = a.scansEdit;
  const dirty = JSON.stringify(e) !== JSON.stringify(saved);
  // What's missing, checked again as the form is filled in (the server checks it again on save).
  const live = formFMissing({ ...f, ...bodyOf(e) });
  const missing = new Set(live.map((m) => m.field));
  const doctor = providers.data?.items.find((p) => p.id === (edit ? e.doctor_id : f.doctor_id))?.data.name ?? "";
  const set = <K extends keyof Edits>(k: K, v: Edits[K]) => setE({ ...e, [k]: v });
  const id = (k: string) => `${base}-${k}`;
  const scanType = d.scan ? optionLabel(SCAN_TYPES, d.scan.data.type) || "Scan" : "Scan";

  const submit = async () => {
    setError(null);
    if (mentionsFoetalSex(e.result) || mentionsFoetalSex(e.indication_note)) return setError(SEX_REFUSED);
    try {
      const r = await save.mutateAsync(bodyOf(e));
      setSaved(editsOf(r.data));
      setE(editsOf(r.data));
      const left = r.data.missing?.length ?? 0;
      toast(left ? `Form F saved. It still needs ${plural(left, "thing")}.` : "Form F saved. It's complete.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the form.");
    }
  };

  const goTo = (field: string) => {
    const el = document.getElementById(`ff-${field}`);
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    const input = el.querySelector<HTMLElement>("input, select, textarea, button");
    input?.focus({ preventScroll: true });
  };

  /** One field: its label says when it's still needed, and its box is marked. (A plain function, so inputs keep their focus.) */
  const field = (k: string, label: string, input: ReactNode, o: { hint?: string; wide?: boolean } = {}) => (
    <div className="field" id={`ff-${k}`} data-wide={o.wide || undefined} data-missing={missing.has(k) || undefined}>
      <label className="field__label" htmlFor={id(k)}>
        {label}
        {missing.has(k) && <span className="og-needed"> (still needed)</span>}
      </label>
      {input}
      {o.hint && <p className="field__hint">{o.hint}</p>}
    </div>
  );

  const title = (
    <span className="og-title">
      Form F <Code value={f.ref_no} label="Form F number" />
      {d.complete && !dirty ? <Badge tone="good">Complete</Badge> : <Badge tone="warn">{d.complete ? "Changed, not saved" : "Incomplete"}</Badge>}
      <HelpButton title="Form F">
        <p>The PCPNDT Act needs this form for every ultrasound on a pregnant woman. It's kept for two years, and the month's forms go to the Appropriate Authority in the monthly report by the 5th. It has no place for the baby's sex: finding it out or telling anyone is against the law.</p>
      </HelpButton>
    </span>
  );

  const saveButton = (
    <Button variant="primary" icon="check" busy={save.isPending} disabled={!dirty} onClick={() => void submit()}>
      Save the form
    </Button>
  );

  return (
    <>
      <PageHead
        back={{ to: `/scans/register?month=${f.month}`, label: "Form F register" }}
        title={title}
        sub={
          <Facts
            items={[
              <Link key="pt" to={`/patients/${f.patient_id}`}>
                {f.patient_name}
              </Link>,
              `${scanType}, ${formatDate(f.procedure_date || d.scan?.data.date, { weekday: true, noYear: true })}`,
              `Serial ${f.serial} in ${formatMonth(f.month)}'s register`,
            ]}
          />
        }
        actions={edit ? saveButton : undefined}
      />
      {live.length > 0 ? (
        <Note tone="warn">
          <strong>This form is incomplete.</strong> {live.length === 1 ? "One thing is" : `${live.length} things are`} missing. The register counts it complete once {live.length === 1 ? "it's" : "they're"} filled in.
        </Note>
      ) : dirty ? (
        <Note tone="info">Everything is filled in. Save the form and the register counts it complete.</Note>
      ) : null}
      <div className="og-form">
        <div className="og-stack">
          <Card title="Section A: the woman" sub="As she gives them, for the register.">
            {edit ? (
              <div className="form-grid">
                {field("patient_name", "Her name", <input id={id("patient_name")} value={e.patient_name} maxLength={120} onChange={(x) => set("patient_name", x.target.value)} />)}
                {field("age", "Her age", <input id={id("age")} inputMode="numeric" value={e.age} onChange={(x) => set("age", x.target.value.replace(/[^\d]/g, ""))} />)}
                {field("relative", "Husband's or father's name", <input id={id("relative")} value={e.relative} maxLength={120} autoComplete="off" onChange={(x) => set("relative", x.target.value)} />)}
                {field("phone", "Her phone", <input id={id("phone")} type="tel" inputMode="tel" value={e.phone} onChange={(x) => set("phone", x.target.value)} />)}
                {field("address", "Her address", <textarea id={id("address")} rows={2} value={e.address} maxLength={400} onChange={(x) => set("address", x.target.value)} />, { wide: true })}
                {field("living_children", "Living children", <input id={id("living_children")} inputMode="numeric" value={e.living_children} onChange={(x) => set("living_children", x.target.value.replace(/[^\d]/g, ""))} />)}
              </div>
            ) : (
              <KeyValues
                items={[
                  ["Her name", f.patient_name],
                  ["Her age", f.age ? `${f.age} years` : "Not given"],
                  ["Husband's or father's name", f.relative || "Not given"],
                  ["Her address", f.address || "Not given"],
                  ["Her phone", f.phone ? fmtPhone(f.phone) : "Not given"],
                  ["Living children", f.living_children ?? "Not given"],
                ]}
              />
            )}
          </Card>

          <Card title="Referral">
            {edit ? (
              <div className="form-grid" id="ff-referred_by" data-missing={missing.has("referred_by") || undefined}>
                <div className="field" data-wide>
                  <label className="check">
                    <input type="checkbox" checked={e.self_referred} onChange={(x) => set("self_referred", x.target.checked)} />
                    <span>She came on her own (self-referral){missing.has("referred_by") && <span className="og-needed"> (still needed, or who referred her)</span>}</span>
                  </label>
                </div>
                {!e.self_referred && (
                  <div className="field" data-wide data-missing={missing.has("referred_by") || undefined}>
                    <label className="field__label" htmlFor={id("referred_by")}>
                      Referred by (the doctor's name and address)
                    </label>
                    <input id={id("referred_by")} value={e.referred_by} maxLength={300} onChange={(x) => set("referred_by", x.target.value)} />
                  </div>
                )}
              </div>
            ) : (
              <KeyValues items={[["Referred by", f.self_referred ? "She came on her own" : f.referred_by || "Not given"]]} />
            )}
          </Card>

          <Card title="Section B: the pregnancy and the procedure">
            {edit ? (
              <div className="form-grid">
                {field("lmp", "First day of her last period", <input id={id("lmp")} type="date" value={e.lmp} max={boot.today} onChange={(x) => set("lmp", x.target.value)} />)}
                {field("weeks", "Weeks of pregnancy", <input id={id("weeks")} inputMode="numeric" value={e.weeks} onChange={(x) => set("weeks", x.target.value.replace(/[^\d]/g, ""))} />, { hint: "The last period or the weeks is enough." })}
                {field(
                  "indication",
                  "Indication",
                  <select id={id("indication")} value={e.indication} onChange={(x) => set("indication", x.target.value)}>
                    <option value="">Choose the indication</option>
                    {d.options.indications.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>,
                  { wide: true, hint: "Why the scan was done, from the Act's list." },
                )}
                {e.indication === "other" && field("indication_note", "The indication, in words", <input id={id("indication_note")} value={e.indication_note} maxLength={300} onChange={(x) => set("indication_note", x.target.value)} />, { wide: true })}
                {field(
                  "procedure",
                  "Procedure",
                  <select id={id("procedure")} value={e.procedure} onChange={(x) => set("procedure", x.target.value)}>
                    <option value="">Choose the procedure</option>
                    {d.options.procedures.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>,
                )}
                {field("procedure_date", "Date of the procedure", <input id={id("procedure_date")} type="date" value={e.procedure_date} max={boot.today} onChange={(x) => set("procedure_date", x.target.value)} />)}
                {field("result", "Result, in brief", <input id={id("result")} value={e.result} maxLength={300} placeholder="For example: single live intrauterine pregnancy" onChange={(x) => set("result", x.target.value)} />, { wide: true, hint: "Never the baby's sex: it can't be saved." })}
                {field(
                  "doctor_id",
                  "Doctor who did it",
                  <select id={id("doctor_id")} value={e.doctor_id} onChange={(x) => set("doctor_id", x.target.value)}>
                    <option value="">Choose the doctor</option>
                    {(providers.data?.items ?? []).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.data.name}
                      </option>
                    ))}
                  </select>,
                )}
              </div>
            ) : (
              <KeyValues
                items={[
                  ["Last period", f.lmp ? formatDate(f.lmp) : "Not given"],
                  ["Weeks of pregnancy", f.weeks ? `${f.weeks} weeks` : "Not given"],
                  ["Indication", f.indication === "other" ? f.indication_note || "Other" : optionLabel(d.options.indications, f.indication) || "Not given"],
                  ["Procedure", optionLabel(d.options.procedures, f.procedure) || "Not given"],
                  ["Date of the procedure", f.procedure_date ? formatDate(f.procedure_date) : "Not given"],
                  ["Result", f.result || "Not given"],
                  ["Doctor who did it", doctor || "Not given"],
                ]}
              />
            )}
            {edit && (
              <div className="form-actions">
                {error && (
                  <p className="form-error" role="alert">
                    {error}
                  </p>
                )}
                {saveButton}
              </div>
            )}
          </Card>

          <Card title="Section C: the declarations" sub="Both are signed on the printed form at the scan. Record each one here once it's signed.">
            <div className="og-stack">
              <Declaration form={d.form} who="woman" text={d.declarations.woman} canEdit={edit} doctorName={doctor} missing={missing.has("woman_declared")} />
              <Declaration form={d.form} who="doctor" text={d.declarations.doctor} canEdit={edit} doctorName={doctor} missing={missing.has("doctor_declared")} />
            </div>
          </Card>
        </div>

        <div className="og-stack og-form__side">
          {/* Beside the form on a wide screen; above it on a narrow one (obgyn.css), where it's the first thing to see. */}
          <Card title="What it still needs" className="og-form__needs">
            {live.length ? (
              <div className="og-todo">
                <ul className="og-todo__list">
                  {live.map((m) => (
                    <li key={m.field}>
                      {edit ? (
                        <button type="button" onClick={() => goTo(m.field)}>
                          <Icon name="alert" />
                          {m.label.charAt(0).toUpperCase() + m.label.slice(1)}
                        </button>
                      ) : (
                        <span className="og-todo__item">
                          <Icon name="alert" />
                          {m.label.charAt(0).toUpperCase() + m.label.slice(1)}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
                {edit && <p className="muted small">Choose one to go to it.</p>}
              </div>
            ) : (
              <p className="og-done__title">
                <Icon name="check" />
                {dirty ? "Nothing missing. Save the form." : "Nothing missing. It's complete."}
              </p>
            )}
          </Card>
          {d.scan && (
            <Card title="The scan">
              <KeyValues
                items={[
                  ["Scan", scanType],
                  ["Date", `${formatDate(d.scan.data.date, { weekday: true, noYear: true })}${d.scan.data.week ? `, at ${d.scan.data.week} weeks` : ""}`],
                  ["Findings", d.scan.data.findings ? <span className="og-clamp">{d.scan.data.findings}</span> : "Not written yet"],
                ]}
              />
              <Link to={`/scans?scan=${d.scan.id}`} className="og-cardlink">
                Open the scan
              </Link>
            </Card>
          )}
          <ClinicCard clinic={d.clinic} />
          <Note>Form F has no place for the baby's sex. The PCPNDT Act forbids finding it out, recording it or telling anyone.</Note>
        </div>
      </div>
    </>
  );
}

function ClinicCard({ clinic }: { clinic: FormFData["clinic"] }) {
  const admin = useIsAdmin();
  return (
    <Card title="The clinic">
      <KeyValues
        items={[
          ["Name", clinic.name],
          ["PCPNDT registration", clinic.reg_no ? <Code value={clinic.reg_no} label="registration number" /> : <span className="dn-due">Not in Settings yet</span>],
          ["Valid until", clinic.valid_until ? formatDate(clinic.valid_until) : null],
          ["Appropriate Authority", clinic.authority || null],
          ["Ultrasound machines", clinic.machines || null],
        ]}
      />
      {admin && !clinic.reg_no && (
        <Link to="/settings/clinic" className="og-cardlink">
          Add it in Settings
        </Link>
      )}
    </Card>
  );
}

/** A declaration: its words, and either who signed it and when, or a way to record that it's signed. */
function Declaration({ form, who, text, canEdit, doctorName, missing }: { form: Rec<FormF>; who: "woman" | "doctor"; text: string; canEdit: boolean; doctorName: string; missing: boolean }) {
  const boot = useBoot();
  const toast = useToast();
  const base = useId();
  const f = form.data;
  const signed = who === "woman" ? f.woman_declared && !!f.woman_declared_on : f.doctor_declared && !!f.doctor_declared_on;
  const on = who === "woman" ? f.woman_declared_on : f.doctor_declared_on;
  const [date, setDate] = useState(f.procedure_date && f.procedure_date <= boot.today ? f.procedure_date : boot.today);
  const [name, setName] = useState(f.patient_name);
  const [error, setError] = useState<string | null>(null);
  const declare = useAction((b: Record<string, unknown>) => post<Rec<FormF>>(`/obgyn/form-f/${form.id}/declare`, b));
  const undo = useAction(() => patch<Rec<FormF>>(`/obgyn/form-f/${form.id}`, who === "woman" ? { woman_declared: false, woman_declared_on: "", woman_signed_name: "" } : { doctor_declared: false, doctor_declared_on: "" }));
  const label = who === "woman" ? "Her declaration" : "The doctor's declaration";
  return (
    <div className="og-decl" id={`ff-${who}_declared`} data-signed={signed || undefined} data-missing={missing || undefined}>
      <p className="og-part__title">
        {label}
        {missing && <span className="og-needed"> (still needed)</span>}
      </p>
      <p className="og-decl__text">"{text}"</p>
      {signed ? (
        <p className="og-decl__state">
          <Icon name="check" />
          Signed {who === "woman" ? `by ${f.woman_signed_name || f.patient_name}` : doctorName ? `by ${doctorName}` : ""} on {formatDate(on)}
        </p>
      ) : canEdit ? (
        <>
          <div className="og-decl__row">
            <div className="field">
              <label className="field__label" htmlFor={`${base}-on`}>
                Signed on
              </label>
              <input id={`${base}-on`} type="date" value={date} max={boot.today} onChange={(e) => setDate(e.target.value)} />
            </div>
            {who === "woman" && (
              <div className="field">
                <label className="field__label" htmlFor={`${base}-name`}>
                  Signed by
                </label>
                <input id={`${base}-name`} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
              </div>
            )}
            <Button
              variant="primary"
              busy={declare.isPending}
              onClick={async () => {
                setError(null);
                if (!date) return setError("Give the date it was signed.");
                try {
                  await declare.mutateAsync({ who, date, ...(who === "woman" && name.trim() ? { name: name.trim() } : {}) });
                  toast(`${label} recorded for ${firstName(f.patient_name)}'s Form F`, "info", { label: "Undo", run: () => void undo.mutateAsync(undefined).catch(() => toast("Couldn't undo that.", "error")) });
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Couldn't record it.");
                }
              }}
            >
              {who === "woman" ? "Record her signed declaration" : "Record the doctor's signed declaration"}
            </Button>
          </div>
          <p className="field__hint">{who === "woman" ? "She signs the printed form before the scan. Record here that she did, and when." : `${doctorName || "The doctor who did the scan"} signs the printed form after it. Record here that it's signed, and when.`}</p>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
        </>
      ) : (
        <p className="muted">Not signed yet.</p>
      )}
    </div>
  );
}
