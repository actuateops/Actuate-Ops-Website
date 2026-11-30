// Custom orders: a board with a column for each stage from the brief to
// ready, and a list of every order with its estimate, what's paid and
// what's left. New orders start from a design enquiry, a consultation or
// straight from a customer.

import { useEffect, useId, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { money, moneyShort, num } from "../../../shared/format.ts";
import { APPROVALS, CATEGORIES, ORDER_STAGES, ORDER_STATUSES } from "../../../shared/products/jewellery/entities.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { post } from "../../lib/api.ts";
import { useAction, useApi } from "../../lib/data.ts";
import { Dialog } from "../../components/Dialog.tsx";
import { Field, RefPicker, Select } from "../../components/fields.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, Empty, ErrorNote, Loading, PageHead, SearchBox, Segmented, Status, Table, Toolbar, type Column } from "../../components/ui.tsx";
import { Code, dueWords, gs, labelOf, pLabel, useSoldPurities, type Order } from "./common.tsx";
import "./jewellery.css";

export type OrderRow = Rec<Order> & { stage_label: string; due_label: string; late: boolean; estimate: number; locked: boolean; paid: number; balance: number };

const BOARD = ORDER_STAGES.filter((s) => s.value !== "delivered");

const EMPTY: Record<string, string> = {
  brief: "New orders start here, from an enquiry, a consultation or a customer.",
  sketch: "Orders being sketched.",
  cad: "Orders whose CAD design is being made or changed.",
  approval: "Designs sent to the customer to approve on their link.",
  casting: "Approved designs being cast.",
  setting: "Pieces having their stones set.",
  hallmarking: "Pieces away for hallmarking.",
  polishing: "The final polish and check.",
  ready: "Finished pieces waiting to be collected.",
};

/** "70 to 74 g", or one weight. */
export const rangeLabel = (o: Pick<Order, "weight_min" | "weight_max" | "final_weight">) => (o.final_weight ? gs(o.final_weight) : o.weight_min && o.weight_max && o.weight_min !== o.weight_max ? `${gs(o.weight_min).replace(" g", "")} to ${gs(o.weight_max)}` : o.weight_min || o.weight_max ? gs(o.weight_min || o.weight_max) : "");

export function Orders() {
  const can = useCan();
  const [params, setParams] = useSearchParams();
  const stage = params.get("stage") ?? "";
  const view = params.get("view") === "list" || stage ? "list" : "board";
  const [text, setText] = useState("");
  const [adding, setAdding] = useState(false);
  const q = useApi<{ items: OrderRow[]; today: string }>("/jewellery/orders");
  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const items = useMemo(() => (q.data?.items ?? []).filter((o) => !words.length || words.every((w) => [o.data.number, o.data.title, o.data.customer_name, pLabel(o.data.purity)].join(" ").toLowerCase().includes(w))), [q.data, text]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <PageHead
        title="Custom orders"
        sub="From the brief to delivery: each stage with its date, the CAD design the customer approves online, the quote at today's or the locked rate, and the payments."
        actions={
          can("orders", "edit") && (
            <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
              New order
            </Button>
          )
        }
      />
      <Toolbar>
        <Segmented label="Show orders as" value={view} options={[{ value: "board", label: "Board" }, { value: "list", label: "List" }]} onChange={(v) => setParams(v === "list" ? { view: "list" } : {}, { replace: true })} />
        <SearchBox value={text} onChange={setText} placeholder="Find an order, customer or metal" label="Find an order" />
        {stage && (
          <span className="jw-chip">
            At {labelOf(ORDER_STAGES, stage).toLowerCase()}
            <button type="button" aria-label="Show every stage" onClick={() => setParams({ view: "list" }, { replace: true })}>
              ×
            </button>
          </span>
        )}
      </Toolbar>
      {q.isLoading ? <Loading /> : q.error || !q.data ? <ErrorNote error={q.error} retry={() => void q.refetch()} /> : view === "board" ? <Board items={items} today={q.data.today} searching={words.length > 0} /> : <List items={stage ? items.filter((o) => o.data.stage === stage) : items} today={q.data.today} />}
      <NewOrderDialog open={adding} onClose={() => setAdding(false)} />
    </>
  );
}

function Board({ items, today, searching }: { items: OrderRow[]; today: string; searching: boolean }) {
  const open = items.filter((o) => !["delivered", "cancelled"].includes(o.data.status));
  return (
    <>
      <p className="muted small">The brief to ready, left to right, soonest due at the top of each stage. Scroll sideways for the later stages; open an order to move it on.</p>
      {searching && !open.length && <p className="muted">No order in progress matches. The list view shows delivered ones too.</p>}
      <div className="jw-board-cols" role="list" aria-label="Orders by stage">
        {BOARD.map((s) => {
          const col = open.filter((o) => o.data.stage === s.value).sort((a, b) => (a.data.due || "9").localeCompare(b.data.due || "9"));
          const value = col.reduce((sum, o) => sum + (o.estimate ?? 0), 0);
          return (
            <section key={s.value} className="jw-col" role="listitem" aria-labelledby={`col-${s.value}`} data-stage={s.value}>
              <header className="jw-col__head">
                <h2 id={`col-${s.value}`} className="jw-col__title">
                  {s.label}
                  <span className="jw-col__count">{num(col.length)}</span>
                </h2>
                <p className="jw-col__sum">{value ? `${moneyShort(value)} estimated` : "Nothing estimated"}</p>
              </header>
              {col.length ? (
                <ul className="jw-col__list">
                  {col.map((o) => (
                    <li key={o.id}>
                      <OrderCard o={o} today={today} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="jw-col__empty">{EMPTY[s.value]}</p>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}

function OrderCard({ o, today }: { o: OrderRow; today: string }) {
  const d = o.data;
  const w = rangeLabel(d);
  // A ready piece is waiting for the customer: it isn't late.
  const late = o.late && d.stage !== "ready";
  return (
    <article className="jw-ocard" data-late={late || undefined}>
      <div className="jw-ocard__top">
        <h3 className="jw-ocard__title">
          <Link to={`/orders/${o.id}`}>{d.title}</Link>
        </h3>
        {o.estimate ? <span className="jw-ocard__amt num">{moneyShort(o.estimate)}</span> : null}
      </div>
      <p className="jw-ocard__who">
        {d.customer_name} · {d.number}
      </p>
      <p className="jw-ocard__what">{[pLabel(d.purity), w].filter(Boolean).join(", ")}</p>
      <div className="jw-ocard__meta">
        <span className="jw-due" data-late={late || undefined}>
          {d.stage === "ready" ? "Ready to collect" : dueWords(d.due, today)}
        </span>
        {d.approval === "waiting" && <Badge tone="warn">Waiting for approval</Badge>}
        {d.approval === "changes" && <Badge tone="bad">Changes asked</Badge>}
        {d.status === "on_hold" && <Badge tone="warn">On hold</Badge>}
        {o.locked && <Badge tone="info">Rate locked</Badge>}
      </div>
    </article>
  );
}

function List({ items, today }: { items: OrderRow[]; today: string }) {
  const [status, setStatus] = useState("open");
  const rows = items.filter((o) => (status === "open" ? !["delivered", "cancelled"].includes(o.data.status) : status ? o.data.status === status : true));
  const columns: Column<OrderRow>[] = [
    { key: "title", label: "Order", render: (o) => o.data.title },
    { key: "number", label: "Number", render: (o) => <Code value={o.data.number} what="order" plain /> },
    { key: "customer", label: "Customer", render: (o) => o.data.customer_name },
    { key: "stage", label: "Stage", render: (o) => (o.data.status === "cancelled" ? <Status options={ORDER_STATUSES} value="cancelled" /> : <Badge tone={o.data.stage === "ready" ? "good" : o.data.stage === "delivered" ? "neutral" : "brand"}>{o.stage_label}</Badge>) },
    { key: "due", label: "Due", render: (o) => <span className="jw-due" data-late={(o.late && o.data.stage !== "ready") || undefined}>{["delivered", "cancelled"].includes(o.data.status) ? o.due_label : dueWords(o.data.due, today, o.data.stage === "ready")}</span> },
    { key: "estimate", label: "Estimate", align: "end", wide: true, render: (o) => <span className="num">{money(o.estimate)}</span> },
    { key: "paid", label: "Paid", align: "end", wide: true, render: (o) => <span className="num">{money(o.paid)}</span> },
    { key: "balance", label: "Left to pay", align: "end", render: (o) => <span className="num">{money(o.balance)}</span> },
  ];
  return (
    <div className="jw-stack">
      <Toolbar>
        <Segmented
          label="Show"
          value={status}
          onChange={setStatus}
          options={[
            { value: "open", label: "In progress", count: items.filter((o) => !["delivered", "cancelled"].includes(o.data.status)).length },
            { value: "ready", label: "Ready", count: items.filter((o) => o.data.status === "ready").length },
            { value: "delivered", label: "Delivered", count: items.filter((o) => o.data.status === "delivered").length },
            { value: "", label: "All", count: items.length },
          ]}
        />
      </Toolbar>
      <Table
        rows={rows}
        columns={columns}
        to={(o) => `/orders/${o.id}`}
        caption="Custom orders"
        empty={
          <Empty icon="sparkles" title="No orders here">
            <p>Start one with New order: from a design enquiry, a consultation or for a customer who's in the studio.</p>
          </Empty>
        }
      />
    </div>
  );
}

/** A new custom order: from a design enquiry or a consultation (the customer is found or added), or for a customer. */
export function NewOrderDialog({ open, onClose, preset }: { open: boolean; onClose: () => void; preset?: { from?: "enquiry" | "consultation" | "customer"; id?: string; customerId?: string } }) {
  const nav = useNavigate();
  const toast = useToast();
  const id = useId();
  const purities = useSoldPurities();
  const [from, setFrom] = useState<"enquiry" | "consultation" | "customer">(preset?.from ?? "enquiry");
  const [ref, setRef] = useState(preset?.id ?? "");
  const [title, setTitle] = useState("");
  const [purity, setPurity] = useState("k22");
  const [category, setCategory] = useState("necklace");
  const [error, setError] = useState<string | null>(null);
  const [manual, setManual] = useState(false);
  useEffect(() => {
    if (!open) return;
    setFrom(preset?.from ?? "enquiry");
    setRef(preset?.id ?? "");
    setTitle("");
    setError(null);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const make = useAction(() => post<Rec<Order>>("/jewellery/orders/from", { [from === "enquiry" ? "enquiry_id" : "consultation_id"]: ref, title: title.trim() || undefined, purity, category }));
  if (from === "customer" || manual)
    return (
      <RecordDialog
        entity="order"
        open={open}
        onClose={() => {
          setManual(false);
          onClose();
        }}
        initial={preset?.customerId ? { customer_id: preset.customerId } : undefined}
        title="New custom order"
        intro="For a customer who's here or on the phone. The due date, the advance and the first stage are filled in for you; change them on the order."
        exclude={["stage", "status", "due", "advance", "designer", "craftsman"]}
        saveLabel="Start the order"
        onSaved={(r) => {
          setManual(false);
          nav(`/orders/${r.id}`);
        }}
      />
    );
  return (
    <Dialog open={open} onClose={onClose} title="New custom order" description="Start it from what the customer already told you: the brief, budget and dates come across." size="medium">
      <form
        className="dialog__body"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          if (!ref) return setError(from === "enquiry" ? "Choose the enquiry." : "Choose the consultation.");
          try {
            const r = await make.mutateAsync(undefined);
            toast(`Order ${r.data.number} started`);
            onClose();
            nav(`/orders/${r.id}`);
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't start the order.");
          }
        }}
      >
        <Segmented
          label="Start it from"
          value={from}
          onChange={(v) => {
            setFrom(v);
            setRef("");
            if (v === "customer") setManual(true);
          }}
          options={[
            { value: "enquiry", label: "A design enquiry" },
            { value: "consultation", label: "A consultation" },
            { value: "customer", label: "A customer" },
          ]}
        />
        <div className="form-grid">
          <Field label={from === "enquiry" ? "Enquiry" : "Consultation"} id={`${id}-ref`} required wide hint={from === "enquiry" ? "New and ongoing design enquiries. Its customer is found by their number, or added." : "Consultations booked or done. The order is linked to it."}>
            <RefPicker id={`${id}-ref`} entity={from} value={ref} onChange={(x) => setRef(x)} params={from === "enquiry" ? { status: "new,talking,consultation" } : { not: "cancelled" }} describedBy={`${id}-ref-hint`} />
          </Field>
          <Field label="What it is" id={`${id}-t`} hint="Leave empty to use the consultation's topic.">
            <input id={`${id}-t`} value={title} maxLength={120} placeholder="Bridal set" onChange={(e) => setTitle(e.target.value)} aria-describedby={`${id}-t-hint`} />
          </Field>
          <Field label="Metal" id={`${id}-p`}>
            <Select id={`${id}-p`} value={purity} options={purities} onChange={setPurity} required />
          </Field>
          <Field label="Piece" id={`${id}-c`}>
            <Select id={`${id}-c`} value={category} options={CATEGORIES} onChange={setCategory} required />
          </Field>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={make.isPending}>
            Start the order
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export const approvalBadge = (a: string) => (a === "none" ? null : <Status options={APPROVALS} value={a} />);
