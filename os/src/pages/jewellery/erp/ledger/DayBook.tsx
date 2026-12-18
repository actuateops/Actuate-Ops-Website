// The day book tab: every money movement for the dates (and store) chosen,
// newest last with a running total, a chart of money in and out by day,
// and a CSV of the same.
import { useState } from "react";
import { Link } from "react-router";
import { formatDate } from "../../../../../shared/dates.ts";
import { money, moneyShort, plural } from "../../../../../shared/format.ts";
import { useBoot } from "../../../../app/boot.tsx";
import { linkTo } from "../../../../app/links.ts";
import { qs } from "../../../../lib/api.ts";
import { useApi } from "../../../../lib/data.ts";
import { LineChart } from "../../../../components/Charts.tsx";
import { Select } from "../../../../components/fields.tsx";
import { Button, Card, Empty, ErrorNote, Loading, Stat, StatGrid, Table, Toolbar, type Column } from "../../../../components/ui.tsx";
import { useStorePick, useStores } from "../branches/storeKit.tsx";
import { Download, RangePicker, TabIntro } from "./Accounts.tsx";
import type { DayBookData, DayBookRow } from "./types.ts";

export function DayBookTab() {
  const boot = useBoot();
  const [from, setFrom] = useState(`${boot.today.slice(0, 7)}-01`);
  const [to, setTo] = useState(boot.today);
  const [kind, setKind] = useState("");
  const stores = useStores();
  const [store, setStore] = useStorePick(stores);
  const query = qs({ from, to, kind, store });
  const q = useApi<DayBookData>(`/jewellery/ledger/daybook${query}`, { placeholderData: (prev) => prev });
  const d = q.data;
  return (
    <div className="jw-stack">
      <TabIntro>Every payment in and out for the dates chosen: bills by way of paying, savings plan instalments, supplier payments, labour paid to craftsmen and online refunds.</TabIntro>
      <Toolbar>
        <RangePicker
          from={from}
          to={to}
          max={boot.today}
          onChange={(f, t) => {
            setFrom(f);
            setTo(t);
          }}
        />
        {stores.on && (
          <label className="lg-range__field jw-filter">
            <span className="lg-range__label">Store</span>
            <Select id="lg-store" value={store} options={stores.stores.map((s) => ({ value: s.id, label: s.name }))} onChange={setStore} placeholder="All stores" />
          </label>
        )}
        <label className="lg-range__field jw-filter">
          <span className="lg-range__label">What</span>
          <Select id="lg-kind" value={kind} options={d?.kinds ?? []} onChange={setKind} placeholder="Every kind" />
        </label>
        {kind && (
          <Button variant="quiet" icon="close" onClick={() => setKind("")}>
            Show every kind
          </Button>
        )}
      </Toolbar>
      {q.isLoading ? <Loading /> : q.error || !d ? <ErrorNote error={q.error} retry={() => void q.refetch()} /> : <Body d={d} query={query} />}
    </div>
  );
}

function Body({ d, query }: { d: DayBookData; query: string }) {
  const t = d.totals;
  const showStore = !!d.stores && !d.store;
  const columns: Column<DayBookRow>[] = [
    {
      key: "what",
      label: "What",
      render: (r) => (
        <span className="lg-who">
          <strong>{r.party || "–"}</strong>
          <span className="muted small">{d.kinds.find((k) => k.value === r.kind)?.label ?? r.kind}</span>
        </span>
      ),
    },
    { key: "date", label: "Date", render: (r) => <span className="nowrap">{r.date_label}</span> },
    {
      key: "ref",
      label: "Reference",
      wide: true,
      render: (r) => {
        const href = linkTo(r.entity, r.entity_id, { parent_id: r.parent_id ?? null });
        return (
          <span title={r.note || undefined}>{href ? <Link to={href}>{r.ref || "Open"}</Link> : <span>{r.ref}</span>}</span>
        );
      },
    },
    { key: "mode", label: "Paid by", render: (r) => (r.money ? r.mode_label : <span className="lg-who"><span>{r.mode_label}</span><span className="muted small">Not money</span></span>) },
    ...(showStore ? [{ key: "store", label: "Store", wide: true, render: (r: DayBookRow) => r.store_name || "–" }] : []),
    { key: "in", label: "In", align: "end", render: (r) => (r.dir === "in" ? <span className="num" data-muted={!r.money || undefined}>{money(r.amount)}</span> : <span className="muted">–</span>) },
    { key: "out", label: "Out", align: "end", render: (r) => (r.dir === "out" ? <span className="num">{money(r.amount)}</span> : <span className="muted">–</span>) },
    { key: "run", label: "Running total", align: "end", wide: true, render: (r) => <span className="num">{money(r.running)}</span> },
  ];
  const busy = d.days.filter((x) => x.in || x.out).length;
  return (
    <>
      <StatGrid count={4}>
        <Stat label="Money in" value={moneyShort(t.money_in)} detail={`${plural(d.items.filter((e) => e.dir === "in" && e.money).length, "payment")} received`} />
        <Stat label="Money out" value={moneyShort(t.money_out)} detail={`${plural(d.items.filter((e) => e.dir === "out").length, "payment")} made`} />
        <Stat label="In less out" value={moneyShort(t.net)} tone={t.net < 0 ? "warn" : undefined} detail={`${formatDate(d.from, { noYear: true })} to ${formatDate(d.to, { noYear: true })}`} />
        <Stat label="Settled without money" value={moneyShort(t.settled_other)} detail="Old gold and savings plans used on bills: shown, not added in" />
      </StatGrid>
      {busy > 0 && (
        <LineChart<DayBookData["days"][number]>
          title="Money in and out, day by day"
          subtitle="Old gold and savings plans used on bills aren't money, so they're not in the lines."
          points={d.days}
          series={[
            { key: "in", label: "Money in", value: (p) => p.in, cls: "line--brand" },
            { key: "out", label: "Money out", value: (p) => p.out, cls: "line--second" },
          ]}
          views={[
            { key: "in", label: "Money in", show: ["in"] },
            { key: "out", label: "Money out", show: ["out"] },
            { key: "both", label: "Both", show: ["in", "out"] },
          ]}
          xLabel={(p) => formatDate(p.date, { noYear: true })}
          yFormat={(v) => moneyShort(v)}
          readout={(p) => (
            <span>
              <strong>{formatDate(p.date, { weekday: true, noYear: true })}:</strong> {money(p.in)} in, {money(p.out)} out
            </span>
          )}
          summary={`Money in and out each day from ${formatDate(d.from)} to ${formatDate(d.to)}: ${money(t.money_in)} in and ${money(t.money_out)} out in all.`}
        />
      )}
      <Card pad={false} className="jw-tablecard">
        <Table
          rows={d.items}
          columns={columns}
          caption="Day book"
          empty={
            <Empty icon="receipt" title="Nothing in or out on these dates">
              <p>Choose other dates, another store or every kind. Payments show here as soon as they're recorded on bills, plans, purchases and job work.</p>
            </Empty>
          }
        />
        {d.items.length > 0 && (
          <p className="jw-tablefoot">
            <span>{plural(t.count, "entry", "entries")}</span>
            <span>
              In <strong className="num">{money(t.money_in)}</strong>
            </span>
            <span>
              Out <strong className="num">{money(t.money_out)}</strong>
            </span>
            <span>
              In less out <strong className="num">{money(t.net)}</strong>
            </span>
          </p>
        )}
      </Card>
      {d.trimmed && <p className="muted small">Only the last 2,000 entries are shown. Choose fewer days to see the rest, or download the CSV.</p>}
      <Download href={`/api/jewellery/ledger/daybook/csv${query}`} why="The entries shown, with the running total, as a spreadsheet: for your accountant, or to check against the bank statement.">
        Download as CSV
      </Download>
    </>
  );
}
