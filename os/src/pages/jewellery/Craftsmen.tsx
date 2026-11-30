// Craftsmen (karigars) and their job work: who holds how much of the
// studio's metal, by purity, what's out and overdue, and the labour to
// pay. A craftsman's page lists every job, to receive the finished piece
// back by weight and to mark the labour paid.

import { useState } from "react";
import { Link, useParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { money, moneyShort, num, phone, plural } from "../../../shared/format.ts";
import { JOB_STATUSES, LABOUR_UNITS, SPECIALITIES } from "../../../shared/products/jewellery/entities.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { useApi } from "../../lib/data.ts";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { Badge, Button, Card, Empty, ErrorNote, Loading, Note, PageHead, Stat, StatGrid, Status, Table, type Column } from "../../components/ui.tsx";
import { Code, dayLabel, g3, labelOf, MetalHeld, pLabel, type Craftsman, type CraftsmanBalance, type Job } from "./common.tsx";
import { IssueJobDialog, PayLabourDialog, ReceiveJobDialog, type JobToReceive } from "./jobs.tsx";
import type { OrderRow } from "./Orders.tsx";
import "./jewellery.css";

type CraftsmanRow = Rec<Craftsman> & { balance: CraftsmanBalance | null; labour_due: number };
type JobRow = Rec<Job> & { short: number; short_label: string; late: boolean };

/** Open orders to issue metal for (roles that see orders). */
function useOpenOrders(enabled: boolean) {
  const can = useCan();
  const q = useApi<{ items: OrderRow[] }>(enabled && can("orders") ? "/jewellery/orders?status=active,on_hold" : null);
  return (q.data?.items ?? []).map((o) => ({ id: o.id, label: `${o.data.number}: ${o.data.title}` }));
}

export function Craftsmen() {
  const can = useCan();
  const q = useApi<{ items: CraftsmanRow[] }>("/jewellery/craftsmen");
  const [issuing, setIssuing] = useState(false);
  const [adding, setAdding] = useState(false);
  const orders = useOpenOrders(issuing);
  const edit = can("craftsmen", "edit");
  const head = (
    <PageHead
      title="Craftsmen and job work"
      sub="Who holds how much of the studio's metal, by purity: what's out on open jobs, and anything short beyond the wastage allowed. Labour is worked out from each craftsman's rate card."
      actions={
        edit && (
          <>
            <Button icon="plus" onClick={() => setAdding(true)}>
              Add a craftsman
            </Button>
            <Button variant="primary" icon="arrowRight" onClick={() => setIssuing(true)}>
              Issue metal for a job
            </Button>
          </>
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
  const fine = items.reduce((s, c) => s + (c.balance?.fine_gold ?? 0), 0);
  const open = items.reduce((s, c) => s + (c.balance?.open ?? 0), 0);
  const overdue = items.reduce((s, c) => s + (c.balance?.overdue ?? 0), 0);
  const labour = items.reduce((s, c) => s + c.labour_due, 0);
  const picks = items.filter((c) => c.data.active).map((c) => ({ id: c.id, name: c.data.name, wastage: c.data.wastage }));
  return (
    <>
      {head}
      <StatGrid count={4}>
        <Stat label="Pure gold with craftsmen" value={g3(fine)} detail="Out on jobs, plus anything short" />
        <Stat label="Jobs out" value={num(open)} detail={`With ${plural(items.filter((c) => (c.balance?.open ?? 0) > 0).length, "craftsman", "craftsmen")}`} />
        <Stat label="Overdue" value={num(overdue)} tone={overdue ? "warn" : "good"} detail={overdue ? "Past the day they were due back" : "Everything is within its date"} />
        <Stat label="Labour to pay" value={moneyShort(labour)} detail="On jobs received back" />
      </StatGrid>
      {items.length ? (
        <ul className="jw-cards" aria-label="Craftsmen" data-count={items.length}>
          {items.map((c) => (
            <li key={c.id}>
              <CraftsmanCard c={c} />
            </li>
          ))}
        </ul>
      ) : (
        <Empty icon="briefcase" title="No craftsmen yet">
          <p>Add the karigars you work with, their speciality, labour rates and the wastage you allow. Then issue metal to them for each job.</p>
        </Empty>
      )}
      {edit && <IssueJobDialog open={issuing} onClose={() => setIssuing(false)} craftsmen={picks} orders={orders} withValue />}
      <RecordDialog entity="craftsman" open={adding} onClose={() => setAdding(false)} title="Add a craftsman" saveLabel="Add the craftsman" />
    </>
  );
}

function CraftsmanCard({ c }: { c: CraftsmanRow }) {
  const b = c.balance;
  return (
    <article className="jw-crafts" data-inactive={!c.data.active || undefined}>
      <header className="jw-crafts__head">
        <h2 className="jw-crafts__name">
          <Link to={`/craftsmen/${c.id}`}>{c.data.name}</Link>
        </h2>
        {!c.data.active && <Badge>Not working with them</Badge>}
        {b && b.overdue > 0 && <Badge tone="warn">{num(b.overdue)} overdue</Badge>}
      </header>
      <p className="muted small">{[(c.data.speciality ?? []).map((s) => labelOf(SPECIALITIES, s)).join(", "), c.data.phone ? phone(c.data.phone) : ""].filter(Boolean).join(" · ")}</p>
      {b && b.purities.length ? (
        <MetalHeld purities={b.purities} label={`Metal ${c.data.name} holds`} />
      ) : (
        <p className="muted small">Holds none of the studio's metal.</p>
      )}
      <dl className="jw-facts">
        <div>
          <dt>Jobs out</dt>
          <dd>{num(b?.open ?? 0)}</dd>
        </div>
        <div>
          <dt>Labour to pay</dt>
          <dd className="num">{money(c.labour_due)}</dd>
        </div>
        <div>
          <dt>Wastage allowed</dt>
          <dd>{c.data.wastage ?? 0}%</dd>
        </div>
      </dl>
    </article>
  );
}

export function CraftsmanPage() {
  const { id = "" } = useParams();
  const boot = useBoot();
  const can = useCan();
  const q = useApi<{ craftsman: Rec<Craftsman>; balance: CraftsmanBalance | null; jobs: JobRow[]; labour: { due: number; paid: number } }>(`/jewellery/craftsmen/${id}`);
  const [issuing, setIssuing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [receiving, setReceiving] = useState<JobToReceive | null>(null);
  const [paying, setPaying] = useState<{ id: string; number: string; craftsman_name: string; labour: number | null } | null>(null);
  const orders = useOpenOrders(issuing);
  const back = { to: "/craftsmen", label: "Craftsmen" };
  if (q.isLoading)
    return (
      <>
        <PageHead title="Craftsman" back={back} />
        <Loading />
      </>
    );
  if (q.error || !q.data)
    return (
      <>
        <PageHead title="Craftsman" back={back} />
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );
  const { craftsman: c, balance: b, jobs, labour } = q.data;
  const edit = can("craftsmen", "edit");
  const columns: Column<JobRow>[] = [
    { key: "what", label: "Job", render: (j) => j.data.description },
    { key: "number", label: "Number", render: (j) => <Code value={j.data.number} what="job" plain /> },
    { key: "metal", label: "Issued", align: "end", render: (j) => <span className="num nowrap">{`${g3(j.data.metal_issued)} ${pLabel(j.data.purity)}`}</span> },
    { key: "when", label: "Due back", render: (j) => (j.data.status === "issued" ? <span className="jw-due" data-late={j.late || undefined}>{dayLabel(j.data.due, boot.today) || "No date"}</span> : <span className="muted">Back {dayLabel(j.data.received_on, boot.today)}</span>) },
    { key: "back", label: "Finished", align: "end", wide: true, render: (j) => <span className="num nowrap">{j.data.received_weight ? g3(j.data.received_weight) : "–"}</span> },
    { key: "short", label: "Short", align: "end", wide: true, render: (j) => (j.short ? <span className="jw-short num">{j.short_label}</span> : <span className="muted">–</span>) },
    { key: "labour", label: "Labour", align: "end", render: (j) => <span className="num">{j.data.labour !== null && j.data.labour !== undefined ? money(j.data.labour) : "–"}</span> },
    { key: "status", label: "Status", render: (j) => <Status options={JOB_STATUSES} value={j.data.status} /> },
    ...(edit
      ? [
          {
            key: "act",
            label: "",
            align: "end" as const,
            render: (j: JobRow) =>
              j.data.status === "issued" ? (
                <Button size="small" onClick={() => setReceiving({ id: j.id, number: j.data.number, craftsman_name: c.data.name, description: j.data.description, purity: j.data.purity, metal_issued: j.data.metal_issued, wastage: j.data.wastage, stones: j.data.stones })}>
                  Receive it back
                </Button>
              ) : j.data.status === "received" ? (
                <Button size="small" onClick={() => setPaying({ id: j.id, number: j.data.number, craftsman_name: c.data.name, labour: j.data.labour })}>
                  Pay the labour
                </Button>
              ) : null,
          },
        ]
      : []),
  ];
  return (
    <>
      <PageHead
        back={back}
        title={c.data.name}
        sub={[(c.data.speciality ?? []).map((s) => labelOf(SPECIALITIES, s)).join(", "), c.data.contact, c.data.phone ? phone(c.data.phone) : ""].filter(Boolean).join(" · ") || undefined}
        actions={
          edit && (
            <>
              {c.data.active && (
                <Button variant="primary" icon="arrowRight" onClick={() => setIssuing(true)}>
                  Issue metal to them
                </Button>
              )}
              <Button variant="quiet" icon="edit" onClick={() => setEditing(true)}>
                Change details
              </Button>
            </>
          )
        }
      />
      {!c.data.active && <Note tone="neutral">Marked as not working with the studio, so no new jobs can be issued to them.</Note>}
      <div className="grid-3">
        <Card title="Job work" sub="Newest first. Receive a job when the finished piece is back, then mark its labour paid." pad={false} className="jw-tablecard">
          <Table
            rows={jobs}
            columns={columns}
            caption={`Job work with ${c.data.name}`}
            empty={
              <Empty icon="briefcase" title="No job work yet">
                <p>Issue metal to {c.data.name} for a job and it shows here until it's back and paid.</p>
              </Empty>
            }
          />
        </Card>
        <aside className="jw-stack" aria-label="What they hold">
          <Card title="Metal they hold" sub="Out on open jobs, plus anything short on jobs received.">
            {b && b.purities.length ? (
              <table className="jw-mini">
                <thead>
                  <tr>
                    <th scope="col">Metal</th>
                    <th scope="col">Out</th>
                    <th scope="col">Short</th>
                    <th scope="col">Holds</th>
                  </tr>
                </thead>
                <tbody>
                  {b.purities.map((p) => (
                    <tr key={p.purity}>
                      <th scope="row">{p.label}</th>
                      <td className="num">{g3(p.out)}</td>
                      <td className="num">{p.short ? g3(p.short) : "–"}</td>
                      <td className="num">
                        <strong>{p.total_label}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="muted">They hold none of the studio's metal.</p>
            )}
            {b && b.fine_gold > 0 && <p className="muted small jw-gap-top">{b.fine_gold_label} of pure gold in all.</p>}
          </Card>
          <Card title="Labour">
            <dl className="jw-sums">
              <div>
                <dt>To pay, on jobs received</dt>
                <dd className="num">{money(labour.due)}</dd>
              </div>
              <div>
                <dt>Paid so far</dt>
                <dd className="num">{money(labour.paid)}</dd>
              </div>
            </dl>
            <h3 className="jw-label jw-gap-top">Rate card</h3>
            {(c.data.rates ?? []).length ? (
              <ul className="jw-ratecard">
                {(c.data.rates ?? []).map((r) => (
                  <li key={r.id}>
                    <span>{r.work}</span>
                    <span className="num">
                      {money(r.rate)} <span className="muted small">{labelOf(LABOUR_UNITS, r.unit).toLowerCase()}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted small">No labour rates yet. Add them under Change details and labour is worked out when a job comes back.</p>
            )}
            <p className="muted small jw-gap-top">Wastage allowed: {c.data.wastage ?? 0}% of the metal issued.</p>
          </Card>
        </aside>
      </div>
      {edit && <IssueJobDialog open={issuing} onClose={() => setIssuing(false)} craftsmen={[{ id: c.id, name: c.data.name, wastage: c.data.wastage }]} orders={orders} preset={{ craftsman_id: c.id, work: c.data.speciality?.[0] }} withValue />}
      <ReceiveJobDialog job={receiving} onClose={() => setReceiving(null)} canMoney={edit} />
      <PayLabourDialog job={paying} onClose={() => setPaying(null)} />
      <RecordDialog entity="craftsman" id={c.id} open={editing} onClose={() => setEditing(false)} title={`Change ${c.data.name}`} />
    </>
  );
}
