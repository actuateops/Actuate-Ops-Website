// Reports: money in, appointments kept, plans accepted and each dentist's
// work over the last 30 or 90 days, all from the clinic's own records.

import { useSearchParams } from "react-router";
import { addDays, formatDate, weekStart } from "../../../shared/dates.ts";
import { money, moneyShort, num, plural } from "../../../shared/format.ts";
import { useApi } from "../../lib/data.ts";
import { useBoot } from "../../app/boot.tsx";
import { BarList, LineChart } from "../../components/Charts.tsx";
import { Badge, Card, ErrorNote, KeyValues, Loading, PageHead, Segmented, Stat, StatGrid, Table } from "../../components/ui.tsx";
import { labelOf } from "./kit.tsx";
import "../clinic/clinic.css";
import "./dental.css";

interface ReportData {
  from: string;
  to: string;
  collections: { day: string; amount: number }[];
  collected: number;
  byMode: { mode: string; amount: number }[];
  invoiced: number;
  outstanding: number;
  appointments: { total: number; done: number; noShow: number; cancelled: number };
  noShowRate: number;
  plans: { total: number; accepted: number };
  byProvider: { id: string; name: string; kind: string; visits: number; value: number; payout: number }[];
  newPatients: number;
  topTreatments: { name: string; n: number }[];
}

interface Week {
  id: string;
  start: string;
  end: string;
  amount: number;
}

/** Axis labels: ₹45K, ₹1.2L. */
const axisMoney = (paise: number) => {
  const r = paise / 100;
  if (Math.abs(r) >= 1e5) return `₹${(r / 1e5).toFixed(r % 1e5 === 0 ? 0 : 1)}L`;
  if (Math.abs(r) >= 1000) return `₹${Math.round(r / 1000)}K`;
  return `₹${Math.round(r)}`;
};

const pct = (n: number) => `${Math.round(n * 100)}%`;

export function Reports() {
  const boot = useBoot();
  const [params, setParams] = useSearchParams();
  const days = params.get("days") === "90" ? 90 : 30;
  const from = addDays(boot.today, -(days - 1));
  const q = useApi<ReportData>(`/dental/reports?from=${from}&to=${boot.today}`);

  const head = (
    <PageHead
      title="Reports"
      sub="How the clinic is doing: money in, appointments kept, plans accepted and each dentist's work."
      actions={
        <Segmented
          label="Period"
          value={String(days)}
          onChange={(v) => setParams(v === "30" ? {} : { days: v }, { replace: true })}
          options={[
            { value: "30", label: "Last 30 days" },
            { value: "90", label: "Last 90 days" },
          ]}
        />
      }
    />
  );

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
  const sameYear = d.from.slice(0, 4) === d.to.slice(0, 4);
  const span = `${formatDate(d.from, { noYear: sameYear })} to ${formatDate(d.to)}`;
  const kept = d.appointments.total - d.appointments.cancelled;

  // Collections by week, Monday to Sunday. A part week at the start would
  // look like a dip, so the chart starts at the first full week; the week
  // in progress is shown as it stands.
  const all: Week[] = [];
  for (const c of [...d.collections].sort((a, b) => a.day.localeCompare(b.day))) {
    const ws = weekStart(c.day);
    const last = all.at(-1);
    if (last && last.id === ws) {
      last.amount += c.amount;
      last.end = c.day;
    } else all.push({ id: ws, start: c.day, end: c.day, amount: c.amount });
  }
  const weeks = all.length > 1 && all[0]!.start !== all[0]!.id ? all.slice(1) : all;
  const weeksTotal = weeks.reduce((s, w) => s + w.amount, 0);
  const current = (w: Week) => w.end === d.to && addDays(w.id, 6) > d.to;
  const weekLabel = (w: Week) => `${current(w) ? "This week so far" : `Week of ${formatDate(w.start, { noYear: true })}`}`;
  const modes = [...d.byMode].filter((m) => m.amount > 0).sort((a, b) => b.amount - a.amount);
  const visiting = d.byProvider.some((p) => p.kind === "visiting");

  return (
    <>
      {head}
      <StatGrid count={4}>
        <Stat label="Collected" value={moneyShort(d.collected)} detail={`${money(d.invoiced)} billed in the same days`} />
        <Stat label="Still to collect" value={moneyShort(d.outstanding)} detail="On bills issued in these days" tone={d.outstanding > 0 ? "warn" : undefined} />
        <Stat
          label="No-show rate"
          value={kept ? pct(d.noShowRate) : "None yet"}
          detail={kept ? `${num(d.appointments.noShow)} of ${num(kept)} booked patients didn't come` : "No appointments booked in these days"}
          tone={kept && d.noShowRate >= 0.1 ? "bad" : undefined}
        />
        <Stat label="Plans accepted" value={d.plans.total ? pct(d.plans.accepted / d.plans.total) : "None yet"} detail={d.plans.total ? `${num(d.plans.accepted)} of ${plural(d.plans.total, "plan")} made` : "No treatment plans in these days"} />
      </StatGrid>

      <Card>
        <LineChart<Week>
          title="Collections by week"
          subtitle={weeks.length ? `Payments received each week, Monday to Sunday, from ${formatDate(weeks[0]!.start, { noYear: sameYear })}.` : undefined}
          points={weeks}
          series={[{ key: "collected", label: "Collected", value: (w) => w.amount, cls: "line--brand" }]}
          xLabel={(w) => formatDate(w.start, { noYear: true })}
          yFormat={axisMoney}
          readout={(w) => (
            <>
              {weekLabel(w)}: <strong>{money(w.amount)}</strong>
            </>
          )}
          footer={
            <>
              {money(weeksTotal)} collected in these {plural(weeks.length, "week")}
            </>
          }
          summary={`Collections by week from ${weeks.length ? formatDate(weeks[0]!.start) : span}: ${money(weeksTotal)} in all.`}
        />
      </Card>

      <div className="grid-2">
        <Card title="Top treatments" sub="Finished appointments, by treatment.">
          <BarList items={d.topTreatments.map((t) => ({ label: t.name, value: t.n }))} format={(v) => plural(v, "visit")} empty="No finished appointments in these days." />
        </Card>
        <Card title="How patients paid" sub={`${money(d.collected)} collected, by payment mode.`}>
          <BarList items={modes.map((m) => ({ label: labelOf("payment", "mode", m.mode) || m.mode, value: m.amount }))} format={(v) => money(v)} empty="No payments in these days." />
        </Card>
      </div>

      <div className="grid-3">
        <Card title="By dentist" sub={visiting ? "Value is the price-list price of each finished appointment. Visiting consultants' payouts are their share of that value." : "Value is the price-list price of each finished appointment."} pad={false}>
          <Table
            rows={d.byProvider}
            caption="Work by dentist"
            columns={[
              {
                key: "name",
                label: "Dentist",
                render: (p) => (
                  <span className="dn-inline">
                    {p.name}
                    {p.kind === "visiting" && <Badge tone="info">Visiting</Badge>}
                  </span>
                ),
              },
              { key: "visits", label: "Finished", align: "end", render: (p) => <span className="num">{num(p.visits)}</span> },
              { key: "value", label: "Value of work", align: "end", render: (p) => <span className="num">{money(p.value)}</span> },
              { key: "payout", label: "Consultant's payout", align: "end", render: (p) => (p.kind === "visiting" ? <span className="num dn-strong">{money(p.payout)}</span> : <span className="muted">In-house</span>) },
            ]}
            empty={<p className="muted dn-pad">No dentists yet.</p>}
          />
        </Card>
        <Card title="Appointments" sub={span}>
          <KeyValues
            items={[
              ["Booked", num(d.appointments.total)],
              ["Finished", num(d.appointments.done)],
              ["No-shows", num(d.appointments.noShow)],
              ["Cancelled", num(d.appointments.cancelled)],
              ["New patients", num(d.newPatients)],
            ]}
          />
        </Card>
      </div>
    </>
  );
}
