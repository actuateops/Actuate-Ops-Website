// The GST tab: the month's summary for the accountant (outward supplies by
// HSN, B2B and B2C, refunds, inward supplies by rate and the net), and the
// export tab with the files to send them.
import { useState } from "react";
import { Link } from "react-router";
import { formatMonth, lastDayOfMonth, monthOf } from "../../../../../shared/dates.ts";
import { money, moneyShort, plural } from "../../../../../shared/format.ts";
import { useBoot, useCan } from "../../../../app/boot.tsx";
import { linkTo } from "../../../../app/links.ts";
import { useApi } from "../../../../lib/data.ts";
import { Card, ErrorNote, KeyValues, Loading, Note, Stat, StatGrid, Table, Toolbar, type Column } from "../../../../components/ui.tsx";
import { Download, MonthPicker, TabIntro } from "./Accounts.tsx";
import type { GstData, TaxSums } from "./types.ts";

const pct = (r: number) => `${r}%`;

export function GstTab() {
  const boot = useBoot();
  const [month, setMonth] = useState(monthOf(boot.today));
  const q = useApi<GstData>(`/jewellery/ledger/gst?month=${month}`, { placeholderData: (prev) => prev });
  return (
    <div className="jw-stack">
      <TabIntro>The month's GST from issued bills and received purchases, to give your accountant for GSTR-1 and GSTR-3B.</TabIntro>
      <Toolbar>
        <MonthPicker value={month} max={monthOf(boot.today)} onChange={setMonth} />
      </Toolbar>
      {q.isLoading ? <Loading /> : q.error || !q.data ? <ErrorNote error={q.error} retry={() => void q.refetch()} /> : <Body d={q.data} />}
    </div>
  );
}

function Body({ d }: { d: GstData }) {
  const o = d.outward;
  type Hsn = GstData["outward"]["hsn"][number] & { id: string };
  const hsnCols: Column<Hsn>[] = [
    {
      key: "hsn",
      label: "HSN or SAC",
      render: (h) => (
        <span className="lg-who">
          <strong>{h.hsn || "None"}</strong>
          <span className="muted small">{h.label}</span>
        </span>
      ),
    },
    { key: "rate", label: "Rate", align: "end", render: (h) => pct(h.rate) },
    { key: "bills", label: "Bills", align: "end", wide: true, render: (h) => String(h.bills) },
    { key: "taxable", label: "Taxable value", align: "end", render: (h) => <span className="num">{money(h.taxable)}</span> },
    { key: "cgst", label: "CGST", align: "end", render: (h) => <span className="num">{money(h.cgst)}</span> },
    { key: "sgst", label: "SGST", align: "end", render: (h) => <span className="num">{money(h.sgst)}</span> },
    { key: "igst", label: "IGST", align: "end", wide: true, render: (h) => <span className="num">{money(h.igst)}</span> },
  ];
  type Kind = TaxSums & { id: string; label: string };
  const kindCols: Column<Kind>[] = [
    { key: "label", label: "Customers", render: (k) => <strong>{k.label}</strong> },
    { key: "count", label: "Bills", align: "end", render: (k) => String(k.count) },
    { key: "taxable", label: "Taxable value", align: "end", render: (k) => <span className="num">{money(k.taxable)}</span> },
    { key: "tax", label: "GST", align: "end", render: (k) => <span className="num">{money(k.tax)}</span> },
  ];
  type Rate = GstData["inward"]["by_rate"][number] & { id: string };
  const rateCols: Column<Rate>[] = [
    { key: "rate", label: "Rate", render: (r) => <strong>{pct(r.rate)}</strong> },
    { key: "count", label: "Bills", align: "end", render: (r) => String(r.count) },
    { key: "taxable", label: "Taxable value", align: "end", render: (r) => <span className="num">{money(r.taxable)}</span> },
    { key: "cgst", label: "CGST", align: "end", wide: true, render: (r) => <span className="num">{money(r.cgst)}</span> },
    { key: "sgst", label: "SGST", align: "end", wide: true, render: (r) => <span className="num">{money(r.sgst)}</span> },
    { key: "igst", label: "IGST", align: "end", wide: true, render: (r) => <span className="num">{money(r.igst)}</span> },
    { key: "tax", label: "Input GST", align: "end", render: (r) => <span className="num">{money(r.tax)}</span> },
  ];
  return (
    <>
      <Note tone="warn">A summary to give your accountant, not a GST filing. They check it against the books and file GSTR-1 and GSTR-3B.{d.partial ? ` ${d.month_label} isn't over: this is up to today.` : ""}</Note>
      <StatGrid count={4}>
        <Stat label="GST on sales" value={moneyShort(d.net.output)} detail={`${plural(o.totals.count, "bill")} issued${d.refunds.tax ? `, less ${money(d.refunds.tax)} in refunds` : ""}`} />
        <Stat label="Input GST to claim" value={moneyShort(d.net.input)} detail={d.parts.purchases ? `${plural(d.inward.count, "purchase")} received` : "Purchases aren't switched on"} />
        <Stat label="Net, before your books" value={moneyShort(d.net.payable)} tone={d.net.payable < 0 ? "good" : undefined} detail={d.net.payable < 0 ? "More input than output this month" : "GST on sales less input GST"} />
        <Stat label="Taxable sales" value={moneyShort(o.totals.taxable)} detail={o.cancelled ? `${plural(o.cancelled, "cancelled bill")} not counted` : "From issued bills"} />
      </StatGrid>
      <Card title="Sales by HSN" sub="Outward supplies: each bill's rows, at the rate on the row. Within the state CGST and SGST are half each; IGST across states." pad={false} className="jw-tablecard">
        <Table rows={o.hsn.map((h) => ({ ...h, id: `${h.hsn}-${h.rate}` }))} columns={hsnCols} caption="Sales by HSN" empty={<p className="lg-pad muted">No bills were issued in {d.month_label}. Bills count here once they're issued.</p>} />
        {o.hsn.length > 0 && (
          <p className="jw-tablefoot">
            <span>Taxable {money(o.totals.taxable)}</span>
            <span>CGST {money(o.totals.cgst)}</span>
            <span>SGST {money(o.totals.sgst)}</span>
            <span>IGST {money(o.totals.igst)}</span>
          </p>
        )}
      </Card>
      <div className="grid-2 jw-even">
        <Card title="B2B and B2C" sub="B2B is bills to customers with a GSTIN on the bill; the rest are B2C." pad={false}>
          <Table
            rows={[
              { ...o.b2b, id: "b2b", label: "With a GSTIN (B2B)" },
              { ...o.b2c, id: "b2c", label: "Everyone else (B2C)" },
            ]}
            columns={kindCols}
            caption="B2B and B2C"
          />
        </Card>
        <Card title="Refunds, for credit notes" sub="Online orders refunded this month. The GST in each is in proportion to its order.">
          {!d.parts.shop ? (
            <p className="muted">The online shop isn't switched on.</p>
          ) : d.refunds.items.length ? (
            <>
              <ul className="lg-lines">
                {d.refunds.items.map((r) => (
                  <li key={r.id}>
                    <span>
                      <Link to={linkTo("shoporder", r.order_id) ?? "/shop"}>{r.number}</Link>
                      <span className="muted small">
                        {" "}
                        {r.name}, {r.date_label}
                      </span>
                    </span>
                    <strong className="num">{money(r.amount)}</strong>
                  </li>
                ))}
              </ul>
              <p className="muted small">
                {money(d.refunds.taxable)} taxable and {money(d.refunds.tax)} GST in all.
              </p>
            </>
          ) : (
            <p className="muted">No refunds in {d.month_label}.</p>
          )}
        </Card>
      </div>
      {d.parts.purchases && (
        <Card title="Purchases by rate" sub="Inward supplies from received purchase bills. Input GST counts only on bills from suppliers with a good GSTIN." pad={false} className="jw-tablecard">
          <Table rows={d.inward.by_rate.map((r) => ({ ...r, id: String(r.rate) }))} columns={rateCols} caption="Purchases by rate" empty={<p className="lg-pad muted">No purchases were received in {d.month_label}.</p>} />
          {d.inward.not_claimable > 0 && <p className="lg-pad muted small">{money(d.inward.not_claimable)} of GST is on {plural(d.inward.no_gstin, "bill")} from suppliers without a good GSTIN, so it isn't counted as input.</p>}
        </Card>
      )}
      <Card title="The net" sub="What the month's records give. Your accountant adds any balance carried forward and anything not recorded here.">
        <KeyValues
          items={[
            ["GST on sales", money(o.totals.tax)],
            ["Less GST in refunds", money(d.refunds.tax)],
            ["Input GST to claim", money(d.net.input)],
            ["Net", <strong key="n">{money(d.net.payable)}</strong>],
          ]}
        />
      </Card>
      <Download href={`/api/jewellery/ledger/gst/csv?month=${d.month}`} why={`This summary for ${d.month_label} as a spreadsheet, to send to your accountant. The Export tab has the bill-by-bill files.`}>
        Download the GST summary
      </Download>
    </>
  );
}

export function ExportTab() {
  const boot = useBoot();
  const can = useCan();
  const [month, setMonth] = useState(monthOf(boot.today));
  const base = "/api/jewellery/ledger";
  const label = formatMonth(month);
  const last = lastDayOfMonth(month) > boot.today ? boot.today : lastDayOfMonth(month);
  return (
    <div className="jw-stack">
      <TabIntro>Files for your accountant for one month: spreadsheets, and Tally import files for the sales and purchase vouchers.</TabIntro>
      <Toolbar>
        <MonthPicker value={month} max={monthOf(boot.today)} onChange={setMonth} />
      </Toolbar>
      <div className="grid-2 jw-even">
        <Card title="Spreadsheets" sub="CSV files that open in Excel or Google Sheets.">
          <div className="jw-stack">
            <Download href={`${base}/gst/csv?month=${month}`} why={`The GST summary for ${label}: sales by HSN, B2B and B2C, refunds, purchases by rate and the net.`}>
              GST summary
            </Download>
            {can("billing") && (
              <Download href={`${base}/export/sales.csv?month=${month}`} why="Every issued bill, with the customer, GSTIN, taxable value and tax: what GSTR-1 is made from.">
                Sales register
              </Download>
            )}
            {can("billing") && (
              <Download href={`${base}/export/receipts.csv?month=${month}`} why="Every payment received, with its receipt, bill and way of paying.">
                Receipts
              </Download>
            )}
            <Download href={`${base}/daybook/csv?from=${month}-01&to=${last}`} why="Every payment in and out, with the running total.">
              Day book
            </Download>
          </div>
        </Card>
        <Card title="For Tally" sub="Import with Gateway of Tally, Import, Transactions. The ledgers are Tally's usual names (Sales Accounts, Output CGST); rename them in Tally if yours differ.">
          <div className="jw-stack">
            {can("billing") && (
              <Download href={`${base}/export/sales.xml?month=${month}`} icon="file" why="One sales voucher for each issued bill, with CGST, SGST or IGST.">
                Sales vouchers
              </Download>
            )}
            {can("purchases") && (
              <Download href={`${base}/export/purchases.xml?month=${month}`} icon="file" why="One purchase voucher for each received purchase bill, under its supplier.">
                Purchase vouchers
              </Download>
            )}
            <p className="muted small">Receipts aren't in the Tally files: enter them from the Receipts spreadsheet, or ask your accountant how they want them.</p>
          </div>
        </Card>
      </div>
    </div>
  );
}
