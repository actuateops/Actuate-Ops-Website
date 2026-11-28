// Reports for the partners: fees billed and collected, returns filed on
// time, open work by person, where the hours go and how documents arrive.

import { formatMonth } from "../../../shared/dates.ts";
import { duration, money, moneyShort, num, plural } from "../../../shared/format.ts";
import { useApi } from "../../lib/data.ts";
import { BarList, LineChart } from "../../components/Charts.tsx";
import { Card, ErrorNote, Loading, PageHead, Stat, StatGrid } from "../../components/ui.tsx";
import { labelOf } from "./common.tsx";

interface ReportsData {
  filings: { month: string; due: number; filed: number; onTime: number; late: number; open: number }[];
  workload: { name: string; open: number; overdue: number }[];
  fees: { month: string; billed: number; collected: number }[];
  hoursByClient: { name: string; minutes: number }[];
  hoursByPerson: { name: string; minutes: number }[];
  docsBySource: { source: string; n: number }[];
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthShort = (ym: string) => MONTHS[Number(ym.slice(5, 7)) - 1] ?? ym;
const count = (v: number) => (Number.isInteger(v) ? num(v) : v.toFixed(1));
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

export function Reports() {
  const q = useApi<ReportsData>("/ca/reports");
  const head = <PageHead title="Reports" sub="Fees, filings, workload and hours across the firm. Fees and filings cover the last six months; hours and documents the last 30 days." />;
  if (q.isLoading)
    return (
      <>
        {head}
        <Loading />
      </>
    );
  if (q.error || !q.data)
    return (
      <>
        {head}
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );
  const d = q.data;
  const billed = d.fees.reduce((s, f) => s + f.billed, 0);
  const collected = d.fees.reduce((s, f) => s + f.collected, 0);
  const latest = d.fees.at(-1);
  const filed = d.filings.reduce((s, f) => s + f.filed, 0);
  const onTime = d.filings.reduce((s, f) => s + f.onTime, 0);
  const minutes = d.hoursByPerson.reduce((s, h) => s + h.minutes, 0);

  return (
    <>
      {head}
      <StatGrid count={4}>
        <Stat label="Fees billed, six months" value={moneyShort(billed)} detail={latest ? `${money(latest.billed)} in ${formatMonth(latest.month)}` : "Nothing billed yet"} />
        <Stat label="Fees collected, six months" value={moneyShort(collected)} detail={billed ? `${pct(collected, billed)}% of what was billed` : "Nothing billed yet"} />
        <Stat label="Filed on time" value={filed ? `${pct(onTime, filed)}%` : <span className="ca-stat-empty">Nothing filed yet</span>} detail={filed ? `${num(onTime)} of ${plural(filed, "return")} filed` : "In the last six months"} />
        <Stat label="Hours logged, 30 days" value={duration(minutes)} detail={d.hoursByPerson.length ? `By ${plural(d.hoursByPerson.length, "person", "people")}` : "Nobody has logged time yet"} />
      </StatGrid>

      <div className="grid-2">
        <Card>
          <LineChart
            title="Fees billed and collected"
            subtitle="Fee invoices issued each month, and the payments received."
            points={d.fees}
            series={[
              { key: "billed", label: "Billed", value: (p) => p.billed, cls: "line--brand" },
              { key: "collected", label: "Collected", value: (p) => p.collected, cls: "line--second" },
            ]}
            xLabel={(p) => monthShort(p.month)}
            yFormat={moneyShort}
            readout={(p) => (
              <>
                <strong>{formatMonth(p.month)}</strong>
                <span>Billed {money(p.billed)}</span>
                <span>Collected {money(p.collected)}</span>
              </>
            )}
            summary={`Fees billed and collected over the last ${d.fees.length} months: ${money(billed)} billed and ${money(collected)} collected.`}
          />
        </Card>
        <Card>
          <LineChart
            title="Returns filed each month"
            subtitle="Of the returns due each month: filed on time, filed late and still open."
            points={d.filings}
            series={[
              { key: "onTime", label: "On time", value: (p) => p.onTime, cls: "line--brand" },
              { key: "late", label: "Late", value: (p) => p.late, cls: "line--second" },
              { key: "open", label: "Still open", value: (p) => p.open, cls: "line--third" },
            ]}
            xLabel={(p) => monthShort(p.month)}
            yFormat={count}
            readout={(p) => (
              <>
                <strong>{formatMonth(p.month)}</strong>
                <span>{num(p.due)} due</span>
                <span>{num(p.onTime)} on time</span>
                <span>{num(p.late)} late</span>
                <span>{num(p.open)} still open</span>
              </>
            )}
            summary={`Returns due each month for the last ${d.filings.length} months, with how many were filed on time, filed late or are still open.`}
          />
          <table className="ca-mini-table">
            <caption className="sr-only">Returns by month</caption>
            <thead>
              <tr>
                <th scope="col">Month</th>
                <th scope="col">Due</th>
                <th scope="col">On time</th>
                <th scope="col">Late</th>
                <th scope="col">Open</th>
              </tr>
            </thead>
            <tbody>
              {d.filings.map((f) => (
                <tr key={f.month}>
                  <td>{formatMonth(f.month)}</td>
                  <td>{num(f.due)}</td>
                  <td>{num(f.onTime)}</td>
                  <td>{num(f.late)}</td>
                  <td className={f.open ? "ca-late" : undefined}>{num(f.open)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>

      <div className="grid-2">
        <Card title="Open work by person" sub="Due items still open, due in the next 30 days or already late.">
          <BarList items={d.workload.map((w) => ({ label: w.name, value: w.open, detail: w.overdue ? `${num(w.overdue)} overdue` : undefined }))} format={(v) => `${num(v)} open`} empty="Nothing open. Every due item is filed or not needed." />
        </Card>
        <Card title="How documents came in" sub="Documents received in the last 30 days, by how they arrived.">
          <BarList items={[...d.docsBySource].sort((a, b) => b.n - a.n).map((s) => ({ label: labelOf("doc", "source", s.source) || "Other", value: s.n }))} format={(v) => plural(v, "document")} empty="No documents in the last 30 days." />
        </Card>
      </div>

      <div className="grid-2">
        <Card title="Hours by client" sub="Time logged in the last 30 days, the ten clients with the most.">
          <BarList items={d.hoursByClient.map((h) => ({ label: h.name || "No client", value: h.minutes }))} format={duration} empty="No time logged in the last 30 days." />
        </Card>
        <Card title="Hours by person" sub="Time each person logged in the last 30 days.">
          <BarList items={d.hoursByPerson.map((h) => ({ label: h.name, value: h.minutes }))} format={duration} empty="No time logged in the last 30 days." />
        </Card>
      </div>
    </>
  );
}
