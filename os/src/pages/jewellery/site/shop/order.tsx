// An online order as its buyer sees it, shared by the order's own page
// (src/pages/jewellery/erp/shop/OrderView.tsx) and the customer's page
// (me.tsx): its steps from placed to delivered or collected, the pieces
// and totals, delivery or collection with the tracking, the payment and
// the bill, the hold's countdown with "Pay now" while it waits for payment,
// and the return or exchange request.

import { useEffect, useState, type ReactNode } from "react";
import type { Option } from "../../../../../shared/schema.ts";
import type { ShopMeOrder, ShopOrderStatus, ShopPayAgainResponse } from "../../../../../shared/products/jewellery/shop.ts";
import { formError, type FormError } from "../../../../site/cards/forms.tsx";
import { Icon } from "../../../../site/icons.tsx";
import { Btn, cx, Field, KV } from "../../../../site/kit.tsx";
import { CopyCode, Rule } from "../parts.tsx";
import { askReturn, payAgain } from "./api.ts";
import { holdLeft } from "./logic.ts";
import { PaymentStep } from "./payment.tsx";

/** A status's tone (erp.ts) as the website's tags have them. */
export const statusTone = (t: string): "ok" | "warn" | "accent" | undefined => (t === "good" ? "ok" : t === "warn" || t === "bad" ? "warn" : t === "info" || t === "brand" ? "accent" : undefined);

/** The steps as a tracker: done ones ticked with their time, the next one marked. */
export function OrderSteps({ o }: { o: ShopOrderStatus }) {
  const stopped = o.status === "cancelled" || o.status === "refunded";
  const now = stopped ? -1 : o.steps.findIndex((s) => !s.done);
  const done = o.steps.filter((s) => s.done).length;
  return (
    <ol className="track sp-track" aria-label={`Steps, ${done} of ${o.steps.length} done`} style={{ ["--n" as string]: String(o.steps.length) }}>
      {o.steps.map((s, i) => (
        <li key={s.key} className={cx("track__step", s.done && "is-done", i === now && "is-now", i === o.steps.length - 1 && "is-end")} aria-current={i === now ? "step" : undefined}>
          <span className="track__mark" aria-hidden="true">
            {s.done ? <Icon name="check" /> : i + 1}
          </span>
          <span className="track__name">{s.label}</span>
          {s.at_label && <span className="track__d">{s.at_label}</span>}
          <span className="sr-only">{s.done ? ", done" : i === now ? ", next" : ", still to come"}</span>
        </li>
      ))}
    </ol>
  );
}

/** The pieces with their prices, then the totals as the bill has them. */
export function OrderLines({ o }: { o: ShopOrderStatus }) {
  return (
    <>
      <ul className="sp-lines sp-lines--plain">
        {o.lines.map((l) => (
          <li key={l.piece_id} className="sp-mini">
            <span>
              {l.name}
              <small>{[l.detail, l.tag].filter(Boolean).join(", ")}</small>
            </span>
            <b>{l.price.label}</b>
          </li>
        ))}
      </ul>
      <div className="calc">
        <p className="calc__line">
          <span>{o.lines.length === 1 ? "1 piece, before GST" : `${o.lines.length} pieces, before GST`}</span>
          <b>{o.subtotal.label}</b>
        </p>
        <p className="calc__line">
          <span>{o.delivery === "pickup" ? "Collect from the store" : "Insured delivery"}</span>
          <b>{o.shipping.amount ? o.shipping.label : "Free"}</b>
        </p>
        <p className="calc__line">
          <span>GST</span>
          <b>{o.tax.label}</b>
        </p>
        <p className="calc__total">
          <span>Total</span>
          <b>{o.total.label}</b>
        </p>
      </div>
    </>
  );
}

/** Where it's going (or where to collect it), the tracking, the payment and the bill. */
export function OrderFacts({ o }: { o: ShopOrderStatus }) {
  const rows: [string, ReactNode][] = [];
  rows.push(["How", o.delivery_label]);
  if (o.delivery === "pickup" && o.store) rows.push(["Collect from", `${o.store.name}, ${o.store.address}. ${o.store.hours}`]);
  else if (o.address) rows.push(["To", [o.name, o.address, o.pincode].filter(Boolean).join(", ")]);
  if (o.tracking) rows.push(["Courier", o.tracking.courier], ["Tracking number", <CopyCode key="awb" code={o.tracking.awb} what="tracking number" />]);
  rows.push(["Payment", [o.payment.state_label, o.payment.method].filter(Boolean).join(", ")]);
  if (o.bill) rows.push(["Bill", o.bill.number]);
  // Once it's delivered or collected: the order's own return and exchange windows, from the Worker.
  if (o.window) rows.push([o.window.open_request ? "Return or exchange" : "Returns and exchanges", o.window.open_request ? "Asked for already: we'll reply on WhatsApp." : o.window.until ? o.window.text : "This order can't be returned or exchanged."]);
  return (
    <>
      <KV items={rows} />
      <div className="sp-acts">
        {o.tracking?.url && (
          <Btn size="sm" variant="primary" icon="route" href={o.tracking.url}>
            Track the parcel
          </Btn>
        )}
        {o.bill?.link && (
          <Btn size="sm" icon="bill" href={o.bill.link}>
            Open the bill
          </Btn>
        )}
      </div>
      {o.payment.test && <Rule icon="info">{o.payment.state === "paid" || o.payment.state === "refunded" ? "This order was paid with a test payment: no money moved." : "This shop takes test payments only: no money moves."}</Rule>}
    </>
  );
}

/** While the order waits for payment: how long the pieces stay held, and "Pay now". */
export function HoldBox({ o, token, brand, at, onDone }: { o: ShopOrderStatus; token: string; brand?: string; at: number; onDone: (o: ShopOrderStatus) => void }) {
  const [tick, setTick] = useState(() => Date.now());
  const [start, setStart] = useState<ShopPayAgainResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const t = window.setInterval(() => setTick(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  if (!o.hold) return null;
  // The Worker gives whole minutes left when the page was read: counted down from then.
  const left = holdLeft(o.hold.minutes_left * 60_000 - (tick - at));
  if (start) return <PaymentStep token={token} start={start.payment} brand={brand} onDone={onDone} />;
  return (
    <div className="sp-hold inner">
      <p className="sp-hold__t">
        <Icon name="clock" />
        <span aria-live="off">{left ? `Held for you until ${o.hold.until_label}, about ${left.text} left` : `The hold ended at ${o.hold.until_label}`}</span>
      </p>
      <p className="w__fine">{left ? "Pay before then and the pieces are yours. After that they go back on sale." : "Reload the page to see if the pieces are still free."}</p>
      {left && (
        <Btn
          variant="primary"
          icon="lock"
          busy={busy}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              setStart(await payAgain(token));
            } catch (e) {
              setError(formError(e).text);
            } finally {
              setBusy(false);
            }
          }}
        >
          Pay now, {o.total.label}
        </Btn>
      )}
      {error && (
        <p className="form__err" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** Return or exchange: which pieces, why, a note and up to three photos, sent from the customer's own page. */
export function ReturnForm({ token, order, reasons, photos, onDone, onCancel }: { token: string; order: ShopMeOrder; reasons: Option[]; photos: { max: number; max_bytes: number; accept: string[] }; onDone: (reply: string) => void; onCancel: () => void }) {
  const [kind, setKind] = useState<"return" | "exchange">(order.can.return ? "return" : "exchange");
  const [pieces, setPieces] = useState<string[]>(order.lines.map((l) => l.piece_id));
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<FormError | null>(null);
  const [sending, setSending] = useState(false);
  const mb = Math.round(photos.max_bytes / 1024 / 1024);
  return (
    <form
      className="sp-return inner"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        if (!pieces.length) return setError({ field: "piece_ids", text: "Choose at least one piece." });
        if (!reason) return setError({ field: "reason", text: "Choose the reason." });
        if (files.some((f) => f.size > photos.max_bytes)) return setError({ field: "photo", text: `Each photo can be ${mb} MB at most.` });
        setSending(true);
        try {
          const res = await askReturn(token, { order_id: order.id, kind, reason, note: note.trim(), piece_ids: pieces }, files);
          onDone(res.reply);
        } catch (err) {
          setError(formError(err));
        } finally {
          setSending(false);
        }
      }}
    >
      {order.can.return && order.can.exchange && (
        <div className="seg" role="group" aria-label="What you'd like">
          <button type="button" aria-pressed={kind === "return"} onClick={() => setKind("return")}>
            A refund
          </button>
          <button type="button" aria-pressed={kind === "exchange"} onClick={() => setKind("exchange")}>
            An exchange
          </button>
        </div>
      )}
      {order.lines.length > 1 && (
        <fieldset className="sp-pick">
          <legend className="field__label">Which pieces</legend>
          {order.lines.map((l) => (
            <label key={l.piece_id} className="sp-agree">
              <input type="checkbox" checked={pieces.includes(l.piece_id)} onChange={(e) => setPieces(e.target.checked ? [...pieces, l.piece_id] : pieces.filter((p) => p !== l.piece_id))} />
              <span>{l.name}</span>
            </label>
          ))}
          {error?.field === "piece_ids" && <p className="field__err">{error.text}</p>}
        </fieldset>
      )}
      <Field label="Why" error={error?.field === "reason" ? error.text : null}>
        {(id, d) => (
          <select className="input select" id={id} value={reason} onChange={(e) => setReason(e.target.value)} aria-describedby={d} aria-invalid={error?.field === "reason" || undefined}>
            <option value="">Choose a reason</option>
            {reasons.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field label="Anything to add (optional)" error={error?.field === "note" ? error.text : null}>
        {(id, d) => <textarea className="input" id={id} rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} aria-describedby={d} />}
      </Field>
      <label className="drop">
        <input
          type="file"
          className="sr-only"
          accept={photos.accept.join(",")}
          multiple
          onChange={(e) => {
            const list = [...(e.target.files ?? [])].slice(0, photos.max);
            e.target.value = "";
            setFiles(list);
          }}
        />
        <Icon name={files.length ? "image" : "upload"} />
        <span>
          <b>{files.length ? `${files.length} ${files.length === 1 ? "photo" : "photos"} chosen` : "Add photos (optional)"}</b>
          {files.length ? "Tap to choose again" : `Up to ${photos.max}, ${mb} MB each: helpful if it's damaged`}
        </span>
      </label>
      {error?.field === "photo" && <p className="field__err">{error.text}</p>}
      {error && !["piece_ids", "reason", "note", "photo"].includes(error.field ?? "") && (
        <p className="form__err" role="alert">
          {error.text}
        </p>
      )}
      <div className="sp-acts">
        <Btn type="submit" variant="primary" size="sm" busy={sending} icon="repeat">
          {kind === "return" ? "Ask for a refund" : "Ask for an exchange"}
        </Btn>
        <Btn size="sm" variant="quiet" onClick={onCancel}>
          Not now
        </Btn>
      </div>
      <p className="w__fine">We reply on WhatsApp within a day. Please don't send anything back until we do.</p>
    </form>
  );
}
