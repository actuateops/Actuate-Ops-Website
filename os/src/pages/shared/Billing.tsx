// Billing (Money, in Event OS): what's been billed and collected, what's
// overdue, every invoice and payment. A product can add tabs (Event OS:
// what's been paid to vendors, and expenses), a line for money paid out,
// its own wording, and who invoices are for (its entry's billing, in
// src/pages/<id>/product.tsx).

import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { entitiesIn, entity } from "../../../shared/entities.ts";
import { optionLabel } from "../../../shared/schema.ts";
import { addDays, formatDate, formatMonth } from "../../../shared/dates.ts";
import { money, moneyShort, num } from "../../../shared/format.ts";
import { get, post } from "../../lib/api.ts";
import { useAction, useApi } from "../../lib/data.ts";
import { useBoot, useCan, useProduct, useUi } from "../../app/boot.tsx";
import { Button, Card, Empty, ErrorNote, Loading, PageHead, Stat, StatGrid, Status, type Column } from "../../components/ui.tsx";
import { EntityList } from "../../components/EntityList.tsx";
import { Tabs } from "../../components/Tabs.tsx";
import { LineChart } from "../../components/Charts.tsx";
import { Dialog } from "../../components/Dialog.tsx";
import { RefPicker } from "../../components/fields.tsx";
import { useToast } from "../../components/Toast.tsx";
import type { InvoiceData } from "./InvoicePaper.tsx";

interface Summary {
  invoiced: number;
  collected: number;
  outstanding: number;
  openCount: number;
  overdue: { id: string; number: string; party_name: string; party_phone: string; date: string; due_date: string; due: number }[];
  overdueTotal: number;
  drafts: number;
  byMode: { mode: string; amount: number }[];
  months: { month: string; billed: number; collected: number; spent: number }[];
  weeks: { week: string; billed: number; collected: number; spent: number }[];
}

interface Point {
  key: string;
  label: string;
  long: string;
  billed: number;
  collected: number;
  spent: number;
}

/** Months when there's history to show; weeks when there's only a little. Empty lead-in is left out. */
/** The latest point is usually the week or month still running: say so, so a low figure doesn't read as a fall. */
function chartPoints(s: Summary, today: string): { points: Point[]; by: "month" | "week" } {
  const has = (x: { billed: number; collected: number; spent: number }) => x.billed > 0 || x.collected > 0 || x.spent > 0;
  const trim = <T extends { billed: number; collected: number; spent: number }>(xs: T[]) => xs.slice(Math.max(0, Math.min(xs.findIndex(has), xs.length - 2)));
  if (s.months.filter(has).length >= 4)
    return { by: "month", points: trim(s.months).map((m) => ({ key: m.month, label: formatMonth(m.month).slice(0, 3), long: m.month === today.slice(0, 7) ? "This month so far" : formatMonth(m.month), billed: m.billed, collected: m.collected, spent: m.spent })) };
  return { by: "week", points: trim(s.weeks).map((w) => ({ key: w.week, label: formatDate(w.week, { noYear: true }), long: w.week <= today && today <= addDays(w.week, 6) ? "This week so far" : `Week of ${formatDate(w.week)}`, billed: w.billed, collected: w.collected, spent: w.spent })) };
}

/** The kind of record invoices are for on this install (patients, clients...), or null when a name is typed. */
function usePartyEntity(): string | null {
  const p = useProduct();
  const ui = useUi();
  const party = ui.billing.party ?? p.customer.entity;
  return party && entitiesIn(p.id).includes(party) ? party : null;
}

export function Billing() {
  const p = useProduct();
  const ui = useUi();
  const spent = ui.billing.spent;
  const boot = useBoot();
  const can = useCan();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") ?? "invoices";
  const [newInvoice, setNewInvoice] = useState(false);
  const s = useApi<Summary>("/billing/summary");
  const title = p.nav.find((n) => n.module === "billing")?.label ?? "Billing";
  const statuses = entity("invoice")!.statuses;
  const invoiceCols: Column<Rec<InvoiceData>>[] = [
    { key: "number", label: "Number", render: (r) => r.data.number || <span className="muted">Draft</span> },
    { key: "party", label: "Billed to", render: (r) => r.data.party_name },
    { key: "date", label: "Date", render: (r) => formatDate(r.data.date, { noYear: r.data.date?.slice(0, 4) === boot.today.slice(0, 4) }) },
    { key: "total", label: "Total", align: "end", render: (r) => <span className="num">{money(r.amount)}</span> },
    { key: "paid", label: "Paid", align: "end", wide: true, render: (r) => <span className="num">{money(r.data.paid ?? 0)}</span> },
    { key: "status", label: "Status", render: (r) => <Status options={statuses} value={r.data.status} /> },
  ];
  const tabs = [
    { id: "invoices", label: "Invoices", panel: <EntityList<InvoiceData> entity="invoice" columns={invoiceCols} to={(r) => `/billing/${r.id}`} empty={<Empty icon="receipt" title="No invoices yet" />} /> },
    { id: "payments", label: "Payments received", panel: <EntityList entity="payment" statusFilter={false} empty={<Empty icon="rupee" title="No payments yet" />} /> },
    ...(ui.billing.tabs ?? []),
  ];
  return (
    <>
      <PageHead
        title={title}
        sub={ui.billing.sub ?? `What's been billed and collected, and what ${p.customer.many} still owe.`}
        actions={
          can("billing", "edit") && (
            <Button variant="primary" icon="plus" onClick={() => setNewInvoice(true)}>
              New invoice
            </Button>
          )
        }
      />
      {s.isLoading ? (
        <Loading />
      ) : s.error ? (
        <ErrorNote error={s.error} retry={() => void s.refetch()} />
      ) : (
        <>
          <StatGrid count={4}>
            <Stat label="Billed this month" value={moneyShort(s.data!.invoiced)} detail={s.data!.drafts ? `${num(s.data!.drafts)} drafts not issued yet` : "Issued invoices"} />
            <Stat label="Collected this month" value={moneyShort(s.data!.collected)} detail={s.data!.byMode.length ? s.data!.byMode.map((m) => `${optionLabel(entity("payment")!.fields.find((f) => f.key === "mode")!.options, m.mode)} ${moneyShort(m.amount)}`).join(" · ") : "No payments yet"} />
            <Stat label="Still to collect" value={moneyShort(s.data!.outstanding)} detail={`On ${num(s.data!.openCount)} ${s.data!.openCount === 1 ? "invoice" : "invoices"}`} />
            <Stat label="Overdue" value={moneyShort(s.data!.overdueTotal)} tone={s.data!.overdue.length ? "bad" : undefined} detail={s.data!.overdue.length ? `${num(s.data!.overdue.length)} past their due date` : "Nothing overdue"} />
          </StatGrid>
          <div className="grid-3">
            <Card>
              {(() => {
                const c = chartPoints(s.data!, boot.today);
                return (
                  <LineChart
                    title="Billed and collected"
                    subtitle={c.by === "month" ? "Month by month" : "Week by week, Monday to Sunday"}
                    points={c.points}
                    series={[
                      { key: "billed", label: "Billed", value: (m) => m.billed, cls: "line--brand" },
                      { key: "collected", label: "Collected", value: (m) => m.collected, cls: "line--second" },
                      ...(spent ? [{ key: "spent", label: spent, value: (m: Point) => m.spent, cls: "line--third" }] : []),
                    ]}
                    xLabel={(m) => m.label}
                    yFormat={(v) => moneyShort(v)}
                    readout={(m) => (
                      <>
                        <strong>{m.long}</strong> billed {money(m.billed)}, collected {money(m.collected)}
                        {spent ? `, ${spent.toLowerCase()} ${money(m.spent)}` : ""}
                      </>
                    )}
                    summary={`Money billed and collected ${c.by === "month" ? "each month" : "each week"}.`}
                  />
                );
              })()}
            </Card>
            <Overdue rows={s.data!.overdue} />
          </div>
        </>
      )}
      <Tabs label="Records" value={tab} onChange={(t) => setParams(t === "invoices" ? {} : { tab: t }, { replace: true })} tabs={tabs} />
      {newInvoice && <NewInvoice onClose={() => setNewInvoice(false)} />}
    </>
  );
}

function Overdue({ rows }: { rows: Summary["overdue"] }) {
  const toast = useToast();
  const can = useCan();
  const remind = useAction((id: string) => post(`/billing/invoices/${id}/send`));
  return (
    <Card title="Overdue" sub="Past their due date, oldest first.">
      {!rows.length ? (
        <p className="muted">Nothing is overdue.</p>
      ) : (
        <ul className="list">
          {rows.slice(0, 8).map((r) => (
            <li key={r.id}>
              <div className="list__main">
                <Link to={`/billing/${r.id}`} className="list__title">
                  {r.party_name}
                </Link>
                <span className="list__sub">
                  {r.number} · <span className="nowrap">due {formatDate(r.due_date || r.date, { noYear: true })}</span>
                </span>
              </div>
              <div className="list__end">
                <span className="num">{money(r.due)}</span>
                {can("billing", "edit") && r.party_phone && (
                  <Button size="small" variant="quiet" icon="send" busy={remind.isPending && remind.variables === r.id} onClick={() => void remind.mutateAsync(r.id).then(() => toast(`Sent to ${r.party_name}`), (e: unknown) => toast(e instanceof Error ? e.message : "Couldn't send it.", "error"))}>
                    Remind
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {rows.length > 8 && <p className="muted small">And {rows.length - 8} more in the list below.</p>}
    </Card>
  );
}

export function NewInvoice({ onClose, preset }: { onClose: () => void; preset?: { id: string; title: string } }) {
  const p = useProduct();
  const boot = useBoot();
  const nav = useNavigate();
  const party = usePartyEntity();
  const [who, setWho] = useState(preset?.id ?? "");
  const [name, setName] = useState(preset?.title ?? "");
  const [error, setError] = useState<string | null>(null);
  const create = useAction(async () => {
    const data: Record<string, unknown> = { party_entity: party ?? "", date: boot.today, items: [] };
    if (who && party) {
      const r = await get<Rec<Record<string, unknown>>>(`/r/${party}/${who}`);
      const gstins = r.data.gstins as { gstin: string }[] | undefined;
      Object.assign(data, { party_id: r.id, party_name: r.title, party_phone: r.data.phone ?? "", party_gstin: (r.data.gstin as string) || gstins?.[0]?.gstin || "", party_address: r.data.address ?? "" });
    } else data.party_name = name;
    return post<Rec>("/r/invoice", data);
  });
  return (
    <Dialog open onClose={onClose} title="New invoice" size="small">
      <form
        className="dialog__body"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!who && !name.trim()) return setError(party ? `Choose the ${p.customer.one}, or type a name.` : "Type who it's for.");
          try {
            const r = await create.mutateAsync(undefined);
            onClose();
            nav(`/billing/${r.id}`);
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't make it.");
          }
        }}
      >
        <p className="muted">It starts as a draft you can change. It gets its number when you issue it.</p>
        {party ? (
          <>
            <div className="field">
              <label htmlFor="ni-who" className="field__label">
                Billed to
              </label>
              <RefPicker id="ni-who" entity={party} value={who} onChange={(id, t) => (setWho(id), setName(t))} placeholder={`Search ${p.customer.many}`} autoFocus />
            </div>
            {!who && (
              <div className="field">
                <label htmlFor="ni-name" className="field__label">
                  Or type a name
                </label>
                <input id="ni-name" value={name} onChange={(e) => setName(e.target.value)} />
                <p className="field__hint">For someone who isn't in your records.</p>
              </div>
            )}
          </>
        ) : (
          <div className="field">
            <label htmlFor="ni-name" className="field__label">
              Billed to
            </label>
            <input id="ni-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            <p className="field__hint">The {p.customer.one}'s name, as it should appear on the invoice.</p>
          </div>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={create.isPending}>
            Start the invoice
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

