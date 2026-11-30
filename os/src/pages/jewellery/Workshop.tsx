// The workshop: custom orders being made (moved on stage by stage), open
// repairs, job work out with the craftsmen and the metal each one holds.
// No money anywhere: the API sends none of it. It's the craftsmen's Today,
// and a page of its own for the rest of the team.

import { useMemo, useState } from "react";
import { formatDate } from "../../../shared/dates.ts";
import { num, plural } from "../../../shared/format.ts";
import { ORDER_STAGES, REPAIR_WORK, SPECIALITIES } from "../../../shared/products/jewellery/entities.ts";
import { optionLabel } from "../../../shared/schema.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { post } from "../../lib/api.ts";
import { useAction, useApi } from "../../lib/data.ts";
import { Dialog } from "../../components/Dialog.tsx";
import { Tabs } from "../../components/Tabs.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, Card, Empty, ErrorNote, Loading, Note, PageHead, Stat, StatGrid, Table, type Column } from "../../components/ui.tsx";
import { Code, dueWords, g3, gs, MetalHeld, pLabel, stonesShort, StageTracker, whenWords, type CraftsmanBalance, type StageStep, type StoneRow } from "./common.tsx";
import { IssueJobDialog, ReceiveJobDialog, type JobToReceive } from "./jobs.tsx";
import { RepairActions } from "./Repairs.tsx";
import "./jewellery.css";

export interface WOrder {
  id: string;
  number: string;
  title: string;
  customer: string;
  purity: string;
  purity_label: string;
  weight_min: number | null;
  weight_max: number | null;
  stones: StoneRow[];
  brief: string;
  stage: string;
  stage_label: string;
  making: boolean;
  approval: string;
  due: string;
  due_label: string;
  late: boolean;
  designer: string;
  craftsman: string;
  stages: StageStep[];
  design_files: string[];
}

interface WRepair {
  id: string;
  number: string;
  item: string;
  customer: string;
  purity: string;
  weight_in: number | null;
  weight_out: number | null;
  work: string[] | null;
  details: string;
  size_from: string;
  size_to: string;
  ready_by: string;
  ready_by_label: string;
  status: string;
  craftsman_id: string;
  late: boolean;
}

interface WJob {
  id: string;
  number: string;
  craftsman_id: string;
  craftsman_name: string;
  work: string;
  description: string;
  order_id: string;
  repair_id: string;
  purity: string;
  metal_issued: number;
  metal_label: string;
  issued: string;
  due: string;
  due_label: string;
  late: boolean;
}

export interface WorkshopData {
  today: string;
  orders: WOrder[];
  repairs: WRepair[];
  jobs: WJob[];
  craftsmen: { id: string; name: string; speciality: string[]; wastage: number | null }[];
  balances: CraftsmanBalance[];
}

const STAGES = ORDER_STAGES.map((s) => s.value);
const nextStage = (k: string) => STAGES[STAGES.indexOf(k) + 1] ?? null;
const stageWord = (k: string) => optionLabel(ORDER_STAGES, k);

export function Workshop() {
  return <WorkshopView />;
}

/** The workshop's work. `today`: it's the craftsman's Today page. */
export function WorkshopView({ today: asToday }: { today?: boolean }) {
  const boot = useBoot();
  const can = useCan();
  const q = useApi<WorkshopData>("/jewellery/workshop", { refetchInterval: 60_000 });
  const [tab, setTab] = useState("orders");
  const [issuing, setIssuing] = useState(false);
  const edit = can("workshop", "edit");
  const head = (
    <PageHead
      title={asToday ? "Today in the workshop" : "Workshop"}
      sub={`${asToday ? `${formatDate(boot.today, { weekday: true, long: true, noYear: true })}: what` : "What"}'s being made, repairs and job work out with the craftsmen. Move each piece on as the work is done; the studio and the customer see where it's got to.`}
      actions={
        edit && (
          <Button variant="primary" icon="plus" onClick={() => setIssuing(true)}>
            Issue metal for a job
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
  const d = q.data;
  const making = d.orders.filter((o) => o.making || o.stage === "ready");
  const waiting = d.orders.filter((o) => !o.making && o.stage !== "ready");
  const ready = d.orders.filter((o) => o.stage === "ready").length;
  const late = d.orders.filter((o) => o.late).length + d.repairs.filter((r) => r.late).length + d.jobs.filter((j) => j.late).length;
  const held = d.balances.reduce((s, b) => s + b.fine_gold, 0);
  return (
    <>
      {head}
      <StatGrid count={4}>
        <Stat
          label="Orders being made"
          value={num(making.filter((o) => o.stage !== "ready").length)}
          detail={[waiting.length ? `${num(waiting.length)} still in design` : "None in design", ready ? `${num(ready)} ready` : ""].filter(Boolean).join(", ")}
        />
        <Stat label="Repairs in the workshop" value={num(d.repairs.filter((r) => r.status !== "ready").length)} detail={`${num(d.repairs.filter((r) => r.status === "ready").length)} ready to collect`} />
        <Stat label="Job work out" value={num(d.jobs.length)} tone={d.jobs.some((j) => j.late) ? "warn" : undefined} detail={d.jobs.some((j) => j.late) ? `${num(d.jobs.filter((j) => j.late).length)} overdue` : "None overdue"} />
        <Stat label="Late" value={num(late)} tone={late ? "bad" : "good"} detail={late ? "Past the date promised" : "Everything is on time"} />
      </StatGrid>
      <Tabs
        label="Workshop"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "orders", label: <>Orders <span className="jw-count">{d.orders.length}</span></>, panel: <OrdersPanel orders={d.orders} today={d.today} edit={edit} /> },
          { id: "repairs", label: <>Repairs <span className="jw-count">{d.repairs.length}</span></>, panel: <RepairsPanel d={d} /> },
          { id: "jobs", label: <>Job work <span className="jw-count">{d.jobs.length}</span></>, panel: <JobsPanel d={d} edit={edit} /> },
          { id: "metal", label: "Metal held", panel: <MetalPanel balances={d.balances} held={held} /> },
        ]}
      />
      {edit && <IssueJobDialog open={issuing} onClose={() => setIssuing(false)} craftsmen={d.craftsmen} orders={d.orders.map((o) => ({ id: o.id, label: `${o.number}: ${o.title}` }))} withValue={can("craftsmen")} />}
    </>
  );
}

/** What to work on first: pieces being made (late ones first, then by date), then those still in design, then finished ones. */
const workOrder = (o: WOrder) => (o.making ? 0 : o.stage === "ready" ? 2 : 1);

function OrdersPanel({ orders: all, today, edit }: { orders: WOrder[]; today: string; edit: boolean }) {
  const orders = [...all].sort((a, b) => workOrder(a) - workOrder(b) || Number(b.late) - Number(a.late) || (a.due || "9").localeCompare(b.due || "9"));
  if (!orders.length)
    return (
      <Empty icon="sparkles" title="No custom orders in the workshop">
        <p>Orders show here from the brief onwards. Once the customer approves the design, move each one on as it's cast, set, hallmarked and polished.</p>
      </Empty>
    );
  return (
    <ul className="jw-wcards">
      {orders.map((o) => (
        <li key={o.id} id={`order-${o.id}`}>
          <WorkshopOrder o={o} today={today} edit={edit} />
        </li>
      ))}
    </ul>
  );
}

function WorkshopOrder({ o, today, edit }: { o: WOrder; today: string; edit: boolean }) {
  const toast = useToast();
  const [viewing, setViewing] = useState<string | null>(null);
  const move = useAction((stage: string) => post(`/jewellery/orders/${o.id}/stage`, { stage }));
  const next = nextStage(o.stage);
  const canMove = edit && o.making && !!next && next !== "delivered";
  const range = o.weight_min && o.weight_max && o.weight_min !== o.weight_max ? `${gs(o.weight_min).replace(" g", "")} to ${gs(o.weight_max)}` : gs(o.weight_min || o.weight_max);
  return (
    <article className="jw-wcard" data-late={o.late || undefined}>
      <header className="jw-wcard__head">
        <div>
          <Code value={o.number} what="order" />
          <h3 className="jw-wcard__title">{o.title}</h3>
          <p className="muted small">
            For {o.customer}
            {o.designer ? ` · design by ${o.designer}` : ""}
            {o.craftsman ? ` · made by ${o.craftsman}` : ""}
          </p>
        </div>
        <div className="jw-wcard__when">
          <Badge tone={o.stage === "ready" ? "good" : o.making ? "brand" : "neutral"}>{o.stage_label}</Badge>
          <span className="jw-due" data-late={o.late || undefined}>
            {o.stage === "ready" ? "Ready to collect" : dueWords(o.due, today)}
          </span>
        </div>
      </header>
      <dl className="jw-facts">
        <div>
          <dt>Metal</dt>
          <dd>{o.purity_label}</dd>
        </div>
        <div>
          <dt>Weight</dt>
          <dd className="num">{range === "–" ? "Not set" : range}</dd>
        </div>
        {o.stones.length > 0 && (
          <div>
            <dt>Stones</dt>
            <dd>{stonesShort(o.stones)}</dd>
          </div>
        )}
      </dl>
      {o.brief && <p className="jw-wcard__brief">{o.brief}</p>}
      {o.design_files.length > 0 && (
        <div className="jw-thumbs" role="list" aria-label="The approved design">
          {o.design_files.map((f, i) => (
            <button key={f} type="button" role="listitem" className="jw-thumb" onClick={() => setViewing(f)} aria-label={`Open design view ${i + 1} of ${o.design_files.length}`}>
              <img src={`/api/jewellery/workshop/files/${f}`} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
      <StageTracker steps={o.stages} label={`${o.number}'s stages`} compact />
      <footer className="jw-wcard__foot">
        {canMove ? (
          <Button variant="primary" icon={next === "ready" ? "check" : "arrowRight"} busy={move.isPending} onClick={() => void move.mutateAsync(next!).then(() => toast(next === "ready" ? `${o.number} is ready. The customer has been told.` : `${o.number} moved to ${stageWord(next!).toLowerCase()}`), (e: unknown) => toast(e instanceof Error ? e.message : "Couldn't move it.", "error"))}>
            {next === "ready" ? "Mark it ready" : `Move to ${stageWord(next!).toLowerCase()}`}
          </Button>
        ) : (
          <p className="muted small">{o.stage === "ready" ? "Ready, waiting for the customer to collect it." : o.stage === "approval" ? "Waiting for the customer to approve the design." : !o.making ? "Still in design. It comes to the workshop once the customer approves it." : "Moved on by the workshop."}</p>
        )}
      </footer>
      <Dialog open={!!viewing} onClose={() => setViewing(null)} title={`${o.title}: the design`} size="large">
        {viewing && (
          <div className="dialog__body jw-viewer">
            <img src={`/api/jewellery/workshop/files/${viewing}`} alt={`Design view for ${o.title}`} />
          </div>
        )}
      </Dialog>
    </article>
  );
}

function RepairsPanel({ d }: { d: WorkshopData }) {
  const picks = useMemo(() => d.craftsmen.map((c) => ({ id: c.id, name: c.name, wastage: c.wastage })), [d.craftsmen]);
  if (!d.repairs.length)
    return (
      <Empty icon="refresh" title="No repairs in the workshop">
        <p>Repairs taken in at the counter show here with the work to do and the day they're promised.</p>
      </Empty>
    );
  return (
    <ul className="jw-cards" aria-label="Repairs" data-count={d.repairs.length}>
      {d.repairs.map((r) => (
        <li key={r.id}>
          <article className="jw-jobcard" data-late={r.late || undefined}>
            <header className="jw-jobcard__head">
              <Code value={r.number} what="job card" />
              <Badge tone={r.status === "ready" ? "good" : r.status === "with_craftsman" ? "brand" : "info"}>{r.status === "ready" ? "Ready" : r.status === "with_craftsman" ? "With a craftsman" : "Received"}</Badge>
            </header>
            <h3 className="jw-jobcard__title">{r.item}</h3>
            <p className="jw-jobcard__who">For {r.customer}</p>
            {(r.work ?? []).length > 0 && <p className="jw-jobcard__work">{(r.work ?? []).map((w) => optionLabel(REPAIR_WORK, w)).join(", ")}</p>}
            {r.details && <p className="jw-jobcard__details">{r.details}</p>}
            <dl className="jw-facts">
              {(r.size_from || r.size_to) && (
                <div>
                  <dt>Size</dt>
                  <dd>{[r.size_from, r.size_to].filter(Boolean).join(" to ")}</dd>
                </div>
              )}
              <div>
                <dt>Weight in</dt>
                <dd className="num">{r.weight_in ? g3(r.weight_in) : "Not weighed"}</dd>
              </div>
              {r.weight_out ? (
                <div>
                  <dt>Weight out</dt>
                  <dd className="num">{g3(r.weight_out)}</dd>
                </div>
              ) : null}
              <div>
                <dt>Ready by</dt>
                <dd>
                  <span className="jw-due" data-late={r.late || undefined}>
                    {r.status === "ready" ? r.ready_by_label : whenWords(r.ready_by, d.today)}
                  </span>
                </dd>
              </div>
            </dl>
            <footer className="jw-jobcard__foot">
              <RepairActions r={{ id: r.id, data: { number: r.number, item: r.item, status: r.status, invoice_id: "", craftsman_id: r.craftsman_id, customer_name: r.customer, weight_in: r.weight_in, ready_told: "" } }} craftsmen={picks} />
            </footer>
          </article>
        </li>
      ))}
    </ul>
  );
}

function JobsPanel({ d, edit }: { d: WorkshopData; edit: boolean }) {
  const [receiving, setReceiving] = useState<JobToReceive | null>(null);
  const columns: Column<WJob>[] = [
    { key: "number", label: "Job", render: (j) => <Code value={j.number} what="job" plain /> },
    { key: "what", label: "What", render: (j) => j.description },
    { key: "who", label: "Craftsman", render: (j) => j.craftsman_name },
    { key: "work", label: "Work", wide: true, render: (j) => optionLabel(SPECIALITIES, j.work) },
    { key: "metal", label: "Metal issued", align: "end", render: (j) => <span className="num nowrap">{`${j.metal_label} of ${pLabel(j.purity)}`}</span> },
    { key: "due", label: "Due back", render: (j) => <span className="jw-due" data-late={j.late || undefined}>{j.late ? `Was due ${j.due_label}` : j.due_label}</span> },
    ...(edit
      ? [
          {
            key: "act",
            label: "",
            align: "end" as const,
            render: (j: WJob) => (
              <Button size="small" onClick={() => setReceiving({ id: j.id, number: j.number, craftsman_name: j.craftsman_name, description: j.description, purity: j.purity, metal_issued: j.metal_issued, wastage: d.craftsmen.find((c) => c.id === j.craftsman_id)?.wastage ?? null })}>
                Receive it back
              </Button>
            ),
          },
        ]
      : []),
  ];
  return (
    <>
      <Card pad={false} className="jw-tablecard" title="Job work out" sub="Metal and stones with the craftsmen, by the day they're due back. Weigh the finished piece when it comes in.">
        <Table
          rows={d.jobs}
          columns={columns}
          caption="Job work out"
          empty={
            <Empty icon="briefcase" title="No job work out">
              <p>Issue metal for a job and it shows here until the finished piece is received back.</p>
            </Empty>
          }
        />
      </Card>
      <ReceiveJobDialog job={receiving} onClose={() => setReceiving(null)} canMoney={false} />
    </>
  );
}

function MetalPanel({ balances, held }: { balances: CraftsmanBalance[]; held: number }) {
  const rows = balances.filter((b) => b.purities.length);
  return (
    <Card title="Metal held by each craftsman" sub={`What's out on open jobs, plus anything short beyond the wastage allowed on jobs received. ${held ? `${g3(held)} of pure gold in all.` : ""}`}>
      {rows.length ? (
        <ul className="jw-holders">
          {rows.map((b) => (
            <li key={b.craftsman_id}>
              <div className="jw-holders__who">
                <strong>{b.name}</strong>
                <span className="muted small">{[plural(b.open, "job"), b.overdue ? `${num(b.overdue)} overdue` : ""].filter(Boolean).join(" · ")}</span>
              </div>
              <MetalHeld purities={b.purities} label={`Metal ${b.name} holds`} />
            </li>
          ))}
        </ul>
      ) : (
        <Note tone="neutral">No craftsman holds any of the studio's metal right now.</Note>
      )}
    </Card>
  );
}
