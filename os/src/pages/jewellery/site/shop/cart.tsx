// The bag (`cart`): what's in it, priced by the Worker (POST quote, never
// on this page), what can't be bought and why, insured delivery with a PIN
// check or collection from a store, the total with GST and delivery, the
// PAN notice above ₹2 lakh, and "Check out".

import { useEffect, useState } from "react";
import { Link } from "react-router";
import type { ShopInfo, ShopLine, ShopQuote } from "../../../../../shared/products/jewellery/shop.ts";
import { problem } from "../../../../site/api.ts";
import { Icon } from "../../../../site/icons.tsx";
import { ArtThumb, Btn, Field, Widget } from "../../../../site/kit.tsx";
import type { Screen, ScreenProps, SiteData } from "../../../../site/registry.ts";
import { Rule, Slip } from "../parts.tsx";
import { useBag, useQuote, type BagApi } from "./api.ts";
import { pieceHref, shopArt, SummaryRows } from "./parts.tsx";
import { ShopGate } from "./screens.tsx";

/** A line of the bag: the picture, name and details, the exact price, and how it's worked out under "More details". */
export function BagLine({ x, l, i, onRemove }: { x: SiteData; l: ShopLine; i: number; onRemove?: () => void }) {
  const a = shopArt({ category: categoryOf(l) }, i);
  return (
    <li className="sp-line inner">
      <div className="sp-line__main">
        {l.photo_url ? <img className="thumb" src={l.photo_url} alt="" loading="lazy" /> : <ArtThumb art={a.art} tone={a.tone} />}
        <div className="sp-line__text">
          <Link className="sp-line__name" to={pieceHref(x, l.piece_id)}>
            {l.name}
          </Link>
          <p className="sp-line__meta">{[l.purity_label, l.weight_label, l.tag].join(", ")}</p>
        </div>
        <b className="sp-line__price">{l.price.label}</b>
      </div>
      <div className="sp-line__foot">
        <details className="more sp-line__more">
          <summary>How it's priced</summary>
          <Slip lines={l.breakdown.lines} gst={l.breakdown.gst} total={l.breakdown.total.label} totalLabel="Price" basis />
        </details>
        {onRemove && (
          <Btn size="sm" variant="quiet" icon="close" onClick={onRemove} aria-label={`Remove ${l.name} from your bag`}>
            Remove
          </Btn>
        )}
      </div>
    </li>
  );
}

/** The art follows the kind of piece: a line carries its label ("Nose pin" is nose_pin). */
const categoryOf = (l: ShopLine) => l.category_label.toLowerCase().replace(/\s+/g, "_");

/** The pieces in the bag, what's not available and why, and any piece still waiting for today's price. */
export function BagList({ x, bag, quote, busy }: { x: SiteData; bag: BagApi; quote: ShopQuote | undefined; busy: boolean }) {
  if (!quote) return <div className="calc calc--wait" aria-hidden="true" />;
  const known = new Set([...quote.lines.map((l) => l.piece_id), ...quote.unavailable.map((u) => u.piece_id)]);
  const waiting = bag.bag.ids.filter((id) => !known.has(id));
  return (
    <div aria-busy={busy || undefined}>
      <ul className="sp-lines">
        {quote.lines.map((l, i) => (
          <BagLine key={l.piece_id} x={x} l={l} i={i} onRemove={() => bag.remove(l.piece_id)} />
        ))}
      </ul>
      {quote.unavailable.length > 0 && (
        <div className="sp-gone" role="alert">
          <p className="sp-gone__k">Not available</p>
          <ul className="sp-lines">
            {quote.unavailable.map((u) => (
              <li key={u.piece_id} className="sp-line sp-line--gone inner">
                <div className="sp-line__main">
                  <Icon name="alert" />
                  <div className="sp-line__text">
                    <p className="sp-line__name">{u.name}</p>
                    <p className="sp-line__meta">{u.reason}</p>
                  </div>
                  <Btn size="sm" variant="quiet" icon="close" onClick={() => bag.remove(u.piece_id)} aria-label={`Remove ${u.name} from your bag`}>
                    Remove
                  </Btn>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {waiting.length > 0 && (
        <p className="sp-note">
          {waiting.length === 1 ? "One piece" : `${waiting.length} pieces`} will be priced once the studio sets today's rates.{" "}
          <button type="button" className="meta-link" onClick={() => waiting.forEach((id) => bag.remove(id))}>
            Remove {waiting.length === 1 ? "it" : "them"}
          </button>
        </p>
      )}
    </div>
  );
}

/** Insured delivery to a PIN code, or collection from a store: kept with the bag, checked by the quote. */
export function DeliveryChoice({ info, bag, quote }: { info: ShopInfo; bag: BagApi; quote: ShopQuote | undefined }) {
  const [pin, setPin] = useState(bag.bag.pincode);
  useEffect(() => setPin(bag.bag.pincode), [bag.bag.pincode]);
  const kind = bag.bag.delivery;
  const commit = (v: string) => {
    const d = v.replace(/\D/g, "").slice(0, 6);
    if (d !== bag.bag.pincode) bag.set({ pincode: d });
  };
  const stores = info.pickup.stores;
  const branch = bag.bag.branch || stores[0]?.id || "";
  return (
    <div className="sp-deliver">
      {info.pickup.allowed && (
        <div className="seg seg--lg sp-seg" role="group" aria-label="How it reaches you">
          <button type="button" aria-pressed={kind === "ship"} onClick={() => bag.set({ delivery: "ship" })}>
            Insured delivery
          </button>
          <button type="button" aria-pressed={kind === "pickup"} onClick={() => bag.set({ delivery: "pickup" })}>
            Collect from the store
          </button>
        </div>
      )}
      {kind === "ship" ? (
        <Field label="PIN code it's going to" hint={info.delivery.areas_text ? `We deliver to: ${info.delivery.areas_text}.` : undefined} error={quote && !quote.delivery.ok && bag.bag.pincode.length > 0 ? quote.delivery.text : null}>
          {(id, d) => (
            <input
              className="input input--mono sp-pin"
              id={id}
              inputMode="numeric"
              autoComplete="postal-code"
              maxLength={6}
              placeholder="500034"
              value={pin}
              aria-describedby={d}
              aria-invalid={(quote && !quote.delivery.ok && bag.bag.pincode.length > 0) || undefined}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                setPin(v);
                if (v.length === 6 || v.length === 0) commit(v);
              }}
              onBlur={() => commit(pin)}
            />
          )}
        </Field>
      ) : (
        <fieldset className="sp-stores">
          <legend className="field__label">Collect from</legend>
          {stores.map((s) => (
            <label key={s.id} className="sp-store inner">
              <input type="radio" name="sp-store" value={s.id} checked={branch === s.id} onChange={() => bag.set({ branch: s.id })} />
              <span>
                <b>{s.name}</b>
                <small>{s.address}</small>
                <small>{s.hours}</small>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      {quote?.delivery.ok && <Rule icon="shield">{quote.delivery.text}</Rule>}
    </div>
  );
}

/** The total and what stands in the way of paying it. */
export function Totals({ quote, stale }: { quote: ShopQuote; stale?: boolean }) {
  const own = quote.delivery.ok ? [] : [quote.delivery.text];
  const problems = quote.problems.filter((p) => !own.includes(p) && !quote.unavailable.some((u) => p.startsWith(`${u.name}:`)));
  return (
    <>
      <SummaryRows rows={quote.rows} stale={stale} />
      {quote.rates.text && <p className="calc__fine">{quote.rates.text}.</p>}
      {quote.pan.needed && <Rule icon="shield">{quote.pan.text}</Rule>}
      {problems.length > 0 && (
        <ul className="sp-problems" aria-live="polite">
          {problems.map((p) => (
            <li key={p}>
              <Icon name="info" />
              <span>{p}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Cart({ x, info }: { x: SiteData; info: ShopInfo }) {
  const bag = useBag();
  const q = useQuote(bag.bag);
  const quote = q.data;
  if (!bag.count)
    return (
      <div className="grid grid--flow">
        <Widget
          id="bag-empty"
          hue="a"
          icon="gem"
          span={8}
          title="Your bag is empty"
          desc="Add pieces from the shop. Each is priced exactly at today's rate, and the bag keeps them on this device until you check out."
          foot={
            <>
              <Btn variant="primary" size="sm" to={x.href("shop")} iconEnd="arrow">
                Open the shop
              </Btn>
              <Btn size="sm" to={x.href("design")}>
                Have a piece made instead
              </Btn>
            </>
          }
        />
      </div>
    );
  return (
    <div className="grid grid--flow sp-grid">
      <Widget id="bag-lines" span={7} icon="gem" title="In your bag" meta={<span>{bag.count} of 10</span>} desc="Prices are worked out again from today's rates each time you open the bag.">
        {q.error && !quote ? (
          <p className="form__err" role="alert">
            {problem(q.error)}
          </p>
        ) : (
          <BagList x={x} bag={bag} quote={quote} busy={q.isFetching} />
        )}
        <div className="sp-acts">
          <Btn size="sm" variant="quiet" icon="back" to={x.href("shop")}>
            Keep shopping
          </Btn>
        </div>
      </Widget>
      <Widget
        id="bag-total"
        span={5}
        hue="a"
        icon="wallet"
        title="Delivery and total"
        foot={
          <div className="sp-go">
            {quote?.ok ? (
              <Btn variant="primary" block to={x.href("checkout")} iconEnd="arrow" aria-describedby="bag-next">
                Check out
              </Btn>
            ) : (
              <Btn variant="primary" block disabled aria-describedby="bag-next">
                Check out
              </Btn>
            )}
            <p className="w__fine" id="bag-next">
              {quote?.ok ? `Next: your details, then the payment. The pieces are held for you for ${info.hold_minutes} minutes while you pay.` : "Fix what's listed above to check out."}
            </p>
          </div>
        }
      >
        <DeliveryChoice info={info} bag={bag} quote={quote} />
        {quote ? <Totals quote={quote} stale={q.isFetching} /> : <div className="calc calc--wait" aria-hidden="true" />}
      </Widget>
    </div>
  );
}

function CartBody(x: ScreenProps) {
  return <ShopGate x={x} wait="Opening your bag">{(info) => <Cart x={x} info={info} />}</ShopGate>;
}

export const cartScreen: Screen = {
  path: "cart",
  nav: "shop",
  grid: "flow",
  title: () => "Your bag",
  head: (x) => ({
    kicker: (
      <Link className="sp-back" to={x.href("shop")}>
        <Icon name="back" />
        Back to the shop
      </Link>
    ),
    title: "Your bag",
    lede: "Choose how it reaches you, then check out.",
  }),
  body: CartBody,
};
