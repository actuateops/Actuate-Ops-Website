// Purchases and suppliers: what the studio has bought (bullion, finished
// jewellery, stones and anything else) and what it still owes for it, in
// money and in metal. Two tabs: the purchase bills, filtered by supplier,
// status, what was bought and month, and the suppliers with their balances.
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { formatMonth } from "../../../../../shared/dates.ts";
import { money, moneyShort, num, phone, plural } from "../../../../../shared/format.ts";
import { PURCHASE_KINDS, PURCHASE_STATUSES } from "../../../../../shared/products/jewellery/erp.ts";
import { useCan } from "../../../../app/boot.tsx";
import { qs } from "../../../../lib/api.ts";
import { useApi } from "../../../../lib/data.ts";
import { RecordDialog } from "../../../../components/RecordDialog.tsx";
import { Select } from "../../../../components/fields.tsx";
import { Tabs } from "../../../../components/Tabs.tsx";
import { Badge, Button, ButtonLink, Card, Empty, ErrorNote, Loading, PageHead, Stat, StatGrid, Table, Toolbar, type Column } from "../../../../components/ui.tsx";
import type { MetalAmount, PurchaseList, PurchaseRow, SupplierList, SupplierRow } from "./types.ts";
import "../../jewellery.css";
import "./purchases.css";

export const metalWords = (m: MetalAmount[]) => m.map((x) => `${x.weight_label} of ${x.label}`).join(", ");

export function Purchases() {
  const can = useCan();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "suppliers" ? "suppliers" : "purchases";
  const [adding, setAdding] = useState(false);
  const edit = can("purchases", "edit");
  const q = useApi<PurchaseList>("/jewellery/purchases");
  return (
    <>
      <PageHead
        title="Purchases and suppliers"
        sub="What the studio buys, bullion, finished jewellery and stones, and what it still owes each supplier in money and in metal. Finished pieces are tagged into the catalogue when a bill is received. Amounts here are cost prices, seen only by the owner and accounts."
        actions={
          edit && (
            <>
              <Button icon="plus" onClick={() => setAdding(true)}>
                Add a supplier
              </Button>
              <ButtonLink to="/purchases/new" variant="primary" icon="download">
                Enter a purchase
              </ButtonLink>
            </>
          )
        }
      />
      {q.isLoading ? <Loading /> : q.error || !q.data ? <ErrorNote error={q.error} retry={() => void q.refetch()} /> : <Figures d={q.data} />}
      <Tabs
        label="Purchases and suppliers"
        value={tab}
        onChange={(v) => setParams(v === "suppliers" ? { tab: "suppliers" } : {}, { replace: true })}
        tabs={[
          { id: "purchases", label: "Purchases", panel: <PurchasesTab /> },
          { id: "suppliers", label: "Suppliers", panel: <SuppliersTab onAdd={() => setAdding(true)} /> },
        ]}
      />
      <RecordDialog entity="supplier" open={adding} onClose={() => setAdding(false)} title="Add a supplier" saveLabel="Add the supplier" intro="Their GSTIN is checked as you save it, and their PAN filled in from it. Pays within sets when their bills are due." onSaved={(r) => nav(`/purchases/suppliers/${r.id}`)} />
    </>
  );
}

function Figures({ d }: { d: PurchaseList }) {
  const s = d.stats;
  return (
    <StatGrid count={4}>
      <Stat label="Owed to suppliers" value={moneyShort(s.owed)} detail={s.owed_bills ? `On ${plural(s.owed_bills, "bill")} to ${plural(s.owed_suppliers, "supplier")}` : "Every received bill is paid"} />
      <Stat label="Due this week" value={moneyShort(s.due_week)} tone={s.overdue ? "warn" : undefined} detail={s.overdue_bills ? `${moneyShort(s.overdue)} of it overdue, on ${plural(s.overdue_bills, "bill")}` : s.due_week_bills ? `On ${plural(s.due_week_bills, "bill")}, nothing overdue` : "Nothing due in the next seven days"} />
      <Stat label="Bought this month" value={moneyShort(s.bought_month)} detail={s.bought_month_bills ? `${plural(s.bought_month_bills, "bill")} received, with GST` : "No bills received this month yet"} />
      <Stat label="Metal owed" value={s.metal_owed.length ? s.metal_owed.map((m) => `${m.weight_label.replace(/\.000 g$/, " g")} ${m.label}`).join(", ") : "None"} detail={s.metal_owed.length ? "Bullion on metal terms, to give back" : "No bullion on metal terms"} />
    </StatGrid>
  );
}

function PurchasesTab() {
  const [supplier, setSupplier] = useState("");
  const [status, setStatus] = useState("");
  const [kind, setKind] = useState("");
  const [month, setMonth] = useState("");
  const q = useApi<PurchaseList>(`/jewellery/purchases${qs({ supplier, status, kind, month })}`, { placeholderData: (prev) => prev });
  const filtered = !!(supplier || status || kind || month);
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorNote error={q.error} retry={() => void q.refetch()} />;
  const d = q.data;
  const columns: Column<PurchaseRow>[] = [
    {
      key: "who",
      label: "Supplier",
      render: (r) => (
        <span className="pu-who">
          <strong>{r.supplier_name}</strong>
          <span className="muted small">{r.items_label}</span>
        </span>
      ),
    },
    { key: "number", label: "Purchase", render: (r) => <span className="nowrap">{r.number}</span>, wide: true },
    { key: "bill", label: "Their bill", render: (r) => <span className="nowrap">{r.bill_no || "–"}</span>, wide: true },
    { key: "date", label: "Date", render: (r) => <span className="nowrap">{r.date_label}</span> },
    { key: "kind", label: "What", render: (r) => r.kind_label, wide: true },
    ...(d.stores.on ? [{ key: "store", label: "Received at", wide: true, render: (r: PurchaseRow) => r.store ?? "–" }] : []),
    { key: "total", label: "Total", align: "end", render: (r) => <span className="num">{money(r.total)}</span> },
    {
      key: "owed",
      label: "Owed",
      align: "end",
      render: (r) =>
        r.status === "draft" || r.status === "cancelled" ? (
          <span className="muted">–</span>
        ) : (
          <span className="pu-owed">
            <span className="num">{r.owed ? money(r.owed) : "Nothing"}</span>
            {r.metal_owed.length > 0 && <span className="muted small">{metalWords(r.metal_owed)}</span>}
            {r.owed > 0 && r.due && (
              <span className="jw-due small" data-late={r.overdue || undefined}>
                {r.overdue ? `${plural(r.days_late, "day")} late` : `Due ${r.due_label}`}
              </span>
            )}
          </span>
        ),
    },
    { key: "status", label: "Status", render: (r) => <Badge tone={r.tone}>{r.status_label}</Badge> },
  ];
  return (
    <div className="jw-stack">
      <p className="muted small">Filter by supplier, status, what was bought or month. The totals underneath are for the bills shown, leaving out drafts and cancelled ones.</p>
      <Toolbar>
        <label className="jw-filter">
          <span className="sr-only">Supplier</span>
          <Select id="pu-sup" value={supplier} options={d.suppliers.map((s) => ({ value: s.id, label: s.name }))} onChange={setSupplier} placeholder="Every supplier" />
        </label>
        <label className="jw-filter">
          <span className="sr-only">Status</span>
          <Select id="pu-st" value={status} options={PURCHASE_STATUSES} onChange={setStatus} placeholder="Every status" />
        </label>
        <label className="jw-filter">
          <span className="sr-only">What was bought</span>
          <Select id="pu-kind" value={kind} options={PURCHASE_KINDS} onChange={setKind} placeholder="Everything bought" />
        </label>
        <label className="jw-filter">
          <span className="sr-only">Month</span>
          <Select id="pu-month" value={month} options={d.months.map((m) => ({ value: m, label: formatMonth(m) }))} onChange={setMonth} placeholder="Every month" />
        </label>
        {filtered && (
          <Button
            variant="quiet"
            icon="close"
            onClick={() => {
              setSupplier("");
              setStatus("");
              setKind("");
              setMonth("");
            }}
          >
            Show every purchase
          </Button>
        )}
      </Toolbar>
      <Card pad={false} className="jw-tablecard">
        <Table
          rows={d.items}
          columns={columns}
          to={(r) => `/purchases/${r.id}`}
          caption="Purchases"
          empty={
            filtered ? (
              <Empty icon="filter" title="No purchases match">
                <p>Try another supplier, status or month, or show every purchase.</p>
              </Empty>
            ) : (
              <Empty icon="download" title="No purchases yet" action={<ButtonLink to="/purchases/new" variant="primary" icon="download">Enter a purchase</ButtonLink>}>
                <p>Enter each supplier's bill as it comes in. Receiving it tags finished pieces into the catalogue and adds bullion to the metal in hand.</p>
              </Empty>
            )
          }
        />
        {d.items.length > 0 && (
          <p className="jw-tablefoot pu-foot">
            <span>{plural(d.totals.count, "purchase")}</span>
            <span>
              Total <strong className="num">{money(d.totals.total)}</strong>
            </span>
            <span>
              Paid <strong className="num">{money(d.totals.paid)}</strong>
            </span>
            <span>
              Owed <strong className="num">{money(d.totals.owed)}</strong>
            </span>
          </p>
        )}
      </Card>
    </div>
  );
}

function SuppliersTab({ onAdd }: { onAdd: () => void }) {
  const can = useCan();
  const q = useApi<SupplierList>("/jewellery/purchases/suppliers");
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorNote error={q.error} retry={() => void q.refetch()} />;
  const columns: Column<SupplierRow>[] = [
    {
      key: "name",
      label: "Supplier",
      render: (s) => (
        <span className="pu-who">
          <strong>{s.name}</strong>
          <span className="muted small">{[s.kind_label, s.phone ? phone(s.phone) : ""].filter(Boolean).join(" · ")}</span>
        </span>
      ),
    },
    { key: "gstin", label: "GSTIN", wide: true, render: (s) => (s.gstin ? <span className="pu-gst"><code>{s.gstin}</code>{s.gst.state && <span className="muted small">{s.gst.state}</span>}</span> : <span className="muted">None on file</span>) },
    { key: "terms", label: "Pays within", wide: true, render: (s) => `${num(s.terms_days)} days` },
    {
      key: "owed",
      label: "Owed",
      align: "end",
      render: (s) => (
        <span className="pu-owed">
          <span className="num">{s.owed ? money(s.owed) : "Nothing"}</span>
          {s.metal_owed.length > 0 && <span className="muted small">{metalWords(s.metal_owed)}</span>}
        </span>
      ),
    },
    {
      key: "due",
      label: "Next due",
      render: (s) => (s.overdue_bills ? <Badge tone="warn">{plural(s.overdue_bills, "bill")} overdue</Badge> : s.next_due ? <span className="nowrap">{s.next_due_label}</span> : <span className="muted">–</span>),
    },
    { key: "last", label: "Last bought", wide: true, render: (s) => <span className="nowrap">{s.last_purchase_label || "–"}</span> },
  ];
  return (
    <div className="jw-stack">
      <p className="muted small">Money owed is each supplier's received bills less what's been paid. Metal owed is bullion bought on metal terms, less the metal given back.</p>
      <Card pad={false} className="jw-tablecard">
        <Table
          rows={q.data.items}
          columns={columns}
          to={(s) => `/purchases/suppliers/${s.id}`}
          caption="Suppliers"
          empty={
            <Empty icon="users" title="No suppliers yet" action={can("purchases", "edit") ? <Button variant="primary" icon="plus" onClick={onAdd}>Add a supplier</Button> : undefined}>
              <p>Add the bullion dealers, manufacturers and stone dealers you buy from, with their GSTIN and how many days they give you to pay. Or <Link to="/import/supplier">import them from Excel or a CSV file</Link>.</p>
            </Empty>
          }
        />
      </Card>
    </div>
  );
}
