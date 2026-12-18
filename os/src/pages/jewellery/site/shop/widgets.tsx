// The shop on the home screen. With the shop on and taking orders, the
// catalogue's place becomes "Shop online": a search in plain words and
// three pieces to buy, each at today's exact price. Otherwise (the module
// off, or not selling online just now) it stays the catalogue, as before.
// On phones the same for the row of three pieces.

import { useState } from "react";
import { Link, useNavigate } from "react-router";
import type { ShopInfo, ShopPiece } from "../../../../../shared/products/jewellery/shop.ts";
import { Icon } from "../../../../site/icons.tsx";
import { MetaLink, PhotoSlot, Widget } from "../../../../site/kit.tsx";
import type { ScreenProps, SiteData } from "../../../../site/registry.ts";
import { CatalogueWidget, PhonePieces } from "../widgets.tsx";
import { useShopInfo, useShopPieces } from "./api.ts";
import { withParams } from "./logic.ts";
import { pieceHref, shopArt } from "./parts.tsx";

const Catalogue = CatalogueWidget();

/** The shop is open for orders: the home's shop instead of its catalogue. */
const selling = (info: ShopInfo | undefined) => !!info?.on && info.selling;

function Tile({ x, p, i, phone }: { x: SiteData; p: ShopPiece; i: number; phone?: boolean }) {
  const a = shopArt(p, i);
  return (
    <li className={phone ? "p-piece sp-tile" : "piece sp-tile"}>
      <Link to={pieceHref(x, p.id)} className="sp-tile__a">
        <PhotoSlot src={p.photo_url} alt="" art={a.art} tone={a.tone} label="" />
        <span className="piece__name">{p.name}</span>
        <span className="piece__meta">{p.price_label}</span>
      </Link>
    </li>
  );
}

function ShopHome({ x, info }: { x: SiteData; info: ShopInfo }) {
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const list = useShopPieces({ sort: "featured" });
  const items = list.data?.items ?? [];
  const go = () => navigate(withParams(x.href("shop"), { q: text.trim() || undefined }));
  return (
    <Widget id="shop-home" icon="tag" span={8} rows={2} title="Shop online" meta={<MetaLink to={x.href("shop")}>{info.count === 1 ? "The piece" : `All ${info.count} pieces`}</MetaLink>}>
      <div className="cat">
        <form
          className="cat__search"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            go();
          }}
        >
          <label className="sr-only" htmlFor="shop-home-q">
            Search the shop in your own words
          </label>
          <textarea
            className="cat__q"
            id="shop-home-q"
            rows={2}
            maxLength={200}
            value={text}
            placeholder="A light gold chain for daily wear"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                go();
              }
            }}
          />
          <div className="cat__bar">
            <p className="cat__n mono">Buy online</p>
            <button type="submit" className="send" aria-label="Search the shop">
              <Icon name="search" />
            </button>
          </div>
        </form>
        {items.length ? (
          <ul className="cat__grid" aria-label="Pieces to buy online">
            {items.slice(0, 3).map((p, i) => (
              <Tile key={p.id} x={x} p={p} i={i} />
            ))}
          </ul>
        ) : (
          <div className="cat__none">
            <p>{list.isLoading ? "Opening the shop" : (list.data?.note ?? "There's nothing in the online shop just now.")}</p>
          </div>
        )}
      </div>
      <p className="w__fine sp-home__fine">{info.priced ? `Exact prices at today's rates, with GST. ${info.delivery.text}` : info.message}</p>
    </Widget>
  );
}

/** Home: "Shop online" while the shop takes orders, else the catalogue. */
export function ShopHomeWidget(x: ScreenProps) {
  const q = useShopInfo();
  if (q.isLoading) return <Widget id="shop-home" icon="tag" span={8} rows={2} title="Shop online" />;
  if (!selling(q.data)) return <Catalogue {...x} />;
  return <ShopHome x={x} info={q.data!} />;
}

/** Phones: three pieces from the shop while it takes orders, else three from the catalogue. */
export function PhoneShopPieces(x: ScreenProps) {
  const q = useShopInfo();
  const list = useShopPieces({ sort: "featured" }, selling(q.data));
  if (q.isLoading) return null;
  if (!selling(q.data)) return <PhonePieces {...x} />;
  const items = (list.data?.items ?? []).slice(0, 3);
  if (!items.length) return <PhonePieces {...x} />;
  return (
    <section aria-labelledby="p-shop">
      <div className="p-sec-k">
        <h2 id="p-shop">Shop online</h2>
        <Link to={x.href("shop")}>All {q.data!.count}</Link>
      </div>
      <ul className="p-pieces">
        {items.map((p, i) => (
          <Tile key={p.id} x={x} p={p} i={i} phone />
        ))}
      </ul>
    </section>
  );
}
