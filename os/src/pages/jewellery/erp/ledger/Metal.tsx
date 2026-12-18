// The metal tab: grams in and out by purity for the dates chosen, with the
// opening and closing, what craftsmen hold and what's owed to suppliers.
// Weights are as weighed, at their purity; pure gold (fine) is labelled.
import { useState } from "react";
import { Link } from "react-router";
import { addDays, formatDate } from "../../../../../shared/dates.ts";
import { plural } from "../../../../../shared/format.ts";
import { gramsShort } from "../../../../../shared/products/jewellery/pricing.ts";
import { useBoot } from "../../../../app/boot.tsx";
import { qs } from "../../../../lib/api.ts";
import { useApi } from "../../../../lib/data.ts";
import { BarList } from "../../../../components/Charts.tsx";
import { Card, Empty, ErrorNote, Loading, More, Note, Stat, StatGrid, Table, Toolbar, type Column } from "../../../../components/ui.tsx";
import { RangePicker, TabIntro } from "./Accounts.tsx";
import type { MetalData, MetalRowView } from "./types.ts";

const g = (label: string) => label;

export function MetalTab() {
  const boot = useBoot();
  const [from, setFrom] = useState(addDays(boot.today, -29));
  const [to, setTo] = useState(boot.today);
  const q = useApi<MetalData>(`/jewellery/ledger/metal${qs({ from, to })}`, { placeholderData: (prev) => prev });
  return (
    <div className="jw-stack">
      <TabIntro>Metal in and out of the studio in grams, by purity: bought, taken in as old gold, issued to and back from craftsmen, and sold. Opening plus in, less out, is the closing.</TabIntro>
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
      </Toolbar>
      {q.isLoading ? <Loading /> : q.error || !q.data ? <ErrorNote error={q.error} retry={() => void q.refetch()} /> : <Body d={q.data} />}
    </div>
  );
}

function Body({ d }: { d: MetalData }) {
  const heldFine = d.craftsmen.reduce((s, c) => s + c.fine_gold, 0);
  const columns: Column<MetalRowView & { id: string }>[] = [
    { key: "metal", label: "Purity", render: (r) => <strong>{r.label}</strong> },
    { key: "opening", label: "Opening", align: "end", render: (r) => <span className="num nowrap">{g(r.opening_label)}</span> },
    { key: "in", label: "In", align: "end", render: (r) => <span className="num nowrap">{g(r.in_label)}</span> },
    { key: "out", label: "Out", align: "end", render: (r) => <span className="num nowrap">{g(r.out_label)}</span> },
    { key: "closing", label: "Closing", align: "end", render: (r) => <strong className="num nowrap">{g(r.closing_label)}</strong> },
    { key: "fine", label: "Pure metal in it", align: "end", wide: true, render: (r) => <span className="num nowrap muted">{g(r.closing_fine_label)}</span> },
  ];
  const rows = d.rows.map((r) => ({ ...r, id: r.purity }));
  return (
    <>
      <StatGrid count={4}>
        <Stat label="Pure gold, closing" value={g(d.fine.closing_label)} detail={`Fine gold in every gold purity on ${formatDate(d.to, { noYear: true })}; ${g(d.fine.opening_label)} at the start`} />
        <Stat label="Old gold taken in" value={g(d.fine.old_gold_label)} detail="Pure gold, as tested" />
        <Stat label="With craftsmen" value={gramsShort(heldFine)} detail={d.craftsmen.length ? `Pure gold held by ${plural(d.craftsmen.length, "craftsman", "craftsmen")}` : "Nothing out with craftsmen"} />
        <Stat label="Shortfall from craftsmen" value={g(d.wastage.short_fine_label)} tone={d.wastage.short_fine ? "warn" : undefined} detail={`Pure gold beyond the ${g(d.wastage.allowed_fine_label)} wastage allowed, on jobs back in these dates`} />
      </StatGrid>
      <Note tone="info">Weights in the table are as weighed, at each purity: 10 g of 22K is 10 g here. The last column, and the figures marked pure gold, are the fine metal in it.</Note>
      <Card title="By purity" sub={`${formatDate(d.from, { noYear: true })} to ${formatDate(d.to, { noYear: true })}. Opening is everything recorded before the first day.`} pad={false} className="jw-tablecard">
        <div className="jw-dense">
          <Table
            rows={rows}
            columns={columns}
            caption="Metal by purity"
            empty={
              <Empty icon="scale" title="No metal recorded yet">
                <p>Metal shows here as purchases are received, old gold is taken in, job work is issued and pieces are billed.</p>
              </Empty>
            }
          />
        </div>
      </Card>
      {rows.length > 0 && (
        <More label="What came in and went out, purity by purity">
          <div className="lg-cards">
            {rows.map((r) => (
              <Card key={r.purity} title={r.label}>
                <p className="lg-sub">In: {g(r.in_label)}</p>
                <BarList items={r.in_lines.map((l) => ({ label: l.label, value: l.weight }))} format={gramsShort} empty="Nothing came in." />
                <p className="lg-sub">Out: {g(r.out_label)}</p>
                <BarList items={r.out_lines.map((l) => ({ label: l.label, value: l.weight }))} format={gramsShort} empty="Nothing went out." />
              </Card>
            ))}
          </div>
        </More>
      )}
      <div className="grid-2 jw-even">
        {d.parts.craftsmen && (
          <Card title={`With craftsmen on ${formatDate(d.to, { noYear: true })}`} sub="Metal on jobs not back yet, and any shortfall on jobs back, by purity.">
            {d.craftsmen.length ? (
              <ul className="lg-lines">
                {d.craftsmen.map((c) => (
                  <li key={c.craftsman_id}>
                    <span>
                      <Link to={`/craftsmen/${c.craftsman_id}`}>{c.name}</Link>
                      <span className="muted small"> {c.purities.map((p) => `${p.label} ${g(p.total_label)}${p.short ? ` (${gramsShort(p.short)} short)` : ""}`).join(", ")}</span>
                    </span>
                    <strong className="num nowrap">{g(c.fine_gold_label)} pure</strong>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">No craftsman held the studio's metal on that day.</p>
            )}
            {d.wastage.rows.length > 0 && (
              <p className="muted small">
                Jobs back in these dates: wastage allowed {d.wastage.rows.map((w) => `${w.label} ${g(w.allowed_label)}`).join(", ")}; shortfall {d.wastage.rows.map((w) => `${w.label} ${g(w.short_label)}`).join(", ")}.
              </p>
            )}
          </Card>
        )}
        {d.parts.purchases && (
          <Card title="Owed to suppliers today" sub="Bullion bought on metal terms, less the metal given back. Weights at their purity.">
            {d.suppliers.length ? (
              <ul className="lg-lines">
                {d.suppliers.map((s) => (
                  <li key={s.supplier_id}>
                    <Link to={`/purchases/suppliers/${s.supplier_id}`}>{s.name}</Link>
                    <strong className="num nowrap">{s.metal.map((m) => `${g(m.weight_label)} ${m.label}`).join(", ")}</strong>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">No metal is owed to suppliers, and none is owed by them.</p>
            )}
          </Card>
        )}
      </div>
      <p className="muted small">Repairs are the customer's metal, so their job work isn't counted; nor is job work on a customer's own metal. Pieces tagged into the catalogue by hand count in on the day they were added.</p>
    </>
  );
}
