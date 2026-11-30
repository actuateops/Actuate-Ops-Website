// Old gold: an estimate first (each item's gross weight, less for stones
// and dirt, the purity it tests at, so its pure weight and value at today's
// rate, less the melting deduction), recorded for the customer, then used
// towards a bill or a custom order like a payment.

import { useEffect, useId, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { Rec } from "../../../shared/schema.ts";
import { money } from "../../../shared/format.ts";
import { OLD_GOLD_STATUSES, ORDER_STAGES, TEST_METHODS } from "../../../shared/products/jewellery/entities.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { ApiError, post } from "../../lib/api.ts";
import { useAction, useList } from "../../lib/data.ts";
import { Dialog } from "../../components/Dialog.tsx";
import { Field, RefPicker, Select } from "../../components/fields.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Button, ButtonLink, Card, Empty, ErrorNote, Loading, Note, PageHead, Status, Table, type Column } from "../../components/ui.tsx";
import { useDebounced } from "./calc.tsx";
import { Code, dayLabel, g3, GramsInput, labelOf, NumInput, useJwSettings, useSoldPurities, type Inv, type OldGold as OG, type OldGoldItem, type Order } from "./common.tsx";
import "./jewellery.css";

interface OldGoldValue {
  lines: { desc: string; gross: number; less: number; net: number; purity: string; purity_label: string; fineness: number; fine: number; rate: number; value: number; label: string }[];
  gross: number;
  net: number;
  fine: number;
  value: number;
  deduction_pct: number;
  deduction: number;
  total: number;
  value_label: string;
  deduction_label: string;
  total_label: string;
}

const blankItem = (): OldGoldItem => ({ id: Math.random().toString(36).slice(2, 12), desc: "", gross: null, less: null, purity: "k22", fineness: null });

export function OldGoldPage() {
  const can = useCan();
  const [params] = useSearchParams();
  return (
    <>
      <PageHead
        title="Old gold"
        sub="Old gold tested and valued at today's rate, less the melting deduction, then used towards a bill or a custom order. Weigh and test it in front of the customer."
        actions={
          <ButtonLink to="/rates" icon="rupee">
            Today's rates
          </ButtonLink>
        }
      />
      {can("oldgold", "edit") && <Estimate customer={params.get("customer") ?? ""} />}
      <Exchanges />
    </>
  );
}

function Estimate({ customer: preset }: { customer: string }) {
  const boot = useBoot();
  const toast = useToast();
  const id = useId();
  const s = useJwSettings().data?.settings;
  const purities = useSoldPurities();
  const [items, setItems] = useState<OldGoldItem[]>([blankItem()]);
  const [method, setMethod] = useState("karat_meter");
  const [deduction, setDeduction] = useState<number | null>(null);
  const [customer, setCustomer] = useState(preset);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setCustomer(preset), [preset]);
  const ded = deduction ?? s?.old_gold_deduction ?? 2;
  const valid = items.filter((i) => i.gross && i.gross > 0 && i.purity);
  const body = useDebounced(valid.length ? { items: valid.map((i) => ({ desc: i.desc, gross: i.gross, less: i.less ?? 0, purity: i.purity, fineness: i.fineness })), deduction: ded } : null);
  const est = useQuery<OldGoldValue, ApiError>({ queryKey: ["api", "/jewellery/oldgold/estimate", body], queryFn: () => post<OldGoldValue>("/jewellery/oldgold/estimate", body), enabled: !!body, placeholderData: keepPreviousData, retry: false });
  const record = useAction(() => post<Rec<OG>>("/r/oldgold", { customer_id: customer, date: boot.today, items: valid.map((i) => ({ desc: i.desc, gross: i.gross, less: i.less ?? 0, purity: i.purity, fineness: i.fineness })), method, deduction: ded }));
  const set = (i: number, patch: Partial<OldGoldItem>) => setItems(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const v = body ? est.data : undefined;
  return (
    <div className="grid-3 jw-ogpage">
      <Card title="Value old gold" sub="One row for each item. Its pure gold comes from the purity it tests at, or the meter's reading if you have one.">
        <div className="jw-og" role="group" aria-label="Old gold items">
          {items.map((it, i) => (
            <div key={it.id} className="jw-og__row">
              <span className="jw-og__cell jw-og__desc">
                <label className="jw-stones__label" htmlFor={`${id}-d${i}`}>
                  Item
                </label>
                <input id={`${id}-d${i}`} value={it.desc} maxLength={80} placeholder="Two old bangles" onChange={(e) => set(i, { desc: e.target.value })} />
              </span>
              <span className="jw-og__cell">
                <label className="jw-stones__label" htmlFor={`${id}-g${i}`}>
                  Gross
                </label>
                <GramsInput id={`${id}-g${i}`} value={it.gross} onChange={(x) => set(i, { gross: x })} />
              </span>
              <span className="jw-og__cell">
                <label className="jw-stones__label" htmlFor={`${id}-l${i}`}>
                  Less stones, dirt
                </label>
                <GramsInput id={`${id}-l${i}`} value={it.less} onChange={(x) => set(i, { less: x })} placeholder="0.000" />
              </span>
              <span className="jw-og__cell">
                <label className="jw-stones__label" htmlFor={`${id}-p${i}`}>
                  Tests at
                </label>
                <Select id={`${id}-p${i}`} value={it.purity} options={purities} onChange={(x) => set(i, { purity: x })} required />
              </span>
              <span className="jw-og__cell">
                <label className="jw-stones__label" htmlFor={`${id}-f${i}`}>
                  Reading (/1000)
                </label>
                <NumInput id={`${id}-f${i}`} value={it.fineness} onChange={(x) => set(i, { fineness: x })} placeholder="916" />
              </span>
              {/* One item can't be removed, so it has no remove button; its place is kept so nothing moves when a second is added. */}
              {items.length > 1 ? (
                <button type="button" className="items__remove jw-stones__remove" aria-label={`Remove item ${i + 1}`} onClick={() => setItems(items.filter((_, j) => j !== i))}>
                  ×
                </button>
              ) : (
                <span className="jw-og__noremove" aria-hidden="true" />
              )}
            </div>
          ))}
          <Button size="small" variant="quiet" icon="plus" onClick={() => setItems([...items, blankItem()])}>
            Add another item
          </Button>
        </div>
        <div className="form-grid jw-gap-top">
          <Field label="Tested by" id={`${id}-m`}>
            <Select id={`${id}-m`} value={method} options={TEST_METHODS} onChange={setMethod} required />
          </Field>
          <Field label="Melting deduction" id={`${id}-x`} hint={`The studio's usual is ${s?.old_gold_deduction ?? 2}%.`}>
            <NumInput id={`${id}-x`} value={deduction} onChange={setDeduction} suffix="%" placeholder={String(s?.old_gold_deduction ?? 2)} describedBy={`${id}-x-hint`} />
          </Field>
        </div>
      </Card>
      <aside className="jw-stack" aria-label="What it's worth">
        <Card title="What it's worth today">
          {!body ? (
            <p className="muted">Enter an item's gross weight and the purity it tests at, and its value at today's rate appears here.</p>
          ) : est.error && !est.data ? (
            <Note tone="warn">
              {est.error.message} {est.error.status === 409 && <Link to="/rates">Set today's rates</Link>}
            </Note>
          ) : !v ? (
            <Loading label="Working it out" />
          ) : (
            <>
              <table className="jw-breakdown__table jw-ogtable">
                <caption className="sr-only">Old gold, item by item</caption>
                <tbody>
                  {v.lines.map((l, i) => (
                    <tr key={i}>
                      <th scope="row">
                        <span className="jw-breakdown__label">{l.desc || `Item ${i + 1}`}</span>
                        <span className="jw-breakdown__basis">
                          {g3(l.net)} net at {l.purity_label} ({l.fineness}/1000): {g3(l.fine)} pure, at {money(l.rate)} a gram
                        </span>
                      </th>
                      <td className="num">{money(l.value)}</td>
                    </tr>
                  ))}
                  <tr className="jw-breakdown__sub">
                    <th scope="row">At today's rate</th>
                    <td className="num">{v.value_label}</td>
                  </tr>
                  <tr>
                    <th scope="row">Less melting, {v.deduction_pct}%</th>
                    <td className="num">{v.deduction_label}</td>
                  </tr>
                  <tr className="jw-breakdown__total">
                    <th scope="row">Towards a new piece</th>
                    <td className="num">{v.total_label}</td>
                  </tr>
                </tbody>
              </table>
              <dl className="jw-sums jw-gap-top">
                <div>
                  <dt>Gross</dt>
                  <dd className="num">{g3(v.gross)}</dd>
                </div>
                <div>
                  <dt>Net</dt>
                  <dd className="num">{g3(v.net)}</dd>
                </div>
                <div>
                  <dt>Pure gold in it</dt>
                  <dd className="num">{g3(v.fine)}</dd>
                </div>
              </dl>
              <form
                className="jw-ogsave"
                onSubmit={async (e) => {
                  e.preventDefault();
                  setError(null);
                  if (!customer) return setError("Choose whose old gold it is.");
                  try {
                    const r = await record.mutateAsync(undefined);
                    toast(`${r.data.number} recorded: ${money(r.data.value)} to use towards a bill or an order`);
                    setItems([blankItem()]);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Couldn't record it.");
                  }
                }}
              >
                <Field label="Whose old gold it is" id={`${id}-c`} required>
                  <RefPicker id={`${id}-c`} entity="customer" value={customer} onChange={(x) => setCustomer(x)} />
                </Field>
                {error && (
                  <p className="form-error" role="alert">
                    {error}
                  </p>
                )}
                <Button type="submit" variant="primary" icon="check" busy={record.isPending}>
                  Record the exchange
                </Button>
                <p className="muted small">It's kept at today's rate, ready to use towards their bill or order.</p>
              </form>
            </>
          )}
        </Card>
      </aside>
    </div>
  );
}

function Exchanges() {
  const boot = useBoot();
  const can = useCan();
  const list = useList<OG>("oldgold", { sort: "-day", limit: 50 });
  const [using, setUsing] = useState<Rec<OG> | null>(null);
  const columns: Column<Rec<OG>>[] = [
    { key: "who", label: "Customer", render: (r) => r.data.customer_name },
    { key: "number", label: "Number", render: (r) => <Code value={r.data.number} what="exchange" plain /> },
    { key: "date", label: "Valued", render: (r) => dayLabel(r.data.date, boot.today) },
    { key: "net", label: "Net", align: "end", wide: true, render: (r) => <span className="num nowrap">{g3(r.data.net)}</span> },
    { key: "fine", label: "Pure gold", align: "end", wide: true, render: (r) => <span className="num nowrap">{g3(r.data.fine)}</span> },
    { key: "value", label: "Value", align: "end", render: (r) => <span className="num">{money(r.data.value)}</span> },
    { key: "left", label: "Left to use", align: "end", render: (r) => <span className="num">{money(Math.max(0, (r.data.value ?? 0) - (r.data.used ?? 0)))}</span> },
    { key: "status", label: "Status", render: (r) => <Status options={OLD_GOLD_STATUSES} value={r.data.status} /> },
    ...(can("oldgold", "edit")
      ? [
          {
            key: "use",
            label: "",
            align: "end" as const,
            render: (r: Rec<OG>) =>
              ["valued", "part_used"].includes(r.data.status) ? (
                <Button size="small" onClick={() => setUsing(r)}>
                  Use it
                </Button>
              ) : null,
          },
        ]
      : []),
  ];
  return (
    <>
      <Card title="Exchanges" sub="Old gold recorded, newest first, with what's left to use." pad={false} className="jw-tablecard">
        {list.isLoading ? (
          <Loading />
        ) : list.error ? (
          <ErrorNote error={list.error} retry={() => void list.refetch()} />
        ) : (
          <Table
            rows={list.data!.items}
            columns={columns}
            caption="Old gold exchanges"
            empty={
              <Empty icon="scale" title="No old gold yet">
                <p>Value old gold above and record it for the customer. It shows here until it's used.</p>
              </Empty>
            }
          />
        )}
      </Card>
      <UseDialog og={using} onClose={() => setUsing(null)} />
    </>
  );
}

/** Uses an exchange towards one of the same customer's open bills or orders. */
function UseDialog({ og, onClose }: { og: Rec<OG> | null; onClose: () => void }) {
  const toast = useToast();
  const cust = og?.data.customer_id ?? "";
  const bills = useList<Inv>("invoice", { parent: cust, status: "draft,issued,part_paid", limit: 20 }, !!og);
  const orders = useList<Order>("order", { parent: cust, not: "delivered,cancelled", limit: 20 }, !!og);
  const [pick, setPick] = useState<{ kind: "invoice" | "order"; id: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setPick(null);
    setError(null);
  }, [og?.id]);
  const use = useAction(() => post(`/jewellery/oldgold/${og!.id}/use`, pick!.kind === "invoice" ? { invoice_id: pick!.id } : { order_id: pick!.id }));
  const left = og ? Math.max(0, (og.data.value ?? 0) - (og.data.used ?? 0)) : 0;
  const choices = useMemo(
    () => [
      ...(orders.data?.items ?? []).map((o) => ({ kind: "order" as const, id: o.id, title: `${o.data.number}: ${o.data.title}`, sub: `Custom order, at ${labelOf(ORDER_STAGES, o.data.stage).toLowerCase()}` })),
      ...(bills.data?.items ?? []).map((b) => ({ kind: "invoice" as const, id: b.id, title: b.data.number ? `Bill ${b.data.number}` : "A draft bill", sub: `${money(Math.max(0, (b.amount ?? 0) - (b.data.paid ?? 0)))} left to pay` })),
    ],
    [orders.data, bills.data],
  );
  return (
    <Dialog open={!!og} onClose={onClose} title={og ? `Use ${og.data.number}` : "Use old gold"} description={og ? `${money(left)} of ${og.data.customer_name}'s old gold goes towards one of their bills or orders, as much as it needs. A draft bill is issued first.` : undefined} size="small">
      {og && (
        <div className="dialog__body">
          {bills.isLoading || orders.isLoading ? (
            <Loading />
          ) : choices.length ? (
            <div className="jw-choices" role="radiogroup" aria-label="Bills and orders">
              {choices.map((c) => (
                <button key={c.id} type="button" role="radio" aria-checked={pick?.id === c.id} aria-pressed={pick?.id === c.id} className="choice" onClick={() => setPick({ kind: c.kind, id: c.id })}>
                  <strong>{c.title}</strong>
                  <span className="muted small">{c.sub}</span>
                </button>
              ))}
            </div>
          ) : (
            <Empty icon="receipt" title="Nothing to use it on yet">
              <p>Make {og.data.customer_name} a bill, or start their custom order, then use the old gold on it.</p>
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
                  toast(`${og.data.number} used towards it`);
                  onClose();
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Couldn't use it.");
                }
              }}
            >
              Use it towards this
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
