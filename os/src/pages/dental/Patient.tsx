// One patient: who they are, their medical alert in red, and tabs for
// appointments, the dental chart, treatment plans, clinical notes,
// prescriptions, consent forms, X-rays and bills. The main actions sit at
// the top: book, bill, message and edit.

import { useState, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { APPOINTMENT_STATUSES } from "../../../shared/entities.ts";
import { formatDate, formatTime } from "../../../shared/dates.ts";
import { money, phone as fmtPhone, plural } from "../../../shared/format.ts";
import { post } from "../../lib/api.ts";
import { useAction, useApi, useList } from "../../lib/data.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { Tabs, type TabDef } from "../../components/Tabs.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, Card, Empty, ErrorNote, KeyValues, Loading, Note, PageHead, Status, Table } from "../../components/ui.tsx";
import { BookDialog } from "./BookDialog.tsx";
import { ClinicalNotes, ConsentForms, Prescriptions } from "./Clinical.tsx";
import { DentalChart } from "./DentalChart.tsx";
import { PatientFiles } from "./Files.tsx";
import { Plans } from "./Plans.tsx";
import { LIVE, TabLabel, ageOf, labelOf, statusesOf, type Appt, type Invoice, type PatientData, type Provider } from "./kit.tsx";
import "./dental.css";

const INVOICE_STATUSES = statusesOf("invoice");
const PLAN_STATUSES = statusesOf("plan");
const LAB_STATUSES = statusesOf("lab_order");

export function PatientPage() {
  const { id = "" } = useParams();
  const boot = useBoot();
  const can = useCan();
  const nav = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const q = useApi<PatientData>(`/dental/patients/${id}`);
  const providers = useList<Provider>("provider", { limit: 100 });
  const [booking, setBooking] = useState(false);
  const [editing, setEditing] = useState(false);
  const newBill = useAction((b: Record<string, unknown>) => post<Rec<Invoice>>("/r/invoice", b));
  const startChat = useAction((b: { phone: string; name: string }) => post<{ id: string }>("/conversations", b));

  const back = { to: "/patients", label: "Patients" };
  if (q.isLoading)
    return (
      <>
        <PageHead title="Patient" back={back} />
        <Loading />
      </>
    );
  if (q.error || !q.data)
    return (
      <>
        <PageHead title="Patient" back={back} />
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );

  const d = q.data;
  const p = d.patient.data;
  const age = ageOf(p.dob, boot.today);
  const providerOf = (pid: string) => providers.data?.items.find((x) => x.id === pid);
  const providerName = (pid: string) => providerOf(pid)?.data.name ?? "";
  const clinical = can("clinical");
  const clinicalEdit = can("clinical", "edit");
  const billing = can("billing");
  const billEdit = can("billing", "edit");
  const chatOpen = !!d.conversation && can("messages");
  const chatNew = !d.conversation && !!p.phone && can("messages", "edit");

  const bill = async () => {
    try {
      const inv = await newBill.mutateAsync({ party_entity: "patient", party_id: d.patient.id, party_name: p.name, party_phone: p.phone, date: boot.today, items: [] });
      nav(`/billing/${inv.id}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't start a bill.", "error");
    }
  };
  const message = async () => {
    if (d.conversation) return nav(`/messages/${d.conversation}`);
    try {
      const r = await startChat.mutateAsync({ phone: p.phone, name: p.name });
      nav(`/messages/${r.id}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't open the chat.", "error");
    }
  };

  const facts = [p.code, age !== null ? `${age} years` : "", labelOf("patient", "gender", p.gender), p.language && p.language !== "en" ? `Messages in ${labelOf("patient", "language", p.language)}` : ""].filter(Boolean);

  const tabs: TabDef[] = [
    { id: "overview", label: "Overview", panel: <Overview data={d} providerName={providerName} onTab={(t) => setParams({ tab: t }, { replace: true })} /> },
    ...(clinical
      ? [
          { id: "chart", label: <TabLabel text="Dental chart" n={d.chart.length} />, panel: <DentalChart patientId={d.patient.id} entries={d.chart} providerName={providerName} canEdit={clinicalEdit} age={age} /> },
          { id: "plans", label: <TabLabel text="Treatment plans" n={d.plans.length} />, panel: <Plans patient={d.patient} plans={d.plans} invoices={d.invoices} canEdit={clinicalEdit} canBill={billEdit} /> },
          { id: "notes", label: <TabLabel text="Clinical notes" n={d.visits.length} />, panel: <ClinicalNotes patient={d.patient} visits={d.visits} providerOf={providerOf} canEdit={clinicalEdit} /> },
          { id: "prescriptions", label: <TabLabel text="Prescriptions" n={d.prescriptions.length} />, panel: <Prescriptions patient={d.patient} prescriptions={d.prescriptions} providerOf={providerOf} canEdit={clinicalEdit} age={age} /> },
          { id: "consents", label: <TabLabel text="Consent forms" n={d.consents.length} />, panel: <ConsentForms patient={d.patient} consents={d.consents} canEdit={clinicalEdit} /> },
        ]
      : []),
    { id: "files", label: <TabLabel text="X-rays and files" n={d.files.length} />, panel: <PatientFiles patient={d.patient} files={d.files} canEdit={can("patients", "edit")} /> },
    ...(billing ? [{ id: "bills", label: <TabLabel text="Bills" n={d.invoices.length} />, panel: <Bills data={d} canBill={billEdit} onBill={() => void bill()} billing={newBill.isPending} /> }] : []),
  ];
  const tab = tabs.some((t) => t.id === params.get("tab")) ? params.get("tab")! : "overview";

  return (
    <>
      <PageHead
        back={back}
        title={p.name}
        sub={
          <span className="dn-facts">
            {facts.map((f) => (
              <span key={f}>{f}</span>
            ))}
            {p.phone && (
              <a href={`tel:${p.phone}`} className="num">
                {fmtPhone(p.phone)}
              </a>
            )}
          </span>
        }
        actions={
          <>
            {can("calendar", "edit") && (
              <Button variant="primary" icon="calendar" onClick={() => setBooking(true)}>
                Book appointment
              </Button>
            )}
            {billEdit && (
              <Button icon="receipt" busy={newBill.isPending} onClick={() => void bill()}>
                New bill
              </Button>
            )}
            {(chatOpen || chatNew) && (
              <Button icon="chat" busy={startChat.isPending} onClick={() => void message()}>
                Message on WhatsApp
              </Button>
            )}
            {can("patients", "edit") && (
              <Button icon="edit" onClick={() => setEditing(true)}>
                Edit details
              </Button>
            )}
          </>
        }
      >
        {(p.alert || !!p.allergies?.length) && (
          <Note tone="bad" icon="alert">
            <div className="dn-alertnote">
              {p.alert && (
                <p>
                  <strong>Medical alert:</strong> {p.alert}
                </p>
              )}
              {!!p.allergies?.length && (
                <p>
                  <strong>Allergies:</strong> {p.allergies.join(", ")}
                </p>
              )}
            </div>
          </Note>
        )}
      </PageHead>

      <Tabs label={`${p.name}'s record`} tabs={tabs} value={tab} onChange={(t) => setParams(t === "overview" ? {} : { tab: t }, { replace: true })} />

      <BookDialog open={booking} onClose={() => setBooking(false)} preset={{ patient: { id: d.patient.id, name: p.name } }} />
      <RecordDialog entity="patient" id={d.patient.id} open={editing} onClose={() => setEditing(false)} title={`Change ${p.name}'s details`} />
    </>
  );
}

// ---------- Overview ----------

function ApptRow({ a, providerName, today }: { a: Rec<Appt>; providerName: (id: string) => string; today: string }) {
  const day = a.data.start.slice(0, 10);
  return (
    <li>
      <Link to={`/calendar?day=${day}&appt=${a.id}`} className="dn-when" aria-label={`${formatDate(day, { weekday: true })} at ${formatTime(a.data.start)}: open in the calendar`}>
        <span className="dn-when__day">{formatDate(day, { weekday: true, noYear: day.slice(0, 4) === today.slice(0, 4) })}</span>
        <span className="dn-when__time">{formatTime(a.data.start)}</span>
      </Link>
      <div className="list__main">
        <span className="list__title">{a.data.treatment_name || "Consultation"}</span>
        <span className="list__sub">{providerName(a.data.provider_id)}</span>
      </div>
      <span className="list__end">
        <Status options={APPOINTMENT_STATUSES} value={a.data.status} />
      </span>
    </li>
  );
}

function Overview({ data, providerName, onTab }: { data: PatientData; providerName: (id: string) => string; onTab: (t: string) => void }) {
  const boot = useBoot();
  const can = useCan();
  const [allPast, setAllPast] = useState(false);
  const p = data.patient.data;
  const upcoming = data.appointments.filter((a) => LIVE.includes(a.data.status) && a.data.start.slice(0, 10) >= boot.today).sort((a, b) => a.data.start.localeCompare(b.data.start));
  const past = data.appointments.filter((a) => !upcoming.includes(a)).sort((a, b) => b.data.start.localeCompare(a.data.start));
  const pastShown = allPast ? past : past.slice(0, 6);
  const openPlans = data.plans.filter((x) => ["proposed", "accepted", "in_progress"].includes(x.data.status));
  const openLabs = data.labs.filter((l) => l.data.status !== "fitted");
  const date = (d: string) => formatDate(d, { noYear: d.slice(0, 4) === boot.today.slice(0, 4) });
  const tags = (xs: string[] | undefined): ReactNode => (xs?.length ? <span className="dn-tags">{xs.map((x) => <Badge key={x}>{x}</Badge>)}</span> : null);

  return (
    <div className="grid-3">
      <div className="dn-stack">
        <Card title="Coming up">
          {upcoming.length ? (
            <ul className="list">
              {upcoming.map((a) => (
                <ApptRow key={a.id} a={a} providerName={providerName} today={boot.today} />
              ))}
            </ul>
          ) : (
            <p className="muted">{can("calendar", "edit") ? "Nothing booked. Book the next visit with Book appointment at the top of the page." : "Nothing booked."}</p>
          )}
        </Card>
        <Card title="Past visits" sub={past.length ? plural(past.length, "appointment") : undefined}>
          {past.length ? (
            <>
              <ul className="list">
                {pastShown.map((a) => (
                  <ApptRow key={a.id} a={a} providerName={providerName} today={boot.today} />
                ))}
              </ul>
              {past.length > 6 && (
                <Button size="small" variant="quiet" icon="chevronDown" aria-expanded={allPast} onClick={() => setAllPast((x) => !x)}>
                  {allPast ? "Show fewer" : `Show all ${past.length}`}
                </Button>
              )}
            </>
          ) : (
            <p className="muted">No visits yet.</p>
          )}
        </Card>
      </div>
      <div className="dn-stack">
        <Card title="At a glance">
          <KeyValues
            items={[
              [
                "Money due",
                can("billing") && data.due > 0 ? (
                  <button type="button" className="dn-linkbtn dn-due" onClick={() => onTab("bills")}>
                    {money(data.due)}
                  </button>
                ) : (
                  <span className={data.due > 0 ? "dn-due" : undefined}>{data.due > 0 ? money(data.due) : "Nothing due"}</span>
                ),
              ],
              ["Last visit", p.last_visit ? date(p.last_visit) : "No visits yet"],
              [
                "Recall due",
                p.recall_due ? (
                  p.recall_due <= boot.today ? (
                    <Badge tone="warn" dot>
                      Due {date(p.recall_due)}
                    </Badge>
                  ) : (
                    date(p.recall_due)
                  )
                ) : (
                  "Not set"
                ),
              ],
              [
                "Treatment plans",
                openPlans.length ? (
                  <span className="dn-tags">
                    {openPlans.map((x) => (
                      <Status key={x.id} options={PLAN_STATUSES} value={x.data.status} />
                    ))}
                  </span>
                ) : data.plans.length ? (
                  "All finished or declined"
                ) : (
                  "None yet"
                ),
              ],
              [
                "Lab work",
                openLabs.length ? (
                  <span className="dn-stack dn-stack--tight">
                    {openLabs.map((l) => (
                      <span key={l.id}>
                        {labelOf("lab_order", "work", l.data.work)}
                        {l.data.tooth ? ` (${l.data.tooth})` : ""}: <Status options={LAB_STATUSES} value={l.data.status} />
                        {l.data.status === "sent" && l.data.due_on ? <span className="muted"> due {date(l.data.due_on)}</span> : null}
                      </span>
                    ))}
                  </span>
                ) : null,
              ],
            ]}
          />
        </Card>
        <Card title="Health">
          {p.conditions?.length || p.medicines?.length || p.allergies?.length ? (
            <KeyValues
              items={[
                ["Conditions", tags(p.conditions)],
                ["Medicines", tags(p.medicines)],
                ["Allergies", tags(p.allergies)],
              ]}
            />
          ) : (
            <p className="muted">No conditions, medicines or allergies recorded.{can("patients", "edit") ? " Add them with Edit details." : ""}</p>
          )}
        </Card>
        <Card title="Details">
          <KeyValues
            items={[
              ["Mobile", p.phone ? `${fmtPhone(p.phone)}${p.whatsapp ? ", on WhatsApp" : ""}` : "Not given"],
              ["Date of birth", p.dob ? formatDate(p.dob) : null],
              ["Email", p.email],
              ["Family", p.family],
              ["Address", p.address],
              ["Referred by", p.referred_by],
              ["Notes", p.notes],
            ]}
          />
        </Card>
      </div>
    </div>
  );
}

// ---------- Bills ----------

function Bills({ data, canBill, onBill, billing }: { data: PatientData; canBill: boolean; onBill: () => void; billing: boolean }) {
  const boot = useBoot();
  const due = (i: Rec<Invoice>) => (i.data.status === "draft" || i.data.status === "cancelled" ? 0 : Math.max(0, (i.amount ?? 0) - (i.data.paid ?? 0)));
  return (
    <div className="dn-stack">
      <div className="dn-tabhead">
        <p className="muted">{data.due > 0 ? <>{money(data.due)} is still to be paid on issued bills.</> : "Every issued bill is paid."}</p>
        {canBill && (
          <Button variant="primary" icon="plus" busy={billing} onClick={onBill}>
            New bill
          </Button>
        )}
      </div>
      <Table
        rows={data.invoices}
        caption="Bills"
        to={(r) => `/billing/${r.id}`}
        columns={[
          { key: "number", label: "Bill", render: (r) => r.data.number || "Draft" },
          { key: "date", label: "Date", render: (r) => formatDate(r.data.date, { noYear: r.data.date.slice(0, 4) === boot.today.slice(0, 4) }) },
          { key: "total", label: "Total", align: "end", render: (r) => <span className="num">{money(r.amount ?? 0)}</span> },
          { key: "paid", label: "Paid", align: "end", render: (r) => <span className="num">{money(r.data.paid ?? 0)}</span> },
          { key: "due", label: "Due", align: "end", wide: true, render: (r) => (due(r) > 0 ? <span className="num dn-due">{money(due(r))}</span> : <span className="muted">None</span>) },
          { key: "status", label: "Status", render: (r) => <Status options={INVOICE_STATUSES} value={r.data.status} /> },
        ]}
        empty={
          <Card>
            <Empty icon="receipt" title="No bills yet" action={canBill ? <Button icon="plus" busy={billing} onClick={onBill}>New bill</Button> : undefined}>
              <p>Start a bill here, or bill the done treatments from a treatment plan.</p>
            </Empty>
          </Card>
        }
      />
    </div>
  );
}
