// The monthly Form F report for the Appropriate Authority, due by the 5th
// of the next month: printable as it is, as a CSV file for the authority's
// portal, and marked as sent once it's gone (which stops the reminders).
// Incomplete forms are listed first, so nothing goes out unfinished.

import { useId, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { formatDate, prevMonth } from "../../../shared/dates.ts";
import { phone as fmtPhone, plural } from "../../../shared/format.ts";
import { post } from "../../lib/api.ts";
import { useAction, useApi } from "../../lib/data.ts";
import { useBoot, useIsAdmin } from "../../app/boot.tsx";
import { BrandMark } from "../../app/Layout.tsx";
import { Dialog } from "../../components/Dialog.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Button, ErrorNote, Explained, Loading, Note, PageHead, Toolbar } from "../../components/ui.tsx";
import { Icon } from "../../components/Icons.tsx";
import { MonthPicker, ScansNav, useAccess, type RegisterData } from "./kit.tsx";
import "../clinic/clinic.css";
import "./obgyn.css";

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** The report's columns: related details share a cell, so it fits a landscape A4 page. */
const COLUMNS = ["No.", "Form F", "Woman", "Referred by", "Last period", "Scan and result", "Doctor and declarations"] as const;

/** A blank the form still needs, marked on screen and on paper. */
function Missing({ cap }: { cap?: boolean }) {
  return <em className="og-rep__missing">{cap ? "Missing" : "missing"}</em>;
}

interface ReportData extends RegisterData {
  title: string;
  prepared_on: string;
  declarations: { woman: string; doctor: string };
}

export function MonthlyReport() {
  const boot = useBoot();
  const [params, setParams] = useSearchParams();
  const thisMonth = boot.today.slice(0, 7);
  const last = prevMonth(thisMonth);
  const month = MONTH.test(params.get("month") ?? "") ? params.get("month")! : last;
  const q = useApi<ReportData>(`/obgyn/form-f/report?month=${month}`);
  return (
    <>
      <div className="og-stack no-print">
        <PageHead title="Form F monthly report" sub="The month's Form F register for the Appropriate Authority, due by the 5th of the next month." />
        <ScansNav />
        <Toolbar>
          <MonthPicker value={month} max={thisMonth} onChange={(m) => setParams(m === last ? {} : { month: m }, { replace: true })} />
        </Toolbar>
      </div>
      {q.isLoading ? <Loading /> : q.error || !q.data ? <ErrorNote error={q.error} retry={() => void q.refetch()} /> : <ReportBody d={q.data} />}
    </>
  );
}

function ReportBody({ d }: { d: ReportData }) {
  const boot = useBoot();
  const a = useAccess();
  const admin = useIsAdmin();
  const [marking, setMarking] = useState(false);
  const running = d.month === boot.today.slice(0, 7);
  const incomplete = d.rows.filter((r) => r.status !== "complete");
  const late = !d.sent && d.due < boot.today;
  const csv = `/api/obgyn/form-f/report?month=${d.month}&format=csv`;

  return (
    <>
      {/* The report prints across the page. */}
      <style>{"@page { size: A4 landscape; margin: 12mm; }"}</style>
      <div className="og-notes no-print">
        {d.sent ? (
          <Note tone="good" icon="check">
            Sent to the Appropriate Authority on {formatDate(d.sent.on, { weekday: true })}.
          </Note>
        ) : running ? (
          <Note>
            {d.month_label} isn't over yet: the report lists the forms so far, and is due by {d.due_label}.
          </Note>
        ) : (
          <Note tone={late ? "bad" : "warn"}>
            {late ? `Not sent yet. It was due by ${d.due_label}.` : `Not sent yet. It's due by ${d.due_label}.`}
          </Note>
        )}
        {(incomplete.length > 0 || !d.clinic.reg_no) && (
          <Note tone="bad">
            <p>
              <strong>Finish these before sending it:</strong>
            </p>
            <ul className="og-missing">
              {!d.clinic.reg_no && <li>The clinic's PCPNDT registration number isn't in Settings{admin ? <>: <Link to="/settings/clinic" className="og-inline-link">add it</Link></> : ""}.</li>}
              {incomplete.map((r) => (
                <li key={r.id}>
                  <Link to={`/scans/form-f/${r.id}`} className="og-inline-link">
                    {r.ref_no}
                  </Link>{" "}
                  ({r.name}) still needs {r.missing.map((m) => m.label).join(", ")}.
                </li>
              ))}
            </ul>
          </Note>
        )}
      </div>

      <div className="og-utils no-print">
        <Explained why="Prints just the report below, or saves it as a PDF, to send to the Appropriate Authority with the month's forms.">
          {(db) => (
            <Button icon="print" aria-describedby={db} onClick={() => window.print()}>
              Print the report
            </Button>
          )}
        </Explained>
        <Explained why="The same rows as a spreadsheet that opens in Excel, for the authority's online portal or the clinic's own records.">
          {(db) => (
            <a className="btn" href={csv} download aria-describedby={db}>
              <span className="btn__label">
                <Icon name="download" />
                Download as a spreadsheet
              </span>
            </a>
          )}
        </Explained>
        {a.scansEdit && (
          <Explained why={d.sent ? `Marked sent on ${formatDate(d.sent.on)}. Change the date if it went on another day.` : "Once it has gone to the Appropriate Authority, mark it sent: Today and Needs a person stop reminding you, and the date is kept with the month."}>
            {(db) => (
              <Button variant={d.sent ? "secondary" : "primary"} icon="check" aria-describedby={db} onClick={() => setMarking(true)}>
                {d.sent ? "Change the date sent" : "Mark as sent"}
              </Button>
            )}
          </Explained>
        )}
      </div>

      <article className="paper og-report">
        <header className="paper__head">
          <div className="paper__from">
            <BrandMark size={44} />
            <div>
              <h2>{d.clinic.name}</h2>
              {d.clinic.address && <p className="small muted">{d.clinic.address}</p>}
              {d.clinic.phone && <p className="small muted">{fmtPhone(d.clinic.phone)}</p>}
            </div>
          </div>
          <div className="paper__doc">
            <h1>Form F monthly report</h1>
            <p>{d.month_label}</p>
          </div>
        </header>
        <dl className="og-report__meta">
          <div>
            <dt>PCPNDT registration no.</dt>
            <dd>{d.clinic.reg_no || "Not set"}</dd>
          </div>
          <div>
            <dt>Registration valid until</dt>
            <dd>{d.clinic.valid_until ? formatDate(d.clinic.valid_until) : "Not set"}</dd>
          </div>
          <div>
            <dt>To</dt>
            <dd>{d.clinic.authority || "The Appropriate Authority"}</dd>
          </div>
          <div>
            <dt>Registered ultrasound machines</dt>
            <dd>{d.clinic.machines || "Not set"}</dd>
          </div>
          <div>
            <dt>Forms in the month</dt>
            <dd>
              {plural(d.counts.total, "form")}
              {d.counts.total ? `, ${d.counts.complete} complete` : ""}
            </dd>
          </div>
          <div>
            <dt>Prepared on</dt>
            <dd>{formatDate(d.prepared_on)}</dd>
          </div>
        </dl>
        {d.rows.length ? (
          <div className="og-report__table">
            {/* The roles keep it a table for screen readers when phones stack the rows. */}
            <table role="table">
              <caption className="sr-only">Form F register, {d.month_label}</caption>
              <thead role="rowgroup">
                <tr role="row">
                  {COLUMNS.map((c) => (
                    <th key={c} scope="col" role="columnheader">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody role="rowgroup">
                {d.rows.map((r) => (
                  <tr key={r.id} role="row" className={r.status === "complete" ? undefined : "og-row-incomplete"}>
                    <td role="cell" data-label={COLUMNS[0]}>
                      {r.serial}
                    </td>
                    <td role="cell" data-label={COLUMNS[1]}>
                      <span className="og-rep__main og-nowrap">{r.ref_no}</span>
                      <span className="og-rep__sub og-nowrap">{formatDate(r.date, { noYear: true })}</span>
                    </td>
                    <td role="cell" data-label={COLUMNS[2]}>
                      <span className="og-rep__main">
                        <strong>{r.name}</strong>
                        {r.age ? `, ${r.age}` : <>, age <Missing /></>}
                      </span>
                      <span className="og-rep__sub">Husband or father: {r.relative || <Missing />}</span>
                      <span className="og-rep__sub">{r.address || <>Address <Missing /></>}</span>
                    </td>
                    <td role="cell" data-label={COLUMNS[3]}>
                      {r.referred_by || <Missing cap />}
                    </td>
                    <td role="cell" data-label={COLUMNS[4]}>
                      <span className="og-rep__main og-nowrap">{r.lmp ? formatDate(r.lmp) : <Missing cap />}</span>
                      {r.weeks != null && <span className="og-rep__sub og-nowrap">{plural(r.weeks, "week")}</span>}
                    </td>
                    <td role="cell" data-label={COLUMNS[5]}>
                      <span className="og-rep__main">{r.procedure_label || <>Procedure <Missing /></>}</span>
                      <span className="og-rep__sub">Indication: {r.indication_label || <Missing />}</span>
                      <span className="og-rep__sub">Result: {r.result || <Missing />}</span>
                    </td>
                    <td role="cell" data-label={COLUMNS[6]}>
                      <span className="og-rep__main">{r.doctor || <>Doctor <Missing /></>}</span>
                      <span className="og-rep__sub og-nowrap">Hers: {r.woman_declared_on ? formatDate(r.woman_declared_on, { noYear: true }) : <Missing />}</span>
                      <span className="og-rep__sub og-nowrap">Doctor's: {r.doctor_declared_on ? formatDate(r.doctor_declared_on, { noYear: true }) : <Missing />}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No ultrasound on a pregnant woman was recorded in {d.month_label}.</p>
        )}
        <div className="og-report__decl">
          <p className="paper__label">The declarations each form carries</p>
          <p className="small">The woman's: "{d.declarations.woman}"</p>
          <p className="small">The doctor's: "{d.declarations.doctor}"</p>
        </div>
        <div className="og-report__sign">
          <div>
            <span />
            <p>Signature of the doctor in charge</p>
          </div>
          <div>
            <span />
            <p>Date and the clinic's seal</p>
          </div>
        </div>
        <footer className="paper__foot">
          <span>{d.clinic.name}</span>
          <span>{d.title}</span>
        </footer>
      </article>

      {a.scansEdit && <MarkSentDialog open={marking} onClose={() => setMarking(false)} month={d.month} label={d.month_label} sentOn={d.sent?.on ?? null} />}
    </>
  );
}

function MarkSentDialog({ open, onClose, month, label, sentOn }: { open: boolean; onClose: () => void; month: string; label: string; sentOn: string | null }) {
  return (
    <Dialog open={open} onClose={onClose} title={`${label}'s report: sent`} size="small">
      {open && <MarkSent month={month} sentOn={sentOn} onClose={onClose} label={label} />}
    </Dialog>
  );
}

function MarkSent({ month, sentOn, onClose, label }: { month: string; sentOn: string | null; onClose: () => void; label: string }) {
  const boot = useBoot();
  const toast = useToast();
  const base = useId();
  const [on, setOn] = useState(sentOn ?? boot.today);
  const [error, setError] = useState<string | null>(null);
  const save = useAction((b: { month: string; on: string }) => post("/obgyn/form-f/report/sent", b));
  return (
    <form
      className="dialog__body"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        if (!on || on > boot.today) return setError("Give the date it was sent, today or earlier.");
        try {
          await save.mutateAsync({ month, on });
          toast(`${label}'s Form F report is marked as sent on ${formatDate(on, { noYear: true })}`);
          onClose();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Couldn't mark it sent.");
        }
      }}
    >
      <div className="field">
        <label className="field__label" htmlFor={`${base}-on`}>
          Sent to the Appropriate Authority on
        </label>
        <input id={`${base}-on`} type="date" value={on} max={boot.today} onChange={(e) => setOn(e.target.value)} />
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog__actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" busy={save.isPending}>
          {sentOn ? "Save the date" : "Mark as sent"}
        </Button>
      </div>
    </form>
  );
}
