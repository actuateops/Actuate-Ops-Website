// One patient, for a clinic product without its own patient page: who they
// are, their medical alert in red, their appointments and their bills, with
// booking, billing, WhatsApp and editing at the top. Dental OS has its own
// page (with the chart and plans) built from the same parts. A product can
// add its own parts here instead (OB/GYN OS: her pregnancy, scans, tests
// and the rest, src/pages/obgyn/Patient.tsx): its own record of the patient,
// more buttons at the top, a line under the alert and more tabs.

import { useState, type ReactNode } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { formatDate } from "../../../shared/dates.ts";
import { money, phone as fmtPhone, plural } from "../../../shared/format.ts";
import { post } from "../../lib/api.ts";
import { useAction, useApi, useList } from "../../lib/data.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { Tabs, type TabDef } from "../../components/Tabs.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, Card, ErrorNote, KeyValues, Loading, PageHead } from "../../components/ui.tsx";
import { BookDialog } from "./BookDialog.tsx";
import { ApptRow, PatientAlert, PatientBills } from "./patient-parts.tsx";
import { LIVE, TabLabel, ageOf, labelOf, useClinic, type Invoice, type PatientBasics, type Provider } from "./kit.tsx";
import "./clinic.css";

/** What a clinic product adds to this page. Without it, the page is the clinic core's own. */
export interface PatientParts<T extends PatientBasics> {
  /** The product's API path for the patient, answering the core's record and its own parts. */
  source: (id: string) => string;
  /** More buttons at the top, after Book appointment. */
  actions?: (d: T) => ReactNode;
  /** Under the medical alert: what the product most wants seen. */
  banner?: (d: T) => ReactNode;
  /** Tabs between Overview and Bills. */
  tabs?: (d: T) => TabDef[];
}

export function ClinicPatientPage<T extends PatientBasics = PatientBasics>({ parts }: { parts?: PatientParts<T> } = {}) {
  const { id = "" } = useParams();
  const boot = useBoot();
  const can = useCan();
  const nav = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const q = useApi<T>(parts ? parts.source(id) : `/clinic/patients/${id}`);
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
  const providerName = (pid: string) => providers.data?.items.find((x) => x.id === pid)?.data.name ?? "";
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
    ...(parts?.tabs?.(d) ?? []),
    ...(billing ? [{ id: "bills", label: <TabLabel text="Bills" n={d.invoices.length} />, panel: <PatientBills data={d} canBill={billEdit} onBill={() => void bill()} billing={newBill.isPending} /> }] : []),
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
            {parts?.actions?.(d)}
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
        <PatientAlert p={p} />
        {parts?.banner?.(d)}
      </PageHead>

      <Tabs label={`${p.name}'s record`} tabs={tabs} value={tab} onChange={(t) => setParams(t === "overview" ? {} : { tab: t }, { replace: true })} />

      <BookDialog open={booking} onClose={() => setBooking(false)} preset={{ patient: { id: d.patient.id, name: p.name } }} />
      <RecordDialog entity="patient" id={d.patient.id} open={editing} onClose={() => setEditing(false)} title={`Change ${p.name}'s details`} />
    </>
  );
}

function Overview({ data, providerName, onTab }: { data: PatientBasics; providerName: (id: string) => string; onTab: (t: string) => void }) {
  const boot = useBoot();
  const can = useCan();
  const { checkupRecalls } = useClinic();
  const [allPast, setAllPast] = useState(false);
  const p = data.patient.data;
  const upcoming = data.appointments.filter((a) => LIVE.includes(a.data.status) && a.data.start.slice(0, 10) >= boot.today).sort((a, b) => a.data.start.localeCompare(b.data.start));
  const past = data.appointments.filter((a) => !upcoming.includes(a)).sort((a, b) => b.data.start.localeCompare(a.data.start));
  const pastShown = allPast ? past : past.slice(0, 6);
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
                // Left out (null) for a product without check-up recalls.
                !checkupRecalls ? null : p.recall_due ? (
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
              ["Prescriptions", data.prescriptions.length ? plural(data.prescriptions.length, "prescription") : null],
              ["Consent forms", data.consents.length ? plural(data.consents.length, "form") : null],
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
