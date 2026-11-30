// How the studio is doing: active students by style and batch, attendance,
// how many stay, how free trials turn into students, fees billed and
// collected, what's overdue, private and wedding work, and instructor pay
// (for those who may see it). Every number comes from the studio's own
// records.

import { Link } from "react-router";
import { formatMonth } from "../../../shared/dates.ts";
import { money, moneyShort, num, plural } from "../../../shared/format.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { useApi } from "../../lib/data.ts";
import { BarList, LineChart } from "../../components/Charts.tsx";
import { Badge, Card, Empty, ErrorNote, Loading, PageHead, Stat, StatGrid, Table, type Column } from "../../components/ui.tsx";
import { labelOf, pct, shortDate } from "./common.tsx";

interface ReportData {
  month: string;
  students: { active: number; trial: number; paused: number; by_style: { style: string; label: string; students: number }[]; by_batch: { batch_id: string; name: string; students: number; capacity: number; fill: number | null; attendance: number | null; marked: number }[] };
  attendance: { from: string; to: string; marked: number; rate: number | null; excused: number; absent: number; makeups: number };
  retention: { months: { month: string; joined: number; left: number; active: number }[]; three_months: number | null };
  trials: { days: number; booked: number; came: number; no_show: number; joined: number; conversion: number | null; by_source: { source: string; booked: number; came: number; joined: number }[] };
  fees: { months: { month: string; billed: number; collected: number }[]; overdue: { count: number; amount: number; items: { id: string; number: string; billed_to: string; phone: string; due_date: string; due: number; days_late: number }[] } } | null;
  private: { choreo: Record<string, { count: number; value: number }>; hire: { bookings: number; hours: number; value: number }; lessons: { count: number; value: number } };
  payouts: { month: string; total: number; rows: { instructor_id: string; instructor: string; classes: number; basis: string; amount: number; paid: boolean }[] } | null;
}

type Batch = ReportData["students"]["by_batch"][number] & { id: string };
type Pay = NonNullable<ReportData["payouts"]>["rows"][number] & { id: string };
type Month = ReportData["retention"]["months"][number];
type FeeMonth = NonNullable<ReportData["fees"]>["months"][number];

const STAGES: [string, string][] = [
  ["enquiry", "Enquiries"],
  ["quoted", "Quoted"],
  ["confirmed", "Confirmed"],
  ["done", "Done"],
  ["lost", "Lost"],
];

export function Reports() {
  const boot = useBoot();
  const can = useCan();
  const q = useApi<ReportData>("/dance/reports");
  // Only what this role can see is named: instructor pay is for those with Instructor pay.
  const head = <PageHead title="Reports" sub={`Students by style and batch, attendance and who stays, how free trials turn into students, fees, private work${can("payouts") ? " and instructor pay" : ""}. Every number comes from the studio's own records.`} />;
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
  const s = r.students;
  const months = r.retention.months;
  const joined = months.reduce((t, m) => t + m.joined, 0);
  const left = months.reduce((t, m) => t + m.left, 0);
  const batches: Batch[] = s.by_batch.map((b) => ({ ...b, id: b.batch_id }));
  // Months before the first fee invoice aren't shown as zero: there were no records yet.
  const feeMonths = r.fees ? r.fees.months.slice(Math.max(0, Math.min(r.fees.months.findIndex((m) => m.billed || m.collected), r.fees.months.length - 2))) : [];
  const firstFee = feeMonths[0]?.month;
  const batchCols: Column<Batch>[] = [
    { key: "name", label: "Batch", render: (b) => <Link to={`/timetable/${b.batch_id}`} className="table__link">{b.name}</Link> },
    { key: "students", label: "Students", align: "end", render: (b) => <span className="num">{`${num(b.students)} of ${num(b.capacity)}`}</span> },
    { key: "fill", label: "Full", align: "end", render: (b) => <span className="num">{b.fill === null ? "–" : pct(b.fill)}</span> },
    { key: "att", label: "Attendance", align: "end", render: (b) => (b.attendance === null ? <span className="muted">No roll calls</span> : <span className={b.attendance < 0.75 ? "num dn-low" : "num"}>{pct(b.attendance)}</span>) },
    { key: "marked", label: "Marks", align: "end", render: (b) => <span className="num muted">{num(b.marked)}</span>, wide: true },
  ];

  return (
    <>
      {head}
      <StatGrid count={4}>
        <Stat label="Students learning now" value={num(s.active + s.trial)} detail={[s.trial ? `${num(s.trial)} on trial` : "", s.paused ? `${num(s.paused)} paused` : ""].filter(Boolean).join(", ") || "None paused"} to={can("students") ? "/students" : undefined} />
        <Stat label="Attendance, last four weeks" value={r.attendance.rate === null ? "Not yet" : pct(r.attendance.rate)} detail={r.attendance.marked ? `Of ${num(r.attendance.marked)} marks, make-ups counted as present` : "Shows once roll calls are taken"} to={can("attendance") ? "/attendance" : undefined} />
        <Stat label="Still here after three months" value={r.retention.three_months === null ? "Not yet" : pct(r.retention.three_months)} detail="Of those learning three months ago" />
        <Stat label="Free trials that joined" value={r.trials.conversion === null ? "Not yet" : pct(r.trials.conversion)} detail={r.trials.came ? `${num(r.trials.joined)} of ${num(r.trials.came)} who came, last ${r.trials.days} days` : "Shows once trials have happened"} to={can("trials") ? "/trials" : undefined} />
      </StatGrid>

      <div className="dn-daygrid dn-daygrid--even">
        <Card>
          <LineChart<Month>
            title="Students each month"
            subtitle={`Students at the end of each of the last six months, paused ones included: ${num(joined)} joined and ${num(left)} left.`}
            points={months}
            series={[{ key: "active", label: "Students", value: (m) => m.active, cls: "line--brand" }]}
            xLabel={(m) => formatMonth(m.month).slice(0, 3)}
            yFormat={(v) => (Number.isInteger(v) ? num(v) : "")}
            zeroLine="auto"
            readout={(m) => (
              <span>
                <strong>{formatMonth(m.month)}:</strong> {plural(m.active, "student")}, {num(m.joined)} joined, {num(m.left)} left
              </span>
            )}
            summary={`Students at the end of each of the last six months, from ${num(months[0]?.active ?? 0)} to ${num(months.at(-1)?.active ?? 0)}.`}
          />
        </Card>
        {r.fees ? (
          <Card>
            <LineChart<FeeMonth>
              title="Fees billed and collected"
              subtitle={`Fee, costume and exam invoices to families each month, and what was paid against them${firstFee && firstFee !== r.fees.months[0]?.month ? `, since the first invoices in ${formatMonth(firstFee)}` : ""}.`}
              points={feeMonths}
              series={[
                { key: "billed", label: "Billed", value: (m) => m.billed, cls: "line--brand" },
                { key: "collected", label: "Collected", value: (m) => m.collected, cls: "line--second" },
              ]}
              xLabel={(m) => formatMonth(m.month).slice(0, 3)}
              yFormat={(v) => moneyShort(v)}
              readout={(m) => (
                <span>
                  <strong>{formatMonth(m.month)}:</strong> {money(m.billed)} billed, {money(m.collected)} collected
                </span>
              )}
              summary={`Fees billed and collected each month. This month: ${money(feeMonths.at(-1)?.billed ?? 0)} billed, ${money(feeMonths.at(-1)?.collected ?? 0)} collected.`}
            />
          </Card>
        ) : (
          <Card title="Attendance in the last four weeks">
            <BarList
              items={[
                { label: "Absent without notice", value: r.attendance.absent },
                { label: "Excused", value: r.attendance.excused },
                { label: "Make-ups", value: r.attendance.makeups },
              ]}
              format={(v) => plural(v, "mark")}
              empty="No roll calls in the last four weeks."
            />
          </Card>
        )}
      </div>

      <div className="dn-daygrid dn-daygrid--even">
        <Card title="Students by style" sub="Students learning now in each style. Someone in two styles counts in both.">
          <BarList items={s.by_style.map((x) => ({ label: x.label, value: x.students }))} format={(v) => plural(v, "student")} empty="No students in a batch yet." />
        </Card>
        <Card title="Where free trials come from" sub={`The last ${r.trials.days} days: ${plural(r.trials.booked, "trial")} booked, ${num(r.trials.came)} came, ${num(r.trials.no_show)} didn't.`}>
          <BarList items={r.trials.by_source.map((x) => ({ label: labelOf("trial", "source", x.source) || "Not recorded", value: x.booked, detail: `${num(x.came)} came, ${num(x.joined)} joined` }))} format={(v) => plural(v, "trial")} empty="No trials in the last 90 days." />
        </Card>
      </div>

      <Card title="Batches" sub="How full each batch is, and attendance at its roll calls in the last four weeks." pad={false} className="dn-tablecard">
        <Table rows={batches} columns={batchCols} caption="Batches" empty={<Empty icon="calendar" title="No batches yet"><p>Each batch's students and attendance show here once it's running.</p></Empty>} />
      </Card>

      <div className="dn-daygrid dn-daygrid--even">
        {r.fees && (
          <Card title="Overdue fees" sub={r.fees.overdue.count ? `${money(r.fees.overdue.amount)} on ${plural(r.fees.overdue.count, "family invoice")} past the due date.` : "Nothing overdue."} actions={can("fees") && r.fees.overdue.count > 0 ? <Link to="/fees?tab=overdue" className="dn-cardlink-sm">Remind families</Link> : undefined}>
            {r.fees.overdue.items.length ? (
              <ul className="list">
                {r.fees.overdue.items.slice(0, 8).map((i) => (
                  <li key={i.id}>
                    <div className="list__main">
                      <Link to={`/billing/${i.id}`} className="list__title">
                        {i.billed_to}
                      </Link>
                      <span className="list__sub">
                        {i.number}, due {shortDate(i.due_date, today)}
                      </span>
                    </div>
                    <span className="list__end">
                      <Badge tone={i.days_late > 14 ? "bad" : "warn"}>{plural(i.days_late, "day")} late</Badge>
                      <span className="num">{money(i.due)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted dn-emptyline">Every invoice is paid or not due yet.</p>
            )}
          </Card>
        )}
        <Card title="Private and wedding work" sub="Choreography bookings by stage, and studio hire and private lessons this month.">
          <ul className="dn-pipe">
            {STAGES.map(([id, label]) => {
              const p = r.private.choreo[id] ?? { count: 0, value: 0 };
              return (
                <li key={id}>
                  <span className="dn-pipe__label">{label}</span>
                  <span className="num">{num(p.count)}</span>
                  <span className="num muted">{p.value ? moneyShort(p.value) : "–"}</span>
                </li>
              );
            })}
          </ul>
          <p className="small dn-notesline">
            Studio hire this month: {plural(r.private.hire.bookings, "booking")}, {num(Math.round(r.private.hire.hours * 10) / 10)} hours, {money(r.private.hire.value)}. Private lessons: {plural(r.private.lessons.count, "lesson")}, {money(r.private.lessons.value)}.
          </p>
        </Card>
      </div>

      {r.payouts && (
        <Card title={`Instructor pay for ${formatMonth(r.payouts.month)}`} sub={`${money(r.payouts.total)} in all for the classes taught so far.`} pad={false} className="dn-tablecard" actions={<Link to="/payouts" className="dn-cardlink-sm">Instructor pay</Link>}>
          <Table<Pay>
            rows={r.payouts.rows.map((x) => ({ ...x, id: x.instructor_id }))}
            columns={[
              { key: "who", label: "Instructor", render: (x) => x.instructor },
              { key: "classes", label: "Classes", align: "end", render: (x) => <span className="num">{num(x.classes)}</span> },
              { key: "basis", label: "Worked out", render: (x) => x.basis, wide: true },
              { key: "amount", label: "Owed", align: "end", render: (x) => <span className="num">{money(x.amount)}</span> },
              { key: "paid", label: "Paid", render: (x) => (x.paid ? <Badge tone="good">Paid</Badge> : x.amount ? <Badge tone="warn">To pay</Badge> : <span className="muted small">Nothing owed</span>) },
            ]}
            caption="Instructor pay"
          />
        </Card>
      )}
    </>
  );
}
