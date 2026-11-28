// How enquiries turn into events, where they come from, and what each
// event earns after vendors and expenses.

import { Link } from "react-router";
import { formatMonth } from "../../../shared/dates.ts";
import { money, moneyShort, num, plural } from "../../../shared/format.ts";
import { useBoot } from "../../app/boot.tsx";
import { useApi } from "../../lib/data.ts";
import { BarList, LineChart } from "../../components/Charts.tsx";
import { Card, Empty, ErrorNote, Loading, PageHead, Stat, StatGrid, Table, type Column } from "../../components/ui.tsx";
import { categoryLabel, pct, shortDate, sourceLabel } from "./common.tsx";
import "./events.css";

interface ReportData {
  bySource: { source: string; total: number; won: number }[];
  conversion: number | null;
  won: number;
  lost: number;
  open: number;
  pipelineValue: number;
  profit: { id: string; name: string; start: string; contract: number; cost: number; margin: number; marginPct: number | null }[];
  byCategory: { category: string; amount: number }[];
  enquiriesByMonth: { month: string; total: number; won: number }[];
}

type Row = ReportData["profit"][number];
type Month = ReportData["enquiriesByMonth"][number];

export function Reports() {
  const boot = useBoot();
  const q = useApi<ReportData>("/events/reports");
  const head = <PageHead title="Reports" sub="How enquiries turn into events, where they come from, and what each event earns after vendors and expenses." />;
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
  const r = q.data;
  const today = boot.today;
  const priced = r.profit.filter((p) => p.contract > 0);
  const contract = priced.reduce((s, p) => s + p.contract, 0);
  const margin = priced.reduce((s, p) => s + p.margin, 0);
  const avg = contract ? margin / contract : null;
  const decided = r.won + r.lost;
  const months = r.enquiriesByMonth;
  const yearTotal = months.reduce((s, m) => s + m.total, 0);
  const yearWon = months.reduce((s, m) => s + m.won, 0);

  const columns: Column<Row>[] = [
    {
      key: "name",
      label: "Event",
      render: (p) => (
        <Link className="table__link" to={`/events/${p.id}?tab=money`}>
          {p.name}
        </Link>
      ),
    },
    { key: "date", label: "Date", render: (p) => shortDate(p.start, today) },
    { key: "contract", label: "Contract", align: "end", render: (p) => (p.contract ? <span className="num">{money(p.contract)}</span> : <span className="muted">Not priced</span>) },
    { key: "cost", label: "Costs", align: "end", render: (p) => <span className="num">{money(p.cost)}</span>, wide: true },
    { key: "margin", label: "Margin", align: "end", render: (p) => <span className="num ev-signed" data-neg={p.margin < 0 || undefined}>{money(p.margin)}</span> },
    { key: "pct", label: "Margin %", align: "end", render: (p) => (p.marginPct === null ? <span className="muted">Not priced</span> : <span className="num ev-signed" data-neg={p.marginPct < 0 || undefined}>{pct(p.marginPct)}</span>) },
  ];

  return (
    <>
      {head}
      <StatGrid count={4}>
        <Stat label="Conversion rate" value={r.conversion === null ? "Not yet" : pct(r.conversion)} detail={decided ? `${num(r.won)} won of ${plural(decided, "decided enquiry", "decided enquiries")}` : "Shows once enquiries are won or lost"} />
        <Stat label="Won" value={num(r.won)} detail={`${num(r.lost)} lost, ${num(r.open)} still open`} to="/enquiries" />
        <Stat label="Open pipeline" value={moneyShort(r.pipelineValue)} detail={`Budgets of ${plural(r.open, "open enquiry", "open enquiries")}`} to="/enquiries" />
        <Stat label="Average margin" value={avg === null ? "Not yet" : pct(avg)} tone={avg !== null && avg < 0 ? "bad" : undefined} detail={priced.length ? `${moneyShort(margin)} on ${moneyShort(contract)} across ${plural(priced.length, "event")}` : "Shows once events have a contract value"} />
      </StatGrid>
      <Card>
        <LineChart<Month>
          title="Enquiries each month"
          subtitle={`The last 12 months: ${plural(yearTotal, "enquiry", "enquiries")}, ${num(yearWon)} won so far. By the month each enquiry came in.`}
          points={months}
          series={[
            { key: "total", label: "Enquiries", value: (m) => m.total, cls: "line--brand" },
            { key: "won", label: "Won", value: (m) => m.won, cls: "line--second" },
          ]}
          xLabel={(m) => formatMonth(m.month).slice(0, 3)}
          yFormat={(v) => (Number.isInteger(v) ? num(v) : "")}
          readout={(m) => (
            <span>
              <strong>{formatMonth(m.month)}:</strong> {plural(m.total, "enquiry", "enquiries")}, {num(m.won)} won
            </span>
          )}
          summary={`Enquiries each month for the last 12 months, with how many were won. ${plural(yearTotal, "enquiry", "enquiries")} in all, ${num(yearWon)} won.`}
        />
      </Card>
      <div className="grid-2">
        <Card title="Where enquiries come from" sub="Every enquiry by where it came from, with how many were won.">
          <BarList
            items={r.bySource.map((s) => ({ label: sourceLabel(s.source) || "Not recorded", value: s.total, detail: `${num(s.won)} won${s.total ? ` (${pct(s.won / s.total)})` : ""}` }))}
            format={(v) => plural(v, "enquiry", "enquiries")}
            empty="No enquiries yet."
          />
        </Card>
        <Card title="Vendor spend by category" sub="What's agreed with vendors across all events, cancelled bookings left out.">
          <BarList items={r.byCategory.map((c) => ({ label: categoryLabel(c.category) || "Other", value: c.amount }))} format={(v) => moneyShort(v)} empty="No vendor bookings yet." />
        </Card>
      </div>
      <Card title="Profit per event" sub="The latest events up to three months ahead: the contract before GST, less vendor bookings and expenses. Upcoming events can still change." pad={false} className="ev-tablecard">
        <Table
          rows={[...r.profit].reverse()}
          columns={columns}
          caption="Profit per event"
          empty={
            <Empty icon="chart" title="No events yet">
              <p>Each event's contract, costs and margin show here once it has a proposal accepted or invoices raised.</p>
            </Empty>
          }
        />
      </Card>
    </>
  );
}
