// A patient's basics, shared by every clinic product's patient page: their
// medical alert, appointments as a list, and their bills. Dental OS's page
// adds the chart, plans, notes and lab work around these; a clinic product
// without its own page uses ClinicPatientPage (./Patient.tsx).

import { Link } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { formatDate, formatTime } from "../../../shared/dates.ts";
import { money } from "../../../shared/format.ts";
import { useBoot } from "../../app/boot.tsx";
import { Button, Card, Empty, Note, Status, Table } from "../../components/ui.tsx";
import { statusesOf, useClinic, type Appt, type Invoice, type Patient, type PatientBasics } from "./kit.tsx";
import "./clinic.css";

const INVOICE_STATUSES = statusesOf("invoice");

/** The medical alert and allergies, in red. */
export function PatientAlert({ p }: { p: Pick<Patient, "alert" | "allergies"> }) {
  if (!p.alert && !p.allergies?.length) return null;
  return (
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
  );
}

/** One appointment in a patient's list, opening in the calendar. */
export function ApptRow({ a, providerName, today }: { a: Rec<Appt>; providerName: (id: string) => string; today: string }) {
  const { statuses } = useClinic();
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
        <Status options={statuses} value={a.data.status} />
      </span>
    </li>
  );
}

/** A patient's bills, with what's still to pay and a way to start a new one. */
export function PatientBills({ data, canBill, onBill, billing }: { data: Pick<PatientBasics, "invoices" | "due">; canBill: boolean; onBill: () => void; billing: boolean }) {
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
