// One supplier: what the studio owes them in money and in metal, a
// statement for any dates (what was owed before, each bill and payment, the
// balance after each), their purchases, payments and metal movements.
import { useState } from "react";
import { Link, useParams } from "react-router";
import { money, moneyShort, num, phone, plural } from "../../../../../shared/format.ts";
import { useCan } from "../../../../app/boot.tsx";
import { qs } from "../../../../lib/api.ts";
import { useApi } from "../../../../lib/data.ts";
import { RecordDialog } from "../../../../components/RecordDialog.tsx";
import { Field } from "../../../../components/fields.tsx";
import { Badge, Button, ButtonLink, Card, Empty, ErrorNote, KeyValues, Loading, More, Note, PageHead, Stat, StatGrid, Table, type Column } from "../../../../components/ui.tsx";
import { PayDialog, type PayTarget } from "./dialogs.tsx";
import { metalWords } from "./Purchases.tsx";
import type { PurchaseRow, StatementLine, SupplierPageData } from "./types.ts";
import "../../jewellery.css";
import "./purchases.css";

export function SupplierPage() {
  const { id = "" } = useParams();
  const can = useCan();
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const q = useApi<SupplierPageData>(`/jewellery/purchases/suppliers/${id}${qs(range ?? {})}`, { placeholderData: (prev) => prev });
  const [paying, setPaying] = useState<PayTarget | null>(null);
  const [editing, setEditing] = useState(false);
  const back = { to: "/purchases?tab=suppliers", label: "Suppliers" };
  if (q.isLoading)
    return (
      <>
        <PageHead title="Supplier" back={back} />
        <Loading />
      </>
    );
  if (q.error || !q.data)
    return (
      <>
        <PageHead title="Supplier" back={back} />
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );
  const d = q.data;
  const s = d.supplier.data;
  const edit = can("purchases", "edit");
  const st = d.statement;
  const purchaseCols: Column<PurchaseRow>[] = [
    { key: "number", label: "Purchase", render: (r) => <span className="nowrap">{r.number}</span> },
    { key: "bill", label: "Their bill", render: (r) => r.bill_no || "–" },
    { key: "date", label: "Date", render: (r) => <span className="nowrap">{r.date_label}</span> },
    { key: "what", label: "What", wide: true, render: (r) => r.items_label },
    { key: "total", label: "Total", align: "end", render: (r) => <span className="num">{money(r.total)}</span> },
    { key: "owed", label: "Owed", align: "end", render: (r) => (r.status === "draft" || r.status === "cancelled" ? <span className="muted">–</span> : <span className="pu-owed"><span className="num">{r.owed ? money(r.owed) : "Nothing"}</span>{r.metal_owed.length > 0 && <span className="muted small">{metalWords(r.metal_owed)}</span>}</span>) },
    { key: "status", label: "Status", render: (r) => <Badge tone={r.overdue ? "warn" : r.tone}>{r.overdue ? `${plural(r.days_late, "day")} late` : r.status_label}</Badge> },
  ];
  const stmtCols: Column<StatementLine>[] = [
    { key: "date", label: "Date", render: (l) => <span className="nowrap">{l.date_label}</span> },
    { key: "what", label: "What", render: (l) => <Link to={`/purchases/${l.purchase_id}`}>{l.what}</Link> },
    { key: "debit", label: "Billed", align: "end", render: (l) => <span className="num">{l.debit ? money(l.debit) : ""}</span> },
    { key: "credit", label: "Paid", align: "end", render: (l) => <span className="num">{l.credit ? money(l.credit) : ""}</span> },
    { key: "balance", label: "Owed after", align: "end", render: (l) => <span className="num">{money(l.balance)}</span> },
  ];
  return (
    <>
      <PageHead
        back={back}
        title={s.name}
        sub={[d.row.kind_label, s.contact, s.phone ? phone(s.phone) : "", d.row.gst.state ? `GST registered in ${d.row.gst.state}` : ""].filter(Boolean).join(" · ")}
        actions={
          edit && (
            <>
              <Button variant="quiet" icon="edit" onClick={() => setEditing(true)}>
                Change details
              </Button>
              <ButtonLink to={`/purchases/new?supplier=${d.supplier.id}`} icon="download">
                Enter a purchase
              </ButtonLink>
              {d.balance.owed > 0 && (
                <Button variant="primary" icon="rupee" onClick={() => setPaying({ kind: "supplier", id: d.supplier.id, name: s.name, owed: d.balance.owed })}>
                  Record a payment
                </Button>
              )}
            </>
          )
        }
      />
      {!s.gstin ? <Note tone="warn">No GSTIN on file, so the GST on their bills can't be claimed back. Add it under Change details.</Note> : !d.row.gst.ok ? <Note tone="warn">Their GSTIN doesn't check out: {d.row.gst.problem}</Note> : null}
      <StatGrid count={4}>
        <Stat label="Owed to them" value={moneyShort(d.balance.owed)} detail={d.row.open_bills ? `On ${plural(d.row.open_bills, "bill")}` : "Every bill is paid"} />
        <Stat label="Overdue" value={moneyShort(d.balance.overdue)} tone={d.balance.overdue ? "warn" : "good"} detail={d.row.overdue_bills ? `${plural(d.row.overdue_bills, "bill")} past the due date` : d.row.next_due ? `Next due ${d.row.next_due_label}` : "Nothing due"} />
        <Stat label="Metal owed" value={d.balance.metal.length ? metalWords(d.balance.metal) : "None"} detail={d.balance.metal.length ? "On metal terms, to give back" : "Nothing on metal terms"} />
        <Stat label="Pays within" value={`${num(d.row.terms_days)} days`} detail="From each bill's date" />
      </StatGrid>
      <Card
        title="Statement"
        sub="What was owed at the start, each bill and payment in the dates chosen, and what was owed after each. Change the dates to see a month, a quarter or the year."
        pad={false}
        className="jw-tablecard"
      >
        <form
          className="pu-range"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            setRange({ from: String(f.get("from")), to: String(f.get("to")) });
          }}
        >
          <Field label="From" id="st-from">
            <input id="st-from" name="from" type="date" defaultValue={st.from} max={d.today} required />
          </Field>
          <Field label="To" id="st-to">
            <input id="st-to" name="to" type="date" defaultValue={st.to} max={d.today} required />
          </Field>
          <Button type="submit" icon="refresh">
            Show these dates
          </Button>
        </form>
        <p className="pu-stmt-edge">
          <span>Owed at the start</span>
          <strong className="num">{money(st.opening)}</strong>
        </p>
        <Table rows={st.lines} columns={stmtCols} caption={`Statement for ${s.name}`} empty={<p className="muted pu-pad">No bills or payments in these dates.</p>} />
        <p className="pu-stmt-edge">
          <span>
            Owed at the end <span className="muted small">(billed {money(st.bought)}, paid {money(st.paid)})</span>
          </span>
          <strong className="num">{money(st.closing)}</strong>
        </p>
      </Card>
      <Card title="Purchases" sub="Newest first." pad={false} className="jw-tablecard">
        <Table
          rows={d.purchases}
          columns={purchaseCols}
          to={(r) => `/purchases/${r.id}`}
          caption={`Purchases from ${s.name}`}
          empty={
            <Empty icon="download" title="Nothing bought yet" action={edit ? <ButtonLink to={`/purchases/new?supplier=${d.supplier.id}`} variant="primary" icon="download">Enter a purchase</ButtonLink> : undefined}>
              <p>Enter their bills as they come in, and what's owed to them shows here.</p>
            </Empty>
          }
        />
      </Card>
      <div className="grid-2 jw-even">
        <Card title="Payments" sub={d.payments.length ? "Newest first." : undefined}>
          {d.payments.length ? (
            <ul className="pu-paylist">
              {d.payments.map((x) => (
                <li key={x.id}>
                  <span>
                    <strong className="num">{money(x.amount)}</strong> by {x.mode_label.toLowerCase()} on <Link to={`/purchases/${x.purchase_id}`}>{x.number}</Link>
                    {x.reference ? <span className="muted small">, {x.reference}</span> : null}
                  </span>
                  <span className="muted small nowrap">{x.date_label}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">No payments yet. Record a payment and it goes against their oldest bill first.</p>
          )}
        </Card>
        <Card title="Metal" sub="Bullion taken on metal terms, and fine metal given back against it.">
          {d.metal.length ? (
            <ul className="pu-paylist">
              {d.metal.map((m) => (
                <li key={m.id}>
                  <span>
                    <strong className="num">{m.weight_label}</strong> of {m.label} {m.kind === "taken" ? "taken" : "given back"} on <Link to={`/purchases/${m.purchase_id}`}>{m.number}</Link>
                    {m.note ? <span className="muted small">, {m.note}</span> : null}
                  </span>
                  <span className="muted small nowrap">{m.date_label}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">No metal on metal terms with them.</p>
          )}
        </Card>
      </div>
      <More>
        <Card title="Details">
          <KeyValues
            items={[
              ["GSTIN", s.gstin ? <code>{s.gstin}</code> : "None on file"],
              ["PAN", s.pan ? <code>{s.pan}</code> : null],
              ["Email", s.email],
              ["Address", s.address],
              ["Notes", s.notes],
            ]}
          />
        </Card>
      </More>
      <PayDialog target={paying} onClose={() => setPaying(null)} />
      <RecordDialog entity="supplier" id={d.supplier.id} open={editing} onClose={() => setEditing(false)} title={`Change ${s.name}`} />
    </>
  );
}
