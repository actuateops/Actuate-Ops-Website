// One custom order. Its main actions sit at the top and follow the stage:
// move it on, send the design for approval (or record the customer's
// decision), take a payment (the first locks the rate), deliver and bill.
// Below: the stage tracker with dates, the design and its approval link,
// the brief and photos, the quote at the locked or today's rate, payments
// (with old gold and savings plans), and the craftsmen's job work.

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { money, moneyShort } from "../../../shared/format.ts";
import { CATEGORIES, JOB_STATUSES, ORDER_KINDS, ORDER_STAGES, ORDER_STATUSES, SPECIALITIES, STYLES } from "../../../shared/products/jewellery/entities.ts";
import type { Breakdown } from "../../../shared/products/jewellery/pricing.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { ApiError, patch, post } from "../../lib/api.ts";
import { useAction, useApi, useList, useRec, useRefresh } from "../../lib/data.ts";
import { ConfirmDialog, Dialog } from "../../components/Dialog.tsx";
import { Field, MoneyInput, Select } from "../../components/fields.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, ButtonLink, Card, CopyButton, Empty, ErrorNote, Explained, KeyValues, Loading, Note, PageHead, Segmented, Status } from "../../components/ui.tsx";
import { BreakdownView, Code, dayLabel, dueLower, ExtButton, firstWord, g3, GramsInput, isImage, labelOf, NumInput, pLabel, StageTracker, stonesShort, uploadTo, useJwSettings, type BillChecks, type Cust, type OldGold, type Order, type PlanView, type StageStep } from "./common.tsx";
import { priceBody, usePrice } from "./calc.tsx";
import { IssueJobDialog } from "./jobs.tsx";
import { useCraftsmanPicks } from "./Repairs.tsx";
import { rangeLabel } from "./Orders.tsx";
import "./jewellery.css";

interface OrderFile {
  id: string;
  name: string;
  type: string;
  size: number;
  created_at: string;
  in_design: boolean;
}

interface View {
  order: Rec<Order>;
  quote: { breakdown: Breakdown; rate: number; locked: boolean; rate_date: string; stale: boolean };
  stages: StageStep[];
  designer: string;
  craftsman: string;
  invoice: { id: string; number: string; status: string; total: number | null; paid: number } | null;
  payments: { id: string; receipt: string; date: string; amount: number; mode: string; reference: string }[];
  paid: number;
  balance: number;
  approval_link: string | null;
  files: OrderFile[];
  jobs: { id: string; number: string; craftsman_name: string; work: string; description: string; purity: string; metal_issued: number; due: string; status: string; labour?: number | null }[];
  checks: BillChecks | null;
}

const STAGES = ORDER_STAGES.map((s) => s.value);
const idx = (k: string) => STAGES.indexOf(k);
const stageWord = (k: string) => labelOf(ORDER_STAGES, k);
const MODES = [
  { value: "upi", label: "UPI" },
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "bank", label: "Bank transfer" },
  { value: "cheque", label: "Cheque" },
];
const MODE_WORD: Record<string, string> = { upi: "UPI", cash: "Cash", card: "Card", bank: "Bank transfer", cheque: "Cheque", old_gold: "Old gold", plan: "Savings plan" };

type DialogKind = "design" | "decide" | "pay" | "oldgold" | "plan" | "deliver" | "dates" | "move" | "cancel" | "job" | "edit" | null;

export function OrderPage() {
  const { id = "" } = useParams();
  const can = useCan();
  const back = { to: "/orders", label: "Custom orders" };
  const q = useApi<View>(can("orders") ? `/jewellery/orders/${id}` : null);
  if (!can("orders"))
    return (
      <>
        <PageHead title="Custom order" back={can("workshop") ? { to: "/workshop", label: "Workshop" } : undefined} />
        <Note tone="neutral">{can("workshop") ? <>Orders being made are in the <Link to="/workshop">Workshop</Link>, with the design and the stages.</> : "Custom orders aren't part of your role."}</Note>
      </>
    );
  if (q.isLoading)
    return (
      <>
        <PageHead title="Custom order" back={back} />
        <Loading />
      </>
    );
  if (q.error || !q.data)
    return (
      <>
        <PageHead title="Custom order" back={back} />
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );
  return <OrderView key={id} v={q.data} />;
}

function OrderView({ v }: { v: View }) {
  const boot = useBoot();
  const can = useCan();
  const toast = useToast();
  const o = v.order;
  const d = o.data;
  const [dialog, setDialog] = useState<DialogKind>(null);
  const tell = useAction(() => post<{ sent: number }>(`/jewellery/orders/${o.id}/ready-message`));
  const closed = ["delivered", "cancelled"].includes(d.status);
  const editOrders = can("orders", "edit");
  const canDesign = (editOrders || can("workshop", "edit")) && !closed && idx(d.stage) <= idx("approval");
  const next = STAGES[idx(d.stage) + 1] ?? null;
  const canMove = editOrders && !closed && !!next && !["approval", "delivered"].includes(next) && d.stage !== "approval" && d.stage !== "ready";
  const canPay = can("billing", "edit") && !closed;
  const canDeliver = editOrders && can("billing", "edit") && d.stage === "ready" && !closed;
  const nextStep = describeNext(v);

  // The main action follows the stage: one primary button, the others beside it.
  const primary = canDeliver ? (
    <Button variant="primary" icon="receipt" onClick={() => setDialog("deliver")}>
      Deliver and bill
    </Button>
  ) : d.approval === "waiting" && d.stage === "approval" && editOrders ? (
    <Button variant="primary" icon="check" onClick={() => setDialog("decide")}>
      Record their decision
    </Button>
  ) : canDesign && (d.stage === "cad" || d.approval === "changes") ? (
    <Button variant="primary" icon="send" onClick={() => setDialog("design")}>
      Send the design for approval
    </Button>
  ) : canMove ? (
    <Button variant="primary" icon={next === "ready" ? "check" : "arrowRight"} onClick={() => setDialog("move")}>
      {next === "ready" ? "Mark it ready" : `Move to ${stageWord(next!).toLowerCase()}`}
    </Button>
  ) : null;

  return (
    <>
      <PageHead
        back={{ to: "/orders", label: "Custom orders" }}
        title={d.title}
        sub={
          <span className="jw-headsub">
            <Status options={ORDER_STATUSES} value={d.status} />
            <Code value={d.number} what="order number" />
            <span>
              for <Link to={`/customers/${d.customer_id}`}>{d.customer_name}</Link>
              {/* A ready piece is waiting for the customer, so it isn't late. */}
              {d.due && !closed ? ` · ${dueLower(d.due, boot.today, d.stage === "ready")}` : ""}
            </span>
          </span>
        }
        actions={
          <>
            {primary}
            {canDesign && d.stage !== "cad" && d.approval !== "changes" && d.stage !== "approval" && (
              <Button icon="send" onClick={() => setDialog("design")}>
                Send the design for approval
              </Button>
            )}
            {canPay && (
              // The main action when there's nothing else to do here (accounts, or an order waiting on the workshop).
              <Button variant={primary ? "secondary" : "primary"} icon="rupee" onClick={() => setDialog("pay")}>
                Take a payment
              </Button>
            )}
            {editOrders && !closed && (
              <Button variant="quiet" icon="edit" onClick={() => setDialog("edit")}>
                Change details
              </Button>
            )}
          </>
        }
      />
      {d.status === "cancelled" && <Note tone="bad">This order is cancelled. {d.notes.split("\n").find((l) => l.startsWith("Cancelled:")) ?? ""}</Note>}
      {d.status === "delivered" && (
        <Note tone="good" icon="check">
          Delivered{d.delivered_on ? ` on ${dayLabel(d.delivered_on, boot.today)}` : ""}
          {d.final_weight ? ` at ${g3(d.final_weight)}` : ""}.{" "}
          {v.invoice && can("billing") && (
            <>
              Its bill is <Link to={`/bills/${v.invoice.id}`}>{v.invoice.number || "a draft"}</Link>.
            </>
          )}
        </Note>
      )}
      {d.stage === "ready" && !closed && (
        <section className="card jw-readybar" data-pad aria-label="Ready to collect">
          <p>
            <strong>Ready to collect.</strong> {d.customer_name.split(" ")[0]} was told on WhatsApp when it was marked ready. Weigh it as it goes, then deliver it: the bill uses the final weight at {v.quote.locked ? "the locked rate" : "today's rate"}.
          </p>
          {editOrders && (
            <Explained why="Sends the 'ready to collect' message again, with the balance due.">
              {(db) => (
                <Button size="small" icon="send" busy={tell.isPending} aria-describedby={db} onClick={() => void tell.mutateAsync(undefined).then((x) => toast(x.sent ? `Told ${d.customer_name} again on WhatsApp` : `${d.customer_name} has no mobile number on file`), (e: unknown) => toast(e instanceof Error ? e.message : "Couldn't send it.", "error"))}>
                  Tell them again
                </Button>
              )}
            </Explained>
          )}
        </section>
      )}
      {d.approval === "changes" && !closed && (
        <Note tone="bad" icon="edit">
          <strong>{firstWord(d.customer_name)} asked for changes:</strong> "{d.change_note}" Update the CAD design, add the new views below and send it again.
        </Note>
      )}
      <Card
        title="Where it's got to"
        sub={nextStep}
        actions={
          (editOrders || can("workshop", "edit")) &&
          !closed && (
            <Button size="small" icon="calendar" onClick={() => setDialog("dates")}>
              Plan the dates
            </Button>
          )
        }
      >
        <StageTracker steps={v.stages} label={`Stages of ${d.number}`} />
      </Card>
      <div className="grid-3 jw-orderpage">
        <div className="jw-stack">
          <DesignCard v={v} canDesign={canDesign} onSend={() => setDialog("design")} onDecide={editOrders && d.approval === "waiting" ? () => setDialog("decide") : undefined} />
          <BriefCard v={v} editable={editOrders && !closed} />
          <JobsCard v={v} onIssue={(can("craftsmen", "edit") || can("workshop", "edit")) && !closed ? () => setDialog("job") : undefined} />
        </div>
        <aside className="jw-stack" aria-label="Money">
          <QuoteCard v={v} />
          {can("billing") && <PaymentsCard v={v} onPay={canPay ? () => setDialog("pay") : undefined} onOldGold={can("oldgold", "edit") && !closed ? () => setDialog("oldgold") : undefined} onPlan={can("plans", "edit") && !closed ? () => setDialog("plan") : undefined} />}
        </aside>
      </div>
      {editOrders && !closed && (
        <section className="card jw-explain" data-pad aria-label="Cancel this order">
          <Explained why="Only if the customer has called it off. An order with payments can't be cancelled until they're settled with the customer and removed in Billing.">
            {(db) => (
              <Button variant="quiet" icon="close" aria-describedby={db} onClick={() => setDialog("cancel")}>
                Cancel this order
              </Button>
            )}
          </Explained>
        </section>
      )}
      <SendDesignDialog open={dialog === "design"} onClose={() => setDialog(null)} v={v} />
      <DecisionDialog open={dialog === "decide"} onClose={() => setDialog(null)} v={v} />
      <PaymentDialog open={dialog === "pay"} onClose={() => setDialog(null)} v={v} />
      <OldGoldDialog open={dialog === "oldgold"} onClose={() => setDialog(null)} v={v} />
      <PlanDialog open={dialog === "plan"} onClose={() => setDialog(null)} v={v} />
      <DeliverDialog open={dialog === "deliver"} onClose={() => setDialog(null)} v={v} />
      <DatesDialog open={dialog === "dates"} onClose={() => setDialog(null)} v={v} />
      <MoveDialog open={dialog === "move"} onClose={() => setDialog(null)} v={v} next={next} />
      <CancelDialog open={dialog === "cancel"} onClose={() => setDialog(null)} v={v} />
      <IssueForOrder open={dialog === "job"} onClose={() => setDialog(null)} v={v} />
      <RecordDialog entity="order" id={o.id} open={dialog === "edit"} onClose={() => setDialog(null)} exclude={["stage", "status"]} title={`Change ${d.number}`} />
    </>
  );
}

/** What happens next, in a sentence, for the stage tracker's card. */
function describeNext(v: View): string {
  const d = v.order.data;
  if (d.status === "cancelled") return "Cancelled.";
  if (d.status === "delivered") return "Delivered and billed.";
  if (d.status === "on_hold") return "On hold. Move it on when the customer's ready.";
  if (d.stage === "approval" && d.approval === "waiting") return `Waiting for ${firstWord(d.customer_name)} to approve the design on their link. Once they do, it moves to casting on its own.`;
  if (d.approval === "changes") return `${v.designer || "The designer"} is changing the design with ${firstWord(d.customer_name)}'s note.`;
  if (d.stage === "ready") return "Finished. Waiting for the customer to collect it.";
  const next = STAGES[idx(d.stage) + 1];
  if (d.stage === "cad") return "The CAD design is being made. Send it for approval when it's ready.";
  return next ? `Next: ${stageWord(next).toLowerCase()}.` : "";
}

function DesignCard({ v, canDesign, onSend, onDecide }: { v: View; canDesign: boolean; onSend: () => void; onDecide?: () => void }) {
  const boot = useBoot();
  const d = v.order.data;
  const des = d.design;
  const files = v.files.filter((f) => des?.files.includes(f.id));
  const [viewing, setViewing] = useState<OrderFile | null>(null);
  if (!des)
    return (
      <Card title="Design and approval">
        <Empty icon="eye" title="No design sent yet">
          <p>Add the CAD views or a sketch to the order's photos below, then send them. {firstWord(d.customer_name)} approves it, or asks for changes, on a link sent on WhatsApp.</p>
          {canDesign && (
            <div className="empty__action">
              <Button icon="send" onClick={onSend}>
                Send the design for approval
              </Button>
            </div>
          )}
        </Empty>
      </Card>
    );
  return (
    <Card
      title={`Design, version ${des.version}`}
      sub={[des.by ? `By ${des.by}` : "", des.date ? `sent ${dayLabel(des.date, boot.today)}` : ""].filter(Boolean).join(", ")}
      actions={
        <span className="jw-row">
          <Badge tone={d.approval === "approved" ? "good" : d.approval === "changes" ? "bad" : d.approval === "waiting" ? "warn" : "neutral"} dot>
            {d.approval === "approved" ? "Approved" : d.approval === "changes" ? "Changes asked for" : d.approval === "waiting" ? "Waiting for the customer" : "Not sent"}
          </Badge>
        </span>
      }
    >
      {des.note && <p className="jw-design__note">{des.note}</p>}
      {des.parts.length > 0 && (
        <ul className="jw-parts" aria-label="Parts and weights">
          {des.parts.map((p, i) => (
            <li key={i}>
              <span>{p.label}</span>
              <span className="num">{p.weight ? `about ${g3(p.weight)}` : ""}</span>
            </li>
          ))}
        </ul>
      )}
      {files.length > 0 ? (
        <div className="jw-thumbs jw-thumbs--big" role="list" aria-label="Design views">
          {files.map((f) => (
            <button key={f.id} type="button" role="listitem" className="jw-thumb" onClick={() => setViewing(f)} aria-label={`Open ${f.name}`}>
              {isImage(f.type) ? <img src={`/api/files/${f.id}`} alt="" loading="lazy" /> : <span className="jw-thumb__file">PDF</span>}
            </button>
          ))}
        </div>
      ) : (
        <p className="muted small">This version was recorded without files.</p>
      )}
      {d.approval === "waiting" && (
        <div className="jw-subsection">
          {v.approval_link ? (
            <Explained why={`${firstWord(d.customer_name)} opens this link to see the design and approve it with their name, or ask for changes with a note. It went to them on WhatsApp; share it another way if they ask.`}>
              {(db) => (
                <div className="jw-linkbar" aria-describedby={db}>
                  <span className="jw-linkbar__label">Approval link</span>
                  <span className="jw-linkbar__url">{v.approval_link!.replace(/^https?:\/\//, "")}</span>
                  <CopyButton value={v.approval_link!} label="Copy the approval link" />
                  <ExtButton href={v.approval_link!} size="small" icon="eye">
                    Open their view
                  </ExtButton>
                </div>
              )}
            </Explained>
          ) : (
            <Note tone="warn">Public links are switched off on this install, so there's no approval link to share. Record their decision when they give it.</Note>
          )}
          {onDecide && (
            <p className="muted small jw-gap-top">
              Approved in the studio or on a call?{" "}
              <button type="button" className="jw-linklike" onClick={onDecide}>
                Record their decision
              </button>
              .
            </p>
          )}
        </div>
      )}
      {d.approval === "approved" && (
        <Note tone="good" icon="check">
          Approved by {d.approved_name || d.customer_name}
          {d.approved_at ? ` on ${dayLabel(d.approved_at.slice(0, 10), boot.today)}` : ""}.
        </Note>
      )}
      {canDesign && d.approval !== "waiting" && (
        <div className="jw-subsection">
          <Button size="small" icon="send" onClick={onSend}>
            {d.approval === "changes" ? "Send the new version" : "Send a new version"}
          </Button>
        </div>
      )}
      <Dialog open={!!viewing} onClose={() => setViewing(null)} title={viewing?.name ?? "Design"} size="large">
        {viewing && (
          <div className="dialog__body jw-viewer">
            {isImage(viewing.type) ? <img src={`/api/files/${viewing.id}`} alt={`Design view: ${viewing.name}`} /> : <ExtButton href={`/api/files/${viewing.id}`} icon="file">Open the file</ExtButton>}
          </div>
        )}
      </Dialog>
    </Card>
  );
}

function BriefCard({ v, editable }: { v: View; editable: boolean }) {
  const boot = useBoot();
  const toast = useToast();
  const refresh = useRefresh();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [viewing, setViewing] = useState<OrderFile | null>(null);
  const d = v.order.data;
  const add = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true);
    try {
      for (const f of [...list].slice(0, 8)) await uploadTo("order", v.order.id, f);
      await refresh();
      toast(list.length === 1 ? "File added to the order" : `${list.length} files added to the order`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't add it.", "error");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  return (
    <Card
      title="The brief"
      actions={
        editable && (
          <>
            <input ref={input} type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => void add(e.target.files)} aria-label="Choose photos or CAD views to add" />
            <Button size="small" icon="camera" busy={busy} onClick={() => input.current?.click()}>
              Add photos or CAD views
            </Button>
          </>
        )
      }
    >
      {d.brief ? <p className="jw-brief">{d.brief}</p> : <p className="muted">No brief written yet. Add what the customer wants under Change details.</p>}
      <KeyValues
        items={[
          ["Kind", labelOf(ORDER_KINDS, d.kind)],
          ["Piece", [labelOf(CATEGORIES, d.category), labelOf(STYLES, d.style)].filter(Boolean).join(", ")],
          ["Metal", d.own_metal ? `${pLabel(d.purity)}, from the customer's own metal${d.own_metal_weight ? ` (${g3(d.own_metal_weight)})` : ""}` : pLabel(d.purity)],
          ["Weight", rangeLabel(d) || "Not set yet"],
          ["Stones", stonesShort(d.stones)],
          ["Occasion", d.occasion],
          ["Needed by", d.needed_by ? dayLabel(d.needed_by, boot.today) : ""],
          ["Budget", d.budget ? money(d.budget) : ""],
          ["Designer", v.designer],
          ["Craftsman", v.craftsman],
        ]}
      />
      <div className="jw-subsection">
        <h3 className="jw-label">Photos and files</h3>
        {v.files.length ? (
          <div className="jw-thumbs" role="list" aria-label="Photos and files on the order">
            {v.files.map((f) => (
              <button key={f.id} type="button" role="listitem" className="jw-thumb" data-design={f.in_design || undefined} onClick={() => setViewing(f)} aria-label={`Open ${f.name}${f.in_design ? ", in the design sent" : ""}`}>
                {isImage(f.type) ? <img src={`/api/files/${f.id}`} alt="" loading="lazy" /> : <span className="jw-thumb__file">PDF</span>}
                {f.in_design && <span className="jw-thumb__tag">In the design</span>}
              </button>
            ))}
          </div>
        ) : (
          <p className="muted small">The customer's inspiration photos, sketches and CAD views go here. {editable ? "Add them with the button above." : ""}</p>
        )}
      </div>
      <Dialog open={!!viewing} onClose={() => setViewing(null)} title={viewing?.name ?? "File"} size="large">
        {viewing && <div className="dialog__body jw-viewer">{isImage(viewing.type) ? <img src={`/api/files/${viewing.id}`} alt={viewing.name} /> : <ExtButton href={`/api/files/${viewing.id}`} icon="file">Open the file</ExtButton>}</div>}
      </Dialog>
    </Card>
  );
}

function QuoteCard({ v }: { v: View }) {
  const boot = useBoot();
  const s = useJwSettings().data?.settings;
  const d = v.order.data;
  const q = v.quote;
  const delivered = d.status === "delivered";
  const weight = d.final_weight ? `the final weight, ${g3(d.final_weight)}` : d.weight_min && d.weight_max && d.weight_min !== d.weight_max ? `${g3(q.breakdown.net)}, the middle of ${rangeLabel(d)}` : q.breakdown.net ? g3(q.breakdown.net) : "";
  return (
    <Card title={delivered ? "The final bill" : "The quote"} sub={delivered ? "At the final weight and the locked rate." : `At ${weight || "the weight in the brief"}. The bill uses the final weight.`}>
      {!q.breakdown.net ? (
        <Empty icon="scale" title="No weight yet">
          <p>Add the expected weight range under Change details, and the quote is worked out at {q.locked ? "the locked rate" : "today's rate"}.</p>
        </Empty>
      ) : (
        <>
          {q.stale && !q.locked && <Note tone="warn">Today's rates aren't set, so this uses the rates of {dayLabel(q.rate_date, boot.today)}.</Note>}
          <BreakdownView
            b={q.breakdown}
            caption="The order's quote"
            rateLine={
              q.locked ? (
                <>
                  <span className="jw-lock" aria-hidden="true">
                    ●
                  </span>{" "}
                  {pLabel(d.purity)} locked at <strong>{money(q.rate)} a gram</strong> on {dayLabel(q.rate_date, boot.today)}, with the first payment.
                </>
              ) : (
                <>
                  {pLabel(d.purity)} at <strong>{money(q.rate)} a gram</strong>, {q.rate_date === boot.today ? "today's rate" : `the rate of ${dayLabel(q.rate_date, boot.today)}`}. The first payment locks it.
                </>
              )
            }
            panNote={q.breakdown.total > (s?.pan_limit ?? 20_000_000) && !v.checks?.pan.ok ? <Note tone="warn" icon="shield">Above {moneyShort(s?.pan_limit ?? 20_000_000)}, the bill needs the customer's PAN or Form 60, and cash of {moneyShort(s?.cash_limit ?? 20_000_000)} or more can't be taken on it.</Note> : null}
          />
          {!delivered && d.advance ? (
            <p className="muted small jw-gap-top">
              Advance asked: <strong className="num">{money(d.advance)}</strong>
              {d.advance_pct ? ` (${d.advance_pct}% of the estimate, to the nearest ₹1,000)` : ""}.
            </p>
          ) : null}
        </>
      )}
    </Card>
  );
}

function PaymentsCard({ v, onPay, onOldGold, onPlan }: { v: View; onPay?: () => void; onOldGold?: () => void; onPlan?: () => void }) {
  const boot = useBoot();
  const d = v.order.data;
  return (
    <Card title="Payments" sub={v.invoice?.status === "draft" || !v.invoice ? "Advances sit on the order's draft bill until it's delivered, then show as paid on the final bill." : undefined}>
      {v.payments.length ? (
        <ul className="list jw-list">
          {v.payments.map((p) => (
            <li key={p.id}>
              <div className="list__main">
                <span className="list__title">{MODE_WORD[p.mode] ?? p.mode}</span>
                <span className="list__sub">{[dayLabel(p.date, boot.today), p.receipt, p.reference].filter(Boolean).join(" · ")}</span>
              </div>
              <span className="num jw-amt">{money(p.amount)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Nothing paid yet. {d.advance ? `The advance asked is ${money(d.advance)}.` : ""}</p>
      )}
      <dl className="jw-sums jw-gap-top">
        <div>
          <dt>Paid</dt>
          <dd className="num">{money(v.paid)}</dd>
        </div>
        <div className="jw-sums__total">
          <dt>{d.status === "delivered" ? "Left to pay on the bill" : "Left to pay, on the quote"}</dt>
          <dd className="num">{money(v.balance)}</dd>
        </div>
      </dl>
      {(onPay || onOldGold || onPlan) && (
        <div className="jw-actions jw-gap-top">
          {onPay && (
            <Button size="small" variant="primary" icon="rupee" onClick={onPay}>
              Take a payment
            </Button>
          )}
          {onOldGold && (
            <Button size="small" icon="scale" onClick={onOldGold}>
              Use old gold
            </Button>
          )}
          {onPlan && (
            <Button size="small" icon="bank" onClick={onPlan}>
              Redeem a savings plan
            </Button>
          )}
        </div>
      )}
      {v.invoice && v.invoice.status !== "draft" && (
        <p className="small jw-gap-top">
          <Link to={`/bills/${v.invoice.id}`}>Open bill {v.invoice.number}</Link>
        </p>
      )}
      {v.checks?.pan.needed && (
        <div className="jw-gap-top">
          <Note tone={v.checks.pan.ok ? "good" : "warn"} icon="shield">
            {v.checks.pan.text}
          </Note>
        </div>
      )}
    </Card>
  );
}

function JobsCard({ v, onIssue }: { v: View; onIssue?: () => void }) {
  const boot = useBoot();
  return (
    <Card
      title="Job work"
      sub="Metal and stones issued to craftsmen for this order."
      actions={
        onIssue && (
          <Button size="small" icon="plus" onClick={onIssue}>
            Issue metal for it
          </Button>
        )
      }
    >
      {v.jobs.length ? (
        <ul className="list jw-list">
          {v.jobs.map((j) => (
            <li key={j.id}>
              <div className="list__main">
                <span className="list__title">{j.description}</span>
                <span className="list__sub">
                  {j.number} · {j.craftsman_name} · {labelOf(SPECIALITIES, j.work)} · {g3(j.metal_issued)} of {pLabel(j.purity)}
                  {j.status === "issued" && j.due ? ` · ${dueLower(j.due, boot.today)}` : ""}
                </span>
              </div>
              <span className="list__end">
                {j.labour !== undefined && j.labour !== null && <span className="num muted small">{money(j.labour)} labour</span>}
                <Status options={JOB_STATUSES} value={j.status} />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">No job work yet. When metal goes to a craftsman for this order, it shows here with its weight and due date.</p>
      )}
    </Card>
  );
}

// ---------- Dialogs ----------

function SendDesignDialog({ open, onClose, v }: { open: boolean; onClose: () => void; v: View }) {
  const toast = useToast();
  const refresh = useRefresh();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const d = v.order.data;
  const images = v.files;
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [parts, setParts] = useState<{ label: string; weight: number | null }[]>([]);
  const [send, setSend] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const version = (d.design?.version ?? 0) + 1;
  useEffect(() => {
    if (!open) return;
    const fresh = images.filter((f) => !f.in_design && isImage(f.type)).map((f) => f.id);
    setPicked(fresh.length ? fresh : images.filter((f) => isImage(f.type)).map((f) => f.id));
    setNote(`Version ${version}: `);
    setParts(d.design?.parts.map((p) => ({ label: p.label, weight: p.weight || null })) ?? []);
    setSend(true);
    setError(null);
    setLink(null);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (fid: string) => setPicked((p) => (p.includes(fid) ? p.filter((x) => x !== fid) : [...p, fid]));
  const upload = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true);
    try {
      const ids: string[] = [];
      for (const f of [...list].slice(0, 8)) ids.push((await uploadTo("order", v.order.id, f)).id);
      setPicked((p) => [...p, ...ids]);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't add it.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  const submit = useAction(() => post<{ link: string | null; sent: number }>(`/jewellery/orders/${v.order.id}/design`, { file_ids: picked, note: note.trim(), parts: parts.filter((p) => p.label.trim()).map((p) => ({ label: p.label.trim(), weight: p.weight ?? 0 })), send }));
  return (
    <Dialog open={open} onClose={onClose} title={link ? `Version ${version} is with ${firstWord(d.customer_name)}` : `Send version ${version} for approval`} description={link ? undefined : `${firstWord(d.customer_name)} sees these views and your note on their link, and approves with their name or asks for changes. Nothing is cast until they approve.`} size="large">
      {link ? (
        <div className="dialog__body">
          <p>{send ? `It went to ${d.customer_name} on WhatsApp with the link below.` : "It's saved but wasn't sent. Share the link below when you're ready."}</p>
          <div className="jw-linkbar jw-linkbar--boxed">
            <span className="jw-linkbar__url">{link.replace(/^https?:\/\//, "")}</span>
            <CopyButton value={link} label="Copy the approval link" />
          </div>
          <div className="dialog__actions">
            <ExtButton href={link} icon="eye">
              Open their view
            </ExtButton>
            <Button variant="primary" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      ) : (
        <form
          className="dialog__body"
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            if (!picked.length) return setError("Choose at least one view of the design, or add one.");
            try {
              const r = await submit.mutateAsync(undefined);
              if (r.link) setLink(r.link);
              else {
                toast(`Version ${version} recorded. Public links are off, so share the design another way.`);
                onClose();
              }
            } catch (err) {
              setError(err instanceof Error ? err.message : "Couldn't send it.");
            }
          }}
        >
          <fieldset className="jw-fieldset">
            <legend className="field__label">The views to send</legend>
            {images.length ? (
              <div className="jw-pick" role="group">
                {images.map((f) => (
                  <label key={f.id} className="jw-pick__item" data-on={picked.includes(f.id) || undefined}>
                    <input type="checkbox" checked={picked.includes(f.id)} onChange={() => toggle(f.id)} />
                    {isImage(f.type) ? <img src={`/api/files/${f.id}`} alt="" /> : <span className="jw-thumb__file">PDF</span>}
                    <span className="jw-pick__name">{f.name}</span>
                  </label>
                ))}
              </div>
            ) : (
              <p className="muted small">No files on the order yet. Add the CAD views or a sketch.</p>
            )}
            <input ref={input} type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => void upload(e.target.files)} aria-label="Choose CAD views to add" />
            <Button size="small" icon="upload" busy={busy} onClick={() => input.current?.click()}>
              Add CAD views
            </Button>
          </fieldset>
          <Field label="Your note to the customer" id={`${id}-n`} hint="What's in this version and what changed. They read it beside the views." wide>
            <textarea id={`${id}-n`} rows={3} value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} aria-describedby={`${id}-n-hint`} />
          </Field>
          <fieldset className="jw-fieldset">
            <legend className="field__label">Parts and their weights (optional)</legend>
            {parts.map((p, i) => (
              <div key={i} className="jw-partrow">
                <label className="sr-only" htmlFor={`${id}-pl${i}`}>
                  Part {i + 1}
                </label>
                <input id={`${id}-pl${i}`} value={p.label} placeholder="Necklace" maxLength={60} onChange={(e) => setParts(parts.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
                <GramsInput id={`${id}-pw${i}`} value={p.weight} onChange={(w) => setParts(parts.map((x, j) => (j === i ? { ...x, weight: w } : x)))} label={`Weight of part ${i + 1}`} />
                <button type="button" className="items__remove" aria-label={`Remove part ${i + 1}`} onClick={() => setParts(parts.filter((_, j) => j !== i))}>
                  ×
                </button>
              </div>
            ))}
            <Button size="small" variant="quiet" icon="plus" onClick={() => setParts([...parts, { label: "", weight: null }])}>
              {parts.length ? "Add another part" : "Add a part"}
            </Button>
          </fieldset>
          <label className="check">
            <input type="checkbox" checked={send} onChange={(e) => setSend(e.target.checked)} />
            <span>Send it to {firstWord(d.customer_name)} on WhatsApp now</span>
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog__actions">
            <Button onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary" icon="send" busy={submit.isPending}>
              {send ? "Send for approval" : "Save without sending"}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

function DecisionDialog({ open, onClose, v }: { open: boolean; onClose: () => void; v: View }) {
  const toast = useToast();
  const id = useId();
  const d = v.order.data;
  const [decision, setDecision] = useState<"approve" | "changes">("approve");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setDecision("approve");
      setNote("");
      setError(null);
    }
  }, [open]);
  const decide = useAction(() => post(`/jewellery/orders/${v.order.id}/approval`, { decision, note }));
  return (
    <Dialog open={open} onClose={onClose} title="Record the customer's decision" description={`For when ${firstWord(d.customer_name)} decides in the studio or on a call. They can also decide on their link themselves.`} size="small">
      <form
        className="dialog__body"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          if (decision === "changes" && note.trim().length < 3) return setError("Write what they'd like changed.");
          try {
            await decide.mutateAsync(undefined);
            toast(decision === "approve" ? "Approved. The order has moved to casting." : "Changes noted. The order is back with the designer.");
            onClose();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't record it.");
          }
        }}
      >
        <Segmented
          label="Their decision"
          value={decision}
          onChange={setDecision}
          options={[
            { value: "approve", label: "They approved it" },
            { value: "changes", label: "They want changes" },
          ]}
        />
        {decision === "approve" ? (
          <p className="muted">Version {d.design?.version} is marked approved, recorded by you, and the order moves to casting.</p>
        ) : (
          <Field label="What they'd like changed" id={`${id}-n`} required>
            <textarea id={`${id}-n`} rows={3} value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
          </Field>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={decide.isPending}>
            {decision === "approve" ? "Record the approval" : "Send it back to the designer"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function PaymentDialog({ open, onClose, v }: { open: boolean; onClose: () => void; v: View }) {
  const boot = useBoot();
  const toast = useToast();
  const id = useId();
  const s = useJwSettings().data?.settings;
  const d = v.order.data;
  const first = v.paid === 0;
  const suggest = first && d.advance ? Math.min(d.advance, v.balance) : v.balance;
  const [amount, setAmount] = useState<number | null>(suggest || null);
  const [mode, setMode] = useState("upi");
  const [reference, setReference] = useState("");
  const [date, setDate] = useState(boot.today);
  const [notify, setNotify] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setAmount(suggest || null);
      setMode("upi");
      setReference("");
      setDate(boot.today);
      setError(null);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const pay = useAction(() => post<{ locked: boolean }>(`/jewellery/orders/${v.order.id}/payments`, { amount, mode, reference, date, notify }));
  const cashSoFar = v.payments.filter((p) => p.mode === "cash").reduce((sum, p) => sum + p.amount, 0);
  const cashLimit = s?.cash_limit ?? 20_000_000;
  return (
    <Dialog open={open} onClose={onClose} title={first ? "Take the advance" : "Take a payment"} description={`${money(v.balance)} is left on the quote for ${d.number}.`} size="small">
      <form
        className="dialog__body"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          if (!amount) return setError("Enter the amount received.");
          try {
            const r = await pay.mutateAsync(undefined);
            toast(r.locked ? `Payment recorded, and the ${pLabel(d.purity)} rate is locked on the order` : "Payment recorded, with a receipt number");
            onClose();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't record it.");
          }
        }}
      >
        {!v.quote.locked && (
          <Note tone="info" icon="shield">
            This payment locks today's {pLabel(d.purity)} rate, {money(v.quote.rate)} a gram, on the order. The final bill uses it whatever the rate does.
          </Note>
        )}
        <div className="form-grid">
          <Field label="Amount received" id={`${id}-a`} required hint={first && d.advance ? `The advance asked is ${money(d.advance)}.` : undefined}>
            <MoneyInput id={`${id}-a`} value={amount} onChange={setAmount} describedBy={`${id}-a-hint`} />
          </Field>
          <Field label="Paid by" id={`${id}-m`} required hint={mode === "cash" ? `Cash of ${moneyShort(cashLimit)} or more can't be taken on one bill${cashSoFar ? `; ${money(cashSoFar)} has been paid in cash` : ""}.` : undefined}>
            <Select id={`${id}-m`} value={mode} options={MODES} onChange={setMode} required describedBy={`${id}-m-hint`} />
          </Field>
          <Field label="Reference (optional)" id={`${id}-r`}>
            <input id={`${id}-r`} value={reference} maxLength={60} onChange={(e) => setReference(e.target.value)} placeholder="UPI or cheque number" />
          </Field>
          <Field label="Date" id={`${id}-d`}>
            <input id={`${id}-d`} type="date" max={boot.today} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <label className="check">
          <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
          <span>Send {firstWord(d.customer_name)} a receipt on WhatsApp</span>
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={pay.isPending}>
            Record the payment
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function OldGoldDialog({ open, onClose, v }: { open: boolean; onClose: () => void; v: View }) {
  const toast = useToast();
  const d = v.order.data;
  const list = useList<OldGold>("oldgold", { parent: d.customer_id, status: "valued,part_used", limit: 20 }, open);
  const [pick, setPick] = useState("");
  const [error, setError] = useState<string | null>(null);
  const use = useAction(() => post(`/jewellery/orders/${v.order.id}/oldgold`, { oldgold_id: pick }));
  const items = list.data?.items ?? [];
  useEffect(() => {
    if (open) {
      setPick("");
      setError(null);
    }
  }, [open]);
  return (
    <Dialog open={open} onClose={onClose} title="Use old gold towards this order" description={`An exchange of ${firstWord(d.customer_name)}'s, already tested and valued, goes towards what's left (${money(v.balance)}).`} size="small">
      <div className="dialog__body">
        {list.isLoading ? (
          <Loading />
        ) : items.length ? (
          <div className="jw-choices" role="radiogroup" aria-label="Old gold exchanges">
            {items.map((x) => {
              const left = Math.max(0, (x.data.value ?? 0) - (x.data.used ?? 0));
              return (
                <button key={x.id} type="button" role="radio" aria-checked={pick === x.id} className="choice" aria-pressed={pick === x.id} onClick={() => setPick(x.id)}>
                  <strong>
                    {x.data.number}: {money(left)} to use
                  </strong>
                  <span className="muted small">
                    {g3(x.data.net)} net, {g3(x.data.fine)} fine, valued {x.data.date}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <Empty icon="scale" title="No old gold valued for them">
            <p>Test and value their old gold on the Old gold page first, then use it here.</p>
            <div className="empty__action">
              <ButtonLink to={`/old-gold?customer=${d.customer_id}`} icon="scale">
                Value their old gold
              </ButtonLink>
            </div>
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
            busy={use.isPending}
            onClick={async () => {
              try {
                await use.mutateAsync(undefined);
                toast("Old gold used towards the order");
                onClose();
              } catch (err) {
                setError(err instanceof Error ? err.message : "Couldn't use it.");
              }
            }}
          >
            Use it towards the order
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

function PlanDialog({ open, onClose, v }: { open: boolean; onClose: () => void; v: View }) {
  const toast = useToast();
  const d = v.order.data;
  const plans = useApi<{ items: (Rec<{ customer_id: string; status: string }> & { view: PlanView; worth: number })[] }>(open ? "/jewellery/plans" : null);
  const mine = (plans.data?.items ?? []).filter((p) => p.data.customer_id === d.customer_id && ["active", "matured"].includes(p.data.status));
  const [pick, setPick] = useState("");
  const [error, setError] = useState<string | null>(null);
  const redeem = useAction(() => post(`/jewellery/orders/${v.order.id}/plan-redeem`, { plan_id: pick }));
  useEffect(() => {
    if (open) {
      setPick("");
      setError(null);
    }
  }, [open]);
  const chosen = mine.find((p) => p.id === pick);
  return (
    <Dialog open={open} onClose={onClose} title="Redeem a savings plan" description={`What ${firstWord(d.customer_name)} has paid into a plan goes towards the order, with the studio's bonus once every instalment is in.`} size="small">
      <div className="dialog__body">
        {plans.isLoading ? (
          <Loading />
        ) : mine.length ? (
          <div className="jw-choices" role="radiogroup" aria-label="Savings plans">
            {mine.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={pick === p.id} className="choice" aria-pressed={pick === p.id} onClick={() => setPick(p.id)}>
                <strong>
                  {p.view.number}: {money(p.worth)}
                </strong>
                <span className="muted small">
                  {p.view.scheme}, {p.view.paid_count} of {p.view.months} paid{p.data.status === "matured" ? ", matured" : ""}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <Empty icon="bank" title="No plan to redeem">
            <p>{d.customer_name} has no savings plan that's paying or matured.</p>
          </Empty>
        )}
        {chosen && chosen.data.status === "active" && <Note tone="warn">This plan hasn't matured. Redeeming it now closes it early, without the studio's bonus.</Note>}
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
                toast("Savings plan redeemed towards the order");
                onClose();
              } catch (err) {
                setError(err instanceof Error ? err.message : "Couldn't redeem it.");
              }
            }}
          >
            Redeem it towards the order
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

function DeliverDialog({ open, onClose, v }: { open: boolean; onClose: () => void; v: View }) {
  const boot = useBoot();
  const nav = useNavigate();
  const toast = useToast();
  const id = useId();
  const s = useJwSettings().data?.settings;
  const d = v.order.data;
  const customer = useRec<Cust>("customer", open ? d.customer_id : null);
  const [weight, setWeight] = useState<number | null>(null);
  const [hallmark, setHallmark] = useState<number | null>(d.hallmark_pieces ?? 1);
  const [pan, setPan] = useState("");
  const [form60, setForm60] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setWeight(null);
      setHallmark(d.hallmark_pieces ?? 1);
      setPan("");
      setForm60(false);
      setError(null);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const body = useMemo(
    () =>
      weight
        ? priceBody(
            { purity: d.purity, net: weight, category: d.category || "other", style: d.style || "studio", making_kind: (["percent", "per_gram", "flat"].includes(d.making_kind) ? d.making_kind : "default") as "default", making_pct: d.making_pct, making_amount: d.making_amount, wastage: d.wastage, stones: d.stones ?? [], hallmark_pieces: hallmark ?? 0, own_metal: d.own_metal },
            v.quote.locked ? v.quote.rate : null,
          )
        : null,
    [weight, hallmark, v.quote.locked, v.quote.rate], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const price = usePrice(open ? body : null);
  const total = price.data?.breakdown.total ?? null;
  const c = customer.data?.data;
  const needsPan = total !== null && total > (s?.pan_limit ?? 20_000_000) && !!c && !c.pan && !c.form60;
  const deliver = useAction(async () => {
    if (needsPan) {
      if (form60) await patch(`/r/customer/${d.customer_id}`, { form60: true });
      else await patch(`/r/customer/${d.customer_id}`, { pan: pan.trim().toUpperCase() });
    }
    return post<{ invoice: Rec<{ number: string }> }>(`/jewellery/orders/${v.order.id}/deliver`, { final_weight: weight, hallmark_pieces: hallmark ?? 0 });
  });
  return (
    <Dialog open={open} onClose={onClose} title={`Deliver ${d.number} and bill it`} description={`Weigh the finished piece. Its bill is made at ${v.quote.locked ? `the locked rate, ${money(v.quote.rate)} a gram` : "today's rate"}, issued, and what's been paid shows against it.`} size="medium">
      <form
        className="dialog__body"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          if (!weight) return setError("Enter the final net weight.");
          if (needsPan && !form60 && !/^[A-Z]{5}\d{4}[A-Z]$/.test(pan.trim().toUpperCase())) return setError("Enter their PAN (five letters, four numbers and a letter), or tick Form 60.");
          try {
            const r = await deliver.mutateAsync(undefined);
            toast(`Delivered. Bill ${r.invoice.data.number} is issued.`, "info", { label: "Open the bill", run: () => nav(`/bills/${r.invoice.id}`) });
            onClose();
          } catch (err) {
            setError(err instanceof ApiError && err.field === "pan" ? `${err.message}` : err instanceof Error ? err.message : "Couldn't deliver it.");
          }
        }}
      >
        <div className="form-grid">
          <Field label="Final net weight" id={`${id}-w`} required hint={`The metal only. Quoted at ${rangeLabel(d) || "no weight"}.`}>
            <GramsInput id={`${id}-w`} value={weight} onChange={setWeight} describedBy={`${id}-w-hint`} />
          </Field>
          <Field label="Pieces to hallmark" id={`${id}-h`}>
            <NumInput id={`${id}-h`} value={hallmark} onChange={setHallmark} placeholder="1" />
          </Field>
        </div>
        {weight && price.data ? (
          <div className="jw-deliver">
            <BreakdownView b={price.data.breakdown} caption="The final bill" compact />
            <dl className="jw-sums">
              <div>
                <dt>Already paid</dt>
                <dd className="num">{money(v.paid)}</dd>
              </div>
              <div className="jw-sums__total">
                <dt>To pay on collection</dt>
                <dd className="num">{money(Math.max(0, price.data.breakdown.total - v.paid))}</dd>
              </div>
            </dl>
          </div>
        ) : weight && price.error ? (
          <Note tone="warn">{price.error.message}</Note>
        ) : (
          <p className="muted">The final bill shows here once the weight is in.</p>
        )}
        {needsPan && (
          <fieldset className="jw-fieldset jw-pan">
            <legend className="field__label">The bill is above {moneyShort(s?.pan_limit ?? 20_000_000)}: it needs their PAN</legend>
            <p className="muted small">There's no PAN or Form 60 on {d.customer_name}'s record. Add it here and it's saved to their record.</p>
            <div className="form-grid">
              <Field label="PAN" id={`${id}-pan`}>
                <input id={`${id}-pan`} value={pan} maxLength={10} disabled={form60} onChange={(e) => setPan(e.target.value.toUpperCase())} placeholder="ABCPK1234Q" autoCapitalize="characters" />
              </Field>
              <div className="field">
                <label className="check">
                  <input type="checkbox" checked={form60} onChange={(e) => setForm60(e.target.checked)} />
                  <span>They have no PAN and gave Form 60</span>
                </label>
              </div>
            </div>
          </fieldset>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" icon="receipt" busy={deliver.isPending}>
            Deliver and issue the bill
          </Button>
        </div>
        <p className="muted small">The bill's date is today, {dayLabel(boot.today, boot.today)}.</p>
      </form>
    </Dialog>
  );
}

function DatesDialog({ open, onClose, v }: { open: boolean; onClose: () => void; v: View }) {
  const toast = useToast();
  const id = useId();
  const d = v.order.data;
  const ahead = v.stages.filter((s) => s.state !== "done" && s.key !== "delivered");
  const [dates, setDates] = useState<Record<string, string>>({});
  useEffect(() => {
    if (open) setDates(Object.fromEntries(ahead.map((s) => [s.key, d.stage_dates?.[s.key]?.planned ?? (s.key === "ready" ? d.due : "")])));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = useAction(() => post(`/jewellery/orders/${v.order.id}/plan`, { planned: dates }));
  return (
    <Dialog open={open} onClose={onClose} title="Plan the dates" description="When each stage should happen. The customer sees them on their tracker, so keep them realistic." size="small">
      <form
        className="dialog__body"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await save.mutateAsync(undefined);
            toast("Dates planned");
            onClose();
          } catch (err) {
            toast(err instanceof Error ? err.message : "Couldn't save the dates.", "error");
          }
        }}
      >
        <div className="jw-dates">
          {ahead.map((s) => (
            <div key={s.key} className="field jw-dates__row">
              <label htmlFor={`${id}-${s.key}`} className="field__label">
                {s.label}
                {s.state === "now" ? <span className="muted small"> (now)</span> : null}
              </label>
              <input id={`${id}-${s.key}`} type="date" value={dates[s.key] ?? ""} onChange={(e) => setDates({ ...dates, [s.key]: e.target.value })} />
            </div>
          ))}
        </div>
        <p className="muted small">The ready date is the order's due date unless you plan another.</p>
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={save.isPending}>
            Save the dates
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function MoveDialog({ open, onClose, v, next }: { open: boolean; onClose: () => void; v: View; next: string | null }) {
  const toast = useToast();
  const id = useId();
  const d = v.order.data;
  const [note, setNote] = useState("");
  const [force, setForce] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setNote("");
      setForce(false);
      setError(null);
    }
  }, [open]);
  const needsApproval = !!next && idx(next) > idx("approval") && d.approval !== "approved";
  const move = useAction(() => post(`/jewellery/orders/${v.order.id}/stage`, { stage: next, note, force }));
  if (!next) return null;
  return (
    <Dialog open={open} onClose={onClose} title={next === "ready" ? `Mark ${d.number} ready?` : `Move ${d.number} to ${stageWord(next).toLowerCase()}?`} description={next === "ready" ? `${d.customer_name} gets a WhatsApp message that it's ready to collect, with the balance due.` : `${stageWord(d.stage)} is marked done today, and the customer's tracker moves on.`} size="small">
      <form
        className="dialog__body"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          if (needsApproval && !force) return setError("Tick the box to go ahead without the customer's approval, or record their approval first.");
          try {
            await move.mutateAsync(undefined);
            toast(next === "ready" ? `${d.number} is ready, and ${firstWord(d.customer_name)} has been told` : `${d.number} moved to ${stageWord(next).toLowerCase()}`);
            onClose();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't move it.");
          }
        }}
      >
        {needsApproval && (
          <>
            <Note tone="warn">The customer hasn't approved the design. Normally it waits for their approval on the link.</Note>
            <label className="check">
              <input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} />
              <span>Go ahead without their approval</span>
            </label>
          </>
        )}
        <Field label="Note (optional)" id={`${id}-n`} hint="For the team, kept on the stage.">
          <input id={`${id}-n`} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} aria-describedby={`${id}-n-hint`} />
        </Field>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={move.isPending}>
            {next === "ready" ? "Mark it ready" : `Move to ${stageWord(next).toLowerCase()}`}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function CancelDialog({ open, onClose, v }: { open: boolean; onClose: () => void; v: View }) {
  const toast = useToast();
  const id = useId();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const cancel = useAction(() => post(`/jewellery/orders/${v.order.id}/cancel`, { reason }));
  return (
    <Dialog open={open} onClose={onClose} title={`Cancel ${v.order.data.number}?`} description="It leaves the board and the workshop. The record stays, marked cancelled." size="small">
      <form
        className="dialog__body"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          try {
            await cancel.mutateAsync(undefined);
            toast(`${v.order.data.number} cancelled`);
            onClose();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't cancel it.");
          }
        }}
      >
        <Field label="Why (kept in the order's notes)" id={`${id}-r`}>
          <input id={`${id}-r`} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="The wedding was postponed" />
        </Field>
        {v.paid > 0 && <Note tone="warn">This order has {money(v.paid)} paid. Settle it with the customer and remove the payments in Billing first.</Note>}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Keep the order</Button>
          <Button type="submit" variant="danger" busy={cancel.isPending}>
            Cancel the order
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function IssueForOrder({ open, onClose, v }: { open: boolean; onClose: () => void; v: View }) {
  const can = useCan();
  const craftsmen = useCraftsmanPicks(open);
  const d = v.order.data;
  return <IssueJobDialog open={open} onClose={onClose} craftsmen={craftsmen} orders={[{ id: v.order.id, label: `${d.number}: ${d.title}` }]} preset={{ order_id: v.order.id, purity: d.purity, description: d.title }} withValue={can("craftsmen")} />;
}
