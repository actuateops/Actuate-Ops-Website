// One online order (/shop/:id): where it's got to and what happens next,
// anything the team must do by hand, the pieces (each linking to its
// catalogue page), the buyer and the delivery or collection, the payment
// (test or live, with its references and refunds), the bill and the
// timeline. The steps the server allows (shopActionsFor) are the buttons at
// the top, each with a dialog saying what happens; ?do=<step> opens one
// straight away (the list's "next step" buttons link here with it).
import { useEffect, useId, useState, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { formatTime } from "../../../../../shared/dates.ts";
import { money, phone, plural } from "../../../../../shared/format.ts";
import type { Tone } from "../../../../../shared/schema.ts";
import type { ShopAction, ShopActionKey, ShopActionResult, ShopOrderDetail, ShopOrderLink } from "../../../../../shared/products/jewellery/shop.ts";
import { useBoot, useCan } from "../../../../app/boot.tsx";
import { get, post } from "../../../../lib/api.ts";
import { useAction, useApi } from "../../../../lib/data.ts";
import { Dialog } from "../../../../components/Dialog.tsx";
import { Field, Select } from "../../../../components/fields.tsx";
import { useToast } from "../../../../components/Toast.tsx";
import { Badge, Button, Card, Empty, ErrorNote, Explained, KeyValues, Loading, More, Note, PageHead } from "../../../../components/ui.tsx";
import { PieceImage } from "../../art.tsx";
import { Code, dayLabel, StageTracker, type StageStep } from "../../common.tsx";
import { daysAgo } from "./Returns.tsx";
import "../../jewellery.css";
import "./shop.css";

/** What the button for a step says: a paid order is cancelled and refunded in one dialog. */
const actionLabel = (a: ShopAction, d: ShopOrderDetail) => (a.key === "cancel" ? (d.payment.state === "paid" ? "Cancel and refund" : "Cancel the order") : a.label);

/** A local "YYYY-MM-DDTHH:MM" as "Sat 14 Nov, 3:40 pm". */
const atWords = (at: string, today: string) => (at ? `${dayLabel(at.slice(0, 10), today)}, ${formatTime(at.slice(11, 16))}` : "");

export function ShopOrderPage() {
  const { id = "" } = useParams();
  const q = useApi<ShopOrderDetail>(`/jewellery/shop/orders/${id}`);
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data)
    return (
      <>
        <PageHead title="Online order" back={{ to: "/shop", label: "Online orders" }} />
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );
  return <OrderBody d={q.data} />;
}

function OrderBody({ d }: { d: ShopOrderDetail }) {
  const can = useCan();
  const toast = useToast();
  const edit = can("shop", "edit");
  const [params, setParams] = useSearchParams();
  const want = params.get("do") as ShopActionKey | null;
  const [doing, setDoing] = useState<ShopActionKey | null>(null);
  const [lastNote, setLastNote] = useState<string | null>(null);
  // The list's "next step" button: open that step's dialog once, if it can still be done.
  useEffect(() => {
    if (!want) return;
    if (edit && d.actions.some((a) => a.key === want)) setDoing(want);
    const next = new URLSearchParams(params);
    next.delete("do");
    setParams(next, { replace: true });
  }, [want]); // eslint-disable-line react-hooks/exhaustive-deps
  const link = useAction(() => get<ShopOrderLink>(`/jewellery/shop/orders/${d.id}/link`));
  const copyLink = async () => {
    try {
      const r = await link.mutateAsync(undefined);
      await navigator.clipboard.writeText(r.link);
      toast(`Order link copied. It works until ${r.expires_label}.`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't copy the link.", "error");
    }
  };
  const main = d.actions.filter((a) => a.key !== "cancel");
  const cancel = d.actions.find((a) => a.key === "cancel");
  const action = d.actions.find((a) => a.key === doing) ?? null;
  const steps: StageStep[] = d.steps.map((s, i) => {
    const lastDone = s.done && i < d.steps.length - 1 && !d.steps[i + 1]?.done;
    return { key: s.key, label: s.label, state: lastDone ? "now" : s.done ? "done" : "next", date: s.at || null, date_label: s.at_label || (s.done ? "Done" : "Still to come") };
  });
  const closed = d.status === "cancelled" || d.status === "refunded";
  return (
    <>
      <PageHead
        back={{ to: "/shop", label: "Online orders" }}
        title={`Online order ${d.number}`}
        sub={
          <span className="jw-headsub">
            <Badge tone={d.tone as Tone}>{d.status_label}</Badge>
            <span>
              for <Link to={`/customers/${d.customer.id}`}>{d.name}</Link> · {d.delivery_label.toLowerCase()} · placed {d.placed_label}
            </span>
          </span>
        }
        actions={
          edit &&
          main.map((a, i) => (
            <Button key={a.key} variant={i === 0 ? "primary" : "secondary"} icon={a.key === "ship" ? "send" : a.key === "refund" ? "rupee" : "check"} onClick={() => setDoing(a.key)}>
              {actionLabel(a, d)}
            </Button>
          ))
        }
      />
      {d.attention && (
        <Note tone="warn" icon="alert">
          <strong>To do by hand:</strong> {d.attention}
        </Note>
      )}
      {lastNote && lastNote !== d.attention && (
        <Note tone="info" icon="check">
          {lastNote}
        </Note>
      )}
      {d.hold && (
        <Note tone={d.hold.minutes_left ? "info" : "warn"} icon="clock">
          {d.hold.minutes_left
            ? `Waiting for ${d.name.split(" ")[0]} to pay. The pieces are held for them until ${d.hold.until_label}, ${plural(d.hold.minutes_left, "minute")} from now; if the payment hasn't come by then, the order is cancelled and the pieces go back on sale.`
            : "The hold has run out without a payment. The order is cancelled and the pieces go back on sale within the hour."}
        </Note>
      )}
      {closed ? (
        <Note tone="neutral">
          {d.status === "refunded"
            ? `Refunded ${d.payment.refunded.label}. The pieces are back in stock.`
            : d.payment.state === "paid"
              ? "Cancelled after payment. The pieces are back in stock."
              : "Cancelled before payment: nothing was charged, and the pieces went back on sale."}{" "}
          {edit && d.actions.length > 0 ? d.actions.map((a) => a.hint).join(" ") : ""}
        </Note>
      ) : (
        <Card title="Where it's got to" sub={d.hold || d.window ? undefined : `What the customer is told: ${d.next}`}>
          <StageTracker steps={steps} label={`Steps of ${d.number}`} />
          {main.length > 0 && edit && <p className="muted small jw-gap-top">{main.map((a) => `${actionLabel(a, d)}: ${a.hint}`).join(" ")}</p>}
          {d.window && <p className="small jw-gap-top">{d.window.text}</p>}
        </Card>
      )}
      {closed && d.window && <p className="small">{d.window.text}</p>}
      <div className="grid-3">
        <div className="jw-stack">
          <PiecesCard d={d} />
          {d.returns.length > 0 && <ReturnsCard d={d} />}
          <TimelineCard d={d} />
        </div>
        <aside className="jw-stack" aria-label="Buyer, payment and bill">
          <BuyerCard d={d} />
          <PaymentCard d={d} />
          <BillCard d={d} />
        </aside>
      </div>
      {edit && (
        <section className="card jw-explain" data-pad aria-label="More for this order">
          <div className="jw-stack">
            <Explained why={`The customer's own page for this order, with where it is, the tracking and the bill. Copy it to send on WhatsApp or email if they've lost the message; it works for 45 days from today.`}>
              {(db) => (
                <Button icon="link" busy={link.isPending} aria-describedby={db} onClick={() => void copyLink()}>
                  Copy the order link
                </Button>
              )}
            </Explained>
            {cancel && (
              <Explained why={d.payment.state === "paid" ? "If the customer calls it off, or you can't send it. The pieces go back in stock and the payment is refunded." : "Before they've paid: the pieces go back on sale straight away and nothing is charged."}>
                {(db) => (
                  <Button variant="quiet" icon="close" aria-describedby={db} onClick={() => setDoing("cancel")}>
                    {actionLabel(cancel, d)}
                  </Button>
                )}
              </Explained>
            )}
          </div>
        </section>
      )}
      {action && (
        <ActionDialog
          d={d}
          a={action}
          onClose={() => setDoing(null)}
          onDone={(r, label) => {
            setDoing(null);
            setLastNote(r.note || null);
            toast(`${label}${r.told ? `. ${d.name.split(" ")[0]} was told on WhatsApp` : ""}`);
          }}
        />
      )}
    </>
  );
}

function PiecesCard({ d }: { d: ShopOrderDetail }) {
  return (
    <Card title={plural(d.lines.length, "piece")} sub={d.rates.text ? `Priced at ${d.rates.text}, with GST.` : undefined}>
      <ul className="sh-pieces">
        {d.lines.map((l) => (
          <li key={l.piece_id}>
            <PieceImage photo={l.photo || null} category={l.category} purity={l.purity} name={l.name} />
            <span className="sh-pieces__text">
              <Link to={`/catalogue/${l.piece_id}`}>{l.name}</Link>
              <span className="muted small">
                {l.tag} · {l.detail}
              </span>
            </span>
            <span className="sh-pieces__end">
              <span className="num">{l.price.label}</span>
              <Badge tone={l.status === "sold" ? "good" : l.status === "reserved" ? "info" : "neutral"}>{l.status_label}</Badge>
            </span>
          </li>
        ))}
      </ul>
      <dl className="jw-sums jw-gap-top">
        <div>
          <dt>Pieces, before GST</dt>
          <dd className="num">{d.totals.subtotal.label}</dd>
        </div>
        <div>
          <dt>{d.delivery === "pickup" ? "Collect from the store" : "Insured delivery"}</dt>
          <dd className="num">{d.totals.shipping.amount ? d.totals.shipping.label : "Free"}</dd>
        </div>
        <div>
          <dt>GST</dt>
          <dd className="num">{d.totals.tax.label}</dd>
        </div>
        <div className="jw-sums__total">
          <dt>{d.payment.state === "paid" || d.payment.state === "refunded" ? "Total, paid online" : "Total"}</dt>
          <dd className="num">{d.totals.total.label}</dd>
        </div>
      </dl>
    </Card>
  );
}

function BuyerCard({ d }: { d: ShopOrderDetail }) {
  const items: [ReactNode, ReactNode][] = [
    ["Name", <Link to={`/customers/${d.customer.id}`}>{d.name}</Link>],
    ["Mobile", <a href={`tel:${d.phone}`}>{phone(d.phone)}</a>],
  ];
  if (d.email) items.push(["Email", d.email]);
  if (d.pan) items.push(["PAN", <Code value={d.pan} what="PAN" />]);
  if (d.delivery === "pickup") {
    items.push(["Collecting from", d.store ? `${d.store.name}, ${d.store.address}` : "The store"]);
    if (d.store?.hours) items.push(["Store hours", d.store.hours]);
  } else {
    items.push(["Deliver to", `${d.address}${d.pincode ? `, ${d.pincode}` : ""}`]);
  }
  if (d.tracking) {
    items.push(["Courier", d.tracking.courier || "–"]);
    items.push(["Tracking number", <Code value={d.tracking.awb} what="tracking number" />]);
    if (d.tracking.url)
      items.push([
        "Tracking page",
        <a href={d.tracking.url} target="_blank" rel="noopener">
          Open the courier's page
        </a>,
      ]);
  }
  return (
    <Card title={d.delivery === "pickup" ? "Buyer and collection" : "Buyer and delivery"}>
      <KeyValues items={items} />
    </Card>
  );
}

function PaymentCard({ d }: { d: ShopOrderDetail }) {
  const boot = useBoot();
  const p = d.payment;
  const items: [ReactNode, ReactNode][] = [
    ["Gateway", p.test ? <Badge tone="warn">Test, no money moved</Badge> : <Badge tone="good">Razorpay, a real payment</Badge>],
    ["Payment", <Badge tone={p.state === "paid" ? "good" : p.state === "failed" ? "bad" : p.state === "refunded" ? "neutral" : "info"}>{p.state_label}</Badge>],
  ];
  if (p.method) items.push(["Paid by", p.method]);
  if (p.at) items.push(["Paid on", atWords(p.at, boot.today)]);
  if (p.payment_ref) items.push(["Payment reference", <Code value={p.payment_ref} what="payment reference" />]);
  if (p.attempts > 0) items.push(["Tries that failed", String(p.attempts)]);
  if (p.refunded.amount) items.push(["Refunded", p.refunded.label]);
  return (
    <Card title="Payment" sub={p.test ? "This install has no Razorpay keys, so the website takes clearly marked test payments." : undefined}>
      <KeyValues items={items} />
      {(p.refunds.length > 0 || p.order_ref) && (
        <More label="More details">
          <KeyValues
            items={[
              ...(p.order_ref ? ([["Gateway order", <Code value={p.order_ref} what="gateway order" />]] as [ReactNode, ReactNode][]) : []),
              ...p.refunds.map((r): [ReactNode, ReactNode] => [`Refund, ${r.at ? dayLabel(r.at.slice(0, 10), boot.today) : ""}`, `${money(r.amount)}, reference ${r.reference}${r.return_id ? ", for a return" : ""}`]),
            ]}
          />
        </More>
      )}
    </Card>
  );
}

function BillCard({ d }: { d: ShopOrderDetail }) {
  const can = useCan();
  const b = d.bill;
  return (
    <Card title="Bill">
      {b ? (
        <KeyValues
          items={[
            ["Bill", can("billing") ? <Link to={`/bills/${b.id}`}>{b.number || "Draft"}</Link> : b.number],
            ["Status", <Badge tone={b.status === "paid" ? "good" : b.status === "cancelled" ? "neutral" : "info"}>{b.status === "part_paid" ? "Part paid" : b.status.charAt(0).toUpperCase() + b.status.slice(1)}</Badge>],
            ["Total", <span className="num">{b.total.label}</span>],
            ["Paid on it", <span className="num">{b.paid.label}</span>],
          ]}
        />
      ) : (
        <p className="muted">{d.payment.state === "paid" ? "No bill yet: make it in Billing and record the payment on it." : "No bill yet. It's made and issued when the payment comes in, with the payment recorded on it."}</p>
      )}
    </Card>
  );
}

function ReturnsCard({ d }: { d: ShopOrderDetail }) {
  const boot = useBoot();
  return (
    <Card title="Returns and exchanges">
      <ul className="list">
        {d.returns.map((r) => (
          <li key={r.id}>
            <div className="list__main">
              <Link className="list__title" to={`/shop?tab=returns&open=${r.id}`}>
                {r.kind_label}: {r.pieces.map((p) => p.name).join(", ")}
              </Link>
              <span className="list__sub">
                {r.reason_label} · asked {daysAgo(r.asked_on, boot.today).toLowerCase()}
              </span>
            </div>
            <div className="list__end">
              <Badge tone={r.tone as Tone}>{r.status_label}</Badge>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function TimelineCard({ d }: { d: ShopOrderDetail }) {
  return (
    <Card title="Timeline" sub="Everything that's happened to this order, oldest first.">
      {d.timeline.length ? (
        <ol className="sh-timeline">
          {d.timeline.map((t, i) => (
            <li key={`${t.at}-${i}`}>
              <span className="muted small nowrap">{t.at_label}</span>
              <span>
                {t.text}
                {t.by && <span className="muted small"> · {t.by}</span>}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <Empty icon="clock" title="Nothing on the timeline">
          <p>Steps taken on this order show here as they happen.</p>
        </Empty>
      )}
    </Card>
  );
}

// ---------- The steps, each in its own dialog ----------

function ActionDialog({ d, a, onClose, onDone }: { d: ShopOrderDetail; a: ShopAction; onClose: () => void; onDone: (r: ShopActionResult, label: string) => void }) {
  const id = useId();
  const [courier, setCourier] = useState(d.tracking?.courier ?? "");
  const [awb, setAwb] = useState(d.tracking?.awb ?? "");
  const [url, setUrl] = useState(d.tracking?.url ?? "");
  const [store, setStore] = useState(d.store?.id ?? d.pickup_stores[0]?.id ?? "");
  const [reason, setReason] = useState("");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const paid = d.payment.state === "paid";
  const label = actionLabel(a, d);
  const run = useAction(async () => {
    const path = `/jewellery/shop/orders/${d.id}`;
    switch (a.key) {
      case "ship":
        return post<ShopActionResult>(`${path}/ship`, { courier, awb, tracking_url: url });
      case "ready":
        return post<ShopActionResult>(`${path}/ready`, { branch_id: store === "studio" ? "" : store });
      case "cancel": {
        const r = await post<ShopActionResult>(`${path}/cancel`, { reason });
        if (!paid || !reference.trim()) return r;
        const refunded = await post<ShopActionResult>(`${path}/refund`, { reference });
        return { ...refunded, told: r.told + refunded.told };
      }
      case "refund":
        return post<ShopActionResult>(`${path}/refund`, { reference, note });
      default:
        return post<ShopActionResult>(`${path}/${a.key}`, {});
    }
  });
  const go = async () => {
    setError(null);
    try {
      const r = await run.mutateAsync(undefined);
      const words: Record<ShopActionKey, string> = { pack: "Marked as packed", ship: "Marked as shipped", ready: "Marked as ready to collect", delivered: "Marked as delivered", collected: "Marked as collected", cancel: reference.trim() ? "Cancelled and the refund recorded" : "Cancelled", refund: "Refund recorded" };
      onDone(r, words[a.key]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't do that.");
    }
  };
  const billWords = d.bill
    ? `Bill ${d.bill.number} stays issued and paid: a bill with payments can't be cancelled in Billing. Once the refund is recorded, give the customer a credit note for it in your accounts.`
    : "There's no bill on this order, so there's nothing to cancel in Billing.";
  return (
    <Dialog open onClose={onClose} title={`${label}: ${d.number}`} description={a.hint} size="small">
      <form
        className="dialog__body"
        onSubmit={(e) => {
          e.preventDefault();
          void go();
        }}
      >
        {a.form === "none" && (
          <p>
            {a.key === "pack"
              ? `Check each piece against its tag, weight and HUID, and pack ${d.lines.length === 1 ? "it" : "them"} with the bill.`
              : a.key === "delivered"
                ? `Only once the courier confirms ${d.name.split(" ")[0]} has it. The ${plural(d.lines.length, "piece")} ${d.lines.length === 1 ? "is" : "are"} then marked sold today.`
                : `Check their photo ID first. The ${plural(d.lines.length, "piece")} ${d.lines.length === 1 ? "is" : "are"} then marked sold today.`}
          </p>
        )}
        {a.form === "ship" && (
          <>
            <Field label="Courier" id={`${id}-c`} required>
              <input id={`${id}-c`} value={courier} onChange={(e) => setCourier(e.target.value)} maxLength={60} autoComplete="off" required />
            </Field>
            <Field label="Tracking number" id={`${id}-a`} hint="The air waybill number on the courier's receipt." required>
              <input id={`${id}-a`} value={awb} onChange={(e) => setAwb(e.target.value)} maxLength={40} autoComplete="off" aria-describedby={`${id}-a-hint`} required />
            </Field>
            <Field label="Tracking link (optional)" id={`${id}-u`} hint="The courier's tracking page, starting https://. Sent to the customer with the number.">
              <input id={`${id}-u`} type="url" value={url} onChange={(e) => setUrl(e.target.value)} maxLength={300} placeholder="https://" aria-describedby={`${id}-u-hint`} />
            </Field>
          </>
        )}
        {a.form === "ready" && (
          <Field label="Ready at" id={`${id}-s`} hint="Where the customer collects it. They're told its address and hours on WhatsApp.">
            <Select id={`${id}-s`} value={store} options={d.pickup_stores.map((s) => ({ value: s.id, label: s.name }))} onChange={setStore} required describedBy={`${id}-s-hint`} />
          </Field>
        )}
        {a.form === "cancel" && (
          <>
            <p>{paid ? `The ${plural(d.lines.length, "piece")} go back in stock, and ${d.name.split(" ")[0]} is told on WhatsApp that ${d.totals.total.label} will be refunded.` : `Nothing was paid. The ${plural(d.lines.length, "piece")} go back on sale straight away, and ${d.name.split(" ")[0]} is told on WhatsApp.`}</p>
            <Field label="Why it's cancelled" id={`${id}-r`} hint="For the order's record. It isn't sent to the customer." required>
              <textarea id={`${id}-r`} rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} aria-describedby={`${id}-r-hint`} required />
            </Field>
            {paid && (
              <>
                <Field label="Refund reference (if it's sent already)" id={`${id}-f`} hint={`Send ${d.totals.total.label} back ${d.payment.gateway === "razorpay" ? "from Razorpay" : "to the buyer"}, then add its reference here or later with Record the refund.`}>
                  <input id={`${id}-f`} value={reference} onChange={(e) => setReference(e.target.value)} maxLength={60} autoComplete="off" aria-describedby={`${id}-f-hint`} />
                </Field>
                <Note tone="info">{billWords}</Note>
              </>
            )}
          </>
        )}
        {a.form === "refund" && (
          <>
            <p>
              Record this after sending {money(d.totals.total.amount - d.payment.refunded.amount)} back {d.payment.gateway === "razorpay" ? "from Razorpay" : "to the buyer"}. {d.name.split(" ")[0]} is told on WhatsApp with the reference.
            </p>
            <Field label="Refund reference" id={`${id}-f`} hint="The gateway's refund id or the bank's reference." required>
              <input id={`${id}-f`} value={reference} onChange={(e) => setReference(e.target.value)} maxLength={60} autoComplete="off" aria-describedby={`${id}-f-hint`} required />
            </Field>
            <Field label="Note (optional)" id={`${id}-n`} hint="For the order's record.">
              <input id={`${id}-n`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} aria-describedby={`${id}-n-hint`} />
            </Field>
            <Note tone="info">{billWords}</Note>
          </>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Back</Button>
          <Button type="submit" variant={a.key === "cancel" ? "danger" : "primary"} busy={run.isPending}>
            {label}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
