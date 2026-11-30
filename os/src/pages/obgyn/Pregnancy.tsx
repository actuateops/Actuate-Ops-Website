// One pregnancy: her week and due date, the main actions at the top
// (record a visit, book the next step, add a scan, record the outcome), the
// clinic's schedule as her timeline (every step bookable), and tabs for the
// antenatal visits with charts of weight, blood pressure and fundal height,
// scans with their Form F, tests and vaccines, admissions and bills. Each
// part shows only for a role that may read it: the front desk sees the
// dates, the schedule and the bills.

import { useState, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { formatDate, formatTime } from "../../../shared/dates.ts";
import { money, plural } from "../../../shared/format.ts";
import { BLOOD_GROUPS, LAB_STATUSES, PRESENTATIONS, RH, SWELLING, URINE, VACCINE_STATUSES } from "../../../shared/products/obgyn/entities.ts";
import { optionLabel } from "../../../shared/schema.ts";
import { post } from "../../lib/api.ts";
import { useAction, useApi } from "../../lib/data.ts";
import { useBoot } from "../../app/boot.tsx";
import { LineChart } from "../../components/Charts.tsx";
import { Tabs, type TabDef } from "../../components/Tabs.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, Card, Empty, ErrorNote, KeyValues, Loading, PageHead, Status, Table } from "../../components/ui.tsx";
import { ApptRow, PatientAlert, PatientBills } from "../clinic/patient-parts.tsx";
import { LabActions, RecordVaccineDialog, ResultDialog, OrderTestDialog } from "./LabDialogs.tsx";
import { AdmitDialog } from "./MaternityDialogs.tsx";
import { BookStepDialog, OutcomeDialog, PregnancyDialog, VisitDialog, bookLabel } from "./PregnancyDialogs.tsx";
import { AddScanDialog, ScanReportDialog } from "./ScanDialogs.tsx";
import { Timeline } from "./Timeline.tsx";
import { Code, Facts, RiskBadges, StepStatusBadge, TabInView, TabLabel, bookedText, dayDate, firstName, shortDate, statusesOf, useAccess, type Access, type Invoice, type LabRow, type PregnancyData, type ScanRow, type StepView, type VisitRow } from "./kit.tsx";
import "../clinic/clinic.css";
import "./obgyn.css";

const ADMISSION_STATUSES = statusesOf("admission");

export function PregnancyPage() {
  const { id = "" } = useParams();
  const boot = useBoot();
  const a = useAccess();
  const [params, setParams] = useSearchParams();
  const q = useApi<PregnancyData>(`/obgyn/pregnancies/${id}`);
  const [open, setOpen] = useState<null | "visit" | "scan" | "outcome" | "edit">(null);
  const [step, setStep] = useState<StepView | null>(null);
  const back = { to: "/pregnancies", label: "Pregnancies" };

  if (q.isLoading)
    return (
      <>
        <PageHead title="Pregnancy" back={back} />
        <Loading />
      </>
    );
  if (q.error || !q.data)
    return (
      <>
        <PageHead title="Pregnancy" back={back} />
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );

  const d = q.data;
  const p = d.pregnancy.data;
  const s = d.summary;
  const ongoing = p.status === "ongoing";
  const next = s.next ? d.timeline.find((x) => x.id === s.next!.id) : undefined;
  // The step to book at the top: the next one, unless it's booked already; for a birth recorded, the postnatal check.
  const bookable = (x?: StepView) => !!x && (x.status === "due" || x.status === "overdue" || x.status === "later") && !(x.after_birth && ongoing);
  const toBook = ongoing ? (bookable(next) ? next : undefined) : d.timeline.find((x) => x.after_birth && bookable(x));
  const canVisit = a.recordVisits && ongoing;
  const vitalsLimit = d.vitals?.limit ?? { sys: 140, dia: 90 };

  const facts: ReactNode[] = [
    <Code key="anc" value={p.anc_no} label="antenatal number" />,
    d.patient.age !== null ? <span key="age">{d.patient.age} years</span> : null,
    s.doctor ? <span key="doc">{s.doctor}</span> : null,
    <Link key="pt" to={`/patients/${d.patient.id}`}>
      Patient record
    </Link>,
  ].filter(Boolean);

  const actions: ReactNode[] = [];
  if (canVisit)
    actions.push(
      <Button key="visit" variant="primary" icon="plus" onClick={() => setOpen("visit")}>
        Record a visit
      </Button>,
    );
  if (a.book && toBook)
    actions.push(
      <Button key="book" variant={actions.length ? "secondary" : "primary"} icon="calendar" onClick={() => setStep(toBook)}>
        {bookLabel(toBook)}
      </Button>,
    );
  if (a.scansEdit)
    actions.push(
      <Button key="scan" icon="plus" onClick={() => setOpen("scan")}>
        Add a scan
      </Button>,
    );
  if (a.pregnancyEdit && ongoing)
    actions.push(
      <Button key="outcome" icon="check" onClick={() => setOpen("outcome")}>
        Record the outcome
      </Button>,
    );

  const go = (tab: string) => setParams(tab === "schedule" ? {} : { tab }, { replace: true });
  const labsCount = (d.labs?.length ?? 0) + (d.vaccines?.length ?? 0);
  const tabs: TabDef[] = [
    { id: "schedule", label: "Schedule", panel: <ScheduleTab d={d} a={a} onBook={setStep} onTab={go} onEdit={() => setOpen("edit")} /> },
    ...(d.visits ? [{ id: "visits", label: <TabLabel text="Visits" n={d.visits.length} />, panel: <VisitsTab d={d} canEdit={a.recordVisits} onNew={canVisit ? () => setOpen("visit") : undefined} /> }] : []),
    ...(d.scans ? [{ id: "scans", label: <TabLabel text="Scans" n={d.scans.length} />, panel: <ScansTab d={d} canEdit={a.scansEdit} onNew={() => setOpen("scan")} /> }] : []),
    ...(d.labs && d.vaccines ? [{ id: "labs", label: <TabLabel text="Tests and vaccines" n={labsCount} />, panel: <LabsTab d={d} /> }] : []),
    ...(d.admissions ? [{ id: "admissions", label: <TabLabel text="Admissions" n={d.admissions.length} />, panel: <AdmissionsTab d={d} /> }] : []),
    ...(d.invoices ? [{ id: "bills", label: <TabLabel text="Bills" n={d.invoices.length} />, panel: <BillsTab d={d} /> }] : []),
  ];
  const tab = tabs.some((t) => t.id === params.get("tab")) ? params.get("tab")! : "schedule";

  return (
    <>
      <PageHead
        back={back}
        title={
          <span className="og-title">
            {p.patient_name}
            {!ongoing && <Badge tone={p.status === "delivered" ? "good" : "neutral"}>{p.status === "delivered" ? `Delivered ${shortDate(p.outcome_on, boot.today)}` : `Ended ${shortDate(p.outcome_on, boot.today)}`}</Badge>}
          </span>
        }
        sub={<Facts items={facts} />}
        actions={actions.length ? <>{actions}</> : undefined}
      >
        <PatientAlert p={{ alert: d.patient.alert, allergies: [] }} />
      </PageHead>

      <DatesCard d={d} />

      <Tabs label={`${p.patient_name}'s pregnancy`} tabs={tabs} value={tab} onChange={go} />
      <TabInView />

      {canVisit && (
        <VisitDialog
          open={open === "visit"}
          onClose={() => setOpen(null)}
          pregnancy={{ id: d.pregnancy.id, patient_name: p.patient_name, lmp: p.lmp, edd_scan: p.edd_scan, doctor: s.doctor }}
          limit={vitalsLimit}
        />
      )}
      {a.scansEdit && <AddScanDialog open={open === "scan"} onClose={() => setOpen(null)} patient={{ id: d.patient.id, name: p.patient_name }} pregnancyId={ongoing ? d.pregnancy.id : undefined} type={toBook?.kind === "scan" ? toBook.record : undefined} />}
      {a.pregnancyEdit && <OutcomeDialog open={open === "outcome"} onClose={() => setOpen(null)} pregnancy={{ id: d.pregnancy.id, patient_name: p.patient_name }} />}
      {a.pregnancyEdit && <PregnancyDialog open={open === "edit"} onClose={() => setOpen(null)} existing={d.pregnancy} />}
      <BookStepDialog open={!!step} onClose={() => setStep(null)} step={step} patient={{ id: d.patient.id, name: p.patient_name }} doctorId={p.doctor_id} />
    </>
  );
}

// ---------- Her dates ----------

function DatesCard({ d }: { d: PregnancyData }) {
  const boot = useBoot();
  const t = d.dates;
  const p = d.pregnancy.data;
  if (!t)
    return (
      <Card>
        <p className="muted">There's no last period or due date on this pregnancy yet, so her week can't be worked out. Change its details to add one.</p>
      </Card>
    );
  const ongoing = p.status === "ongoing";
  const days = t.days;
  const fill = (from: number, len: number) => `${Math.max(0, Math.min(1, (days - from) / len)) * 100}%`;
  return (
    <Card className="og-datescard">
      <div className="og-dates">
        <span className="og-dates__week" style={{ ["--p" as string]: Math.min(1, t.progress) }} aria-label={`${t.label}${ongoing ? " today" : " at the end"}`}>
          <span className="og-dates__n">{t.short}</span>
          <span className="og-dates__w">weeks</span>
        </span>
        <div className="og-dates__item">
          <span className="og-dates__label">{ongoing ? "This week" : p.status === "delivered" ? "Born at" : "Ended at"}</span>
          <span className="og-dates__value">{t.label}</span>
          <span className="og-dates__sub">{t.trimester_label} trimester</span>
        </div>
        <div className="og-dates__item">
          <span className="og-dates__label">Due date</span>
          <span className="og-dates__value">{t.edd_label}</span>
          <span className="og-dates__sub">{ongoing ? (t.days_to_go > 0 ? `In ${plural(t.days_to_go, "day")}` : t.days_to_go === 0 ? "Today" : `${plural(-t.days_to_go, "day")} past`) : t.by === "scan" ? "From the dating scan" : "From her last period"}</span>
        </div>
        <div className="og-dates__item">
          <span className="og-dates__label">Last period</span>
          <span className="og-dates__value">{t.lmp_label}</span>
          <span className="og-dates__sub">{t.by === "scan" ? `Counted back from the dating scan's due date${t.edd_lmp ? `; by her last period it was ${shortDate(t.edd_lmp, boot.today)}` : ""}` : "Her due date is 40 weeks later"}</span>
        </div>
        <div className="og-terms" aria-hidden="true">
          <span className="og-terms__bar">
            <span>
              <i style={{ inlineSize: fill(0, 98) }} />
            </span>
            <span>
              <i style={{ inlineSize: fill(98, 98) }} />
            </span>
            <span>
              <i style={{ inlineSize: fill(196, 84) }} />
            </span>
          </span>
          <span className="og-terms__labels">
            <span data-on={t.trimester === 1 || undefined}>First trimester</span>
            <span data-on={t.trimester === 2 || undefined}>Second</span>
            <span data-on={t.trimester === 3 || undefined}>
              Third<span className="og-terms__more">, to 40 weeks</span>
            </span>
          </span>
        </div>
      </div>
    </Card>
  );
}

// ---------- Schedule ----------

function ScheduleTab({ d, a, onBook, onTab, onEdit }: { d: PregnancyData; a: Access; onBook: (s: StepView) => void; onTab: (t: string) => void; onEdit: () => void }) {
  const boot = useBoot();
  const p = d.pregnancy.data;
  const s = d.summary;
  const ongoing = p.status === "ongoing";
  const next = s.next ? d.timeline.find((x) => x.id === s.next!.id) : undefined;
  const others = s.overdue.filter((o) => o.id !== s.next?.id);
  const last = d.visits?.[d.visits.length - 1];
  const upcoming = d.appointments.upcoming;
  const history = [p.gravida ? `Pregnancy ${p.gravida}` : "", p.para !== null ? plural(p.para, "birth") : "", p.living !== null ? plural(p.living, "living child", "living children") : "", p.abortions ? plural(p.abortions, "miscarriage or abortion", "miscarriages or abortions") : ""].filter(Boolean).join(" · ");
  const blood = [optionLabel(BLOOD_GROUPS, p.blood_group), p.rh ? optionLabel(RH, p.rh).toLowerCase() : ""].filter(Boolean).join(" ");
  const pkg = d.invoices?.find((i) => i.id === p.package_invoice_id);

  return (
    <div className="og-preg">
      <Card title="The clinic's schedule" sub={ongoing ? "From the first visit to the check after the birth. Book any step that isn't done or booked." : "What was done in this pregnancy, and the check after the birth."}>
        <Timeline steps={d.timeline} today={boot.today} dates={d.dates} status={p.status} outcomeOn={p.outcome_on} canBook={a.book} onBook={onBook} patientName={p.patient_name} />
      </Card>
      <div className="og-stack">
        {ongoing && next && (
          <Card className="og-next">
            <div className="og-part__head">
              <p className="og-next__title">Next: {next.name}</p>
              <StepStatusBadge status={next.status} label={next.status_label} />
            </div>
            <p className="og-next__sub">{next.status === "booked" && next.booked ? `${bookedText(next.booked)}.` : [next.window_label, next.weeks_label, next.service?.price_label].filter(Boolean).join(" · ")}</p>
            {next.status === "booked" && next.booked ? (
              <Link className="og-steplink" to={`/calendar?day=${next.booked.start.slice(0, 10)}&appt=${next.booked.appointment_id}`}>
                Open it in the calendar
              </Link>
            ) : a.book ? (
              <p className="muted small">Book it with the button at the top, or any step in the schedule.</p>
            ) : null}
            {others.length > 0 && (
              <p className="og-next__also">
                Also overdue: {others.map((o) => `${o.name} (due by ${shortDate(o.due_by, boot.today)})`).join(", ")}.
              </p>
            )}
          </Card>
        )}
        <Card
          title="Her pregnancy"
          actions={
            a.pregnancyEdit && (
              <Button size="small" variant="quiet" icon="edit" onClick={onEdit}>
                Change details
              </Button>
            )
          }
        >
          <KeyValues
            items={[
              ["Antenatal no.", <Code key="c" value={p.anc_no} label="antenatal number" />],
              ["Doctor", s.doctor || "Not chosen"],
              ["Pregnancies so far", a.clinical ? history || null : null],
              ["Blood group", a.clinical ? blood || "Not recorded" : null],
              ["Week-by-week notes", p.weekly ? "Sent on WhatsApp" : null],
              ["Care package", d.invoices ? (pkg ? <Link to={`/billing/${pkg.id}`}>{`${pkg.data.number || "Draft"}: ${optionLabel(statusesOf("invoice"), pkg.data.status).toLowerCase()}`}</Link> : "Not billed") : null],
              ["Delivery", p.status === "delivered" ? `${d.labels.delivery || "Recorded"}${p.babies && p.babies > 1 ? `, ${p.babies} babies` : ""}${p.baby_weight ? `, ${(p.baby_weight / 1000).toFixed(2)} kg` : ""}` : null],
              ["Notes on the outcome", a.clinical && p.outcome_note ? p.outcome_note : null],
            ]}
          />
        </Card>
        {a.clinical && (
          <Card title="Risk flags" sub="For the doctor's review, not a diagnosis.">
            {s.risk_labels.length ? <RiskBadges risks={s.risks} labels={s.risk_labels} /> : <p className="muted">No risk flags.</p>}
            {p.risk_note && <p className="og-text og-gap">{p.risk_note}</p>}
            {p.birth_plan && (
              <div className="og-part og-gap">
                <p className="og-part__title">Birth plan</p>
                <p className="og-text">{p.birth_plan}</p>
              </div>
            )}
          </Card>
        )}
        {last && (
          <Card title="Latest visit" sub={`${dayDate(last.data.date, boot.today)}${last.data.week ? `, at ${last.data.week} weeks` : ""}${last.doctor ? `, ${last.doctor}` : ""}`}>
            <div className="og-vitals">
              <Vital label="Blood pressure" value={last.data.bp_sys !== null ? `${last.data.bp_sys}/${last.data.bp_dia ?? "?"}` : null} tone={last.data.bp_flag ? "bad" : undefined} />
              <Vital label="Weight" value={last.data.weight} unit="kg" />
              <Vital label="Fundal height" value={last.data.fundal_height} unit="cm" />
              <Vital label="Baby's heartbeat" value={last.data.fhr} unit="bpm" />
            </div>
            {last.data.notes && <p className="og-text og-gap">{last.data.notes}</p>}
            <button type="button" className="og-cardlink og-linkbtn" onClick={() => onTab("visits")}>
              All visits and charts
            </button>
          </Card>
        )}
        <Card title="Coming up">
          {upcoming.length ? (
            <ul className="list">
              {upcoming.map((x) => (
                <ApptRow key={x.id} a={x} providerName={() => x.doctor} today={boot.today} />
              ))}
            </ul>
          ) : (
            <p className="muted">{a.book ? "Nothing booked. Book the next step from the schedule." : "Nothing booked."}</p>
          )}
        </Card>
      </div>
    </div>
  );
}

function Vital({ label, value, unit, tone }: { label: string; value: number | string | null; unit?: string; tone?: "bad" }) {
  return (
    <div className="og-vital" data-tone={tone}>
      <span className="og-vital__label">{label}</span>
      <span className="og-vital__value">
        {value === null || value === "" ? (
          <span className="muted">Not taken</span>
        ) : (
          <>
            {value}
            {unit && <small> {unit}</small>}
          </>
        )}
      </span>
    </div>
  );
}

// ---------- Visits ----------

function VisitsTab({ d, canEdit, onNew }: { d: PregnancyData; canEdit: boolean; onNew?: () => void }) {
  const boot = useBoot();
  const [editing, setEditing] = useState<VisitRow | null>(null);
  const v = d.vitals!;
  const visits = [...(d.visits ?? [])].sort((x, y) => y.data.date.localeCompare(x.data.date));
  const when = (date: string, week: string) => `${week ? `${week} weeks, ` : ""}${dayDate(date, boot.today)}`;
  const p = d.pregnancy.data;
  return (
    <div className="og-stack">
      <div className="dn-tabhead">
        <p className="muted">Weight, blood pressure, fundal height and the baby's heartbeat at each visit. Readings at or over {v.limit.sys}/{v.limit.dia} are flagged for her doctor.</p>
        {/* The same as the main button at the top, so it's the quieter one here. */}
        {onNew && (
          <Button icon="plus" onClick={onNew}>
            Record a visit
          </Button>
        )}
      </div>
      {!visits.length ? (
        <Card>
          <Empty icon="calendar" title="No visits recorded yet" action={onNew ? <Button icon="plus" onClick={onNew}>Record a visit</Button> : undefined}>
            <p>Each visit's weight, blood pressure and the rest show here, with charts over the weeks.</p>
          </Empty>
        </Card>
      ) : (
        <>
          <Card>
            {v.bp.length ? (
              <LineChart
                title="Blood pressure"
                subtitle={`At each visit, by her week. The clinic's limit is ${v.limit.sys}/${v.limit.dia}.`}
                points={v.bp}
                series={[
                  { key: "sys", label: "Upper number", value: (x) => x.sys, cls: "line--brand" },
                  { key: "dia", label: "Lower number", value: (x) => x.dia, cls: "line--second" },
                ]}
                xLabel={(x) => x.week}
                yFormat={(n) => String(Math.round(n))}
                zeroLine={false}
                readout={(x) => (
                  <>
                    {when(x.date, x.week)}: <strong>{x.sys}/{x.dia ?? "?"}</strong>
                    {x.high ? <span className="og-bp-high"> at or over the limit</span> : null}
                  </>
                )}
                summary={`Blood pressure at ${plural(v.bp.length, "visit")}, latest ${v.bp.at(-1)!.sys}/${v.bp.at(-1)!.dia ?? "?"}.`}
              />
            ) : (
              <p className="muted">Blood pressure shows here once a visit records it.</p>
            )}
          </Card>
          <div className="og-charts">
            <Card>
              {v.weight.length ? (
                <LineChart
                  title="Weight"
                  subtitle="In kilograms, at each visit."
                  points={v.weight}
                  series={[{ key: "w", label: "Weight", value: (x) => x.value, cls: "line--brand" }]}
                  xLabel={(x) => x.week}
                  yFormat={(n) => `${Math.round(n * 10) / 10} kg`}
                  zeroLine={false}
                  readout={(x) => (
                    <>
                      {when(x.date, x.week)}: <strong>{x.value} kg</strong>
                    </>
                  )}
                  summary={`Weight at ${plural(v.weight.length, "visit")}, latest ${v.weight.at(-1)!.value} kg.`}
                />
              ) : (
                <p className="muted">Weight shows here once a visit records it.</p>
              )}
            </Card>
            <Card>
              {v.fundal.length ? (
                <LineChart
                  title="Fundal height"
                  subtitle="In centimetres, at each visit."
                  points={v.fundal}
                  series={[{ key: "f", label: "Fundal height", value: (x) => x.value, cls: "line--brand" }]}
                  xLabel={(x) => x.week}
                  yFormat={(n) => `${Math.round(n)} cm`}
                  zeroLine={false}
                  readout={(x) => (
                    <>
                      {when(x.date, x.week)}: <strong>{x.value} cm</strong>
                    </>
                  )}
                  summary={`Fundal height at ${plural(v.fundal.length, "visit")}, latest ${v.fundal.at(-1)!.value} cm.`}
                />
              ) : (
                <p className="muted">Fundal height shows here once a visit records it, usually from about 20 weeks.</p>
              )}
            </Card>
          </div>
          <Card title="Every visit" sub={plural(visits.length, "visit")} pad={false}>
            <Table
              rows={visits}
              caption="Antenatal visits"
              onOpen={canEdit ? (r) => setEditing(r) : undefined}
              columns={[
                {
                  key: "date",
                  label: "Visit",
                  render: (r) => (
                    <span className="dn-cellstack">
                      <span className="dn-nowrap">{dayDate(r.data.date, boot.today)}</span>
                      <span className="dn-cellsub">{r.data.week ? `${r.data.week} weeks` : ""}</span>
                    </span>
                  ),
                },
                { key: "bp", label: "Blood pressure", render: (r) => (r.data.bp_sys !== null ? <span className={r.data.bp_flag ? "og-bp-high num" : "num"}>{`${r.data.bp_sys}/${r.data.bp_dia ?? "?"}`}</span> : <span className="muted">Not taken</span>) },
                { key: "weight", label: "Weight", align: "end", render: (r) => (r.data.weight !== null ? <span className="num">{r.data.weight} kg</span> : <span className="muted">–</span>) },
                { key: "fundal", label: "Fundal height", align: "end", render: (r) => (r.data.fundal_height !== null ? <span className="num">{r.data.fundal_height} cm</span> : <span className="muted">–</span>) },
                { key: "fhr", label: "Heartbeat", align: "end", render: (r) => (r.data.fhr !== null ? <span className="num">{r.data.fhr}</span> : <span className="muted">–</span>) },
                { key: "urine", label: "Urine protein", wide: true, render: (r) => (r.data.urine_protein ? optionLabel(URINE, r.data.urine_protein) : <span className="muted">–</span>) },
                { key: "swelling", label: "Swelling", wide: true, render: (r) => (r.data.swelling ? optionLabel(SWELLING, r.data.swelling) : <span className="muted">–</span>) },
                { key: "pres", label: "Presentation", wide: true, render: (r) => (r.data.presentation ? optionLabel(PRESENTATIONS, r.data.presentation) : <span className="muted">–</span>) },
                { key: "notes", label: "Notes", wide: true, render: (r) => (r.data.notes ? <span className="og-clamp">{r.data.notes}</span> : <span className="muted">–</span>) },
              ]}
            />
          </Card>
        </>
      )}
      {canEdit && <VisitDialog open={!!editing} onClose={() => setEditing(null)} existing={editing} pregnancy={{ id: d.pregnancy.id, patient_name: p.patient_name, lmp: p.lmp, edd_scan: p.edd_scan, doctor: d.summary.doctor }} limit={v.limit} />}
    </div>
  );
}

// ---------- Scans ----------

function ScansTab({ d, canEdit, onNew }: { d: PregnancyData; canEdit: boolean; onNew: () => void }) {
  const boot = useBoot();
  const [open, setOpen] = useState<ScanRow | null>(null);
  const scans = [...(d.scans ?? [])].sort((x, y) => y.data.date.localeCompare(x.data.date));
  return (
    <div className="og-stack">
      <div className="dn-tabhead">
        <p className="muted">Her scans in this pregnancy, each with its Form F in the PCPNDT register.</p>
        {/* Also at the top of the page. */}
        {canEdit && (
          <Button icon="plus" onClick={onNew}>
            Add a scan
          </Button>
        )}
      </div>
      <ScanTable rows={scans} today={boot.today} canEdit={canEdit} onOpen={setOpen} empty={<Card><Empty icon="eye" title="No scans in this pregnancy yet" action={canEdit ? <Button icon="plus" onClick={onNew}>Add a scan</Button> : undefined}><p>A scan added here gets its Form F at once, for this month's register.</p></Empty></Card>} />
      <ScanReportDialog scan={open} onClose={() => setOpen(null)} canEdit={canEdit} />
    </div>
  );
}

/** Scans as a table: date and week, the scan, who did it, the report and its Form F. */
export function ScanTable({ rows, today, canEdit, onOpen, empty, showPatient }: { rows: ScanRow[]; today: string; canEdit: boolean; onOpen: (s: ScanRow) => void; empty: ReactNode; showPatient?: boolean }) {
  return (
    <Table
      rows={rows}
      caption="Scans"
      onOpen={onOpen}
      empty={empty}
      columns={[
        {
          key: "date",
          label: "Date",
          render: (r) => (
            <span className="dn-cellstack">
              <span className="dn-nowrap">{dayDate(r.data.date, today)}</span>
              <span className="dn-cellsub">{r.data.week ? `${r.data.week} weeks` : "Not in pregnancy"}</span>
            </span>
          ),
        },
        ...(showPatient
          ? [
              {
                key: "patient",
                label: "Patient",
                render: (r: ScanRow) => (
                  <Link to={`/patients/${r.data.patient_id}?tab=scans`} className="dn-plainlink dn-nowrap" onClick={(e) => e.stopPropagation()}>
                    {r.data.patient_name}
                  </Link>
                ),
              },
            ]
          : []),
        { key: "type", label: "Scan", render: (r) => r.type_label },
        { key: "by", label: "Done by", wide: true, render: (r) => r.doctor || <span className="muted">Not recorded</span> },
        {
          key: "report",
          label: "Report",
          render: (r) =>
            r.data.status === "reported" ? (
              <Badge tone="good" dot>
                Reported
              </Badge>
            ) : canEdit ? (
              <Button size="small" onClick={(e) => (e.stopPropagation(), onOpen(r))} aria-label={`Write the report: ${r.data.patient_name}'s ${r.type_label.toLowerCase()}`}>
                Write the report
              </Button>
            ) : (
              <Badge tone="warn" dot>
                Report to write
              </Badge>
            ),
        },
        {
          key: "form",
          label: "Form F",
          render: (r) =>
            r.form_f ? (
              <span className="og-ff">
                <Link to={`/scans/form-f/${r.form_f.id}`} className="dn-plainlink dn-nowrap" onClick={(e) => e.stopPropagation()}>
                  {r.form_f.ref_no}
                </Link>
                {r.form_f.status === "complete" ? (
                  <Badge tone="good" dot>
                    Complete
                  </Badge>
                ) : (
                  <Badge tone="warn" dot>{`${plural(r.form_f.missing.length, "thing")} to add`}</Badge>
                )}
              </span>
            ) : (
              <span className="muted">Not needed</span>
            ),
        },
      ]}
    />
  );
}

// ---------- Tests and vaccines ----------

function LabsTab({ d }: { d: PregnancyData }) {
  const boot = useBoot();
  const a = useAccess();
  const [result, setResult] = useState<LabRow | null>(null);
  const [ordering, setOrdering] = useState(false);
  const [vaccine, setVaccine] = useState(false);
  const labs = [...(d.labs ?? [])].sort((x, y) => y.data.date.localeCompare(x.data.date));
  const vaccines = d.vaccines ?? [];
  const patient = { id: d.patient.id, name: d.pregnancy.data.patient_name };
  return (
    <div className="og-stack">
      <div className="dn-tabhead">
        <p className="muted">Tests in this pregnancy and their results, and her vaccines. Abnormal results go to her doctor.</p>
        {a.labsEdit && (
          <span className="og-buttons">
            <Button icon="plus" onClick={() => setVaccine(true)}>
              Record a vaccine
            </Button>
            <Button variant="primary" icon="plus" onClick={() => setOrdering(true)}>
              Order a test
            </Button>
          </span>
        )}
      </div>
      <Card title="Tests" pad={false}>
        <LabTable rows={labs} today={boot.today} onResult={setResult} empty={<p className="muted dn-pad">No tests in this pregnancy yet.</p>} />
      </Card>
      <Card title="Vaccines" pad={false}>
        <Table
          rows={vaccines}
          caption="Vaccines"
          empty={<p className="muted dn-pad">No vaccines recorded in this pregnancy. Tdap is due from 27 weeks in the clinic's schedule.</p>}
          columns={[
            { key: "v", label: "Vaccine", render: (r) => `${r.vaccine_label}${r.data.dose ? `, dose ${r.data.dose}` : ""}` },
            { key: "due", label: "Due", render: (r) => (r.data.due_on ? shortDate(r.data.due_on, boot.today) : <span className="muted">–</span>) },
            { key: "given", label: "Given on", render: (r) => (r.data.given_on ? shortDate(r.data.given_on, boot.today) : <span className="muted">Not yet</span>) },
            { key: "batch", label: "Batch no.", wide: true, render: (r) => r.data.batch || <span className="muted">–</span> },
            { key: "status", label: "Status", render: (r) => <Status options={VACCINE_STATUSES} value={r.data.status} /> },
          ]}
        />
      </Card>
      <ResultDialog lab={result} onClose={() => setResult(null)} />
      <OrderTestDialog open={ordering} onClose={() => setOrdering(false)} patient={patient} />
      <RecordVaccineDialog open={vaccine} onClose={() => setVaccine(false)} patient={patient} />
    </div>
  );
}

/** Tests as a table: when, which, where it's got to, the result and the next step. */
export function LabTable({ rows, today, onResult, empty, showPatient }: { rows: LabRow[]; today: string; onResult: (l: LabRow) => void; empty: ReactNode; showPatient?: boolean }) {
  const a = useAccess();
  // In og-list, a phone's stacked row leaves out a next step that has nothing to do.
  return (
    <div className="og-list">
      <Table
        rows={rows}
        caption="Tests"
        empty={empty}
        columns={[
          {
            key: "date",
            label: "Ordered",
            render: (r) => (
              <span className="dn-cellstack og-nowrap">
                <span>{shortDate(r.data.date, today)}</span>
                <span className="dn-cellsub">{r.data.lab || ""}</span>
              </span>
            ),
          },
          ...(showPatient
            ? [
                {
                  key: "patient",
                  label: "Patient",
                  render: (r: LabRow) => (
                    <Link to={`/patients/${r.data.patient_id}?tab=tests`} className="dn-plainlink dn-nowrap">
                      {r.data.patient_name}
                    </Link>
                  ),
                },
              ]
            : []),
          { key: "test", label: "Test", render: (r) => r.test_label },
          {
            key: "result",
            label: "Result",
            render: (r) =>
              r.data.result || r.data.value !== null ? (
                <span className="dn-cellstack">
                  <span className="og-clamp">{r.data.result || `${r.data.value} ${r.data.unit}`}</span>
                  {r.data.abnormal && (
                    <span>
                      <Badge tone="bad">Abnormal</Badge>
                    </span>
                  )}
                </span>
              ) : (
                <span className="muted">{r.data.sample_on ? `Sample taken ${shortDate(r.data.sample_on, today)}` : "Not back yet"}</span>
              ),
          },
          { key: "status", label: "Status", render: (r) => <Status options={LAB_STATUSES} value={r.data.status} /> },
          ...(a.labsEdit ? [{ key: "act", label: "Next step", render: (r: LabRow) => <LabActions lab={r} onResult={onResult} /> }] : []),
        ]}
      />
    </div>
  );
}

// ---------- Admissions ----------

function AdmissionsTab({ d }: { d: PregnancyData }) {
  const boot = useBoot();
  const a = useAccess();
  const [admitting, setAdmitting] = useState(false);
  const rows = d.admissions ?? [];
  const inNow = rows.some((r) => r.data.status === "admitted");
  const p = d.pregnancy.data;
  return (
    <div className="og-stack">
      <div className="dn-tabhead">
        <p className="muted">Her stays in the maternity home in this pregnancy.</p>
        {a.maternityEdit && !inNow && p.status === "ongoing" && (
          <Button variant="primary" icon="plus" onClick={() => setAdmitting(true)}>
            Admit her
          </Button>
        )}
      </div>
      <Table
        rows={rows}
        caption="Admissions"
        to={(r) => `/maternity/${r.id}`}
        empty={
          <Card>
            <Empty icon="layers" title="No admissions in this pregnancy">
              <p>When she's admitted for the delivery or for observation, her stay shows here.</p>
            </Empty>
          </Card>
        }
        columns={[
          { key: "ip", label: "IP no.", render: (r) => r.data.ip_no },
          { key: "bed", label: "Bed", render: (r) => r.bed_label },
          { key: "reason", label: "Reason", render: (r) => r.reason_label },
          { key: "in", label: "Admitted", render: (r) => `${shortDate(r.data.admitted_at.slice(0, 10), boot.today)}, ${formatTime(r.data.admitted_at)}` },
          { key: "out", label: "Discharged", wide: true, render: (r) => (r.data.discharged_at ? `${shortDate(r.data.discharged_at.slice(0, 10), boot.today)}, ${formatTime(r.data.discharged_at)}` : <span className="muted">Still in</span>) },
          { key: "status", label: "Status", render: (r) => <Status options={ADMISSION_STATUSES} value={r.data.status} /> },
        ]}
      />
      <AdmitDialog open={admitting} onClose={() => setAdmitting(false)} patient={{ id: d.patient.id, name: p.patient_name }} pregnancyId={d.pregnancy.id} />
    </div>
  );
}

// ---------- Bills ----------

function BillsTab({ d }: { d: PregnancyData }) {
  const boot = useBoot();
  const a = useAccess();
  const nav = useNavigate();
  const toast = useToast();
  const p = d.pregnancy.data;
  const invoices = d.invoices ?? [];
  const due = invoices.filter((i) => i.data.status !== "cancelled" && i.data.status !== "draft").reduce((s, i) => s + Math.max(0, (i.amount ?? 0) - (i.data.paid ?? 0)), 0);
  const pkg = invoices.find((i) => i.id === p.package_invoice_id && i.data.status !== "cancelled");
  const newBill = useAction((b: Record<string, unknown>) => post<Rec<Invoice>>("/r/invoice", b));
  const billPkg = useAction(() => post<Rec<Invoice>>(`/obgyn/pregnancies/${d.pregnancy.id}/package`, {}));
  const bill = async () => {
    try {
      const inv = await newBill.mutateAsync({ party_entity: "patient", party_id: d.patient.id, party_name: p.patient_name, party_phone: d.patient.phone, date: boot.today, items: [] });
      nav(`/billing/${inv.id}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't start a bill.", "error");
    }
  };
  return (
    <div className="og-stack">
      <Card title="Pregnancy care package" sub="Every antenatal visit from the first one to the delivery, on one bill.">
        {pkg ? (
          <p>
            Billed on <Link to={`/billing/${pkg.id}`}>{pkg.data.number || "a draft bill"}</Link>: {money(pkg.amount ?? 0)}, {money(pkg.data.paid ?? 0)} paid.
          </p>
        ) : a.billEdit && p.status === "ongoing" ? (
          <div className="og-part__head">
            <p className="muted">Not billed yet. Billing it makes a draft bill for the package, linked to this pregnancy.</p>
            <Button
              icon="receipt"
              busy={billPkg.isPending}
              onClick={async () => {
                try {
                  const inv = await billPkg.mutateAsync(undefined);
                  toast("The care package is on a draft bill. Issue it when she's ready to pay.");
                  nav(`/billing/${inv.id}`);
                } catch (err) {
                  toast(err instanceof Error ? err.message : "Couldn't bill the package.", "error");
                }
              }}
            >
              Bill the care package
            </Button>
          </div>
        ) : (
          <p className="muted">Not billed.</p>
        )}
      </Card>
      <PatientBills data={{ invoices, due }} canBill={a.billEdit} onBill={() => void bill()} billing={newBill.isPending} />
    </div>
  );
}
