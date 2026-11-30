// The Form F register, month by month: every form in serial order, which
// are complete and what each incomplete one still needs, and when the
// month's report is due with the Appropriate Authority.

import { Link, useSearchParams } from "react-router";
import { formatDate } from "../../../shared/dates.ts";
import { num, plural } from "../../../shared/format.ts";
import { useApi } from "../../lib/data.ts";
import { useBoot } from "../../app/boot.tsx";
import { Badge, ButtonLink, Card, Empty, ErrorNote, HelpButton, Loading, Note, PageHead, Stat, StatGrid, Table, Toolbar } from "../../components/ui.tsx";
import { MonthPicker, ScansNav, type RegisterData } from "./kit.tsx";
import "../clinic/clinic.css";
import "./obgyn.css";

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export function Register() {
  const boot = useBoot();
  const [params, setParams] = useSearchParams();
  const thisMonth = boot.today.slice(0, 7);
  const month = MONTH.test(params.get("month") ?? "") ? params.get("month")! : thisMonth;
  const q = useApi<RegisterData>(`/obgyn/form-f?month=${month}`);

  const head = (
    <PageHead
      title={
        <span className="og-title">
          Form F register
          <HelpButton title="What Form F is">
            <p>The PCPNDT Act needs a Form F for every ultrasound on a pregnant woman: who she is, why the scan was done, the result, and two signed declarations that the baby's sex was neither asked for nor told. Forms are numbered in the month they're done, kept for two years, and listed in the monthly report to the Appropriate Authority by the 5th of the next month.</p>
          </HelpButton>
        </span>
      }
      sub="One Form F for every scan in pregnancy, numbered in the month it was done. A form counts as complete only with every part filled in and both declarations signed."
      actions={
        <ButtonLink to={`/scans/report?month=${month}`} icon="file">
          Open the monthly report
        </ButtonLink>
      }
    />
  );

  return (
    <>
      {head}
      <ScansNav />
      <Toolbar>
        <MonthPicker value={month} max={thisMonth} onChange={(m) => setParams(m === thisMonth ? {} : { month: m }, { replace: true })} />
      </Toolbar>
      {q.isLoading ? (
        <Loading />
      ) : q.error || !q.data ? (
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      ) : (
        <RegisterBody d={q.data} today={boot.today} />
      )}
    </>
  );
}

function RegisterBody({ d, today }: { d: RegisterData; today: string }) {
  const c = d.counts;
  const incomplete = d.rows.filter((r) => r.status !== "complete");
  const closed = d.month < today.slice(0, 7);
  return (
    <>
      <StatGrid count={4}>
        <Stat label={`Forms in ${d.month_label}`} value={num(c.total)} detail={closed ? "The month is over" : "So far this month"} />
        <Stat label="Complete" value={num(c.complete)} detail={c.total ? `${Math.round((c.complete / c.total) * 100)}% of the forms` : "No forms yet"} tone={c.total && c.complete === c.total ? "good" : undefined} />
        <Stat label="Incomplete" value={num(c.incomplete)} detail={c.incomplete ? "Each needs finishing before the report" : "Nothing to finish"} tone={c.incomplete ? "warn" : undefined} />
        <Stat label="Report" value={d.sent ? "Sent" : "Not sent"} detail={d.sent ? `On ${formatDate(d.sent.on, { noYear: d.sent.on.slice(0, 4) === today.slice(0, 4) })}` : `Due by ${d.due_label}`} tone={d.sent ? "good" : d.due < today ? "bad" : undefined} to={`/scans/report?month=${d.month}`} />
      </StatGrid>
      {incomplete.length > 0 && (
        <Note tone="warn">
          <p>
            <strong>{plural(incomplete.length, "form is", "forms are")} incomplete.</strong> Finish {incomplete.length === 1 ? "it" : "them"} before the report goes to the Appropriate Authority:
          </p>
          <ul className="og-missing">
            {incomplete.map((r) => (
              <li key={r.id}>
                <Link to={`/scans/form-f/${r.id}`} className="og-inline-link">
                  {r.ref_no}
                </Link>{" "}
                {/* "her husband's name; her signed declaration, with the date": a label can have its own comma, so they're kept apart with semicolons. */}
                ({r.name}) still needs {r.missing.map((m) => m.label).join("; ")}.
              </li>
            ))}
          </ul>
        </Note>
      )}
      {!d.clinic.reg_no && <Note tone="warn">The clinic's PCPNDT registration number isn't in Settings, Clinic. Every Form F and the monthly report carry it.</Note>}
      <Card pad={false}>
        <Table
          rows={d.rows}
          caption={`Form F register, ${d.month_label}`}
          to={(r) => `/scans/form-f/${r.id}`}
          empty={
            <Empty icon="file" title={`No Form F in ${d.month_label}`}>
              <p>Every scan in pregnancy gets its Form F the moment it's added. They show here in serial order.</p>
            </Empty>
          }
          columns={[
            { key: "ref", label: "Form F no.", render: (r) => <span className="og-code__v">{r.ref_no}</span> },
            { key: "date", label: "Date", render: (r) => <span className="dn-nowrap">{formatDate(r.date, { noYear: true })}</span> },
            {
              key: "name",
              label: "Name",
              render: (r) => (
                <span className="dn-cellstack og-nowrap">
                  <span>{r.name}</span>
                  <span className="dn-cellsub">{[r.age ? `${r.age} years` : "", r.weeks ? `${r.weeks} weeks` : ""].filter(Boolean).join(", ")}</span>
                </span>
              ),
            },
            { key: "ind", label: "Indication", wide: true, render: (r) => (r.indication_label ? <span className="og-clamp">{r.indication_label}</span> : <span className="muted">Not given</span>) },
            { key: "doctor", label: "Doctor", wide: true, render: (r) => (r.doctor ? <span className="og-nowrap">{r.doctor}</span> : <span className="muted">Not given</span>) },
            {
              key: "status",
              label: "Status",
              render: (r) =>
                r.status === "complete" ? (
                  <Badge tone="good" dot>
                    Complete
                  </Badge>
                ) : (
                  <Badge tone="warn" dot>
                    {`Incomplete: ${plural(r.missing.length, "thing")} to add`}
                  </Badge>
                ),
            },
          ]}
        />
      </Card>
      {d.rows.length > 0 && <p className="muted small">{plural(d.rows.length, "form")} in serial order. Open one to fill in what's missing or record a declaration.</p>}
    </>
  );
}
