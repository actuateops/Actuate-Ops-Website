// An event's vendors (bookings, what's paid and what's left) and its money:
// the customer's invoices, payments to vendors, expenses and the margin.

import { useState } from "react";
import { Link, useNavigate } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { money, moneyShort, num } from "../../../shared/format.ts";
import { useCan } from "../../app/boot.tsx";
import { post } from "../../lib/api.ts";
import { useAction } from "../../lib/data.ts";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Button, Card, Empty, Note, Stat, StatGrid, Status, Table, type Column } from "../../components/ui.tsx";
import { Confirm, dueWords, expenseLabel, lower1, modeLabel, pct, shortDate, statusesOf, type Booking, type EventView, type Expense, type Inv, type Payout } from "./common.tsx";
import "./events.css";

const balanceOf = (b: Rec<Booking>) => Math.max(0, b.data.amount - (b.data.paid ?? 0));

// ---------- Vendors ----------

export function VendorsTab({ view, today }: { view: EventView; today: string }) {
  const can = useCan();
  const canBook = can("vendors", "edit");
  const canPay = can("billing", "edit");
  const [booking, setBooking] = useState(false);
  const [edit, setEdit] = useState<string | null>(null);
  const [pay, setPay] = useState<Rec<Booking> | null>(null);
  const all = [...view.money.bookings].sort((a, b) => (a.data.status === "cancelled" ? 1 : 0) - (b.data.status === "cancelled" ? 1 : 0));
  const live = all.filter((b) => b.data.status !== "cancelled");
  const agreed = live.reduce((s, b) => s + b.data.amount, 0);
  const paid = live.reduce((s, b) => s + (b.data.paid ?? 0), 0);

  const columns: Column<Rec<Booking>>[] = [
    {
      key: "vendor",
      label: "Vendor",
      render: (b) => (
        <Link className="table__link" to={`/vendors/${b.data.vendor_id}`}>
          {b.data.vendor_name}
        </Link>
      ),
    },
    { key: "for", label: "For", render: (b) => b.data.service },
    { key: "agreed", label: "Agreed", align: "end", render: (b) => <span className="num">{money(b.data.amount)}</span> },
    { key: "paid", label: "Paid", align: "end", render: (b) => <span className="num">{money(b.data.paid ?? 0)}</span>, wide: true },
    { key: "balance", label: "Balance", align: "end", render: (b) => (b.data.status === "cancelled" ? <span className="muted">Cancelled</span> : <span className="num">{money(balanceOf(b))}</span>) },
    {
      key: "due",
      label: "Balance due on",
      render: (b) =>
        balanceOf(b) > 0 && b.data.status !== "cancelled" && b.data.due_on ? (
          <span className="ev-due" data-late={b.data.due_on < today || undefined}>
            {dueWords(b.data.due_on, today)}
          </span>
        ) : (
          <span className="muted">{balanceOf(b) ? "Not set" : "Paid"}</span>
        ),
    },
    { key: "status", label: "Status", render: (b) => <Status options={statusesOf("booking")} value={b.data.status} /> },
  ];
  if (canPay || canBook)
    columns.push({
      key: "actions",
      label: "Actions",
      align: "end",
      render: (b) => (
        <span className="ev-rowactions">
          {canPay && balanceOf(b) > 0 && b.data.status !== "cancelled" && (
            <Button size="small" icon="rupee" onClick={() => setPay(b)}>
              Record a payment
            </Button>
          )}
          {canBook && (
            <Button size="small" variant="quiet" icon="edit" aria-label={`Change the booking with ${b.data.vendor_name}`} onClick={() => setEdit(b.id)}>
              Change
            </Button>
          )}
        </span>
      ),
    });

  return (
    <div className="ev-stack">
      <StatGrid count={3}>
        <Stat label="Agreed with vendors" value={moneyShort(agreed)} detail={`${num(live.length)} ${live.length === 1 ? "booking" : "bookings"}`} />
        <Stat label="Paid so far" value={moneyShort(paid)} detail={agreed ? `${pct(paid / agreed)} of what's agreed` : "Nothing agreed yet"} />
        <Stat label="Still to pay" value={moneyShort(agreed - paid)} tone={live.some((b) => balanceOf(b) > 0 && b.data.due_on && b.data.due_on < today) ? "warn" : undefined} detail={nextDue(live, today)} />
      </StatGrid>
      <Card
        title="Vendor bookings"
        sub="Who's booked for what, what's agreed and what's left to pay. The balance can't go below zero: a payment for more than is owed is refused."
        pad={false} className="ev-tablecard"
        actions={
          canBook && (
            <Button variant="primary" size="small" icon="plus" onClick={() => setBooking(true)}>
              Book a vendor
            </Button>
          )
        }
      >
        <Table
          rows={all}
          columns={columns}
          caption="Vendor bookings"
          empty={
            <Empty icon="store" title="No vendors booked yet">
              <p>{canBook ? "Book the venue, caterer, decorator and the rest with Book a vendor. Payments to them are recorded here too." : "Vendors booked for this event show here."}</p>
            </Empty>
          }
        />
      </Card>
      <RecordDialog entity="booking" open={booking} onClose={() => setBooking(false)} initial={{ event_id: view.event.id }} exclude={["event_id"]} title="Book a vendor" saveLabel="Save the booking" />
      <RecordDialog entity="booking" id={edit} open={!!edit} onClose={() => setEdit(null)} exclude={["event_id"]} title="Change this booking" />
      <RecordDialog
        entity="payout"
        open={!!pay}
        onClose={() => setPay(null)}
        initial={pay ? { booking_id: pay.id, date: today } : undefined}
        exclude={["booking_id", "vendor_name"]}
        title={pay ? `Pay ${pay.data.vendor_name}` : "Record a payment"}
        intro={pay ? `${pay.data.service}: ${money(balanceOf(pay))} still to pay of ${money(pay.data.amount)} agreed.` : undefined}
        saveLabel="Record the payment"
      />
    </div>
  );
}

function nextDue(bookings: Rec<Booking>[], today: string): string {
  const owed = bookings.filter((b) => balanceOf(b) > 0 && b.data.due_on).sort((a, b) => a.data.due_on.localeCompare(b.data.due_on));
  const first = owed[0];
  if (!first) return bookings.some((b) => balanceOf(b) > 0) ? "No due dates set" : "Nothing left to pay";
  return `Next: ${first.data.vendor_name}, ${lower1(dueWords(first.data.due_on, today))}`;
}

// ---------- Money ----------

export function MoneyTab({ view, today }: { view: EventView; today: string }) {
  const can = useCan();
  const nav = useNavigate();
  const toast = useToast();
  const canEdit = can("billing", "edit");
  const m = view.money;
  const [issuing, setIssuing] = useState<Rec<Inv> | null>(null);
  const [adding, setAdding] = useState(false);
  const [editExp, setEditExp] = useState<string | null>(null);
  const issue = useAction((id: string) => post<Rec<Inv>>(`/billing/invoices/${id}/issue`));

  const invoiceCols: Column<Rec<Inv>>[] = [
    { key: "number", label: "Number", render: (i) => i.data.number || "Draft" },
    {
      key: "what",
      label: "For",
      wide: true,
      render: (i) => {
        const items = i.data.items ?? [];
        return items.length ? `${items[0]!.desc}${items.length > 1 ? ` and ${items.length - 1} more` : ""}` : <span className="muted">No items yet</span>;
      },
    },
    {
      key: "due",
      label: "Due",
      render: (i) => {
        if (!i.data.due_date) return <span className="muted">Not set</span>;
        const open = i.data.status === "issued" || i.data.status === "part_paid";
        return (
          <span className="ev-due" data-late={(open && i.data.due_date < today) || undefined}>
            {open ? dueWords(i.data.due_date, today) : shortDate(i.data.due_date, today)}
          </span>
        );
      },
    },
    { key: "total", label: "Total", align: "end", render: (i) => <span className="num">{money(i.amount ?? 0)}</span> },
    { key: "status", label: "Status", render: (i) => <Status options={statusesOf("invoice")} value={i.data.status} /> },
  ];
  if (canEdit && m.invoices.some((i) => i.data.status === "draft"))
    invoiceCols.push({
      key: "issue",
      label: "To do",
      align: "end",
      render: (i) =>
        i.data.status === "draft" ? (
          <Button size="small" aria-label={`Issue the draft for ${money(i.amount ?? 0)}`} onClick={() => setIssuing(i)}>
            Issue
          </Button>
        ) : null,
    });

  const payoutCols: Column<Rec<Payout>>[] = [
    { key: "date", label: "Date", render: (p) => shortDate(p.data.date, today) },
    { key: "vendor", label: "Vendor", render: (p) => p.data.vendor_name },
    { key: "amount", label: "Amount", align: "end", render: (p) => <span className="num">{money(p.data.amount)}</span> },
    { key: "mode", label: "Paid by", render: (p) => modeLabel(p.data.mode) },
    { key: "ref", label: "Reference", wide: true, render: (p) => p.data.reference || <span className="muted">None</span> },
  ];

  const expenseCols: Column<Rec<Expense>>[] = [
    { key: "date", label: "Date", render: (x) => shortDate(x.data.date, today) },
    { key: "category", label: "Category", render: (x) => expenseLabel(x.data.category) },
    { key: "note", label: "What", render: (x) => x.data.note || <span className="muted">No note</span>, wide: true },
    { key: "amount", label: "Amount", align: "end", render: (x) => <span className="num">{money(x.data.amount)}</span> },
  ];

  return (
    <div className="ev-stack">
      <StatGrid count={4}>
        <Stat label="Contract value" value={moneyShort(m.contract)} detail={m.plannedCost !== null ? "From the accepted proposal, before GST" : m.contract ? "From the invoices, before GST" : "No proposal accepted yet"} />
        <Stat label="Received" value={moneyShort(m.received)} detail={m.dueFromCustomer ? `With GST. ${moneyShort(m.dueFromCustomer)} more due on invoices sent` : m.received ? "With GST. Nothing due right now" : "No payments yet"} />
        <Stat label="Owed to vendors" value={moneyShort(m.owedToVendors)} detail={`${moneyShort(m.paidOut)} paid of ${moneyShort(m.vendorCost)}`} />
        <Stat label="Margin" value={moneyShort(m.margin)} tone={m.margin < 0 ? "bad" : "good"} detail={m.marginPct !== null ? `${pct(m.marginPct)} after vendors and ${moneyShort(m.expenses)} of expenses` : "Shows once there's a contract value"} />
      </StatGrid>
      <Note tone="neutral" icon="rupee">
        Cash so far: <strong className="num">{money(m.cash)}</strong>, what the customer has paid less what's gone to vendors and on expenses.
      </Note>
      <Card title="Customer invoices" sub="One for each payment milestone. Issue a draft when it's due: it gets its number then, and can be sent from Money." pad={false} className="ev-tablecard">
        <Table
          rows={m.invoices}
          columns={invoiceCols}
          to={(i) => `/billing/${i.id}`}
          caption="Customer invoices"
          empty={
            <Empty icon="receipt" title="No invoices yet">
              <p>When the customer accepts a proposal, a draft invoice for each payment milestone appears here.</p>
            </Empty>
          }
        />
      </Card>
      <div className="ev-stack">
        <Card title="Vendor payments" sub="Recorded from the Vendors tab." pad={false} className="ev-tablecard">
          <Table
            rows={m.payouts}
            columns={payoutCols}
            caption="Payments to vendors"
            empty={
              <Empty icon="store" title="No payments to vendors yet">
                <p>Record one with Record a payment beside the booking, on the Vendors tab.</p>
              </Empty>
            }
          />
        </Card>
        <Card
          title="Expenses"
          sub="Travel, materials, staff food: whatever this event costs that isn't a vendor."
          pad={false} className="ev-tablecard"
          actions={
            canEdit && (
              <Button size="small" icon="plus" onClick={() => setAdding(true)}>
                Add expense
              </Button>
            )
          }
        >
          <Table
            rows={m.expensesList}
            columns={expenseCols}
            onOpen={canEdit ? (x) => setEditExp(x.id) : undefined}
            caption="Expenses"
            empty={
              <Empty icon="receipt" title="No expenses yet">
                <p>Add them as they happen so the margin stays right.</p>
              </Empty>
            }
          />
        </Card>
      </div>
      <Confirm
        open={!!issuing}
        onClose={() => setIssuing(null)}
        title="Issue this invoice?"
        confirmLabel="Issue the invoice"
        busy={issue.isPending}
        onConfirm={async () => {
          if (!issuing) return;
          try {
            const r = await issue.mutateAsync(issuing.id);
            toast(`Issued as ${r.data.number}`, "info", { label: "Open the invoice", run: () => nav(`/billing/${r.id}`) });
          } catch (err) {
            toast(err instanceof Error ? err.message : "Couldn't issue it.", "error");
          }
          setIssuing(null);
        }}
      >
        <p>
          {issuing ? `${money(issuing.amount ?? 0)} to ${issuing.data.party_name}. ` : ""}It gets the next invoice number and today's date, and can't be changed after that, only cancelled.
        </p>
      </Confirm>
      <RecordDialog entity="expense" open={adding} onClose={() => setAdding(false)} initial={{ event_id: view.event.id, date: today }} exclude={["event_id"]} title="Add an expense" saveLabel="Add the expense" />
      <RecordDialog entity="expense" id={editExp} open={!!editExp} onClose={() => setEditExp(null)} exclude={["event_id"]} title="Change this expense" />
    </div>
  );
}
