// Reports: antenatal registrations, births by type with the caesarean rate,
// scans by type and Form F completeness, revenue by service, collections,
// admissions and bed-days, and the high-risk pregnancies now, for the last
// 30 or 90 days or the last year, all from the clinic's own records.

import { useSearchParams } from "react-router";
import { addDays, formatDate, formatMonth, nextMonth, weekStart } from "../../../shared/dates.ts";
import { money, moneyShort, num, plural } from "../../../shared/format.ts";
import { useApi } from "../../lib/data.ts";
import { useBoot } from "../../app/boot.tsx";
import { BarChart, BarList, LineChart } from "../../components/Charts.tsx";
import { Card, ErrorNote, KeyValues, Loading, PageHead, Segmented, Stat, StatGrid, Table } from "../../components/ui.tsx";
import { RiskBadges, WeekBadge, useAccess } from "./kit.tsx";
import "../clinic/clinic.css";
import "./obgyn.css";

interface ByMonth {
  month: string;
  label: string;
  n: number;
}

interface ReportData {
  from: string;
  to: string;
  registrations: { total: number; by_month: ByMonth[] };
  deliveries: { total: number; normal: number; assisted: number; caesarean: number; caesarean_rate: number; by_month: ByMonth[] };
  ended_early: number;
  scans: { total: number; by_type: { type: string; label: string; n: number }[]; form_f: { total: number; complete: number; incomplete: number; rate: number } };
  revenue: { total: number; by_service: { name: string; amount: number; n: number }[] };
  collected: number;
  collections: { day: string; amount: number }[];
  admissions: { total: number; bed_days: number };
  high_risk: { pregnancy_id: string; patient_id: string; patient_name: string; week_label: string; edd: string; edd_label: string; risks: string[]; risk_labels: string[]; doctor: string; overdue: number }[];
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

/** Every month from one date's to another's, with the counts there are (none is 0). */
function months(from: string, to: string, have: ByMonth[]): ByMonth[] {
  const out: ByMonth[] = [];
  for (let m = from.slice(0, 7); m <= to.slice(0, 7) && out.length < 24; m = nextMonth(m)) {
    const hit = have.find((x) => x.month === m);
    out.push({ month: m, label: hit?.label ?? formatMonth(m), n: hit?.n ?? 0 });
  }
  return out;
}

const PERIODS: Record<string, number> = { "30": 30, "90": 90, "365": 365 };

export function Reports() {
  const boot = useBoot();
  const a = useAccess();
  const [params, setParams] = useSearchParams();
  const key = PERIODS[params.get("days") ?? ""] ? params.get("days")! : "90";
  const days = PERIODS[key]!;
  const from = addDays(boot.today, -(days - 1));
  const q = useApi<ReportData>(`/obgyn/reports?from=${from}&to=${boot.today}`);

  const head = (
    <PageHead
      title="Reports"
      sub="How the clinic is doing: pregnancies registered, births and the caesarean rate, scans and Form F, money in and the maternity home."
      actions={
        <Segmented
          label="Period"
          value={key}
          onChange={(v) => setParams(v === "90" ? {} : { days: v }, { replace: true })}
          options={[
            { value: "30", label: "Last 30 days" },
            { value: "90", label: "Last 90 days" },
            { value: "365", label: "Last year" },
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
  const del = d.deliveries;
  const ff = d.scans.form_f;

  // Collections by week, Monday to Sunday, from the first full week; the week in progress as it stands.
  const all: Week[] = [];
  for (const c of [...d.collections].sort((x, y) => x.day.localeCompare(y.day))) {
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
  const regs = months(d.from, d.to, d.registrations.by_month);
  const births = months(d.from, d.to, del.by_month);
  const services = d.revenue.by_service.filter((s) => s.amount > 0);
  const avgStay = d.admissions.total ? Math.round((d.admissions.bed_days / d.admissions.total) * 10) / 10 : 0;

  return (
    <>
      {head}
      <StatGrid count={8}>
        <Stat label="Pregnancies registered" value={num(d.registrations.total)} detail="New antenatal registrations" />
        <Stat label="Births" value={num(del.total)} detail={del.total ? `${num(del.normal)} normal, ${num(del.assisted)} assisted, ${num(del.caesarean)} caesarean` : "None in these days"} />
        <Stat label="Caesarean rate" value={del.total ? pct(del.caesarean_rate) : "None yet"} detail={del.total ? `${num(del.caesarean)} of ${plural(del.total, "birth")}` : "No births in these days"} />
        <Stat label="Form F complete" value={ff.total ? pct(ff.rate) : "None yet"} detail={ff.total ? `${num(ff.complete)} of ${plural(ff.total, "form")}${ff.incomplete ? `, ${num(ff.incomplete)} to finish` : ""}` : "No scans in pregnancy"} tone={ff.incomplete ? "warn" : undefined} to={a.scans ? "/scans/register" : undefined} />
        <Stat label="Scans" value={num(d.scans.total)} detail={`Of every kind, ${span}`} />
        <Stat label="Admissions" value={num(d.admissions.total)} detail={`${plural(d.admissions.bed_days, "bed-day")} in all`} />
        <Stat label="Collected" value={moneyShort(d.collected)} detail="Payments received in these days" />
        <Stat label="Billed" value={moneyShort(d.revenue.total)} detail="On bills issued in these days" />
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
              {current(w) ? "This week so far" : `Week of ${formatDate(w.start, { noYear: true })}`}: <strong>{money(w.amount)}</strong>
            </>
          )}
          footer={
            <>
              {money(weeksTotal)} collected in these {plural(weeks.length, "week")}
            </>
          }
          summary={`Collections by week: ${money(weeksTotal)} in all.`}
        />
      </Card>

      <div className="grid-2">
        <Card>
          <BarChart
            title="Pregnancies registered by month"
            subtitle="New antenatal registrations each month."
            points={regs}
            value={(m) => m.n}
            xLabel={(m) => m.label.slice(0, 3)}
            yFormat={(v) => String(Math.round(v))}
            tone="plain"
            noun="months"
            tooltip={(m) => (
              <>
                {m.label}: <strong>{plural(m.n, "registration")}</strong>
              </>
            )}
            describe={(m) => `${m.label}: ${plural(m.n, "registration")}`}
            summary={`${plural(d.registrations.total, "pregnancy", "pregnancies")} registered, ${span}.`}
            footer={<>{plural(d.registrations.total, "pregnancy", "pregnancies")} registered in all</>}
          />
        </Card>
        <Card>
          <BarChart
            title="Births by month"
            subtitle="Every delivery recorded, by the month of the birth."
            points={births}
            value={(m) => m.n}
            xLabel={(m) => m.label.slice(0, 3)}
            yFormat={(v) => String(Math.round(v))}
            tone="plain"
            noun="months"
            tooltip={(m) => (
              <>
                {m.label}: <strong>{plural(m.n, "birth")}</strong>
              </>
            )}
            describe={(m) => `${m.label}: ${plural(m.n, "birth")}`}
            summary={`${plural(del.total, "birth")}, ${span}.`}
            footer={<>{d.ended_early ? `${plural(del.total, "birth")}, and ${num(d.ended_early)} ${d.ended_early === 1 ? "pregnancy" : "pregnancies"} ended early` : `${plural(del.total, "birth")} in all`}</>}
          />
        </Card>
      </div>

      <div className="grid-2">
        <Card title="Births by type" sub={del.total ? `Caesarean rate ${pct(del.caesarean_rate)}: ${num(del.caesarean)} of ${plural(del.total, "birth")}.` : span}>
          <BarList
            items={del.total ? [
              { label: "Normal", value: del.normal },
              { label: "Assisted", value: del.assisted },
              { label: "Caesarean", value: del.caesarean },
            ] : []}
            format={(v) => plural(v, "birth")}
            empty="No births recorded in these days."
          />
        </Card>
        <Card title="Scans by type" sub={ff.total ? `${pct(ff.rate)} of the ${plural(ff.total, "Form F")} for scans in pregnancy are complete.` : span}>
          <BarList items={d.scans.by_type.map((s) => ({ label: s.label, value: s.n }))} format={(v) => plural(v, "scan")} empty="No scans in these days." />
        </Card>
      </div>

      <div className="grid-3">
        <Card title="Revenue by service" sub={services.length ? `${money(d.revenue.total)} on bills issued in these days, by what was billed.` : span}>
          <BarList items={services.slice(0, 12).map((s) => ({ label: s.name, value: s.amount, detail: `${num(s.n)} billed` }))} format={(v) => money(v)} empty="Nothing billed in these days." />
          {services.length > 12 && <p className="muted small og-gap">And {plural(services.length - 12, "more service")}.</p>}
        </Card>
        <Card title="The maternity home" sub={span}>
          <KeyValues
            items={[
              ["Admissions", num(d.admissions.total)],
              ["Bed-days", num(d.admissions.bed_days)],
              ["Average stay", d.admissions.total ? `${avgStay} ${avgStay === 1 ? "day" : "days"}` : "No admissions"],
              ["Births", num(del.total)],
            ]}
          />
        </Card>
      </div>

      {a.clinical && (
        <Card title="High-risk pregnancies now" sub="Ongoing pregnancies with a risk flag, soonest due first. Flags are for the doctor's review, not a diagnosis." pad={false}>
          <Table
            rows={d.high_risk.map((x) => ({ ...x, id: x.pregnancy_id }))}
            caption="High-risk pregnancies"
            to={(x) => `/pregnancies/${x.pregnancy_id}`}
            empty={<p className="muted dn-pad">No ongoing pregnancy has a risk flag.</p>}
            columns={[
              { key: "name", label: "Patient", render: (x) => x.patient_name },
              { key: "week", label: "Week", render: (x) => <WeekBadge label={x.week_label} /> },
              { key: "due", label: "Due date", render: (x) => x.edd_label },
              { key: "risks", label: "Risk flags", render: (x) => <RiskBadges risks={x.risks} labels={x.risk_labels} /> },
              { key: "doctor", label: "Doctor", wide: true, render: (x) => x.doctor || <span className="muted">Not chosen</span> },
              { key: "overdue", label: "Overdue steps", align: "end", render: (x) => (x.overdue ? <span className="dn-due">{num(x.overdue)}</span> : <span className="muted">None</span>) },
            ]}
          />
        </Card>
      )}
    </>
  );
}
