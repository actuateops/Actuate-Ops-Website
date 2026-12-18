// Online orders (/shop): what customers have bought and paid for on the
// website, with what to do next. Figures across the top (to pack, to ship or
// hand over, waiting for payment, returns open), then two tabs: the orders,
// filtered by status, delivery and words, each row with its next step as a
// button; and returns and exchanges (?tab=returns, ?open=<id> opens one).
import { Link, useSearchParams } from "react-router";
import { phone, plural } from "../../../../../shared/format.ts";
import type { Tone } from "../../../../../shared/schema.ts";
import { DELIVERY_KINDS } from "../../../../../shared/products/jewellery/erp.ts";
import { shopActionsFor, type ShopOrderList, type ShopOrderRow } from "../../../../../shared/products/jewellery/shop.ts";
import { useCan, useIsAdmin } from "../../../../app/boot.tsx";
import { qs } from "../../../../lib/api.ts";
import { useApi } from "../../../../lib/data.ts";
import { Select } from "../../../../components/fields.tsx";
import { Tabs } from "../../../../components/Tabs.tsx";
import { Badge, ButtonLink, Card, Empty, ErrorNote, Loading, Note, PageHead, SearchBox, Stat, StatGrid, Table, Toolbar, Button, type Column } from "../../../../components/ui.tsx";
import { ReturnsTab } from "./Returns.tsx";
import "../../jewellery.css";
import "./shop.css";

/** The next step on a row, as the order page names it (cancelling is never the "next" step). */
export function nextAction(r: Pick<ShopOrderRow, "status" | "delivery" | "payment_state" | "refund_due" | "total">) {
  const total = r.total.amount;
  return shopActionsFor({ status: r.status, delivery: r.delivery, payment_state: r.payment_state, refunded: r.refund_due ? 0 : total, total }).find((a) => a.key !== "cancel") ?? null;
}

export function ShopPage() {
  const admin = useIsAdmin();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "returns" ? "returns" : "orders";
  const status = params.get("status") ?? "";
  const delivery = params.get("delivery") ?? "";
  const text = params.get("q") ?? "";
  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) v ? next.set(k, v) : next.delete(k);
    setParams(next, { replace: true });
  };
  const q = useApi<ShopOrderList>(`/jewellery/shop/orders${qs({ status, delivery, q: text })}`, { placeholderData: (prev) => prev });
  return (
    <>
      <PageHead
        title="Online orders"
        sub="Orders customers place and pay for on the website. Pack each one, send it or get it ready to collect, and deal with returns and exchanges here; the customer is told on WhatsApp at every step."
        actions={
          admin && (
            <ButtonLink to="/settings/shop" icon="settings">
              Online shop settings
            </ButtonLink>
          )
        }
      />
      {q.data && <Figures d={q.data} />}
      {q.data && q.data.todo.refunds_due > 0 && (
        <Note tone="warn" icon="alert">
          {plural(q.data.todo.refunds_due, "cancelled order")} {q.data.todo.refunds_due === 1 ? "was" : "were"} paid and {q.data.todo.refunds_due === 1 ? "needs its" : "need their"} refund recorded.{" "}
          <Link to="/shop?status=cancelled">Show cancelled orders</Link>
        </Note>
      )}
      <Tabs
        label="Online orders"
        value={tab}
        onChange={(v) => setParams(v === "returns" ? { tab: "returns" } : {}, { replace: true })}
        tabs={[
          { id: "orders", label: "Orders", panel: <OrdersTab q={q} status={status} delivery={delivery} text={text} set={set} /> },
          { id: "returns", label: q.data?.todo.returns_open ? `Returns (${q.data.todo.returns_open} open)` : "Returns", panel: <ReturnsTab /> },
        ]}
      />
    </>
  );
}

function Figures({ d }: { d: ShopOrderList }) {
  const n = (s: string) => d.counts.find((c) => c.status === s)?.count ?? 0;
  const ready = n("ready_pickup");
  const send = d.todo.to_send + ready;
  return (
    <StatGrid count={4}>
      <Stat label="To pack" value={d.todo.to_pack} to="/shop?status=paid" detail={d.todo.to_pack ? "Paid: check each piece and pack it with its bill" : "Nothing paid is waiting to be packed"} />
      <Stat label="To ship or hand over" value={send} to="/shop?status=packed,ready_pickup" detail={send ? [d.todo.to_send ? `${d.todo.to_send} packed to send` : "", ready ? `${ready} waiting to be collected` : ""].filter(Boolean).join(", ") : "Nothing packed is waiting"} />
      <Stat label="Waiting for payment" value={n("pending_payment")} to="/shop?status=pending_payment" detail={n("pending_payment") ? "Pieces held while the buyer pays" : "No one is paying just now"} />
      <Stat label="Returns open" value={d.todo.returns_open} tone={d.todo.returns_open ? "warn" : undefined} to="/shop?tab=returns" detail={d.todo.returns_open ? "Asked for on the customer's page" : "No returns or exchanges to deal with"} />
    </StatGrid>
  );
}

function OrdersTab({ q, status, delivery, text, set }: { q: ReturnType<typeof useApi<ShopOrderList>>; status: string; delivery: string; text: string; set: (p: Record<string, string>) => void }) {
  const can = useCan();
  const edit = can("shop", "edit");
  const filtered = !!(status || delivery || text);
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorNote error={q.error} retry={() => void q.refetch()} />;
  const d = q.data;
  const all = d.counts.reduce((s, c) => s + c.count, 0);
  const columns: Column<ShopOrderRow>[] = [
    {
      key: "number",
      label: "Order",
      render: (r) => (
        <span className="sh-two">
          <span className="nowrap">{r.number}</span>
          <span className="muted small">{r.pieces_label}</span>
        </span>
      ),
    },
    {
      key: "who",
      label: "Customer",
      render: (r) => (
        <span className="sh-two">
          <span>{r.name}</span>
          <span className="muted small nowrap">{phone(r.phone)}</span>
        </span>
      ),
    },
    { key: "pieces", label: "Pieces", align: "end", wide: true, render: (r) => r.pieces },
    { key: "total", label: "Total", align: "end", render: (r) => <span className="num nowrap">{r.total.label}</span> },
    { key: "delivery", label: "Delivery", wide: true, render: (r) => r.delivery_label },
    {
      key: "status",
      label: "Status",
      render: (r) => (
        <span className="sh-two">
          <Badge tone={r.tone as Tone}>{r.status_label}</Badge>
          {r.hold && <span className="muted small nowrap">{r.hold.minutes_left ? `Held until ${r.hold.until_label}, ${plural(r.hold.minutes_left, "minute")} left` : "Hold ran out"}</span>}
          {r.refund_due && <span className="jw-due small" data-late>Refund to record</span>}
          {r.awb && r.status === "shipped" && <span className="muted small nowrap">{r.awb}</span>}
        </span>
      ),
    },
    { key: "age", label: "Placed", wide: true, render: (r) => <span className="nowrap">{r.age_label}</span> },
    {
      key: "next",
      label: "Next step",
      render: (r) => {
        const a = nextAction(r);
        if (!a) return <span className="muted">–</span>;
        return edit ? (
          <span className="sh-next">
            <ButtonLink size="small" to={`/shop/${r.id}?do=${a.key}`} variant={a.key === "refund" ? "secondary" : "primary"}>
              {a.label}
            </ButtonLink>
          </span>
        ) : (
          <span className="muted small">{a.label}</span>
        );
      },
    },
  ];
  const chip = (value: string, label: string, count: number) => (
    <button key={value || "all"} type="button" className="chip" aria-pressed={status === value} onClick={() => set({ status: value })}>
      {label} <span className="sh-count">{count}</span>
    </button>
  );
  return (
    <div className="jw-stack">
      <p className="muted small">Filter by status, by delivery or collection, or find a name, order number or phone. {edit ? "Each row's button opens the order with its next step ready, so you can check it before you confirm." : "Open an order to see its pieces, payment and bill."}</p>
      <div className="chips sh-chips" role="group" aria-label="Show orders that are">
        {chip("", "All", all)}
        {d.counts.filter((c) => c.count > 0 || status === c.status).map((c) => chip(c.status, c.label, c.count))}
        {status.includes(",") && chip(status, status.split(",").map((s) => d.counts.find((c) => c.status === s)?.label ?? s).join(" or "), d.total)}
      </div>
      <Toolbar>
        <SearchBox value={text} onChange={(v) => set({ q: v })} placeholder="Name, order number or phone" label="Find an order" />
        <label className="jw-filter">
          <span className="sr-only">Delivery</span>
          <Select id="sh-del" value={delivery} options={DELIVERY_KINDS} onChange={(v) => set({ delivery: v })} placeholder="Any delivery" />
        </label>
        {filtered && (
          <Button variant="quiet" icon="close" onClick={() => set({ status: "", delivery: "", q: "" })}>
            Show every order
          </Button>
        )}
      </Toolbar>
      <Card pad={false} className="jw-tablecard">
        <Table
          rows={d.items}
          columns={columns}
          to={(r) => `/shop/${r.id}`}
          caption="Online orders"
          empty={
            filtered ? (
              <Empty icon="filter" title="No orders match">
                <p>Try another status or search, or show every order.</p>
              </Empty>
            ) : (
              <Empty icon="box" title="No online orders yet">
                <p>Orders appear here as soon as a customer checks out on the website. Put pieces on the shop with the "Sell in the online shop" switch on each piece in the Catalogue.</p>
              </Empty>
            )
          }
        />
        {d.items.length > 0 && (
          <p className="jw-tablefoot">
            <span>{plural(d.total, "order")}{filtered ? " match" : ""}, newest first.</span>
          </p>
        )}
      </Card>
    </div>
  );
}
