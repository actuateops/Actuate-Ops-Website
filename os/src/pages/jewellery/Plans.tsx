// Savings plans: a monthly amount for a set number of months, with the
// studio's bonus once every instalment is in, then redeemed towards a bill
// or a custom order. The note on their legal set-up stays at the top.

import { useEffect, useId, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { money, moneyShort, num, plural } from "../../../shared/format.ts";
import { PLAN_STATUSES } from "../../../shared/products/jewellery/entities.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { post } from "../../lib/api.ts";
import { useAction, useApi, useList } from "../../lib/data.ts";
import { Dialog } from "../../components/Dialog.tsx";
import { Field, Select } from "../../components/fields.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, Empty, ErrorNote, Loading, Note, PageHead, Progress, Segmented, Stat, StatGrid, Status, Toolbar } from "../../components/ui.tsx";
import { Code, labelOf, type Inv, type Order, type Plan, type PlanView } from "./common.tsx";
import { ORDER_STAGES } from "../../../shared/products/jewellery/entities.ts";
import "./jewellery.css";

type PlanRow = Rec<Plan> & { view: PlanView; worth: number };

const MODES = [
  { value: "upi", label: "UPI" },
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "bank", label: "Bank transfer" },
  { value: "cheque", label: "Cheque" },
];

export function Plans() {
  const can = useCan();
  const [params] = useSearchParams();
  const openId = params.get("open");
  const q = useApi<{ items: PlanRow[]; note: string }>("/jewellery/plans");
  const [view, setView] = useState("active");
  const [adding, setAdding] = useState(false);
  const [paying, setPaying] = useState<PlanRow | null>(null);
  const [redeeming, setRedeeming] = useState<PlanRow | null>(null);
  const [showing, setShowing] = useState<string | null>(openId);
  useEffect(() => setShowing(openId), [openId]);
  // Opened from a link (Today, a customer): show the plan's group and scroll to it.
  useEffect(() => {
    if (!openId || !q.data) return;
    const hit = q.data.items.find((p) => p.id === openId);
    if (hit) setView(hit.data.status === "active" ? "active" : hit.data.status === "matured" ? "matured" : "done");
    const t = setTimeout(() => {
      document.getElementById(`plan-${openId}`)?.scrollIntoView({ block: "center" });
    }, 80);
    return () => clearTimeout(t);
  }, [openId, q.data]);
  const head = (
    <PageHead
      title="Savings plans"
      sub="Customers pay a set amount each month; once every instalment is in, the studio adds its bonus and the plan goes towards a purchase. Reminders go on WhatsApp before each one is due."
      actions={
        can("plans", "edit") && (
          <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
            Start a plan
          </Button>
        )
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
  const items = q.data.items;
  const live = items.filter((p) => ["active", "matured"].includes(p.data.status));
  const held = live.reduce((s, p) => s + p.view.paid.amount, 0);
  const bonus = live.reduce((s, p) => s + p.view.bonus.amount, 0);
  const late = items.filter((p) => p.data.status === "active" && p.view.instalments.some((i) => !i.paid && i.paid_label === "Overdue")).length;
  const shown = items.filter((p) => (view === "all" ? true : view === "active" ? p.data.status === "active" : view === "matured" ? p.data.status === "matured" : ["redeemed", "closed"].includes(p.data.status)));
  return (
    <>
      {head}
      <Note tone="warn" icon="shield">
        <strong>Before you offer a plan:</strong> {q.data.note}
      </Note>
      <StatGrid count={4}>
        <Stat label="Paying" value={num(items.filter((p) => p.data.status === "active").length)} tone={late ? "warn" : undefined} detail={late ? `${plural(late, "plan")} behind on an instalment` : "All up to date"} />
        <Stat label="Matured, to redeem" value={num(items.filter((p) => p.data.status === "matured").length)} detail="Every instalment in" />
        <Stat label="Paid in so far" value={moneyShort(held)} detail="On plans paying or matured" />
        <Stat label="Bonus the studio owes" value={moneyShort(bonus)} detail="Added when each plan is complete" />
      </StatGrid>
      <Toolbar>
        <Segmented
          label="Show plans"
          value={view}
          onChange={setView}
          options={[
            { value: "active", label: "Paying", count: items.filter((p) => p.data.status === "active").length },
            { value: "matured", label: "Matured", count: items.filter((p) => p.data.status === "matured").length },
            { value: "done", label: "Redeemed or closed", count: items.filter((p) => ["redeemed", "closed"].includes(p.data.status)).length },
            { value: "all", label: "All", count: items.length },
          ]}
        />
      </Toolbar>
      {shown.length ? (
        <ul className="jw-cards" aria-label="Savings plans" data-count={shown.length}>
          {shown.map((p) => (
            <li key={p.id}>
              <PlanCard p={p} open={showing === p.id} onToggle={() => setShowing(showing === p.id ? null : p.id)} onPay={can("plans", "edit") && p.data.status === "active" ? () => setPaying(p) : undefined} onRedeem={can("plans", "edit") && ["active", "matured"].includes(p.data.status) && p.worth > 0 ? () => setRedeeming(p) : undefined} />
            </li>
          ))}
        </ul>
      ) : (
        <Empty icon="bank" title="No plans here">
          <p>Start a plan for a customer with Start a plan: the monthly amount, the months and the first instalment's date. The schedule and the bonus are worked out for you.</p>
        </Empty>
      )}
      <RecordDialog entity="plan" open={adding} onClose={() => setAdding(false)} only={["customer_id", "scheme", "monthly", "months", "bonus", "start", "notes"]} title="Start a savings plan" intro="Leave the bonus empty for the studio's usual. The instalments, one a month from the first, and the maturity date are worked out from these." saveLabel="Start the plan" />
      <InstalmentDialog p={paying} onClose={() => setPaying(null)} />
      <RedeemDialog p={redeeming} onClose={() => setRedeeming(null)} />
    </>
  );
}

function PlanCard({ p, open, onToggle, onPay, onRedeem }: { p: PlanRow; open: boolean; onToggle: () => void; onPay?: () => void; onRedeem?: () => void }) {
  const v = p.view;
  const id = useId();
  const overdue = v.instalments.filter((i) => !i.paid && i.paid_label === "Overdue").length;
  return (
    <article className="jw-plan" data-open={open || undefined} id={`plan-${p.id}`}>
      <header className="jw-plan__head">
        <Code value={v.number} what="plan" />
        <Status options={PLAN_STATUSES} value={v.status} />
      </header>
      <h2 className="jw-plan__who">
        <Link to={`/customers/${p.data.customer_id}`}>{p.data.customer_name}</Link>
      </h2>
      <p className="muted small">
        {v.scheme}: {v.monthly.label} a month for {v.months} months
      </p>
      <div className="jw-plan__progress">
        <Progress value={v.paid_count} max={v.months} label={`${v.paid_count} of ${v.months} instalments paid`} />
        <span className="small">
          {v.paid_count} of {v.months} paid
        </span>
      </div>
      <dl className="jw-facts">
        <div>
          <dt>Paid in</dt>
          <dd className="num">{v.paid.label}</dd>
        </div>
        <div>
          <dt>Bonus</dt>
          <dd className="num">{v.bonus.label}</dd>
        </div>
        <div>
          <dt>{v.status === "active" ? "Worth at maturity" : "Worth now"}</dt>
          <dd className="num">{v.status === "active" ? v.worth.label : money(p.worth)}</dd>
        </div>
        <div>
          <dt>{v.next ? "Next instalment" : "Matures"}</dt>
          <dd>
            {v.next ? (
              <span className="jw-due" data-late={overdue > 0 || undefined}>
                No. {v.next.n}, {overdue ? `overdue since ${v.next.due_label}` : v.next.due_label}
              </span>
            ) : (
              v.maturity_label
            )}
          </dd>
        </div>
      </dl>
      <footer className="jw-jobcard__foot">
        <div className="jw-actions">
          {onPay && (
            <Button size="small" variant="primary" icon="rupee" onClick={onPay}>
              Record an instalment
            </Button>
          )}
          {onRedeem && (
            <Button size="small" icon="receipt" onClick={onRedeem}>
              {p.data.status === "active" ? "Redeem early" : "Redeem it"}
            </Button>
          )}
        </div>
        <Button size="small" variant="quiet" icon="chevronDown" className="jw-toggle" aria-expanded={open} aria-controls={id} onClick={onToggle}>
          Instalments
        </Button>
      </footer>
      <div id={id} hidden={!open}>
        {open && (
          <ol className="jw-instalments">
            {v.instalments.map((i) => (
              <li key={i.n} data-paid={i.paid || undefined} data-late={(!i.paid && i.paid_label === "Overdue") || undefined}>
                <span className="jw-instalments__n">{i.n}</span>
                <span>{i.due_label}</span>
                <span className="muted small">{i.paid ? i.paid_label : i.paid_label || "To come"}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </article>
  );
}

function InstalmentDialog({ p, onClose }: { p: PlanRow | null; onClose: () => void }) {
  const boot = useBoot();
  const toast = useToast();
  const id = useId();
  const [mode, setMode] = useState("upi");
  const [reference, setReference] = useState("");
  const [date, setDate] = useState(boot.today);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setMode("upi");
    setReference("");
    setDate(boot.today);
    setError(null);
  }, [p?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const pay = useAction(() => post(`/jewellery/plans/${p!.id}/instalments`, { amount: p!.data.monthly, mode, reference, date }));
  const next = p?.view.next;
  return (
    <Dialog open={!!p} onClose={onClose} title={p ? `Instalment ${next?.n ?? ""} for ${p.data.customer_name}` : "Record an instalment"} description={p ? `${p.view.monthly.label}, as every instalment on ${p.view.number} is. ${next ? `It was due ${next.due_label}.` : ""}` : undefined} size="small">
      {p && (
        <form
          className="dialog__body"
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            try {
              await pay.mutateAsync(undefined);
              toast(`Instalment recorded on ${p.view.number}`);
              onClose();
            } catch (err) {
              setError(err instanceof Error ? err.message : "Couldn't record it.");
            }
          }}
        >
          <div className="form-grid">
            <Field label="Paid by" id={`${id}-m`} required>
              <Select id={`${id}-m`} value={mode} options={MODES} onChange={setMode} required />
            </Field>
            <Field label="Date" id={`${id}-d`}>
              <input id={`${id}-d`} type="date" max={boot.today} value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label="Reference (optional)" id={`${id}-r`} wide>
              <input id={`${id}-r`} value={reference} maxLength={60} onChange={(e) => setReference(e.target.value)} placeholder="UPI reference" />
            </Field>
          </div>
          {p.view.paid_count + 1 === p.view.months && <Note tone="good">This is the last instalment: the plan matures, with the studio's bonus of {p.view.bonus.label}.</Note>}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog__actions">
            <Button onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary" busy={pay.isPending}>
              Record {p.view.monthly.label}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

function RedeemDialog({ p, onClose }: { p: PlanRow | null; onClose: () => void }) {
  const toast = useToast();
  const cust = p?.data.customer_id ?? "";
  const bills = useList<Inv>("invoice", { parent: cust, status: "draft,issued,part_paid", limit: 20 }, !!p);
  const orders = useList<Order>("order", { parent: cust, not: "delivered,cancelled", limit: 20 }, !!p);
  const [pick, setPick] = useState<{ kind: "invoice" | "order"; id: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setPick(null);
    setError(null);
  }, [p?.id]);
  const redeem = useAction(() => post(`/jewellery/plans/${p!.id}/redeem`, pick!.kind === "invoice" ? { invoice_id: pick!.id } : { order_id: pick!.id }));
  const choices = useMemo(
    () => [
      ...(orders.data?.items ?? []).map((o) => ({ kind: "order" as const, id: o.id, title: `${o.data.number}: ${o.data.title}`, sub: `Custom order, at ${labelOf(ORDER_STAGES, o.data.stage).toLowerCase()}`, left: null as number | null })),
      ...(bills.data?.items ?? []).map((b) => ({ kind: "invoice" as const, id: b.id, title: b.data.number ? `Bill ${b.data.number}` : "A draft bill", sub: `${money(b.data.status === "draft" ? (b.amount ?? 0) : Math.max(0, (b.amount ?? 0) - (b.data.paid ?? 0)))} left to pay`, left: b.data.status === "draft" ? (b.amount ?? 0) : Math.max(0, (b.amount ?? 0) - (b.data.paid ?? 0)) })),
    ],
    [orders.data, bills.data],
  );
  const early = p?.data.status === "active";
  return (
    <Dialog open={!!p} onClose={onClose} title={p ? `Redeem ${p.view.number}` : "Redeem a plan"} description={p ? `${money(p.worth)} goes towards one of ${p.data.customer_name}'s bills or orders.` : undefined} size="small">
      {p && (
        <div className="dialog__body">
          {early && <Note tone="warn">It hasn't matured: redeeming it now closes it early, without the studio's bonus of {p.view.bonus.label}.</Note>}
          {bills.isLoading || orders.isLoading ? (
            <Loading />
          ) : choices.length ? (
            <div className="jw-choices" role="radiogroup" aria-label="Bills and orders">
              {choices.map((c) => (
                <button key={c.id} type="button" role="radio" aria-checked={pick?.id === c.id} aria-pressed={pick?.id === c.id} className="choice" onClick={() => setPick({ kind: c.kind, id: c.id })}>
                  <strong>{c.title}</strong>
                  <span className="muted small">{c.sub}</span>
                  {c.left !== null && c.left < p.worth && <Badge tone="warn">Less than the plan is worth</Badge>}
                </button>
              ))}
            </div>
          ) : (
            <Empty icon="receipt" title="Nothing to redeem it on yet">
              <p>Make {p.data.customer_name} a bill, or start their custom order, then redeem the plan on it.</p>
            </Empty>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog__actions">
            <Button onClick={onClose}>Cancel</Button>
            <Button
              variant="primary"
              disabled={!pick}
              busy={redeem.isPending}
              onClick={async () => {
                try {
                  await redeem.mutateAsync(undefined);
                  toast(`${p.view.number} redeemed`);
                  onClose();
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Couldn't redeem it.");
                }
              }}
            >
              {early ? "Close it early and redeem" : "Redeem it towards this"}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
