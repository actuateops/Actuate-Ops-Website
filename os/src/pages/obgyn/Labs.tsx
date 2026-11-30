// Labs and vaccines: results to enter (from the order to the result),
// abnormal results for the doctor to see, every test, vaccines due (Tdap
// from the schedule, HPV doses from the last one) and given, and the Pap
// smear and HPV test recalls that are due.

import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { num, plural } from "../../../shared/format.ts";
import { LAB_STATUSES, VACCINE_STATUSES } from "../../../shared/products/obgyn/entities.ts";
import { useApi, useList } from "../../lib/data.ts";
import { useBoot } from "../../app/boot.tsx";
import { Tabs, type TabDef } from "../../components/Tabs.tsx";
import { Badge, Button, Card, Empty, ErrorNote, Loading, PageHead, SearchBox, Segmented, Stat, StatGrid, Status, Table, Toolbar } from "../../components/ui.tsx";
import { GivenDialog, OrderTestDialog, RecordVaccineDialog, ResultDialog, type VaccineDue } from "./LabDialogs.tsx";
import { BookStepDialog, type StepToBook } from "./PregnancyDialogs.tsx";
import { LabTable } from "./Pregnancy.tsx";
import { TabLabel, WeekBadge, shortDate, useAccess, type LabRow, type ScreeningRow, type Service, type VaxRow } from "./kit.tsx";
import "../clinic/clinic.css";
import "./obgyn.css";

interface Screening {
  interval_months: number;
  due: ScreeningRow[];
  soon: ScreeningRow[];
}

/** A dose recorded for a day still to come (the second HPV dose, six months on): coming up, not due yet. */
const isLater = (v: VaccineDue, today: string) => v.source === "dose" && !!v.due_by && v.due_by > today;

/** Of the results still to enter, how many have the sample taken: "All 3 have the sample taken". */
function sampleLine(total: number, taken: number): string {
  if (!total) return "Nothing waiting for a result";
  if (taken === total) return total === 1 ? "Its sample is taken" : `All ${num(total)} have the sample taken`;
  if (!taken) return total === 1 ? "Its sample isn't taken yet" : "No samples taken yet";
  return `${num(taken)} with the sample taken`;
}

export function Labs() {
  const boot = useBoot();
  const a = useAccess();
  const [params, setParams] = useSearchParams();
  const labs = useApi<{ items: LabRow[] }>("/obgyn/labs");
  const vaccines = useApi<{ due: VaccineDue[]; recorded: VaxRow[] }>("/obgyn/vaccines");
  const screening = useApi<Screening>(a.notes ? "/obgyn/screening" : null);
  const [ordering, setOrdering] = useState(false);
  const [recording, setRecording] = useState(false);
  const [result, setResult] = useState<LabRow | null>(null);

  const head = (
    <PageHead
      title="Labs and vaccines"
      sub="Tests from the order to the result, abnormal results for the doctor to see, and vaccines due and given."
      actions={
        a.labsEdit && (
          <>
            <Button icon="plus" onClick={() => setRecording(true)}>
              Record a vaccine
            </Button>
            <Button variant="primary" icon="plus" onClick={() => setOrdering(true)}>
              Order a test
            </Button>
          </>
        )
      }
    />
  );
  const dialogs = (
    <>
      <OrderTestDialog open={ordering} onClose={() => setOrdering(false)} />
      <RecordVaccineDialog open={recording} onClose={() => setRecording(false)} />
      <ResultDialog lab={result} onClose={() => setResult(null)} />
    </>
  );

  if (labs.isLoading || vaccines.isLoading)
    return (
      <>
        {head}
        <Loading />
        {dialogs}
      </>
    );
  if (labs.error || !labs.data || vaccines.error || !vaccines.data)
    return (
      <>
        {head}
        <ErrorNote error={labs.error ?? vaccines.error} retry={() => void (labs.refetch(), vaccines.refetch())} />
        {dialogs}
      </>
    );

  const all = labs.data.items;
  const waiting = all.filter((l) => l.data.status === "ordered" || l.data.status === "sample");
  const abnormal = all.filter((l) => l.data.abnormal && l.data.status === "result");
  const due = vaccines.data.due;
  const dueNow = due.filter((v) => !isLater(v, boot.today));
  const overdue = due.filter((v) => v.status === "overdue").length;
  const comingUp = due.length - dueNow.length;
  const recalls = screening.data?.due ?? [];

  const tabs: TabDef[] = [
    {
      id: "results",
      label: <TabLabel text="Results to enter" n={waiting.length} />,
      panel: (
        <div className="og-stack">
          <p className="muted">Tests waiting for their sample or their result, oldest first. Enter a result when the report comes in.</p>
          <Card pad={false}>
            <LabTable
              rows={[...waiting].sort((x, y) => x.data.date.localeCompare(y.data.date))}
              today={boot.today}
              onResult={setResult}
              showPatient
              empty={
                <Empty icon="check" title="No results waiting" action={a.labsEdit ? <Button icon="plus" onClick={() => setOrdering(true)}>Order a test</Button> : undefined}>
                  <p>A test shows here from the moment it's ordered until its result is in.</p>
                </Empty>
              }
            />
          </Card>
        </div>
      ),
    },
    {
      id: "doctor",
      label: <TabLabel text="For the doctor" n={abnormal.length} />,
      panel: (
        <div className="og-stack">
          <p className="muted">{a.doctor ? "Results marked abnormal. Marking one seen closes her item in Needs a person: call her first if she needs to come in." : "Results marked abnormal, waiting for a doctor to see them. Each one is also in Needs a person."}</p>
          <Card pad={false}>
            <LabTable
              rows={abnormal}
              today={boot.today}
              onResult={setResult}
              showPatient
              empty={
                <Empty icon="check" title="No abnormal results waiting">
                  <p>A result marked abnormal shows here, and on Today, until a doctor has seen it.</p>
                </Empty>
              }
            />
          </Card>
        </div>
      ),
    },
    { id: "all", label: <TabLabel text="All tests" n={all.length} />, panel: <AllTests rows={all} onResult={setResult} /> },
    { id: "vaccines", label: <TabLabel text="Vaccines" n={dueNow.length} />, panel: <Vaccines due={due} recorded={vaccines.data.recorded} /> },
    ...(a.notes ? [{ id: "screening", label: <TabLabel text="Screening recalls" n={recalls.length} />, panel: <ScreeningPanel q={screening} /> }] : []),
  ];
  const tab = tabs.some((t) => t.id === params.get("tab")) ? params.get("tab")! : "results";

  return (
    <>
      {head}
      <StatGrid count={4}>
        <Stat label="Results to enter" value={num(waiting.length)} detail={sampleLine(waiting.length, waiting.filter((l) => l.data.status === "sample").length)} />
        <Stat label="Abnormal, for the doctor" value={num(abnormal.length)} detail={abnormal.length ? (abnormal.length === 1 ? "Waiting for a doctor to see it" : "Waiting for a doctor to see them") : "Nothing waiting"} tone={abnormal.length ? "bad" : undefined} />
        <Stat label="Vaccines due" value={num(dueNow.length)} detail={overdue ? `${num(overdue)} overdue` : comingUp ? `And ${num(comingUp)} coming up` : "From the schedule and earlier doses"} tone={overdue ? "warn" : undefined} />
        {a.notes ? (
          <Stat label="Screening recalls due" value={screening.data ? num(recalls.length) : "–"} detail={screening.data ? `A Pap smear or HPV test every ${screening.data.interval_months} months` : "Loading"} />
        ) : (
          <Stat label="Tests this month" value={num(all.filter((l) => l.data.date.slice(0, 7) === boot.today.slice(0, 7)).length)} detail="Ordered since the 1st" />
        )}
      </StatGrid>
      <Tabs label="Labs and vaccines" tabs={tabs} value={tab} onChange={(t) => setParams(t === "results" ? {} : { tab: t }, { replace: true })} />
      {dialogs}
    </>
  );
}

function AllTests({ rows, onResult }: { rows: LabRow[]; onResult: (l: LabRow) => void }) {
  const boot = useBoot();
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const shown = rows.filter((l) => (!status || l.data.status === status) && (!needle || l.data.patient_name.toLowerCase().includes(needle) || l.test_label.toLowerCase().includes(needle)));
  return (
    <div className="og-stack">
      <Toolbar>
        <SearchBox value={q} onChange={setQ} placeholder="Search by patient or test" label="Search tests" />
        <Segmented label="Show" value={status} onChange={setStatus} options={[{ value: "", label: "All" }, ...LAB_STATUSES.map((s) => ({ value: s.value, label: s.label }))]} />
      </Toolbar>
      <Card pad={false}>
        <LabTable
          rows={shown}
          today={boot.today}
          onResult={onResult}
          showPatient
          empty={
            <Empty icon="search" title={rows.length ? "No tests match" : "No tests yet"}>
              <p>{rows.length ? "Try another search, or show all." : "Tests ordered from a patient's page or here show in this list."}</p>
            </Empty>
          }
        />
      </Card>
      {shown.length > 0 && <p className="muted small">{plural(shown.length, "test")}, newest first.</p>}
    </div>
  );
}

function Vaccines({ due, recorded }: { due: VaccineDue[]; recorded: VaxRow[] }) {
  const boot = useBoot();
  const a = useAccess();
  const [giving, setGiving] = useState<VaccineDue | null>(null);
  const given = recorded.filter((v) => v.data.status === "given").sort((x, y) => y.data.given_on.localeCompare(x.data.given_on));
  // Overdue first, then due, booked, and the doses whose day hasn't come.
  const order = (x: VaccineDue) => (x.status === "overdue" ? 0 : isLater(x, boot.today) ? 3 : x.status === "booked" ? 2 : 1);
  const rows = [...due].sort((x, y) => order(x) - order(y) || (x.due_by || "").localeCompare(y.due_by || "")).map((x) => ({ ...x, id: `${x.source}-${x.id ?? `${x.pregnancy_id}-${x.vaccine}`}` }));
  const later = rows.some((x) => isLater(x, boot.today));
  return (
    <div className="og-stack">
      <Card title={later ? "Due and coming up" : "Due now"} sub="Tdap from each pregnancy's schedule, and doses that fall due from an earlier one (HPV)." pad={false}>
        <Table
          rows={rows}
          caption="Vaccines due"
          empty={<p className="muted dn-pad">No vaccines are due now. Tdap shows here when a pregnancy reaches its weeks, and a second HPV dose once the first is given.</p>}
          columns={[
            {
              key: "who",
              label: "Patient",
              render: (x) => (
                <span className="og-ff">
                  <Link to={x.pregnancy_id ? `/pregnancies/${x.pregnancy_id}?tab=labs` : `/patients/${x.patient_id}?tab=vaccines`} className="dn-plainlink">
                    {x.patient_name}
                  </Link>
                  {x.week_label && <WeekBadge label={x.week_label} />}
                </span>
              ),
            },
            { key: "v", label: "Vaccine", render: (x) => `${x.vaccine_label}${x.dose ? `, dose ${x.dose}` : ""}` },
            { key: "when", label: "Due", render: (x) => x.due_label },
            { key: "status", label: "Status", render: (x) => (x.status === "overdue" ? <Badge tone="bad">Overdue</Badge> : x.status === "booked" ? <Badge tone="info">Booked</Badge> : isLater(x, boot.today) ? <Badge>Later</Badge> : <Badge tone="warn">Due</Badge>) },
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
      <Card title="Given" sub={given.length ? `${plural(given.length, "vaccine")} recorded, newest first.` : undefined} pad={false}>
        <Table
          rows={given.slice(0, 50)}
          caption="Vaccines given"
          empty={<p className="muted dn-pad">No vaccines recorded yet.</p>}
          columns={[
            { key: "on", label: "Given on", render: (r) => shortDate(r.data.given_on, boot.today) },
            {
              key: "who",
              label: "Patient",
              render: (r) => (
                <Link to={`/patients/${r.data.patient_id}?tab=vaccines`} className="dn-plainlink">
                  {r.data.patient_name}
                </Link>
              ),
            },
            { key: "v", label: "Vaccine", render: (r) => `${r.vaccine_label}${r.data.dose ? `, dose ${r.data.dose}` : ""}` },
            { key: "batch", label: "Batch no.", wide: true, render: (r) => r.data.batch || <span className="muted">–</span> },
            { key: "by", label: "Given by", wide: true, render: (r) => r.data.given_by || <span className="muted">–</span> },
            { key: "status", label: "Status", render: (r) => <Status options={VACCINE_STATUSES} value={r.data.status} /> },
          ]}
        />
      </Card>
      <GivenDialog due={giving} onClose={() => setGiving(null)} />
    </div>
  );
}

function ScreeningPanel({ q }: { q: ReturnType<typeof useApi<Screening>> }) {
  const boot = useBoot();
  const a = useAccess();
  const services = useList<Service>("treatment", { limit: 300 });
  const [booking, setBooking] = useState<{ step: StepToBook; patient: { id: string; name: string } } | null>(null);
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorNote error={q.error} retry={() => void q.refetch()} />;
  const d = q.data;
  const pap = services.data?.items.find((t) => /pap/i.test(t.data.name));
  const columns = (late: boolean) => [
    {
      key: "who",
      label: "Patient",
      render: (r: ScreeningRow & { id: string }) => (
        <Link to={`/patients/${r.patient_id}?tab=screening`} className="dn-plainlink">
          {r.patient_name}
        </Link>
      ),
    },
    { key: "last", label: "Last test", render: (r: ScreeningRow) => `${r.last.test_label}, ${r.last.date_label}` },
    { key: "due", label: "Due", render: (r: ScreeningRow) => (late ? <Badge tone="warn" dot>{`Since ${shortDate(r.due_on, boot.today)}`}</Badge> : shortDate(r.due_on, boot.today)) },
    { key: "recall", label: "Recall sent", wide: true, render: (r: ScreeningRow) => (r.recalled_on ? shortDate(r.recalled_on, boot.today) : <span className="muted">Not yet</span>) },
    ...(a.book && pap
      ? [
          {
            key: "act",
            label: "Next step",
            render: (r: ScreeningRow & { id: string }) => (
              <Button size="small" onClick={() => setBooking({ step: { name: "Pap smear", kind: "test", service_id: pap.id, window: { from: boot.today, to: r.due_on > boot.today ? r.due_on : boot.today } }, patient: { id: r.patient_id, name: r.patient_name } })} aria-label={`Book a Pap smear for ${r.patient_name}`}>
                Book
              </Button>
            ),
          },
        ]
      : []),
  ];
  return (
    <div className="og-stack">
      <p className="muted">A Pap smear or HPV test every {d.interval_months} months, counted from her last one (Settings, Clinic). Recalls go on WhatsApp at 11 am, never during a pregnancy, and never say what they're for.</p>
      <Card title="Due now" pad={false}>
        <Table rows={d.due.map((r) => ({ ...r, id: r.patient_id }))} caption="Screening due" columns={columns(true)} empty={<p className="muted dn-pad">Nobody is due a screening test now.</p>} />
      </Card>
      <Card title="Due in the next two months" pad={false}>
        <Table rows={d.soon.map((r) => ({ ...r, id: r.patient_id }))} caption="Screening due soon" columns={columns(false)} empty={<p className="muted dn-pad">Nobody is due in the next two months.</p>} />
      </Card>
      {booking && <BookStepDialog open onClose={() => setBooking(null)} step={booking.step} patient={booking.patient} />}
    </div>
  );
}
