// Jewellery bills. A bill is made from pieces in the catalogue and other
// jewellery priced with the calculator, at today's rate; it's a draft
// invoice in Billing with one set of rows a piece (metal, wastage, making,
// stones, hallmarking). Its page shows the PAN and cash checks before it's
// issued, and takes payments in money, old gold or a savings plan. The
// shared invoice page prints it, sends it on WhatsApp and shares its UPI
// link.

import { BillPointsCard } from "./erp/marketing/Points.tsx";
import type { BillPoints } from "./erp/marketing/types.ts";
import { useEffect, useId, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { money, moneyShort } from "../../../shared/format.ts";
import { CATEGORIES, PLAN_STATUSES, SALE_SOURCES } from "../../../shared/products/jewellery/entities.ts";
import type { Breakdown } from "../../../shared/products/jewellery/pricing.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { del, patch, post, qs } from "../../lib/api.ts";
import { useAction, useApi, useList, useRec } from "../../lib/data.ts";
import { ConfirmDialog, Dialog } from "../../components/Dialog.tsx";
import { EntityList } from "../../components/EntityList.tsx";
import { Field, MoneyInput, RefPicker, Select } from "../../components/fields.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, ButtonLink, Card, Empty, ErrorNote, Explained, Loading, Note, PageHead, SearchBox, Status, Table, type Column } from "../../components/ui.tsx";
import { entity } from "../../../shared/entities.ts";
import { PieceImage } from "./art.tsx";
import { CalcFields, CalcResult, priceBody, usePrice, type CalcInput } from "./calc.tsx";
import { BreakdownView, Code, dayLabel, g3, labelOf, pLabel, useJwSettings, type BillChecks, type Cust, type Inv, type OldGold, type Pay, type PlanView } from "./common.tsx";
import type { PieceRow } from "./Catalogue.tsx";
import { StoreCode, useStorePick, useStores, type StoreLite } from "./erp/branches/storeKit.tsx";
import "./jewellery.css";

const BLANK: CalcInput = { purity: "k22", net: null, category: "ring", style: "studio", making_kind: "default", making_pct: null, making_amount: null, wastage: null, stones: [], hallmark_pieces: 1, own_metal: false };

type Line = { key: string; kind: "piece"; pieceId: string } | { key: string; kind: "custom"; desc: string; input: CalcInput };

const newKey = () => Math.random().toString(36).slice(2, 10);

// ---------- Making a bill ----------

export function NewBill() {
  const boot = useBoot();
  const nav = useNavigate();
  const toast = useToast();
  const loc = useLocation();
  const id = useId();
  const s = useJwSettings().data?.settings;
  const start = (loc.state ?? {}) as { line?: CalcInput; pieceId?: string; customerId?: string };
  const [customer, setCustomer] = useState(start.customerId ?? "");
  const [lines, setLines] = useState<Line[]>(() => [...(start.pieceId ? [{ key: newKey(), kind: "piece" as const, pieceId: start.pieceId }] : []), ...(start.line ? [{ key: newKey(), kind: "custom" as const, desc: "", input: start.line }] : [])]);
  const [totals, setTotals] = useState<Record<string, number | null>>({});
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const cust = useRec<Cust>("customer", customer || null);
  // Stores module, two stores or more: the store the bill is made at (this device's store, else the main one).
  const stores = useStores();
  const [picked] = useStorePick(stores);
  const [chosenStore, setStore] = useState("");
  const store = stores.on ? chosenStore || (stores.open.some((x) => x.id === picked) ? picked : "") || stores.main?.id || "" : "";
  const total = lines.reduce((sum, l) => sum + (totals[l.key] ?? 0), 0);
  const pending = lines.some((l) => totals[l.key] === undefined || totals[l.key] === null);
  const panLimit = s?.pan_limit ?? 20_000_000;
  const c = cust.data?.data;
  const panOnFile = !!c && (!!c.pan || c.form60);
  const make = useAction(() =>
    post<{ invoice: Rec<Inv> }>("/jewellery/bills", {
      customer_id: customer,
      notes,
      ...(store ? { branch_id: store } : {}),
      lines: lines.map((l) =>
        l.kind === "piece"
          ? { piece_id: l.pieceId }
          : { desc: l.desc.trim(), category: l.input.category, style: l.input.style, purity: l.input.purity, net: l.input.net, making_kind: l.input.making_kind, making_pct: l.input.making_pct, making_amount: l.input.making_amount, wastage: l.input.wastage, stones: priceBody(l.input)?.stones ?? [], hallmark_pieces: l.input.hallmark_pieces, own_metal: l.input.own_metal },
      ),
    }),
  );
  const setTotal = (key: string, v: number | null) => setTotals((t) => (t[key] === v ? t : { ...t, [key]: v }));
  return (
    <>
      <PageHead
        back={{ to: "/billing", label: "Billing" }}
        title="Make a jewellery bill"
        sub="Pieces from the catalogue and anything else priced with the calculator, at today's rate. It's saved as a draft: check it, then issue it on the next page, where the PAN and cash checks are."
      />
      <div className="grid-3 jw-billmake">
        <div className="jw-stack">
          <Card title="Who it's for">
            <Field label="Customer" id={`${id}-c`} required hint="Search by name or mobile. Add new customers in Customers first.">
              <RefPicker id={`${id}-c`} entity="customer" value={customer} onChange={(x) => setCustomer(x)} describedBy={`${id}-c-hint`} autoFocus={!customer} />
            </Field>
            {c && (
              <p className="muted small jw-gap-top">
                {c.pan ? (
                  <>
                    PAN on file: <Code value={c.pan} what="PAN" plain />
                  </>
                ) : c.form60 ? (
                  "Form 60 on file (no PAN)."
                ) : (
                  "No PAN on file."
                )}{" "}
                <Link to={`/customers/${customer}`}>Open their record</Link>
              </p>
            )}
            {stores.on && (
              <div className="jw-subsection">
                <Field label="Store" id={`${id}-st`} hint="Where the bill is made. Its sales count at this store in the reports.">
                  <Select id={`${id}-st`} value={store} options={stores.open.map((x) => ({ value: x.id, label: x.name }))} onChange={setStore} required describedBy={`${id}-st-hint`} />
                </Field>
              </div>
            )}
          </Card>
          {lines.map((l, i) =>
            l.kind === "piece" ? (
              <PieceLine key={l.key} n={i + 1} pieceId={l.pieceId} customerId={customer} storeId={store} onTotal={(v) => setTotal(l.key, v)} onRemove={() => setLines(lines.filter((x) => x.key !== l.key))} />
            ) : (
              <CustomLine key={l.key} n={i + 1} line={l} today={boot.today} onChange={(next) => setLines(lines.map((x) => (x.key === l.key ? next : x)))} onTotal={(v) => setTotal(l.key, v)} onRemove={() => setLines(lines.filter((x) => x.key !== l.key))} />
            ),
          )}
          <Card title={lines.length ? "Add another" : "What's on the bill"} sub={lines.length ? undefined : "Add pieces from the catalogue, or other jewellery priced by weight."}>
            <PiecePicker customerId={customer} taken={lines.flatMap((l) => (l.kind === "piece" ? [l.pieceId] : []))} onPick={(pid) => setLines([...lines, { key: newKey(), kind: "piece", pieceId: pid }])} />
            <div className="jw-subsection">
              <Explained why="For a piece that isn't in the catalogue: a custom piece, or one made from the customer's own gold. It's priced by the calculator at today's rate.">
                {(db) => (
                  <Button icon="plus" aria-describedby={db} onClick={() => setLines([...lines, { key: newKey(), kind: "custom", desc: "", input: BLANK }])}>
                    Add other jewellery
                  </Button>
                )}
              </Explained>
            </div>
          </Card>
        </div>
        <aside className="jw-stack jw-sticky" aria-label="The bill">
          <Card title="The bill">
            <div className="jw-billside">
              {lines.length ? (
                <>
                  <dl className="jw-sums">
                    {lines.map((l, i) => (
                      <div key={l.key}>
                        <dt>
                          {i + 1}. {l.kind === "custom" ? l.desc || "Other jewellery" : "A piece from the catalogue"}
                        </dt>
                        <dd className="num">{totals[l.key] ? money(totals[l.key]) : "–"}</dd>
                      </div>
                    ))}
                    <div className="jw-sums__total">
                      <dt>Total with GST</dt>
                      <dd className="num">{money(total)}</dd>
                    </div>
                  </dl>
                  {total > panLimit && (
                    <Note tone={panOnFile ? "good" : "warn"} icon="shield">
                      {panOnFile ? `Above ${moneyShort(panLimit)}: their ${c?.pan ? "PAN" : "Form 60"} is on file, as the bill needs.` : `Above ${moneyShort(panLimit)}, the bill needs the customer's PAN or Form 60 before it's issued. You can add it on the next page.`} Cash of {moneyShort(s?.cash_limit ?? 20_000_000)} or more can't be taken on one bill.
                    </Note>
                  )}
                </>
              ) : (
                <p className="muted">Nothing on it yet.</p>
              )}
              <Field label="Notes on the bill (optional)" id={`${id}-n`}>
                <textarea id={`${id}-n`} rows={2} value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} />
              </Field>
              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}
              <Button
                variant="primary"
                icon="receipt"
                busy={make.isPending}
                onClick={async () => {
                  setError(null);
                  if (!customer) return setError("Choose the customer first.");
                  if (!lines.length) return setError("Add a piece to the bill.");
                  const unnamed = lines.find((l) => l.kind === "custom" && !l.desc.trim());
                  if (unnamed) return setError("Give each piece of other jewellery a description, like 22K gold chain.");
                  if (pending) return setError("Wait for every line's price, or fix the line that has a problem.");
                  try {
                    const r = await make.mutateAsync(undefined);
                    toast("Draft bill made. Check it and issue it.");
                    nav(`/bills/${r.invoice.id}`);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Couldn't make the bill.");
                  }
                }}
              >
                Make the draft bill
              </Button>
              <p className="muted small">Pieces from the catalogue are held for the customer while the bill is a draft.</p>
            </div>
          </Card>
        </aside>
      </div>
    </>
  );
}

function PiecePicker({ customerId, taken, onPick }: { customerId: string; taken: string[]; onPick: (id: string) => void }) {
  const [text, setText] = useState("");
  const q = useApi<{ items: PieceRow[] }>(text.trim().length >= 2 ? `/jewellery/pieces${qs({ q: text.trim(), status: "in_stock,reserved", limit: 8 })}` : null);
  const items = (q.data?.items ?? []).filter((p) => !taken.includes(p.id));
  return (
    <div className="jw-picker">
      <SearchBox value={text} onChange={setText} placeholder="Find a piece by name, tag or HUID" label="Find a piece in the catalogue" />
      {text.trim().length >= 2 &&
        (q.isLoading ? (
          <Loading label="Searching" />
        ) : items.length ? (
          <ul className="jw-picker__list">
            {items.map((p) => {
              const held = p.data.status === "reserved" && p.data.reserved_for && p.data.reserved_for !== customerId;
              return (
                <li key={p.id}>
                  <button type="button" className="jw-picker__item" disabled={!!held} onClick={() => (onPick(p.id), setText(""))}>
                    <PieceImage photo={p.data.photo} category={p.data.category} purity={p.data.purity} stone={p.data.stones?.[0]?.type} name={p.data.name} />
                    <span className="jw-picker__text">
                      <strong>{p.data.name}</strong>
                      <span className="muted small">
                        {p.data.tag} · {pLabel(p.data.purity)} · {p.net_label}
                        {held ? ` · held for ${p.data.reserved_name}` : ""}
                      </span>
                    </span>
                    <span className="num">{p.price.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="muted small">No piece for sale matches "{text.trim()}".</p>
        ))}
    </div>
  );
}

function PieceLine({ n, pieceId, customerId, storeId, onTotal, onRemove }: { n: number; pieceId: string; customerId: string; storeId?: string; onTotal: (v: number | null) => void; onRemove: () => void }) {
  const boot = useBoot();
  const q = useApi<{ piece: Rec<PieceRow["data"]>; breakdown: Breakdown; rates: { date: string; today: boolean }; store?: StoreLite | null; on_the_way?: { number: string; to: StoreLite | null } | null }>(`/jewellery/pieces/${pieceId}`);
  const total = q.data?.breakdown.total ?? null;
  useEffect(() => onTotal(total), [total]); // eslint-disable-line react-hooks/exhaustive-deps
  const p = q.data?.piece;
  const held = p && p.data.status === "reserved" && p.data.reserved_for && customerId && p.data.reserved_for !== customerId;
  return (
    <Card
      title={p ? `${n}. ${p.data.name}` : `${n}. A piece`}
      sub={p ? `${p.data.tag} · ${labelOf(CATEGORIES, p.data.category)} · ${pLabel(p.data.purity)}, ${g3(p.data.net)} net` : undefined}
      actions={
        <Button size="small" variant="quiet" icon="close" onClick={onRemove}>
          Take it off
        </Button>
      }
    >
      {q.isLoading ? (
        <Loading />
      ) : q.error || !q.data ? (
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      ) : (
        <>
          {p?.data.status === "sold" && <Note tone="bad">This piece is already sold.</Note>}
          {held && <Note tone="warn">It's held for {p!.data.reserved_name}. Put it back in stock on its page to bill it to someone else.</Note>}
          {q.data.on_the_way && <Note tone="bad">It's on the way to {q.data.on_the_way.to?.name ?? "another store"} on transfer {q.data.on_the_way.number}, so it can't be billed until it's received there.</Note>}
          {!q.data.on_the_way && storeId && q.data.store && q.data.store.id !== storeId && <Note tone="warn">This piece is at {q.data.store.name}, not the store this bill is made at.</Note>}
          <BreakdownView b={q.data.breakdown} caption={`Price of ${p?.data.name}`} compact rateLine={<>{q.data.breakdown.purity_label} at <strong>{q.data.breakdown.rate_label}</strong>, {q.data.rates.today ? "today's rate" : `the rate of ${dayLabel(q.data.rates.date, boot.today)}`}</>} />
        </>
      )}
    </Card>
  );
}

function CustomLine({ n, line, today, onChange, onTotal, onRemove }: { n: number; line: Extract<Line, { kind: "custom" }>; today: string; onChange: (l: Line) => void; onTotal: (v: number | null) => void; onRemove: () => void }) {
  const id = useId();
  const q = usePrice(priceBody(line.input));
  const total = priceBody(line.input) ? (q.data?.breakdown.total ?? null) : null;
  useEffect(() => onTotal(total), [total]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Card
      title={`${n}. ${line.desc || "Other jewellery"}`}
      sub="Priced by the calculator at today's rate."
      actions={
        <Button size="small" variant="quiet" icon="close" onClick={onRemove}>
          Take it off
        </Button>
      }
    >
      <Field label="Description on the bill" id={`${id}-d`} required>
        <input id={`${id}-d`} value={line.desc} maxLength={120} placeholder="22K gold chain" onChange={(e) => onChange({ ...line, desc: e.target.value })} />
      </Field>
      <div className="jw-linecalc">
        <CalcFields value={line.input} onChange={(input) => onChange({ ...line, input })} compact idPrefix={id} />
        <CalcResult input={line.input} today={today} title="This line" />
      </div>
    </Card>
  );
}

// ---------- A bill ----------

interface SaleLine {
  id: string;
  desc: string;
  source: string;
  piece_id: string;
  order_id: string;
  category: string;
  purity: string;
  net: number | null;
  net_label: string;
  rate: number | null;
  rate_label: string;
  metal: number | null;
  wastage: number | null;
  making: number | null;
  stones: number | null;
  hallmark: number | null;
  value: number | null;
  tax: number | null;
  total: number | null;
}

interface BillView {
  invoice: Rec<Inv & { party_entity?: string; notes?: string }>;
  totals: { subtotal: number; discount: number; taxable: number; tax: number; total: number; rows: { id?: string; desc: string; amount: number; taxAmount: number; tax: number }[] };
  lines: SaleLine[];
  checks: BillChecks;
  /** Campaigns and loyalty module, while points are on. */
  points?: BillPoints;
  /** Stores module, two stores or more: the store the bill was made at. */
  store?: StoreLite | null;
}

const MODES = [
  { value: "upi", label: "UPI" },
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "bank", label: "Bank transfer" },
  { value: "cheque", label: "Cheque" },
];
const MODE_WORD: Record<string, string> = { upi: "UPI", cash: "Cash", card: "Card", bank: "Bank transfer", cheque: "Cheque", old_gold: "Old gold", plan: "Savings plan" };

export function BillPage() {
  const { id = "" } = useParams();
  const q = useApi<BillView>(`/jewellery/bills/${id}`);
  const back = { to: "/billing", label: "Billing" };
  if (q.isLoading)
    return (
      <>
        <PageHead title="Bill" back={back} />
        <Loading />
      </>
    );
  if (q.error || !q.data)
    return (
      <>
        <PageHead title="Bill" back={back} />
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );
  return <Bill key={id} v={q.data} />;
}

type BillDialog = "issue" | "pan" | "pay" | "oldgold" | "plan" | "delete" | null;

function Bill({ v }: { v: BillView }) {
  const boot = useBoot();
  const can = useCan();
  const nav = useNavigate();
  const toast = useToast();
  const inv = v.invoice;
  const d = inv.data;
  const [dialog, setDialog] = useState<BillDialog>(null);
  const pays = useList<Pay>("payment", { parent: inv.id, limit: 50 });
  const issue = useAction(() => post(`/jewellery/bills/${inv.id}/issue`));
  const remove = useAction(() => del(`/r/invoice/${inv.id}`));
  const draft = d.status === "draft";
  const open = d.status === "issued" || d.status === "part_paid";
  // Paid in full: no more cash can come in, so the cash check only says what was taken.
  const settled = d.status === "paid";
  const printWhy = useId();
  const orderId = v.lines.find((l) => l.order_id)?.order_id || "";
  const orderBill = draft && !!orderId;
  const edit = can("billing", "edit");
  const paid = d.paid ?? 0;
  const due = Math.max(0, v.totals.total - paid);
  const extra = v.totals.rows.filter((r) => !v.lines.some((l) => r.id && (r.id === l.id || r.id.startsWith(`${l.id}-`))));
  const tryIssue = () => (v.checks.pan.needed && !v.checks.pan.ok ? setDialog("pan") : setDialog("issue"));
  return (
    <>
      <PageHead
        back={{ to: "/billing", label: "Billing" }}
        title={draft ? `Draft bill for ${d.party_name}` : `${d.number} for ${d.party_name}`}
        sub={
          <span className="jw-headsub">
            <Status options={entity("invoice")?.statuses} value={d.status} />
            {d.number && <Code value={d.number} what="bill number" />}
            <StoreCode store={v.store} />
            <span>
              {money(v.totals.total)}
              {open ? `, ${money(due)} still to pay` : ""}
              {d.date ? ` · ${dayLabel(d.date, boot.today)}` : ""}
            </span>
          </span>
        }
        actions={
          edit && (
            <>
              {draft && !orderBill && (
                <Button variant="primary" icon="check" onClick={tryIssue}>
                  Issue the bill
                </Button>
              )}
              {open && (
                <Button variant="primary" icon="rupee" onClick={() => setDialog("pay")}>
                  Take a payment
                </Button>
              )}
              {(open || (draft && !orderBill)) && can("oldgold", "edit") && (
                <Button icon="scale" onClick={() => setDialog("oldgold")}>
                  Use old gold
                </Button>
              )}
              {(open || (draft && !orderBill)) && can("plans", "edit") && (
                <Button icon="bank" onClick={() => setDialog("plan")}>
                  Redeem a savings plan
                </Button>
              )}
              {/* Nothing left to do on it: printing or sending it is the main action, explained in its card below. */}
              {!draft && !open && (
                <ButtonLink to={`/billing/${inv.id}`} icon="print" describedBy={printWhy}>
                  Open the invoice
                </ButtonLink>
              )}
            </>
          )
        }
      />
      {orderBill && (
        <Note tone="info" icon="sparkles">
          This is the bill for a custom order. It holds the advances until the order's delivered, then it's issued with the final weight at the locked rate. <Link to={`/orders/${orderId}`}>Open the order</Link>
        </Note>
      )}
      <div className="grid-3 jw-billpage">
        <div className="jw-stack">
          <Card title="What's on it" sub="Each piece's rows, worked out by the calculator, with GST on each row as the invoice shows it.">
            <BillLines lines={v.lines} />
          </Card>
          {extra.length > 0 && (
            <Card title="Other rows">
              <ul className="list jw-list">
                {extra.map((r, i) => (
                  <li key={r.id ?? i}>
                    <div className="list__main">
                      <span className="list__title">{r.desc}</span>
                      <span className="list__sub">GST {r.tax}%</span>
                    </div>
                    <span className="num jw-amt">{money(r.amount + r.taxAmount)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card title="Payments" sub={draft ? "Taking a payment issues the bill first." : undefined}>
            {pays.isLoading ? (
              <Loading />
            ) : (pays.data?.items ?? []).length ? (
              <ul className="list jw-list">
                {pays.data!.items.map((p) => (
                  <li key={p.id}>
                    <div className="list__main">
                      <span className="list__title">{MODE_WORD[p.data.mode] ?? p.data.mode}</span>
                      <span className="list__sub">{[dayLabel(p.data.date, boot.today), p.data.receipt, p.data.reference, p.data.note].filter(Boolean).join(" · ")}</span>
                    </div>
                    <span className="num jw-amt">{money(p.data.amount)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">No payments yet.</p>
            )}
          </Card>
        </div>
        <aside className="jw-stack" aria-label="Totals and checks">
          <Card title="Totals">
            <dl className="jw-sums">
              <div>
                <dt>Before GST</dt>
                <dd className="num">{money(v.totals.taxable)}</dd>
              </div>
              <div>
                <dt>GST</dt>
                <dd className="num">{money(v.totals.tax)}</dd>
              </div>
              <div className="jw-sums__total">
                <dt>Total</dt>
                <dd className="num">{money(v.totals.total)}</dd>
              </div>
              <div>
                <dt>Paid</dt>
                <dd className="num">{money(paid)}</dd>
              </div>
              <div className="jw-sums__total">
                <dt>Still to pay</dt>
                <dd className="num">{money(draft ? v.totals.total - paid : due)}</dd>
              </div>
            </dl>
          </Card>
          {v.points && <BillPointsCard invoiceId={inv.id} name={d.party_name} status={d.status} p={v.points} />}
          <Card title="Checks on large bills" sub="Worked out from the bill and the customer's record.">
            <ul className="jw-checks">
              <li data-tone={!v.checks.pan.needed ? "neutral" : v.checks.pan.ok ? "good" : draft ? "bad" : "warn"}>
                <strong>PAN</strong>
                <span>{!v.checks.pan.needed ? `Not needed: the bill is ${moneyShort(v.checks.pan.limit)} or less.` : v.checks.pan.ok || draft ? v.checks.pan.text : `This bill is above ${moneyShort(v.checks.pan.limit)}, and there's no PAN or Form 60 on ${d.party_name}'s record. Add it for your records.`}</span>
                {v.checks.pan.needed && !v.checks.pan.ok && edit && (
                  <Button size="small" onClick={() => setDialog("pan")}>
                    Add their PAN or Form 60
                  </Button>
                )}
              </li>
              <li data-tone={settled || v.checks.cash.left > 0 ? "neutral" : "warn"}>
                <strong>Cash</strong>
                <span>{settled ? (v.checks.cash.so_far ? `${money(v.checks.cash.so_far)} of it was paid in cash, within the ${moneyShort(v.checks.cash.limit)} limit.` : "None of it was paid in cash.") : v.checks.cash.text}</span>
              </li>
            </ul>
          </Card>
          <Card title="Print, send or share">
            {!draft && !open && edit ? (
              <p id={printWhy} className="explained__why">
                {d.status === "cancelled" ? "Open the invoice, at the top of the page, to see the cancelled invoice or print it for your records." : "Open the invoice, at the top of the page, to print it or save a PDF, send it on WhatsApp, or cancel it if it was issued by mistake."}
              </p>
            ) : (
              <Explained why="Opens the invoice itself: print it or save a PDF, send it on WhatsApp with its UPI link, or cancel it if it was issued by mistake.">
                {(db) => (
                  <ButtonLink to={`/billing/${inv.id}`} icon="print" describedBy={db}>
                    Open the invoice
                  </ButtonLink>
                )}
              </Explained>
            )}
            {d.party_id && (
              <p className="small jw-gap-top">
                <Link to={`/customers/${d.party_id}`}>Open {d.party_name}'s record</Link>
              </p>
            )}
            {draft && !orderBill && edit && (
              <div className="jw-gap-top">
                <Explained why="Deletes this draft. Pieces held for it go back into stock. Nothing is numbered until a bill is issued.">
                  {(db) => (
                    <Button size="small" variant="quiet" icon="trash" aria-describedby={db} onClick={() => setDialog("delete")}>
                      Delete the draft
                    </Button>
                  )}
                </Explained>
              </div>
            )}
          </Card>
        </aside>
      </div>
      <ConfirmDialog
        open={dialog === "issue"}
        onClose={() => setDialog(null)}
        title="Issue this bill?"
        body={
          <>
            <p>It gets the next bill number and can't be changed after this, only cancelled. The total is {money(v.totals.total)}.</p>
            {v.checks.pan.needed && <p className="muted">{v.checks.pan.text}</p>}
          </>
        }
        confirmLabel="Issue the bill"
        busy={issue.isPending}
        onConfirm={() => void issue.mutateAsync(undefined).then(() => (toast("Bill issued"), setDialog(null)), (e: unknown) => (toast(e instanceof Error ? e.message : "Couldn't issue it.", "error"), setDialog(null)))}
      />
      <PanDialog open={dialog === "pan"} onClose={() => setDialog(null)} customerId={d.party_id} name={d.party_name} onDone={() => setDialog(draft ? "issue" : null)} />
      <BillPayDialog open={dialog === "pay"} onClose={() => setDialog(null)} v={v} due={due} />
      <BillOldGoldDialog open={dialog === "oldgold"} onClose={() => setDialog(null)} v={v} />
      <BillPlanDialog open={dialog === "plan"} onClose={() => setDialog(null)} v={v} />
      <ConfirmDialog
        open={dialog === "delete"}
        onClose={() => setDialog(null)}
        title="Delete this draft bill?"
        body={<p>It was never issued, so no bill number is lost. Pieces held for it go back into stock.</p>}
        confirmLabel="Delete the draft"
        cancelLabel="Keep it"
        danger
        busy={remove.isPending}
        onConfirm={() => void remove.mutateAsync(undefined).then(() => (toast("Draft deleted"), nav("/billing")), (e: unknown) => (toast(e instanceof Error ? e.message : "Couldn't delete it.", "error"), setDialog(null)))}
      />
    </>
  );
}

function PanDialog({ open, onClose, customerId, name, onDone }: { open: boolean; onClose: () => void; customerId: string; name: string; onDone: () => void }) {
  const id = useId();
  const toast = useToast();
  const [pan, setPan] = useState("");
  const [form60, setForm60] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setPan("");
      setForm60(false);
      setError(null);
    }
  }, [open]);
  const save = useAction(() => patch(`/r/customer/${customerId}`, form60 ? { form60: true } : { pan: pan.trim().toUpperCase() }));
  return (
    <Dialog open={open} onClose={onClose} title={`${name}'s PAN`} description="Bills above ₹2 lakh need the customer's PAN, or Form 60 if they don't have one. It's saved to their record." size="small">
      <form
        className="dialog__body"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          if (!form60 && !/^[A-Z]{5}\d{4}[A-Z]$/.test(pan.trim().toUpperCase())) return setError("A PAN is five letters, four numbers and a letter, like ABCPK1234Q.");
          try {
            await save.mutateAsync(undefined);
            toast(form60 ? "Form 60 noted on their record" : "PAN saved to their record");
            onDone();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't save it.");
          }
        }}
      >
        <Field label="PAN" id={`${id}-p`}>
          <input id={`${id}-p`} value={pan} maxLength={10} disabled={form60} onChange={(e) => setPan(e.target.value.toUpperCase())} placeholder="ABCPK1234Q" autoCapitalize="characters" autoComplete="off" />
        </Field>
        <label className="check">
          <input type="checkbox" checked={form60} onChange={(e) => setForm60(e.target.checked)} />
          <span>They have no PAN and have filled in Form 60</span>
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={save.isPending}>
            Save it
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function BillPayDialog({ open, onClose, v, due }: { open: boolean; onClose: () => void; v: BillView; due: number }) {
  const boot = useBoot();
  const toast = useToast();
  const id = useId();
  const [amount, setAmount] = useState<number | null>(due || null);
  const [mode, setMode] = useState("upi");
  const [reference, setReference] = useState("");
  const [date, setDate] = useState(boot.today);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setAmount(due || null);
      setMode("upi");
      setReference("");
      setDate(boot.today);
      setError(null);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const pay = useAction(() => post(`/jewellery/bills/${v.invoice.id}/payments`, { amount, mode, reference, date }));
  return (
    <Dialog open={open} onClose={onClose} title="Take a payment" description={`${money(due)} is still to pay on ${v.invoice.data.number || "the bill"}.`} size="small">
      <form
        className="dialog__body"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          if (!amount) return setError("Enter the amount received.");
          try {
            await pay.mutateAsync(undefined);
            toast("Payment recorded, with a receipt number");
            onClose();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't record it.");
          }
        }}
      >
        <div className="form-grid">
          <Field label="Amount received" id={`${id}-a`} required>
            <MoneyInput id={`${id}-a`} value={amount} onChange={setAmount} />
          </Field>
          <Field label="Paid by" id={`${id}-m`} required hint={mode === "cash" ? v.checks.cash.text : undefined}>
            <Select id={`${id}-m`} value={mode} options={MODES} onChange={setMode} required describedBy={`${id}-m-hint`} />
          </Field>
          <Field label="Reference (optional)" id={`${id}-r`}>
            <input id={`${id}-r`} value={reference} maxLength={60} onChange={(e) => setReference(e.target.value)} placeholder="UPI or cheque number" />
          </Field>
          <Field label="Date" id={`${id}-d`}>
            <input id={`${id}-d`} type="date" max={boot.today} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <p className="muted small">Old gold and savings plans go on with their own buttons, so their value is worked out and kept.</p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={pay.isPending}>
            Record the payment
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function BillOldGoldDialog({ open, onClose, v }: { open: boolean; onClose: () => void; v: BillView }) {
  const toast = useToast();
  const cust = v.invoice.data.party_id;
  const list = useList<OldGold>("oldgold", { parent: cust, status: "valued,part_used", limit: 20 }, open && !!cust);
  const [pick, setPick] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setPick("");
      setError(null);
    }
  }, [open]);
  const use = useAction(() => post(`/jewellery/oldgold/${pick}/use`, { invoice_id: v.invoice.id }));
  const items = list.data?.items ?? [];
  return (
    <Dialog open={open} onClose={onClose} title="Use old gold towards this bill" description={`An exchange of ${v.invoice.data.party_name}'s, valued earlier, goes towards what's left to pay.`} size="small">
      <div className="dialog__body">
        {list.isLoading ? (
          <Loading />
        ) : items.length ? (
          <div className="jw-choices" role="radiogroup" aria-label="Old gold exchanges">
            {items.map((x) => (
              <button key={x.id} type="button" role="radio" aria-checked={pick === x.id} aria-pressed={pick === x.id} className="choice" onClick={() => setPick(x.id)}>
                <strong>
                  {x.data.number}: {money(Math.max(0, (x.data.value ?? 0) - (x.data.used ?? 0)))} to use
                </strong>
                <span className="muted small">
                  {g3(x.data.net)} net, {g3(x.data.fine)} pure, valued {x.data.date}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <Empty icon="scale" title="No old gold valued for them">
            <p>Test and value it on the Old gold page, then use it here.</p>
            <div className="empty__action">
              <ButtonLink to={`/old-gold?customer=${cust}`} icon="scale">
                Value their old gold
              </ButtonLink>
            </div>
          </Empty>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!pick}
            busy={use.isPending}
            onClick={async () => {
              try {
                await use.mutateAsync(undefined);
                toast("Old gold used towards the bill");
                onClose();
              } catch (err) {
                setError(err instanceof Error ? err.message : "Couldn't use it.");
              }
            }}
          >
            Use it towards the bill
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

function BillPlanDialog({ open, onClose, v }: { open: boolean; onClose: () => void; v: BillView }) {
  const toast = useToast();
  const cust = v.invoice.data.party_id;
  const plans = useApi<{ items: (Rec<{ customer_id: string; status: string }> & { view: PlanView; worth: number })[] }>(open ? "/jewellery/plans" : null);
  const mine = useMemo(() => (plans.data?.items ?? []).filter((p) => p.data.customer_id === cust && ["active", "matured"].includes(p.data.status)), [plans.data, cust]);
  const [pick, setPick] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setPick("");
      setError(null);
    }
  }, [open]);
  const redeem = useAction(() => post(`/jewellery/plans/${pick}/redeem`, { invoice_id: v.invoice.id }));
  const chosen = mine.find((p) => p.id === pick);
  return (
    <Dialog open={open} onClose={onClose} title="Redeem a savings plan" description={`What ${v.invoice.data.party_name} has paid into a plan goes towards this bill.`} size="small">
      <div className="dialog__body">
        {plans.isLoading ? (
          <Loading />
        ) : mine.length ? (
          <div className="jw-choices" role="radiogroup" aria-label="Savings plans">
            {mine.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={pick === p.id} aria-pressed={pick === p.id} className="choice" onClick={() => setPick(p.id)}>
                <strong>
                  {p.view.number}: {money(p.worth)}
                </strong>
                <span className="muted small">
                  {p.view.paid_count} of {p.view.months} paid · <Status options={PLAN_STATUSES} value={p.data.status} />
                </span>
              </button>
            ))}
          </div>
        ) : (
          <Empty icon="bank" title="No plan to redeem">
            <p>{v.invoice.data.party_name} has no savings plan that's paying or matured.</p>
          </Empty>
        )}
        {chosen?.data.status === "active" && <Note tone="warn">It hasn't matured: redeeming it now closes it early, without the studio's bonus.</Note>}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!pick}
            busy={redeem.isPending}
            onClick={async () => {
              try {
                await redeem.mutateAsync(undefined);
                toast("Savings plan redeemed towards the bill");
                onClose();
              } catch (err) {
                setError(err instanceof Error ? err.message : "Couldn't redeem it.");
              }
            }}
          >
            Redeem it towards the bill
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

/** A bill's jewellery, one piece at a time: what it is, its total, and each of its rows. */
function BillLines({ lines }: { lines: SaleLine[] }) {
  if (!lines.length) return <p className="muted">No jewellery rows on this bill.</p>;
  return (
    <ul className="jw-billlines">
      {lines.map((l) => {
        const parts = ([
          ["Metal", l.metal],
          ["Wastage", l.wastage],
          ["Making", l.making],
          ["Stones", l.stones],
          ["Hallmarking", l.hallmark],
          ["GST", l.tax],
        ] as [string, number | null][]).filter(([, x]) => !!x);
        return (
          <li key={l.id}>
            <div className="jw-billlines__top">
              <span className="jw-billitem">
                <span className="jw-billlines__name">{l.piece_id ? <Link to={`/catalogue/${l.piece_id}`}>{l.desc}</Link> : l.order_id ? <Link to={`/orders/${l.order_id}`}>{l.desc}</Link> : l.desc}</span>
                <span className="muted small">{[labelOf(SALE_SOURCES, l.source), l.net ? `${pLabel(l.purity)}, ${l.net_label}` : "", l.rate_label].filter(Boolean).join(" · ")}</span>
              </span>
              <strong className="num jw-billlines__total">{money(l.total ?? 0)}</strong>
            </div>
            <dl className="jw-billlines__parts">
              {parts.map(([k, x]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd className="num">{money(x)}</dd>
                </div>
              ))}
            </dl>
          </li>
        );
      })}
    </ul>
  );
}

// ---------- In Billing ----------

interface Sale {
  date: string;
  desc: string;
  customer_name: string;
  source: string;
  category: string;
  purity: string;
  net: number | null;
  value: number | null;
  total: number | null;
}

/** Billing's "Jewellery sold" tab: every piece on a bill, with the way to make a new jewellery bill. */
export function JewellerySoldTab() {
  const boot = useBoot();
  const can = useCan();
  // Drafts (a custom order's bill holds its advances until delivery) and
  // cancelled bills aren't sales yet, so each row says which its bill is.
  const unsold = useList<Inv>("invoice", { status: "draft,cancelled", limit: 500 }, can("billing"));
  const billState = new Map((unsold.data?.items ?? []).map((b) => [b.id, b.data.status]));
  // Billing itself already says when the role can't open it.
  if (!can("billing")) return null;
  const columns: Column<Rec<Sale>>[] = [
    { key: "desc", label: "Item", render: (r) => r.data.desc },
    { key: "date", label: "Date", render: (r) => <span className="nowrap">{dayLabel(r.data.date, boot.today)}</span> },
    { key: "customer", label: "Customer", render: (r) => r.data.customer_name },
    { key: "source", label: "From", wide: true, render: (r) => labelOf(SALE_SOURCES, r.data.source) },
    { key: "metal", label: "Metal", wide: true, render: (r) => [pLabel(r.data.purity), r.data.net ? g3(r.data.net) : ""].filter(Boolean).join(", ") },
    { key: "bill", label: "Bill", render: (r) => (unsold.data ? billState.get(r.parent_id ?? "") === "draft" ? <Badge>Draft</Badge> : billState.get(r.parent_id ?? "") === "cancelled" ? <Badge tone="bad">Cancelled</Badge> : <Badge tone="good">Issued</Badge> : null) },
    { key: "value", label: "Before GST", align: "end", render: (r) => <span className="num">{money(r.data.value)}</span> },
  ];
  return (
    <div className="jw-stack">
      {can("billing", "edit") && (
        <section className="card jw-explain" data-pad aria-label="Make a jewellery bill">
          <Explained why="Bills for jewellery are made from the catalogue and the calculator, at today's rate, with one set of rows a piece and the PAN and cash checks before they're issued. Use New invoice above only for something that isn't jewellery.">
            {(db) => (
              <ButtonLink to="/bills/new" variant="primary" icon="receipt" describedBy={db}>
                Make a jewellery bill
              </ButtonLink>
            )}
          </Explained>
        </section>
      )}
      <p className="muted small">Every piece on a jewellery bill, newest first. A draft, like a custom order's bill that holds its advances until delivery, counts as sold in Reports once it's issued.</p>
      <EntityList<Sale>
        entity="sale"
        columns={columns}
        to={(r) => `/bills/${r.parent_id}`}
        statusFilter={false}
        empty={
          <Empty icon="receipt" title="No jewellery sold yet">
            <p>Every piece on a jewellery bill shows here, with its metal, weight and value, for the reports.</p>
          </Empty>
        }
      />
    </div>
  );
}
