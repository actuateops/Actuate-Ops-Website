// Reports: jewellery sold (by category, purity and where it came from),
// making earned, custom orders delivered on time, repairs' turnaround,
// stock valued at today's rate (and at cost for the owner and accounts),
// the metal each craftsman holds, old gold taken in and savings plans.
// Only bills that have been issued count.

import { useMemo, useState } from "react";
import { Link } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { addDays, formatDate, formatMonth, weekStart } from "../../../shared/dates.ts";
import { money, moneyShort, num, plural } from "../../../shared/format.ts";
import { useBoot } from "../../app/boot.tsx";
import { qs } from "../../lib/api.ts";
import { useApi, useList } from "../../lib/data.ts";
import { BarList, LineChart } from "../../components/Charts.tsx";
import { Card, Empty, ErrorNote, Loading, PageHead, Segmented, Stat, StatGrid, Table, type Column } from "../../components/ui.tsx";
import { dayLabel, g3, type CraftsmanBalance, type Inv } from "./common.tsx";
import { StoreFilter, useStorePick, useStores } from "./erp/branches/storeKit.tsx";
import { StockSaysCard } from "./erp/writing/parts.tsx";
import "./jewellery.css";

interface Group {
  key: string;
  label: string;
  count: number;
  net: number;
  value: number;
  making: number;
  total: number;
  net_label: string;
}

interface ReportData {
  from: string;
  to: string;
  sales: { count: number; value: number; making: number; tax: number; by_category: Group[]; by_purity: Group[]; by_source: Group[]; by_store?: Group[] };
  orders: { delivered: number; on_time: number; on_time_share: number | null; late: { id: string; number: string; title: string; due: string; delivered_on: string; days_late: number }[] };
  repairs: { done: number; average_days: number | null; on_time: number };
  stock: { rates_date: string; by_purity: { purity: string; label: string; pieces: number; net: number; net_label: string; metal_value: number; price_value: number; cost?: number }[]; metal_value: number; price_value: number; cost?: number };
  craftsmen: CraftsmanBalance[];
  old_gold: { count: number; net: number; fine: number; value: number };
  plans: { active: number; held: number; bonus_owed: number };
}

interface SaleRec {
  invoice_id: string;
  date: string;
  value: number | null;
  branch_id?: string;
}

const PERIODS = [
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
  { value: "365", label: "Last 12 months" },
];

export function Reports() {
  const boot = useBoot();
  const [period, setPeriod] = useState("90");
  const to = boot.today;
  const from = addDays(to, -(Number(period) - 1));
  // Stores module, two stores or more: sales and stock for one store, remembered on this device.
  const stores = useStores();
  const [store, setStore] = useStorePick(stores);
  const q = useApi<ReportData>(`/jewellery/reports${qs({ from, to, branch: store })}`, { placeholderData: (prev) => prev });
  const head = (
    <PageHead
      title="Reports"
      sub={`What the studio sold and earned on making, how custom orders and repairs kept to their dates, stock at today's rate, the craftsmen's metal, old gold and savings plans. Only bills that have been issued count.${stores.on ? ` The store filter narrows sales and stock${store ? `: now ${stores.byId(store)?.name} only` : ""}.` : ""}`}
      actions={
        <>
          <StoreFilter info={stores} value={store} onChange={setStore} />
          <Segmented label="Period" value={period} onChange={setPeriod} options={PERIODS} />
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
  const r = q.data;
  const s = r.sales;
  const makingShare = s.value ? Math.round((s.making / s.value) * 1000) / 10 : null;
  const lateCols: Column<ReportData["orders"]["late"][number]>[] = [
    { key: "title", label: "Order", render: (o) => <Link to={`/orders/${o.id}`}>{o.title}</Link> },
    { key: "number", label: "Number", render: (o) => o.number },
    { key: "due", label: "Due", render: (o) => dayLabel(o.due, boot.today) },
    { key: "done", label: "Delivered", render: (o) => dayLabel(o.delivered_on, boot.today) },
    { key: "late", label: "Late by", align: "end", render: (o) => <span className="jw-due" data-late>{plural(o.days_late, "day")}</span> },
  ];
  const seesCost = r.stock.cost !== undefined;
  const stockCols: Column<ReportData["stock"]["by_purity"][number] & { id: string }>[] = [
    { key: "label", label: "Metal", render: (x) => <strong>{x.label}</strong> },
    { key: "pieces", label: "Pieces", align: "end", render: (x) => num(x.pieces) },
    { key: "net", label: "Net weight", align: "end", render: (x) => <span className="num nowrap">{x.net_label}</span> },
    { key: "metal", label: "Metal at today's rate", align: "end", render: (x) => <span className="num">{money(x.metal_value)}</span> },
    { key: "price", label: "Selling price", align: "end", wide: true, render: (x) => <span className="num">{money(x.price_value)}</span> },
    ...(seesCost ? [{ key: "cost", label: "At cost", align: "end" as const, render: (x: { cost?: number }) => <span className="num">{money(x.cost ?? 0)}</span> }] : []),
  ];
  const craftCols: Column<CraftsmanBalance & { id: string }>[] = [
    { key: "name", label: "Craftsman", render: (c) => <Link to={`/craftsmen/${c.craftsman_id}`}>{c.name}</Link> },
    { key: "metal", label: "Holds", render: (c) => (c.purities.length ? c.purities.map((p) => `${p.label} ${p.total_label}`).join(", ") : <span className="muted">Nothing</span>) },
    { key: "fine", label: "Pure gold", align: "end", render: (c) => <span className="num nowrap">{c.fine_gold ? c.fine_gold_label : "–"}</span> },
    { key: "open", label: "Jobs out", align: "end", wide: true, render: (c) => num(c.open) },
    { key: "overdue", label: "Overdue", align: "end", render: (c) => (c.overdue ? <span className="jw-due" data-late>{num(c.overdue)}</span> : "0") },
  ];
  return (
    <>
      {head}
      <StatGrid count={4}>
        <Stat label="Sold, before GST" value={moneyShort(s.value)} detail={s.count ? `${plural(s.count, "piece")}, ${moneyShort(s.tax)} GST` : "Nothing billed in this period"} />
        <Stat label="Making earned" value={moneyShort(s.making)} detail={makingShare !== null ? `${makingShare}% of what was sold` : "Shows once pieces are billed"} />
        <Stat label="Custom orders on time" value={r.orders.on_time_share === null ? "None yet" : `${Math.round(r.orders.on_time_share * 100)}%`} tone={r.orders.on_time_share !== null && r.orders.on_time_share < 0.8 ? "warn" : undefined} detail={r.orders.delivered ? `${num(r.orders.on_time)} of ${plural(r.orders.delivered, "order")} delivered by the date promised` : "No orders delivered in this period"} />
        <Stat label="Repairs' turnaround" value={r.repairs.average_days === null ? "None yet" : `${r.repairs.average_days} days`} detail={r.repairs.done ? `${plural(r.repairs.done, "repair")}, ${num(r.repairs.on_time)} by the date promised` : "No repairs finished yet"} />
      </StatGrid>
      <SalesChart from={from} to={to} months={period === "365"} total={s.value} store={store} mainId={stores.main?.id ?? ""} />
      {s.by_store && !store && (
        <Card title="Sold by store" sub="Before GST, with the pieces and the net weight sold at each.">
          <BarList items={s.by_store.map((g) => ({ label: g.label, value: g.value, detail: `${plural(g.count, "piece")}, ${g.net_label}` }))} format={(v) => moneyShort(v)} empty="Nothing billed in this period." />
        </Card>
      )}
      <div className="grid-2 jw-even">
        <Card title="Sold by category" sub="Before GST, with the pieces and the net weight in each.">
          <BarList items={s.by_category.map((g) => ({ label: g.label, value: g.value, detail: `${plural(g.count, "piece")}, ${g.net_label}` }))} format={(v) => moneyShort(v)} empty="Nothing billed in this period." />
        </Card>
        <Card title="Sold by purity" sub="Before GST, with the net weight sold.">
          <BarList items={s.by_purity.map((g) => ({ label: g.label, value: g.value, detail: `${g.net_label}, ${moneyShort(g.making)} making` }))} format={(v) => moneyShort(v)} empty="Nothing billed in this period." />
        </Card>
        <Card title="Where sales came from" sub="Pieces from stock, custom orders, repairs and other jewellery.">
          <BarList items={s.by_source.map((g) => ({ label: g.label, value: g.value, detail: plural(g.count, "piece") }))} format={(v) => moneyShort(v)} empty="Nothing billed in this period." />
        </Card>
        <Card title="Old gold and savings plans" sub="Old gold taken in during the period; plans as they stand today.">
          <dl className="jw-sums">
            <div>
              <dt>Old gold taken in</dt>
              <dd className="num">{money(r.old_gold.value)}</dd>
            </div>
            <div>
              <dt>Exchanges</dt>
              <dd className="num">{num(r.old_gold.count)}</dd>
            </div>
            <div>
              <dt>Net weight, and pure gold in it</dt>
              <dd className="num">
                {g3(r.old_gold.net)}, {g3(r.old_gold.fine)}
              </dd>
            </div>
            <div className="jw-sums__total">
              <dt>Paid into plans, paying or matured</dt>
              <dd className="num">{money(r.plans.held)}</dd>
            </div>
            <div>
              <dt>Plans paying</dt>
              <dd className="num">{num(r.plans.active)}</dd>
            </div>
            <div>
              <dt>Bonus the studio owes on them</dt>
              <dd className="num">{money(r.plans.bonus_owed)}</dd>
            </div>
          </dl>
        </Card>
      </div>
      <Card title="Stock at today's rate" sub={`Pieces in stock or reserved, valued at the rates of ${dayLabel(r.stock.rates_date, boot.today) || "the last day they were set"}${seesCost ? ", and at what they cost" : ""}.`} pad={false} className="jw-tablecard">
        <Table
          rows={r.stock.by_purity.map((x) => ({ ...x, id: x.purity }))}
          columns={stockCols}
          caption="Stock by purity"
          empty={
            <Empty icon="box" title="No stock">
              <p>Pieces in the catalogue are valued here at today's rate.</p>
            </Empty>
          }
        />
        <p className="jw-tablefoot">
          <span>Metal {money(r.stock.metal_value)}</span>
          <span>Selling price {money(r.stock.price_value)}</span>
          {seesCost && <span>At cost {money(r.stock.cost ?? 0)}</span>}
        </p>
      </Card>
      <StockSaysCard />
      <Card title="Metal with the craftsmen" sub="What each one holds today: out on jobs, plus anything short beyond the wastage allowed." pad={false} className="jw-tablecard">
        <Table rows={r.craftsmen.map((c) => ({ ...c, id: c.craftsman_id }))} columns={craftCols} caption="Craftsmen's balances" empty={<p className="muted jw-pad">No craftsmen yet.</p>} />
      </Card>
      <Card title="Custom orders delivered late" sub="In the period, past the date promised." pad={false} className="jw-tablecard">
        <Table
          rows={r.orders.late}
          columns={lateCols}
          caption="Late orders"
          empty={
            <Empty icon="check" title={r.orders.delivered ? "Every order was on time" : "No orders delivered in this period"}>
              <p>Orders delivered after their due date show here, with how late they were.</p>
            </Empty>
          }
        />
      </Card>
    </>
  );
}

interface Point {
  key: string;
  label: string;
  long: string;
  value: number;
}

/** Jewellery sold, week by week (or month by month), from the same issued bills the totals count. */
function SalesChart({ from, to, months, total, store = "", mainId = "" }: { from: string; to: string; months: boolean; total: number; store?: string; mainId?: string }) {
  const sales = useList<SaleRec>("sale", { from, to, limit: 2000 });
  const bills = useList<Inv>("invoice", { status: "issued,part_paid,paid", from, to, limit: 2000 });
  const points = useMemo<Point[]>(() => {
    if (!sales.data || !bills.data) return [];
    const issued = new Map(bills.data.items.map((b) => [b.id, new Set((b.data.items ?? []).map((r) => r.id))]));
    // A line without a store is the main store's.
    const live = sales.data.items.filter((x) => issued.get(x.data.invoice_id)?.has(x.id) && (!store || (x.data.branch_id || mainId) === store));
    const keyOf = (d: string) => (months ? d.slice(0, 7) : weekStart(d));
    const out: Point[] = [];
    for (let k = keyOf(from); k <= keyOf(to); k = months ? addDays(`${k}-28`, 7).slice(0, 7) : addDays(k, 7)) {
      out.push({ key: k, label: months ? formatMonth(k).slice(0, 3) : formatDate(k, { noYear: true }), long: months ? formatMonth(k) : `Week of ${formatDate(k, { weekday: true, noYear: true })}`, value: 0 });
    }
    for (const x of live) {
      const p = out.find((o) => o.key === keyOf(x.data.date));
      if (p) p.value += x.data.value ?? 0;
    }
    return out;
  }, [sales.data, bills.data, from, to, months, store, mainId]);
  if (sales.isLoading || bills.isLoading)
    return (
      <Card>
        <Loading />
      </Card>
    );
  if (sales.error || bills.error) return <ErrorNote error={sales.error ?? bills.error} />;
  // The latest week (or month) is still going, so it's read as "so far",
  // with the last whole one beside it: a dip at the end isn't a fall.
  const nowKey = months ? to.slice(0, 7) : weekStart(to);
  const name = (p: Point) => (p.key === nowKey ? (months ? "This month so far" : "This week so far") : p.long);
  const last = points.at(-1);
  const prev = points.at(-2);
  return (
    <Card>
      <LineChart<Point>
        title={months ? "Sold, month by month" : "Sold, week by week"}
        subtitle={`Jewellery on issued bills, before GST: ${moneyShort(total)} in all.`}
        points={points}
        series={[{ key: "value", label: "Sold", value: (p) => p.value, cls: "line--brand" }]}
        xLabel={(p) => p.label}
        yFormat={(v) => moneyShort(v)}
        readout={(p) => (
          <span>
            <strong>{name(p)}:</strong> {money(p.value)} sold
          </span>
        )}
        footer={
          last && prev && last.key === nowKey ? (
            <span>
              <strong>{name(last)}:</strong> {money(last.value)} sold · <strong>{prev.long}:</strong> {money(prev.value)}
            </span>
          ) : undefined
        }
        summary={`Jewellery sold ${months ? "each month" : "each week"} before GST, ${moneyShort(total)} in all.`}
      />
    </Card>
  );
}
