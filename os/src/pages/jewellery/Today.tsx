// The studio's day: today's rates first (or the form to set them, as
// nothing can be priced without them), then custom orders by stage, what's
// waiting for a customer's approval or being changed, what's due and what's
// ready, repairs, consultations, the craftsmen's metal and late job work,
// occasions this week, new design enquiries and plan instalments. Each part
// shows only to roles that may see it; the craftsmen see the workshop.

import type { ReactNode } from "react";
import { Link } from "react-router";
import { formatDate } from "../../../shared/dates.ts";
import { money, moneyShort, num, plural } from "../../../shared/format.ts";
import { ENQUIRY_KINDS } from "../../../shared/products/jewellery/entities.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { useApi } from "../../lib/data.ts";
import { Badge, ButtonLink, Card, Empty, ErrorNote, Loading, Note, PageHead, Stat, StatGrid } from "../../components/ui.tsx";
import { Code, labelOf, RateBoard, type Money, type RatesCard, type RepairView } from "./common.tsx";
import { RatesForm, type RatesData } from "./Rates.tsx";
import { WorkshopView } from "./Workshop.tsx";
import "./jewellery.css";

export interface OrderLite {
  id: string;
  number: string;
  title: string;
  customer_name: string;
  stage: string;
  stage_label: string;
  due: string;
  due_label: string;
  late: boolean;
  approval: string;
  designer: string;
}

type RepairLite = RepairView & { customer_name: string; late: boolean };

interface TodayData {
  today: string;
  queue: { open: number; urgent: number };
  unread: number;
  collected?: number;
  open_invoices?: number;
  outstanding?: number;
  week?: { payments: number; amount: number };
  rates: { set: boolean; date: string; card: RatesCard | null; can_set: boolean; warning: string | null };
  orders?: { open: number; due_soon: OrderLite[]; waiting_approval: OrderLite[]; changes: OrderLite[]; ready: OrderLite[]; by_stage: { stage: string; label: string; count: number }[] };
  repairs?: { open: number; due: RepairLite[]; ready: RepairLite[] };
  consultations?: { id: string; name: string; start: string; label: string; mode: string; mode_label: string; topic: string; host: string; status: string; today: boolean }[];
  jobs?: { out: number; metal_out: { purity: string; label: string; weight: number; weight_label: string }[]; overdue: { id: string; number: string; craftsman_name: string; description: string; due: string; due_label: string; days_late: number; metal: string }[] };
  occasions?: { id: string; name: string; what: string; date: string; label: string; greetings: boolean; who: string }[];
  enquiries?: { id: string; name: string; kind: string; brief: string; budget: Money | null; created: string }[];
  instalments?: { plan_id: string; number: string; customer_name: string; n: number; due: string; due_label: string; overdue: boolean; amount: Money }[];
  /** Stores module, two stores or more: transfers on the way between stores. */
  transfers?: { id: string; number: string; from: { name: string } | null; to: { name: string } | null; count: number; net_label: string; date_label: string; carried_by: string }[];
}

/** Stat grids fill their rows, 2, 3, 4, 6 or 8 at a time: keeps the ones that matter most (lowest rank), in their own order. */
const fit = (stats: [number, ReactNode][]): ReactNode[] => {
  const n = [8, 6, 4, 3, 2].find((k) => k <= stats.length) ?? stats.length;
  const keep = new Set([...stats].sort((a, b) => a[0] - b[0]).slice(0, n));
  return stats.filter((s) => keep.has(s)).map((s) => s[1]);
};

export function Today() {
  const can = useCan();
  // The craftsmen's day is the workshop: what to make next, with no prices.
  if (!can("orders") && can("workshop")) return <WorkshopView today />;
  return <StudioToday />;
}

function StudioToday() {
  const boot = useBoot();
  const can = useCan();
  const q = useApi<TodayData>("/jewellery/today", { refetchInterval: 60_000 });
  const today = q.data?.today ?? boot.today;
  const head = (
    <PageHead
      title="Today"
      sub={`${formatDate(today, { weekday: true, long: true, noYear: true })}: today's rates, custom orders, repairs, consultations and the craftsmen's metal.`}
      actions={
        <>
          {can("rates") && (
            <ButtonLink to="/calculator" icon="file">
              Price a piece
            </ButtonLink>
          )}
          {can("billing", "edit") && (
            <ButtonLink to="/bills/new" variant="primary" icon="receipt">
              Make a bill
            </ButtonLink>
          )}
        </>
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
  const o = d.orders;
  const r = d.repairs;
  const cons = d.consultations;
  const consToday = cons?.filter((c) => c.today && c.status !== "cancelled") ?? [];
  const readyCount = (o?.ready.length ?? 0) + (r?.ready.length ?? 0);
  // Job work opens in Craftsmen, or the Workshop for roles without it (Sales).
  const jobsPage = can("craftsmen") ? { to: "/craftsmen", label: "Open Craftsmen" } : can("workshop") ? { to: "/workshop", label: "Open the Workshop" } : null;

  // Each stat with how much it matters (lower first): when a row would be
  // left with one alone, the least needed goes, and the rest keep their order.
  const stats: [number, ReactNode][] = [];
  if (o) stats.push([1, <Stat key="orders" label="Custom orders in progress" value={num(o.open)} detail={o.waiting_approval.length ? `${num(o.waiting_approval.length)} waiting for approval` : "None waiting for approval"} to="/orders" />]);
  if (o || r) stats.push([8, <Stat key="ready" label="Ready to collect" value={num(readyCount)} tone={readyCount ? "good" : undefined} detail={[o ? plural(o.ready.length, "order") : "", r ? plural(r.ready.length, "repair") : ""].filter(Boolean).join(", ")} />]);
  if (r) stats.push([2, <Stat key="repairs" label="Repairs open" value={num(r.open)} tone={r.due.some((x) => x.late) ? "warn" : undefined} detail={r.due.length ? `${num(r.due.length)} due by tomorrow` : "Nothing due by tomorrow"} to="/repairs" />]);
  if (cons) stats.push([5, <Stat key="cons" label="Consultations today" value={num(consToday.length)} detail={`${plural(cons.filter((c) => c.status !== "cancelled").length, "consultation")} this week`} to="/consultations" />]);
  if (d.collected !== undefined) stats.push([3, <Stat key="paid" label="Collected today" value={moneyShort(d.collected)} detail={d.week?.payments ? `${moneyShort(d.week.amount)} in the last 7 days` : "No payments in the last 7 days"} to="/billing" />]);
  if (d.outstanding !== undefined) stats.push([4, <Stat key="due" label="Still to collect" value={moneyShort(d.outstanding)} detail={d.open_invoices ? `On ${plural(d.open_invoices, "bill")}` : "Nothing outstanding"} to="/billing" />]);
  if (d.instalments) stats.push([7, <Stat key="inst" label="Plan instalments this week" value={num(d.instalments.length)} tone={d.instalments.some((i) => i.overdue) ? "warn" : undefined} detail={d.instalments.some((i) => i.overdue) ? `${num(d.instalments.filter((i) => i.overdue).length)} overdue` : "None overdue"} to="/plans" />]);
  if (d.jobs) stats.push([6, <Stat key="jobs" label="Job work out" value={num(d.jobs.out)} tone={d.jobs.overdue.length ? "warn" : undefined} detail={d.jobs.overdue.length ? `${num(d.jobs.overdue.length)} overdue` : "None overdue"} to={jobsPage?.to} />]);
  const shown = fit(stats);

  return (
    <>
      {head}
      <RatesToday d={d} />
      {shown.length > 1 && <StatGrid count={shown.length}>{shown}</StatGrid>}
      {o && <StageStrip o={o} />}
      {d.transfers && d.transfers.length > 0 && (
        <Card title="On the way between stores" sub="Pieces sent to another store and not received yet. The store they're going to ticks each one in." actions={<ButtonLink to="/stores?tab=transfers" size="small">Open Transfers</ButtonLink>}>
          <ul className="list jw-list">
            {d.transfers.map((t) => (
              <li key={t.id}>
                <div className="list__main">
                  <Link className="list__title" to={`/stores?tab=transfers&open=${t.id}`}>
                    {t.number}: {t.from?.name} to {t.to?.name}
                  </Link>
                  <span className="list__sub">
                    {plural(t.count, "piece")}, {t.net_label} · sent {t.date_label}
                    {t.carried_by ? ` · carried by ${t.carried_by}` : ""}
                  </span>
                </div>
                <Badge tone="warn">To receive at {t.to?.name}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <div className="grid-2">
        {o && (
          <Card title="Waiting for the customer's approval" sub="Designs sent on their approval link. They approve or ask for changes there.">
            {o.waiting_approval.length ? (
              <OrderList items={o.waiting_approval} what={(x) => (x.designer ? `Design by ${x.designer}` : "Design sent")} />
            ) : (
              <Empty icon="eye" title="Nothing waiting for approval">
                <p>When a CAD design is sent from an order, it waits here until the customer decides.</p>
              </Empty>
            )}
            {o.changes.length > 0 && (
              <div className="jw-subsection">
                <h3 className="jw-label">Changes asked for</h3>
                <OrderList items={o.changes} what={() => "Update the design and send it again"} tone="bad" />
              </div>
            )}
          </Card>
        )}
        {o && (
          <Card title="Due in the next 7 days" sub="Custom orders not ready yet, by the date promised." actions={<ButtonLink to="/orders" size="small">All orders</ButtonLink>}>
            {o.due_soon.length ? (
              <OrderList items={o.due_soon} what={(x) => x.stage_label} />
            ) : (
              <Empty icon="clock" title="Nothing due this week">
                <p>Orders due in the next seven days show here, late ones first.</p>
              </Empty>
            )}
          </Card>
        )}
        {(o || r) && (
          <Card title="Ready to collect" sub="The customer has been told on WhatsApp. Deliver an order from its page; it's billed at its locked rate.">
            {readyCount ? (
              <ul className="list jw-list">
                {o?.ready.map((x) => (
                  <li key={x.id}>
                    <div className="list__main">
                      <Link className="list__title" to={`/orders/${x.id}`}>
                        {x.title}
                      </Link>
                      <span className="list__sub">
                        {x.number} · {x.customer_name}
                      </span>
                    </div>
                    <Badge tone="good">Order</Badge>
                  </li>
                ))}
                {r?.ready.map((x) => (
                  <li key={x.id}>
                    <div className="list__main">
                      <Link className="list__title" to={`/repairs?open=${x.id}`}>
                        {x.item}
                      </Link>
                      <span className="list__sub">
                        {x.number} · {x.customer_name}
                        {x.quote ? ` · ${x.quote.label}` : ""}
                      </span>
                    </div>
                    <Badge tone="good">Repair</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty icon="check" title="Nothing ready yet">
                <p>Orders and repairs show here once they're marked ready, and the customer gets a WhatsApp message.</p>
              </Empty>
            )}
          </Card>
        )}
        {r && (
          <Card title="Repairs due by tomorrow" sub="Job cards still with the workshop." actions={<ButtonLink to="/repairs" size="small">All repairs</ButtonLink>}>
            {r.due.length ? (
              <ul className="list jw-list">
                {r.due.map((x) => (
                  <li key={x.id}>
                    <div className="list__main">
                      <Link className="list__title" to={`/repairs?open=${x.id}`}>
                        {x.item}
                      </Link>
                      <span className="list__sub">{[x.number, x.customer_name, x.work_label].filter(Boolean).join(" · ")}</span>
                    </div>
                    <span className="list__end">
                      <span className="jw-due" data-late={x.late || undefined}>
                        {x.late ? `Was due ${x.ready_by_label}` : x.ready_by_label}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty icon="refresh" title="No repairs due">
                <p>Repairs promised for today or tomorrow show here.</p>
              </Empty>
            )}
          </Card>
        )}
        {cons && (
          <Card title="Consultations" sub="Today and the rest of the week." actions={<ButtonLink to="/consultations" size="small">Open the week</ButtonLink>}>
            {cons.length ? (
              <ul className="list jw-list">
                {cons.slice(0, 7).map((c) => (
                  <li key={c.id} data-muted={c.status === "cancelled" || undefined}>
                    <div className="list__main">
                      <Link className="list__title" to={`/consultations?open=${c.id}`}>
                        {c.name}
                      </Link>
                      <span className="list__sub">{[c.label, c.topic].filter(Boolean).join(" · ")}</span>
                    </div>
                    <span className="list__end">
                      {c.today && <Badge tone="brand">Today</Badge>}
                      <Badge tone={c.mode === "video" ? "info" : "neutral"}>{c.mode === "video" ? "Video call" : "Studio"}</Badge>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty icon="calendar" title="No consultations this week">
                <p>Book one from Consultations, or customers book them on WhatsApp and the website.</p>
              </Empty>
            )}
          </Card>
        )}
        {d.enquiries && (
          <Card title="New design enquiries" sub="From WhatsApp, the website and the counter." actions={<ButtonLink to="/customers?tab=enquiries" size="small">All enquiries</ButtonLink>}>
            {d.enquiries.length ? (
              <ul className="list jw-list">
                {d.enquiries.map((e) => (
                  <li key={e.id}>
                    <div className="list__main">
                      <Link className="list__title" to={`/customers?tab=enquiries&open=${e.id}`}>
                        {e.name}
                      </Link>
                      <span className="list__sub jw-clamp">{[labelOf(ENQUIRY_KINDS, e.kind), e.brief].filter(Boolean).join(": ")}</span>
                    </div>
                    {e.budget && <span className="num jw-amt">{e.budget.label}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <Empty icon="spark" title="No new enquiries">
                <p>A photo or "can you make this?" on WhatsApp or the website becomes a design enquiry here.</p>
              </Empty>
            )}
          </Card>
        )}
        {d.jobs && (
          <Card title="Metal with the craftsmen" sub="Issued on job work not back yet, by purity." actions={jobsPage && <ButtonLink to={jobsPage.to} size="small">{jobsPage.label}</ButtonLink>}>
            {d.jobs.metal_out.length ? (
              <ul className="jw-metal" aria-label="Metal out">
                {d.jobs.metal_out.map((m) => (
                  <li key={m.purity}>
                    <span className="jw-metal__label">{m.label}</span>
                    <span className="jw-metal__weight num">{m.weight_label}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">No metal is out with craftsmen.</p>
            )}
            <div className="jw-subsection">
              <h3 className="jw-label">Overdue job work</h3>
              {d.jobs.overdue.length ? (
                <ul className="list jw-list">
                  {d.jobs.overdue.map((j) => (
                    <li key={j.id}>
                      <div className="list__main">
                        <span className="list__title">{j.description}</span>
                        <span className="list__sub">
                          <Code value={j.number} what="job" plain /> {j.craftsman_name} · {j.metal}
                        </span>
                      </div>
                      <span className="jw-due" data-late>
                        {plural(j.days_late, "day")} late
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">Every job is within its due date.</p>
              )}
            </div>
          </Card>
        )}
        {d.instalments && (
          <Card title="Savings plan instalments" sub="Due in the next 7 days, and overdue ones." actions={<ButtonLink to="/plans" size="small">Open Savings plans</ButtonLink>}>
            {d.instalments.length ? (
              <ul className="list jw-list">
                {d.instalments.map((i) => (
                  <li key={i.plan_id}>
                    <div className="list__main">
                      <Link className="list__title" to={`/plans?open=${i.plan_id}`}>
                        {i.customer_name}
                      </Link>
                      <span className="list__sub">
                        {i.number} · instalment {i.n} · {i.overdue ? `was due ${i.due_label}` : `due ${i.due_label}`}
                      </span>
                    </div>
                    <span className="list__end">
                      {i.overdue && <Badge tone="warn">Overdue</Badge>}
                      <span className="num jw-amt">{i.amount.label}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty icon="bank" title="No instalments due this week">
                <p>Each plan's next instalment shows here a week before it's due. Reminders go on WhatsApp.</p>
              </Empty>
            )}
          </Card>
        )}
        {d.occasions && (
          <Card title="Occasions this week" sub="Customers' birthdays and anniversaries. Greetings go on WhatsApp only to those who said yes.">
            {d.occasions.length ? (
              <ul className="list jw-list">
                {d.occasions.map((x, i) => (
                  <li key={`${x.id}-${i}`}>
                    <div className="list__main">
                      <Link className="list__title" to={`/customers/${x.id}`}>
                        {x.name}
                      </Link>
                      <span className="list__sub">
                        {x.what === "birthday" ? "Birthday" : x.what === "anniversary" ? "Anniversary" : "Occasion"}
                        {x.who ? ` (${x.who})` : ""} · {x.date === d.today ? "today" : x.label}
                      </span>
                    </div>
                    <Badge tone={x.greetings ? "good" : "neutral"}>{x.greetings ? "Gets a greeting" : "No greeting"}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty icon="gift" title="No occasions this week">
                <p>Add birthdays and anniversaries on a customer's page and they show here the week before.</p>
              </Empty>
            )}
          </Card>
        )}
      </div>
    </>
  );
}

/** Today's rates at the top: the board once set, else the form (or who to ask). */
function RatesToday({ d }: { d: TodayData }) {
  const can = useCan();
  const rates = useApi<RatesData>(!d.rates.set && d.rates.can_set ? "/jewellery/rates?days=30" : null);
  const card = d.rates.card;
  if (d.rates.set && card)
    return (
      <Card
        className="jw-ratescard"
        title="Today's rates"
        sub={`${card.note}. Prices, quotes and bills use these.`}
        actions={
          d.rates.can_set ? (
            <ButtonLink to="/rates" size="small" icon="edit">
              Change today's rates
            </ButtonLink>
          ) : can("rates") ? (
            <ButtonLink to="/rates" size="small" icon="chart">
              See the last 30 days
            </ButtonLink>
          ) : null
        }
      >
        <RateBoard card={card} />
      </Card>
    );
  if (!card) return null;
  return (
    <section className="card jw-setrates" data-pad aria-labelledby="set-rates">
      <div className="jw-setrates__head">
        <h2 id="set-rates" className="card__title">
          Set today's rates first
        </h2>
        <p>{d.rates.warning}</p>
        {!d.rates.can_set && <p className="muted">Only the owner and accounts can set them. Until they do, prices use the last rates set{d.rates.date ? `, on ${formatDate(d.rates.date, { weekday: true, noYear: true })}` : ""}.</p>}
      </div>
      {d.rates.can_set ? rates.data ? <RatesForm data={rates.data} compact /> : rates.error ? <ErrorNote error={rates.error} retry={() => void rates.refetch()} /> : <Loading /> : card.items.length ? <RateBoard card={card} compact /> : <Note tone="warn">No rates have ever been set, so nothing can be priced yet.</Note>}
    </section>
  );
}

/** Custom orders by stage, brief to ready: how many sit at each. */
function StageStrip({ o }: { o: NonNullable<TodayData["orders"]> }) {
  const max = Math.max(1, ...o.by_stage.map((s) => s.count));
  return (
    <Card title="Custom orders by stage" sub="From the brief to ready. Open a stage to see its orders." actions={<ButtonLink to="/orders" size="small">Open the board</ButtonLink>}>
      <ol className="jw-strip">
        {o.by_stage.map((s) => (
          <li key={s.stage}>
            <Link to={`/orders?stage=${s.stage}`} className="jw-strip__item" data-empty={!s.count || undefined} aria-label={`${s.label}: ${plural(s.count, "order")}`}>
              <span className="jw-strip__count num">{s.count}</span>
              <span className="jw-strip__bar" aria-hidden="true">
                <span style={{ blockSize: `${Math.max(6, (s.count / max) * 100)}%` }} />
              </span>
              <span className="jw-strip__label">{s.label}</span>
            </Link>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function OrderList({ items, what, tone }: { items: OrderLite[]; what: (o: OrderLite) => string; tone?: "bad" }) {
  return (
    <ul className="list jw-list">
      {items.map((x) => (
        <li key={x.id}>
          <div className="list__main">
            <Link className="list__title" to={`/orders/${x.id}`}>
              {x.title}
            </Link>
            <span className="list__sub">
              {x.number} · {x.customer_name} · {what(x)}
            </span>
          </div>
          <span className="list__end">
            {tone === "bad" ? (
              <Badge tone="bad">Changes asked</Badge>
            ) : (
              <span className="jw-due" data-late={x.late || undefined}>
                {x.late ? `Was due ${x.due_label}` : x.due_label ? `Due ${x.due_label}` : "No date"}
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
