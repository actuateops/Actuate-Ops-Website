// One patient, on OB/GYN OS: the clinic core's patient page (src/pages/
// clinic/Patient.tsx) with her own record from /api/obgyn/patients/:id,
// her pregnancy under the medical alert, and tabs for her pregnancies,
// scans, tests, vaccines, consultation notes, admissions and screening.
// Each tab shows only when the server sent its part: a part is null for a
// role that may not read it (the front desk sees her pregnancy's dates and
// schedule, and her admissions).

import { useState } from "react";
import { formatDate } from "../../../shared/dates.ts";
import { CONSULT_REASONS, VACCINE_STATUSES } from "../../../shared/products/obgyn/entities.ts";
import { optionLabel } from "../../../shared/schema.ts";
import { useApi, useList } from "../../lib/data.ts";
import { useBoot } from "../../app/boot.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import type { TabDef } from "../../components/Tabs.tsx";
import { Badge, Button, ButtonLink, Card, Empty, ErrorNote, KeyValues, Loading, Status, Table } from "../../components/ui.tsx";
import { Icon } from "../../components/Icons.tsx";
import { ClinicPatientPage, type PatientParts } from "../clinic/Patient.tsx";
import { GivenDialog, OrderTestDialog, RecordVaccineDialog, ResultDialog, VaccineDueBadge, isLater, type VaccineDue } from "./LabDialogs.tsx";
import { AdmitDialog } from "./MaternityDialogs.tsx";
import { BookStepDialog, PregnancyDialog, type StepToBook } from "./PregnancyDialogs.tsx";
import { LabTable, ScanTable } from "./Pregnancy.tsx";
import { AddScanDialog, ScanReportDialog } from "./ScanDialogs.tsx";
import { Timeline } from "./Timeline.tsx";
import { Code, Facts, RiskBadges, StepStatusBadge, TabInView, TabLabel, dayDate, shortDate, statusesOf, useAccess, type AdmissionRow, type ConsultNote, type LabRow, type ObgynPatient, type PregnancyData, type Provider, type ScanRow, type Service, type StepView, type Summary, type VaxRow } from "./kit.tsx";
import "../clinic/clinic.css";
import "./obgyn.css";

const ADMISSION_STATUSES = statusesOf("admission");

const PARTS: PatientParts<ObgynPatient> = {
  source: (id) => `/obgyn/patients/${id}`,
  // TabInView renders nothing: it keeps the chosen tab in sight on a phone, once her record (and so the tabs) is on the page.
  actions: (d) => (
    <>
      <PregnancyAction d={d} />
      <TabInView />
    </>
  ),
  banner: (d) => (d.current ? <PregnancyBanner s={d.current} /> : null),
  tabs: (d): TabDef[] => [
    { id: "pregnancy", label: <TabLabel text="Pregnancy" n={d.pregnancies.length} />, panel: <PregnancyTab d={d} /> },
    ...(d.scans ? [{ id: "scans", label: <TabLabel text="Scans" n={d.scans.length} />, panel: <ScansTab d={d} /> }] : []),
    ...(d.labs ? [{ id: "tests", label: <TabLabel text="Tests" n={d.labs.length} />, panel: <TestsTab d={d} /> }] : []),
    ...(d.vaccines ? [{ id: "vaccines", label: <TabLabel text="Vaccines" n={d.vaccines.length} />, panel: <VaccinesTab d={d} /> }] : []),
    ...(d.notes ? [{ id: "notes", label: <TabLabel text="Consultation notes" n={d.notes.length} />, panel: <NotesTab d={d} /> }] : []),
    ...(d.admissions ? [{ id: "admissions", label: <TabLabel text="Admissions" n={d.admissions.length} />, panel: <AdmissionsTab d={d} /> }] : []),
    // Screening recalls are part of consultations: their record (notes) comes only to roles that may read them.
    ...(d.notes ? [{ id: "screening", label: "Screening", panel: <ScreeningTab d={d} /> }] : []),
  ],
};

export function ObgynPatientPage() {
  return <ClinicPatientPage<ObgynPatient> parts={PARTS} />;
}

const who = (d: ObgynPatient) => ({ id: d.patient.id, name: d.patient.data.name });

// ---------- At the top ----------

function PregnancyAction({ d }: { d: ObgynPatient }) {
  const a = useAccess();
  const [open, setOpen] = useState(false);
  if (d.current)
    return (
      <ButtonLink to={`/pregnancies/${d.current.id}`} icon="arrowRight">
        Open her pregnancy
      </ButtonLink>
    );
  if (!a.pregnancyEdit) return null;
  return (
    <>
      <Button icon="plus" onClick={() => setOpen(true)}>
        Register a pregnancy
      </Button>
      <PregnancyDialog open={open} onClose={() => setOpen(false)} patient={who(d)} />
    </>
  );
}

/** "Now, until Wed 9 Dec" reads "now, until Wed 9 Dec" mid-sentence; dates ("Wed 23 Dec to …") keep their capital. */
const lowerLead = (t: string) => (/^(Now|Was|Due|From|Next|Until|About)\b/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);

/** " Next: Anomaly scan, due now, until Wed 9 Dec." */
function nextLine(n: Summary["next"]): string {
  if (!n) return "";
  const name = n.name.toLowerCase().startsWith("a visit") ? "a visit" : n.name;
  const when = lowerLead(n.window_label);
  if (n.status === "booked") return ` Next: ${name}, booked.`;
  if (n.status === "overdue") return ` Next: ${name}, overdue (${when}).`;
  if (n.status === "due") return ` Next: ${name}, ${when.startsWith("now") ? `due ${when}` : when.startsWith("due") ? when : `due now, ${when}`}.`;
  return ` Next: ${name}, ${when}.`;
}

/** Her pregnancy in a line, under her name: the week in words (no badge repeating it), the due date and the next step. */
function PregnancyBanner({ s }: { s: Summary }) {
  return (
    <div className="og-banner">
      <p>
        <strong>Pregnant: {s.weeks_text}.</strong> Due {s.edd_label}.{nextLine(s.next)}
      </p>
      <RiskBadges risks={s.risks} labels={s.risk_labels} compact />
    </div>
  );
}

// ---------- Pregnancy ----------

function PregnancyTab({ d }: { d: ObgynPatient }) {
  const boot = useBoot();
  const a = useAccess();
  const [registering, setRegistering] = useState(false);
  const [step, setStep] = useState<StepView | null>(null);
  const cur = d.current;
  const q = useApi<PregnancyData>(cur ? `/obgyn/pregnancies/${cur.id}` : null);
  const past = d.pregnancies.filter((p) => p.id !== cur?.id);
  return (
    <div className="og-stack">
      {cur ? (
        <Card
          title={`This pregnancy: ${cur.weeks_text}`}
          sub={<Facts items={[`Due ${cur.edd_label}`, <Code key="anc" value={cur.anc_no} label="antenatal number" />, cur.doctor]} />}
          actions={
            <ButtonLink to={`/pregnancies/${cur.id}`} icon="arrowRight" size="small">
              Open her pregnancy
            </ButtonLink>
          }
        >
          {q.isLoading ? <Loading label="Loading her schedule" /> : q.error || !q.data ? <ErrorNote error={q.error} retry={() => void q.refetch()} /> : <Timeline steps={q.data.timeline} today={boot.today} dates={q.data.dates} status={q.data.pregnancy.data.status} outcomeOn={q.data.pregnancy.data.outcome_on} canBook={a.book} onBook={setStep} patientName={d.patient.data.name} />}
        </Card>
      ) : (
        <Card>
          <Empty icon="calendar" title="No ongoing pregnancy" action={a.pregnancyEdit ? <Button icon="plus" onClick={() => setRegistering(true)}>Register a pregnancy</Button> : undefined}>
            <p>When she's pregnant, register it here: her due date, her week and the clinic's schedule follow from her last period.</p>
          </Empty>
        </Card>
      )}
      {past.length > 0 && (
        <Card title="Earlier pregnancies" pad={false}>
          <Table
            rows={past}
            caption="Earlier pregnancies"
            to={(p) => `/pregnancies/${p.id}`}
            columns={[
              { key: "anc", label: "Antenatal no.", render: (p) => p.anc_no },
              { key: "out", label: "How it ended", render: (p) => (p.status === "delivered" ? `Born ${shortDate(p.outcome_on, boot.today)}${p.delivery ? `, ${p.delivery === "caesarean" ? "caesarean" : p.delivery === "assisted" ? "assisted" : "normal"} delivery` : ""}` : p.status === "ended" ? `Ended ${shortDate(p.outcome_on, boot.today)}` : "Ongoing") },
              { key: "due", label: "Was due", wide: true, render: (p) => shortDate(p.edd, boot.today) },
              { key: "doctor", label: "Doctor", wide: true, render: (p) => p.doctor || <span className="muted">Not chosen</span> },
            ]}
          />
        </Card>
      )}
      {a.pregnancyEdit && <PregnancyDialog open={registering} onClose={() => setRegistering(false)} patient={who(d)} />}
      {cur && <BookStepDialog open={!!step} onClose={() => setStep(null)} step={step} patient={who(d)} doctorId={cur.doctor_id} />}
    </div>
  );
}

// ---------- Scans ----------

function ScansTab({ d }: { d: ObgynPatient }) {
  const boot = useBoot();
  const a = useAccess();
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<ScanRow | null>(null);
  const q = useApi<{ items: ScanRow[] }>(`/obgyn/scans?patient_id=${d.patient.id}`);
  return (
    <div className="og-stack">
      <div className="dn-tabhead">
        <p className="muted">Every scan she's had here, its report and, for a scan in pregnancy, its Form F.</p>
        {a.scansEdit && (
          <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
            Add a scan
          </Button>
        )}
      </div>
      {q.isLoading ? (
        <Loading />
      ) : q.error || !q.data ? (
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      ) : (
        <ScanTable
          rows={q.data.items}
          today={boot.today}
          canEdit={a.scansEdit}
          onOpen={setOpen}
          empty={
            <Card>
              <Empty icon="eye" title="No scans yet" action={a.scansEdit ? <Button icon="plus" onClick={() => setAdding(true)}>Add a scan</Button> : undefined}>
                <p>Her scans and their reports show here. A scan in pregnancy gets its Form F at once.</p>
              </Empty>
            </Card>
          }
        />
      )}
      {a.scansEdit && <AddScanDialog open={adding} onClose={() => setAdding(false)} patient={who(d)} />}
      <ScanReportDialog scan={open} onClose={() => setOpen(null)} canEdit={a.scansEdit} />
    </div>
  );
}

// ---------- Tests ----------

function TestsTab({ d }: { d: ObgynPatient }) {
  const boot = useBoot();
  const a = useAccess();
  const [ordering, setOrdering] = useState(false);
  const [result, setResult] = useState<LabRow | null>(null);
  const labs = d.labs ?? [];
  return (
    <div className="og-stack">
      <div className="dn-tabhead">
        <p className="muted">Tests ordered for her and their results. A result marked abnormal goes to her doctor until a doctor marks it seen.</p>
        {a.labsEdit && (
          <Button variant="primary" icon="plus" onClick={() => setOrdering(true)}>
            Order a test
          </Button>
        )}
      </div>
      <Card pad={false}>
        <LabTable rows={labs} today={boot.today} onResult={setResult} empty={<Empty icon="flask" title="No tests yet" action={a.labsEdit ? <Button icon="plus" onClick={() => setOrdering(true)}>Order a test</Button> : undefined}><p>Tests ordered for her show here, from the sample to the doctor seeing the result.</p></Empty>} />
      </Card>
      <OrderTestDialog open={ordering} onClose={() => setOrdering(false)} patient={who(d)} />
      <ResultDialog lab={result} onClose={() => setResult(null)} />
    </div>
  );
}

// ---------- Vaccines ----------

function VaccinesTab({ d }: { d: ObgynPatient }) {
  const boot = useBoot();
  const a = useAccess();
  const [recording, setRecording] = useState(false);
  const [giving, setGiving] = useState<VaccineDue | null>(null);
  const q = useApi<{ due: VaccineDue[]; recorded: VaxRow[] }>(`/obgyn/vaccines?patient_id=${d.patient.id}`);
  const recorded = (q.data?.recorded ?? []).filter((v) => v.data.status !== "due");
  return (
    <div className="og-stack">
      <div className="dn-tabhead">
        <p className="muted">Vaccines due from the clinic's schedule (Tdap in pregnancy) or from an earlier dose (HPV), and those given.</p>
        {a.labsEdit && (
          <Button variant="primary" icon="plus" onClick={() => setRecording(true)}>
            Record a vaccine
          </Button>
        )}
      </div>
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      ) : (
        <>
          <Card title="Due" pad={false}>
            <Table
              rows={(q.data?.due ?? []).map((x) => ({ ...x, id: `${x.source}-${x.id ?? x.vaccine}` }))}
              caption="Vaccines due"
              empty={<p className="muted dn-pad">Nothing due now.</p>}
              columns={[
                { key: "v", label: "Vaccine", render: (x) => `${x.vaccine_label}${x.dose ? `, dose ${x.dose}` : ""}` },
                { key: "when", label: "Due", render: (x) => x.due_label },
                { key: "status", label: "Status", render: (x) => <VaccineDueBadge status={x.status} later={isLater(x, boot.today)} /> },
                ...(a.labsEdit
                  ? [
                      {
                        key: "act",
                        label: "Next step",
                        render: (x: VaccineDue & { id: string }) => (
                          <Button size="small" onClick={() => setGiving(x)} aria-label={`Record ${x.vaccine_label} as given to ${x.patient_name}`}>
                            Record as given
                          </Button>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          </Card>
          <Card title="Given" pad={false}>
            <Table
              rows={recorded}
              caption="Vaccines given"
              empty={<p className="muted dn-pad">No vaccines recorded yet.</p>}
              columns={[
                { key: "v", label: "Vaccine", render: (r) => `${r.vaccine_label}${r.data.dose ? `, dose ${r.data.dose}` : ""}` },
                { key: "on", label: "Given on", render: (r) => (r.data.given_on ? shortDate(r.data.given_on, boot.today) : <span className="muted">–</span>) },
                { key: "batch", label: "Batch no.", render: (r) => r.data.batch || <span className="muted">–</span> },
                { key: "by", label: "Given by", wide: true, render: (r) => r.data.given_by || <span className="muted">–</span> },
                { key: "status", label: "Status", render: (r) => <Status options={VACCINE_STATUSES} value={r.data.status} /> },
              ]}
            />
          </Card>
        </>
      )}
      <RecordVaccineDialog open={recording} onClose={() => setRecording(false)} patient={who(d)} />
      <GivenDialog due={giving} onClose={() => setGiving(null)} />
    </div>
  );
}

// ---------- Consultation notes ----------

function NotesTab({ d }: { d: ObgynPatient }) {
  const boot = useBoot();
  const a = useAccess();
  const [open, setOpen] = useState<string | "new" | null>(null);
  const providers = useList<Provider>("provider", { limit: 100 });
  const notes = [...(d.notes ?? [])].sort((x, y) => y.data.date.localeCompare(x.data.date) || y.created_at.localeCompare(x.created_at));
  const doctorOf = (id: string) => providers.data?.items.find((p) => p.id === id)?.data.name ?? "";
  const parts: [string, keyof ConsultNote][] = [
    ["History", "history"],
    ["Findings", "findings"],
    ["Plan and advice", "plan"],
  ];
  return (
    <div className="og-stack">
      <div className="dn-tabhead">
        <p className="muted">What she came with, what was found and the plan, consultation by consultation.</p>
        {a.notesEdit && (
          <Button variant="primary" icon="plus" onClick={() => setOpen("new")}>
            Add a consultation note
          </Button>
        )}
      </div>
      {!notes.length ? (
        <Card>
          <Empty icon="file" title="No consultation notes yet" action={a.notesEdit ? <Button icon="plus" onClick={() => setOpen("new")}>Add a consultation note</Button> : undefined}>
            <p>Add a note after each consultation: what she came with, what you found and the plan.</p>
          </Empty>
        </Card>
      ) : (
        <ol className="og-notes-list">
          {notes.map((n) => (
            <li key={n.id} className="card og-note" data-pad>
              <header className="og-part__head">
                <div>
                  <p className="og-note__date">
                    {dayDate(n.data.date, boot.today)}
                    {doctorOf(n.data.provider_id) ? ` · ${doctorOf(n.data.provider_id)}` : ""}
                    {/* What she was seen for, unless it's just "Other". */}
                    {n.data.reason && n.data.reason !== "other" ? ` · ${optionLabel(CONSULT_REASONS, n.data.reason)}` : ""}
                  </p>
                  <h3 className="og-note__title">{n.data.complaint || "Consultation"}</h3>
                </div>
                {a.notesEdit && (
                  <Button size="small" variant="quiet" icon="edit" onClick={() => setOpen(n.id)} aria-label={`Edit the note from ${formatDate(n.data.date)}`}>
                    Edit
                  </Button>
                )}
              </header>
              {parts.map(([label, k]) =>
                n.data[k] ? (
                  <div key={k} className="og-part og-note__part">
                    <p className="og-part__title">{label}</p>
                    <p className="og-text">{n.data[k]}</p>
                  </div>
                ) : null,
              )}
              {n.data.next && (
                <p className="og-note__next">
                  <Icon name="calendar" />
                  Next visit: {n.data.next}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
      <RecordDialog
        entity="consult_note"
        id={open && open !== "new" ? open : null}
        open={!!open}
        onClose={() => setOpen(null)}
        title={open === "new" ? `Consultation note for ${d.patient.data.name}` : "Change the consultation note"}
        initial={open === "new" ? { patient_id: d.patient.id, date: boot.today, provider_id: boot.me?.link_id ?? "" } : undefined}
        exclude={["patient_id"]}
        saveLabel={open === "new" ? "Add the note" : undefined}
        canDelete={false}
      />
    </div>
  );
}

// ---------- Admissions ----------

function AdmissionsTab({ d }: { d: ObgynPatient }) {
  const boot = useBoot();
  const a = useAccess();
  const [admitting, setAdmitting] = useState(false);
  const q = useApi<{ items: AdmissionRow[] }>(`/obgyn/admissions?status=all&patient_id=${d.patient.id}`);
  const rows = q.data?.items ?? [];
  const inNow = rows.some((r) => r.data.status === "admitted");
  return (
    <div className="og-stack">
      <div className="dn-tabhead">
        <p className="muted">Her stays in the maternity home.</p>
        {a.maternityEdit && !inNow && (
          <Button variant="primary" icon="plus" onClick={() => setAdmitting(true)}>
            Admit her
          </Button>
        )}
      </div>
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      ) : (
        <Table
          rows={rows}
          caption="Admissions"
          to={(r) => `/maternity/${r.id}`}
          empty={
            <Card>
              <Empty icon="layers" title="No admissions yet">
                <p>When she's admitted to the maternity home, her stay shows here with its summary.</p>
              </Empty>
            </Card>
          }
          columns={[
            { key: "ip", label: "IP no.", render: (r) => r.data.ip_no },
            { key: "bed", label: "Bed", render: (r) => r.bed_label },
            { key: "reason", label: "Reason", render: (r) => r.reason_label },
            { key: "in", label: "Admitted", render: (r) => shortDate(r.data.admitted_at.slice(0, 10), boot.today) },
            { key: "out", label: "Discharged", wide: true, render: (r) => (r.data.discharged_at ? shortDate(r.data.discharged_at.slice(0, 10), boot.today) : <span className="muted">Still in</span>) },
            { key: "status", label: "Status", render: (r) => <Status options={ADMISSION_STATUSES} value={r.data.status} /> },
          ]}
        />
      )}
      <AdmitDialog open={admitting} onClose={() => setAdmitting(false)} patient={who(d)} pregnancyId={d.current?.id} />
    </div>
  );
}

// ---------- Screening ----------

function ScreeningTab({ d }: { d: ObgynPatient }) {
  const boot = useBoot();
  const a = useAccess();
  const s = d.screening;
  const q = useApi<{ interval_months: number }>("/obgyn/screening");
  const services = useList<Service>("treatment", { limit: 300 });
  const [booking, setBooking] = useState<StepToBook | null>(null);
  const history = (d.labs ?? []).filter((l) => l.data.test === "pap" || l.data.test === "hpv").sort((x, y) => y.data.date.localeCompare(x.data.date));
  const pap = services.data?.items.find((t) => /pap/i.test(t.data.name));
  const months = q.data?.interval_months;
  const book = () => pap && setBooking({ name: "Pap smear", kind: "test", service_id: pap.id, window: { from: boot.today, to: s?.due_on && s.due_on > boot.today ? s.due_on : boot.today } });
  return (
    <div className="og-stack">
      <Card title="Cervical screening" sub={months ? `A Pap smear or HPV test every ${months} months, counted from her last one. Recalls go on WhatsApp at 11 am and never say what for.` : undefined}>
        <KeyValues
          items={[
            ["Last test", history[0] ? `${history[0].test_label}, ${shortDate(history[0].data.sample_on || history[0].data.date, boot.today)}` : "None recorded at the clinic"],
            ["Next due", s ? s.due_on <= boot.today ? <Badge tone="warn" dot>{`Due since ${shortDate(s.due_on, boot.today)}`}</Badge> : shortDate(s.due_on, boot.today) : history[0] ? "Not within the next two months" : "Not set: there's no earlier test to count from"],
            ["Recall sent", s?.recalled_on ? shortDate(s.recalled_on, boot.today) : s ? "Not yet" : null],
            ["Pregnant now", s?.pregnant ? "Yes: recalls wait until after the birth" : null],
          ]}
        />
        {a.book && pap && (
          <div className="form-actions">
            <Button icon="calendar" onClick={book}>
              Book a Pap smear
            </Button>
          </div>
        )}
      </Card>
      <Card title="Earlier results" pad={false}>
        <Table
          rows={history}
          caption="Pap smear and HPV test results"
          empty={<p className="muted dn-pad">No Pap smear or HPV test results at the clinic yet.</p>}
          columns={[
            { key: "date", label: "Date", render: (r) => shortDate(r.data.sample_on || r.data.date, boot.today) },
            { key: "test", label: "Test", render: (r) => r.test_label },
            { key: "result", label: "Result", render: (r) => (r.data.result ? <span className="og-clamp">{r.data.result}</span> : <span className="muted">Not back yet</span>) },
            { key: "status", label: "Status", render: (r) => <StepStatusBadge status={r.data.status === "reviewed" ? "done" : "due"} label={r.status_label} /> },
          ]}
        />
      </Card>
      <BookStepDialog open={!!booking} onClose={() => setBooking(null)} step={booking} patient={who(d)} />
    </div>
  );
}
