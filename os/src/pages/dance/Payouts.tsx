// Instructor pay for a month: classes taught at each instructor's rate (a
// cover counts for whoever took it), or their share of the fees collected
// for their batches, plus private lessons and choreography sessions.
// Record each payout once it's paid. Only for those with Instructor pay.

import { useId, useState } from "react";
import { useSearchParams } from "react-router";
import { PAY_MODES } from "../../../shared/entities/common.ts";
import { addMonths, formatDate } from "../../../shared/dates.ts";
import { money, moneyShort, num, plural } from "../../../shared/format.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { post } from "../../lib/api.ts";
import { useAction, useApi } from "../../lib/data.ts";
import { Dialog } from "../../components/Dialog.tsx";
import { Field, MoneyInput, Select } from "../../components/fields.tsx";
import { IconButton } from "../../components/IconButton.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, Card, Empty, ErrorNote, Loading, More, Note, PageHead, Stat, StatGrid, Table, type Column } from "../../components/ui.tsx";
import { shortDate } from "./common.tsx";

interface PayRow {
  id: string;
  instructor_id: string;
  instructor: string;
  basis: "per_class" | "share" | "none";
  rate: number;
  share_pct: number;
  classes: number;
  sessions: { date: string; batch: string; start: string }[];
  extras: { private_lessons: number; choreo_sessions: number };
  fees: number;
  amount: number;
  basis_label: string;
  recorded: { id: string; amount: number; status: string; paid_on: string } | null;
}

interface PayData {
  month: string;
  month_label: string;
  basis: { basis: "per_class" | "share"; per_class: number; share_pct: number; extras: boolean };
  rows: Omit<PayRow, "id">[];
  total: number;
  paid: number;
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export function Payouts() {
  const boot = useBoot();
  const can = useCan();
  const [params, setParams] = useSearchParams();
  const thisMonth = boot.today.slice(0, 7);
  const asked = params.get("month");
  const month = asked && MONTH.test(asked) ? asked : thisMonth;
  const q = useApi<PayData>(`/dance/payouts?month=${month}`, { placeholderData: (p) => p });
  const [paying, setPaying] = useState<PayRow | null>(null);
  const go = (m: string) => setParams(m === thisMonth ? {} : { month: m }, { replace: true });
  const head = <PageHead title="Instructor pay" sub="What each instructor is owed for the month: classes taught at their rate, or their share of the fees collected for their batches. Record each payout once it's paid." />;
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
  const rows: PayRow[] = d.rows.map((r) => ({ ...r, id: r.instructor_id }));
  const toPay = rows.filter((r) => r.amount > 0 && r.recorded?.status !== "paid");
  const current = month === thisMonth;
  const edit = can("payouts", "edit");
  const cols: Column<PayRow>[] = [
    { key: "who", label: "Instructor", render: (r) => r.instructor },
    { key: "how", label: "Worked out", render: (r) => r.basis_label },
    // Batch classes taught, as on the timetable; private lessons and choreography sessions are in "Worked out".
    { key: "classes", label: "Classes taught", align: "end", render: (r) => <span className="num">{num(r.sessions.length)}</span>, wide: true },
    { key: "amount", label: "Owed", align: "end", render: (r) => <span className="num dn-big-sm">{money(r.amount)}</span> },
    {
      key: "state",
      label: "Paid",
      render: (r) =>
        r.recorded?.status === "paid" ? (
          <Badge tone="good">{`${money(r.recorded.amount)} on ${shortDate(r.recorded.paid_on, boot.today)}`}</Badge>
        ) : r.amount > 0 ? (
          <Badge tone="warn">To pay</Badge>
        ) : (
          <span className="muted small">Nothing owed</span>
        ),
    },
    ...(edit
      ? [
          {
            key: "act",
            label: "",
            align: "end" as const,
            render: (r: PayRow) =>
              r.amount > 0 || r.recorded ? (
                <Button size="small" variant={r.recorded?.status === "paid" ? "quiet" : "secondary"} onClick={(e) => (e.stopPropagation(), setPaying(r))}>
                  {r.recorded?.status === "paid" ? "Change the payout" : "Record the payout"}
                </Button>
              ) : null,
          },
        ]
      : []),
  ];
  const basisWords = d.basis.basis === "share" ? `${d.basis.share_pct}% of the fees collected` : `${money(d.basis.per_class)} a class`;
  return (
    <>
      {head}
      <div className="dn-monthbar">
        <IconButton icon="chevronLeft" label="The month before" delay={800} onClick={() => go(addMonths(`${month}-01`, -1).slice(0, 7))} />
        <Button onClick={() => go(thisMonth)} disabled={current}>
          This month
        </Button>
        <IconButton icon="chevronRight" label="The month after" delay={800} onClick={() => go(addMonths(`${month}-01`, 1).slice(0, 7))} />
        <h2 className="dn-weekbar__title" aria-live="polite">
          {d.month_label}
          {current && <Badge tone="brand">This month</Badge>}
        </h2>
      </div>
      {current && <Note tone="neutral">The month isn't over: these are the classes taught so far. Pay once it ends, when every class is counted.</Note>}
      <StatGrid count={4}>
        <Stat label="Owed for the month" value={moneyShort(d.total)} detail={plural(rows.filter((r) => r.amount > 0).length, "instructor")} />
        <Stat label="Paid" value={moneyShort(d.paid)} tone={d.paid ? "good" : undefined} detail={d.paid ? `${plural(rows.filter((r) => r.recorded?.status === "paid").length, "payout")} recorded` : "None recorded yet"} />
        <Stat label="Still to pay" value={moneyShort(toPay.reduce((t, r) => t + r.amount, 0))} tone={toPay.length ? "warn" : undefined} detail={toPay.length ? toPay.map((r) => r.instructor.split(" ")[0]).join(", ") : "Everyone's paid"} />
        <Stat label="Default rate" value={d.basis.basis === "share" ? `${d.basis.share_pct}%` : money(d.basis.per_class)} detail={`${basisWords} for an instructor without a rate of their own${d.basis.extras ? "; private and choreography sessions are paid like classes" : ""}. Set in Settings, Studio.`} />
      </StatGrid>
      <Card title={`Pay for ${d.month_label}`} sub="A cover counts for the instructor who took the class. Choose an instructor to see each class counted." pad={false} className="dn-tablecard">
        <Table rows={rows} columns={cols} onOpen={(r) => setPaying(r)} caption="Instructor pay" empty={<Empty icon="bank" title="No instructors yet"><p>Add instructors and their batches; what they're owed shows here as classes are taught.</p></Empty>} />
      </Card>
      <PayDialog row={paying} month={month} monthLabel={d.month_label} edit={edit} onClose={() => setPaying(null)} />
    </>
  );
}

function PayDialog({ row, month, monthLabel, edit, onClose }: { row: PayRow | null; month: string; monthLabel: string; edit: boolean; onClose: () => void }) {
  return row ? <PayForm row={row} month={month} monthLabel={monthLabel} edit={edit} onClose={onClose} /> : null;
}

function PayForm({ row, month, monthLabel, edit, onClose }: { row: PayRow; month: string; monthLabel: string; edit: boolean; onClose: () => void }) {
  const { today } = useBoot();
  const toast = useToast();
  const base = useId();
  const [v, setV] = useState({ amount: row.recorded?.amount ?? row.amount, mode: "bank", reference: "", paid_on: row.recorded?.paid_on || today });
  const [error, setError] = useState<string | null>(null);
  const pay = useAction((b: Record<string, unknown>) => post(`/dance/payouts/${row.instructor_id}/${month}/pay`, b));
  const f = (k: string) => `${base}-${k}`;
  const byBatch = new Map<string, number>();
  for (const s of row.sessions) byBatch.set(s.batch, (byBatch.get(s.batch) ?? 0) + 1);
  return (
    <Dialog open onClose={onClose} title={`${row.instructor}, ${monthLabel}`} description={row.basis_label} size="medium">
      <div className="dialog__body">
        <div className="dn-paysum">
          <p>
            <span className="dn-big num">{money(row.amount)}</span> <span className="muted">worked out</span>
          </p>
          <p className="muted small">
            {[
              plural(row.sessions.length, "class", "classes") + " taught",
              row.extras.private_lessons ? plural(row.extras.private_lessons, "private lesson") : "",
              row.extras.choreo_sessions ? plural(row.extras.choreo_sessions, "choreography session") : "",
              row.basis === "share" ? `${money(row.fees)} in fees collected for their batches` : "",
            ]
              .filter(Boolean)
              .join(", ")}
          </p>
        </div>
        {byBatch.size > 0 && (
          <More label={`The classes counted (${num(row.sessions.length)})`}>
            <ul className="dn-taught">
              {[...byBatch.entries()].map(([batch, n]) => (
                <li key={batch}>
                  <span className="dn-taught__name">{batch}</span>
                  <span className="muted small">{row.sessions.filter((s) => s.batch === batch).map((s) => formatDate(s.date, { noYear: true })).join(", ")}</span>
                  <span className="num">{num(n)}</span>
                </li>
              ))}
            </ul>
          </More>
        )}
        {edit ? (
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault();
              setError(null);
              try {
                await pay.mutateAsync({ amount: v.amount ?? undefined, mode: v.mode, reference: v.reference, paid_on: v.paid_on });
                toast(`Payout recorded: ${money(v.amount)} to ${row.instructor}`);
                onClose();
              } catch (err) {
                setError(err instanceof Error ? err.message : "Couldn't record it.");
              }
            }}
          >
            <div className="form-grid">
              <Field label="Amount paid" id={f("amount")} hint="The worked-out amount, unless you paid something else.">
                <MoneyInput id={f("amount")} value={v.amount} onChange={(a) => setV({ ...v, amount: a ?? 0 })} />
              </Field>
              <Field label="Paid on" id={f("on")}>
                <input id={f("on")} type="date" value={v.paid_on} onChange={(e) => setV({ ...v, paid_on: e.target.value })} />
              </Field>
              <div className="field">
                <label htmlFor={f("mode")} className="field__label">
                  Paid by
                </label>
                <Select id={f("mode")} required value={v.mode} options={PAY_MODES} onChange={(m) => setV({ ...v, mode: m })} />
              </div>
              <Field label="Reference (optional)" id={f("ref")}>
                <input id={f("ref")} value={v.reference} maxLength={60} placeholder="UTR or cheque number" onChange={(e) => setV({ ...v, reference: e.target.value })} />
              </Field>
            </div>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <div className="dialog__actions">
              <Button onClick={onClose}>Cancel</Button>
              <Button type="submit" variant="primary" busy={pay.isPending}>
                {row.recorded ? "Save the payout" : "Record the payout"}
              </Button>
            </div>
          </form>
        ) : (
          <div className="dialog__actions">
            <Button onClick={onClose}>Close</Button>
          </div>
        )}
      </div>
    </Dialog>
  );
}
