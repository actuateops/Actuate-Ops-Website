// The shop website's shared parts: the bag button for a screen's head, a
// piece's card with "Add to bag", when the prices are from, the cart's
// summary rows, the shop being off, and the contact actions. Every figure
// is the Worker's.

import { useState } from "react";
import { Link } from "react-router";
import type { ShopCartRow, ShopInfo, ShopPiece } from "../../../../../shared/products/jewellery/shop.ts";
import type { PieceItem } from "../../../../../shared/products/jewellery/site.ts";
import { Icon } from "../../../../site/icons.tsx";
import { Btn, cx, PhotoSlot, Widget } from "../../../../site/kit.tsx";
import type { SiteData } from "../../../../site/registry.ts";
import { artOf, jOf } from "../parts.tsx";
import { useBag } from "./api.ts";
import { withParams } from "./logic.ts";

/** A shopping bag, drawn here (the site's icon set has none). */
export function BagIcon({ className }: { className?: string }) {
  return (
    <svg className={cx("i", className)} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M5.4 8.2h13.2l-1 11.1a1.6 1.6 0 0 1-1.6 1.5H8a1.6 1.6 0 0 1-1.6-1.5z" />
      <path d="M9 10.4V7a3 3 0 0 1 6 0v3.4" />
    </svg>
  );
}

export const pieceHref = (x: SiteData, id: string) => withParams(x.href("shop"), { piece: id });

/** The piece's designed art until it has a photo, as the catalogue draws it. */
export const shopArt = (p: Pick<ShopPiece, "category">, i: number) => artOf({ category: p.category } as PieceItem, i);

/** "Your bag, 2 pieces": the head's link to the bag. The count is read out when it changes. */
export function BagLink({ x }: { x: SiteData }) {
  const { count } = useBag();
  return (
    <Link className="btn btn--secondary btn--sm sp-baglink" to={x.href("cart")}>
      <BagIcon />
      <span aria-live="polite">
        Your bag<span className="sp-baglink__n">{count ? `, ${count} ${count === 1 ? "piece" : "pieces"}` : ", empty"}</span>
      </span>
    </Link>
  );
}

/** When the prices are from: the shop's note and the time the studio set today's rates. */
export function PricesWhen({ x, info }: { x: SiteData; info: ShopInfo }) {
  const r = jOf(x)?.rates;
  return (
    <span className="sp-when">
      <span className={info.priced ? "live" : undefined}>{info.rates_note}</span>
      {info.priced && r?.set_label && <span className="rates__at mono">{r.set_label}</span>}
    </span>
  );
}

/** "Add to bag", or what's in the way: shown under every piece. */
export function AddToBag({ x, info, p, size = "sm", block = true }: { x: SiteData; info: ShopInfo; p: Pick<ShopPiece, "id" | "name" | "available" | "price">; size?: "sm" | "md"; block?: boolean }) {
  const bag = useBag();
  const [full, setFull] = useState(false);
  if (full)
    return (
      <p className="sp-why is-warn" role="alert">
        Your bag has ten pieces, the most one order takes. <Link to={x.href("cart")}>Check out those first</Link>.
      </p>
    );
  if (!info.selling) return <p className="sp-why">Call or visit to buy</p>;
  if (!p.price) return <p className="sp-why">Price once today's rates are set</p>;
  if (!p.available) return <p className="sp-why">Someone is buying it just now</p>;
  if (bag.has(p.id))
    return (
      <Btn to={x.href("cart")} size={size === "sm" ? "sm" : undefined} block={block} icon="check" className="sp-add is-in" aria-label={`${p.name} is in your bag. Open your bag`}>
        In your bag
      </Btn>
    );
  return (
    <Btn
      variant="primary"
      size={size === "sm" ? "sm" : undefined}
      block={block}
      className="sp-add"
      aria-label={`Add ${p.name} to your bag`}
      onClick={() => {
        if (!bag.add(p.id)) setFull(true);
      }}
    >
      <BagIcon />
      Add to bag
    </Btn>
  );
}

/** A piece in the shop's grid: its photo or art, name, details, exact price and "Add to bag". */
export function ShopCard({ x, info, p, i }: { x: SiteData; info: ShopInfo; p: ShopPiece; i: number }) {
  const a = shopArt(p, i);
  const href = pieceHref(x, p.id);
  return (
    <li className="sp-card">
      <Link to={href} className="sp-card__pic" tabIndex={-1} aria-hidden="true">
        <PhotoSlot src={p.photo_url} alt="" art={a.art} tone={a.tone} label="" />
      </Link>
      <div className="sp-card__text">
        <Link to={href} className="sp-card__name">
          {p.name}
        </Link>
        <p className="sp-card__meta">{p.detail}</p>
        <p className="sp-card__price">{p.price_label}</p>
      </div>
      <AddToBag x={x} info={info} p={p} />
    </li>
  );
}

/** The cart's summary: pieces before GST, delivery, GST, then the total. Read out when it changes. */
export function SummaryRows({ rows, stale }: { rows: ShopCartRow[]; stale?: boolean }) {
  return (
    <div className={cx("calc sp-sum", stale && "is-stale")} aria-live="polite" aria-atomic="true">
      {rows.map((r) =>
        r.key === "total" ? (
          <p key={r.key} className="calc__total">
            <span>{r.label}</span>
            <b>{r.amount.label}</b>
          </p>
        ) : (
          <p key={r.key} className="calc__line">
            <span>{r.label}</span>
            <b>{r.note || r.amount.label}</b>
          </p>
        ),
      )}
    </div>
  );
}

/** Call, WhatsApp and the address: for buying in person. */
export function ContactActions({ x, call = "Call the studio" }: { x: SiteData; call?: string }) {
  const c = x.site.contact;
  return (
    <div className="sp-acts">
      {c.call && (
        <Btn size="sm" icon="phone" href={c.call}>
          {call}
        </Btn>
      )}
      {c.whatsapp && (
        <Btn size="sm" icon="wa" href={c.whatsapp}>
          WhatsApp us
        </Btn>
      )}
      {c.maps && (
        <Btn size="sm" variant="quiet" icon="route" href={c.maps}>
          Directions to the studio
        </Btn>
      )}
    </div>
  );
}

/** The shop is switched off for this install: say so, and point to the catalogue and the studio. */
export function ShopOff({ x, message }: { x: SiteData; message: string }) {
  return (
    <div className="grid grid--flow">
      <Widget
        id="shop-off"
        hue="a"
        icon="image"
        span={8}
        title="No online shop here"
        desc={message || "There's no online shop here. Call or visit the studio to buy."}
        foot={
          <Btn variant="primary" size="sm" to={x.href("catalogue")} iconEnd="arrow">
            See the catalogue
          </Btn>
        }
      >
        <ContactActions x={x} />
      </Widget>
    </div>
  );
}

/** While the shop's details arrive: the same box the screen will fill, so nothing jumps. */
export function ShopWait({ label = "Opening the shop" }: { label?: string }) {
  return (
    <div className="grid grid--flow">
      <Widget id="shop-wait" span={12} title={label}>
        <p className="loading sp-wait" role="status">
          <span className="typing" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className="sr-only">{label}</span>
        </p>
      </Widget>
    </div>
  );
}
