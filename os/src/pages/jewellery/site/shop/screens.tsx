// The shop screen (`shop`): the pieces for sale with filters and a search
// in plain words, each priced exactly at today's rate; and, at
// shop?piece=<id>, a piece's own page with the price line by line, its
// weights, stones and hallmark, delivery and returns, four like it, "Add
// to bag", "Ask about this piece" and "Try it on".

import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import type { ShopInfo } from "../../../../../shared/products/jewellery/shop.ts";
import { ApiError, problem } from "../../../../site/api.ts";
import { useAssistant } from "../../../../site/assistant/context.tsx";
import { Icon } from "../../../../site/icons.tsx";
import { Btn, Chip, KV, PhotoSlot, Tag, Widget } from "../../../../site/kit.tsx";
import type { Screen, ScreenProps, SiteData } from "../../../../site/registry.ts";
import { jOf, Rule, Slip } from "../parts.tsx";
import { useShopInfo, useShopPiece, useShopPieces } from "./api.ts";
import { queryFrom } from "./logic.ts";
import { AddToBag, BagLink, ContactActions, PricesWhen, shopArt, ShopCard, ShopOff, ShopWait } from "./parts.tsx";
import { TryOn } from "./tryon.tsx";

/** Pieces' names as the shop has listed them, so a piece's page can carry its name as its title. */
const names = new Map<string, string>();
const pieceIn = (search: string) => {
  const id = new URLSearchParams(search).get("piece");
  return id && /^[a-z0-9_]{3,64}$/i.test(id) ? id : null;
};

/** The shop's frame: its details first, then the shop's own screen, or why there isn't one. */
export function ShopGate({ x, children, wait }: { x: SiteData; wait?: string; children: (info: ShopInfo) => ReactNode }) {
  const q = useShopInfo();
  if (q.isLoading) return <ShopWait label={wait} />;
  if (q.error || !q.data)
    return (
      <div className="grid grid--flow">
        <Widget id="shop-error" span={8} icon="info" title="The shop didn't open" desc={problem(q.error)} foot={<Btn size="sm" icon="refresh" onClick={() => void q.refetch()}>Try again</Btn>} />
      </div>
    );
  if (!q.data.on) return <ShopOff x={x} message={q.data.message} />;
  return <>{children(q.data)}</>;
}

// ---------- The list ----------

function ShopList({ x, info }: { x: SiteData; info: ShopInfo }) {
  const [search, setSearch] = useSearchParams();
  const q = queryFrom(search);
  const [text, setText] = useState(q.q);
  useEffect(() => setText(q.q), [q.q]);
  const list = useShopPieces(q);
  const set = (patch: Record<string, string | null>) => {
    const n = new URLSearchParams(search);
    for (const [k, v] of Object.entries(patch)) {
      if (v) n.set(k, v);
      else n.delete(k);
    }
    if (!("page" in patch)) n.delete("page");
    setSearch(n, { replace: true });
  };
  useEffect(() => {
    for (const p of list.data?.items ?? []) names.set(p.id, p.name);
  }, [list.data]);
  const filtered = !!(q.q || q.category || q.purity || q.occasion || q.band || q.sort);
  const data = list.data;
  const selects = (
    <div className="sp-selects">
      <SelectField id="sp-purity" label="Metal" value={q.purity ?? ""} onChange={(v) => set({ purity: v })} options={info.purities.map((o) => ({ value: o.value, label: `${o.label} (${o.count})` }))} any="Any" />
      <SelectField id="sp-occasion" label="Occasion" value={q.occasion ?? ""} onChange={(v) => set({ occasion: v })} options={info.occasions.map((o) => ({ value: o.value, label: `${o.label} (${o.count})` }))} any="Any" />
      {info.bands.length > 0 && <SelectField id="sp-band" label="Price" value={q.band ?? ""} onChange={(v) => set({ band: v })} options={info.bands.map((o) => ({ value: o.value, label: `${o.label} (${o.count})` }))} any="Any" />}
      <SelectField id="sp-sort" label="Order" value={q.sort ?? ""} onChange={(v) => set({ sort: v })} options={info.sorts.filter((s) => s.value !== "featured")} any={info.sorts.find((s) => s.value === "featured")?.label ?? "Our picks first"} />
    </div>
  );
  return (
    <div className="grid grid--flow sp-grid">
      <Widget id="shop-filters" hue="a" icon="search" span={4} title="Find a piece" desc="Search in your own words, or narrow it down by kind, metal, occasion and price.">
        <form
          className="cat__search cat__search--full"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            set({ q: text.trim() || null });
          }}
        >
          <label className="sr-only" htmlFor="shop-q">
            Search the shop in your own words
          </label>
          <textarea
            className="cat__q"
            id="shop-q"
            rows={2}
            maxLength={200}
            value={text}
            placeholder="A light gold chain under 50,000"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                set({ q: text.trim() || null });
              }
            }}
          />
          <div className="cat__bar">
            <span />
            <Btn type="submit" variant="primary" size="sm" icon="search">
              Search
            </Btn>
          </div>
        </form>
        <p className="filters__k mono" id="sp-kind">
          Kind of piece
        </p>
        <div className="chips sp-chips" role="group" aria-labelledby="sp-kind">
          <Chip pressed={!q.category} onClick={() => set({ category: null })}>
            All <span className="chip__n">{info.count}</span>
          </Chip>
          {info.categories.map((c) => (
            <Chip key={c.value} pressed={q.category === c.value} onClick={() => set({ category: q.category === c.value ? null : c.value })}>
              {c.label} <span className="chip__n">{c.count}</span>
            </Chip>
          ))}
        </div>
        {x.phone ? (
          <details className="more">
            <summary>
              Metal, occasion, price and order<span className="more__k">{[q.purity, q.occasion, q.band, q.sort].filter(Boolean).length || "None"} set</span>
            </summary>
            {selects}
          </details>
        ) : (
          selects
        )}
        {filtered && (
          <Btn
            size="sm"
            variant="quiet"
            icon="close"
            onClick={() => {
              setText("");
              set({ q: null, category: null, purity: null, occasion: null, band: null, sort: null });
            }}
          >
            Clear the search and filters
          </Btn>
        )}
      </Widget>
      <Widget
        id="shop-pieces"
        icon="image"
        span={8}
        title={data ? (data.count === 1 ? "1 piece" : `${data.count} pieces`) : "Pieces for sale"}
        meta={data && data.pages > 1 ? <span>Page {data.page} of {data.pages}</span> : undefined}
        desc={<PricesWhen x={x} info={info} />}
      >
        {info.message && (
          <Rule icon="info">
            {info.message}
          </Rule>
        )}
        <div aria-live="polite" aria-busy={list.isFetching || undefined} className="sp-results">
          {list.error ? (
            <p className="form__err" role="alert">
              {problem(list.error)}
            </p>
          ) : !data ? (
            <div className="calc calc--wait" aria-hidden="true" />
          ) : data.items.length === 0 ? (
            <div className="cat__none">
              <p>{data.note || "Nothing in the online shop fits that just now."}</p>
              <div className="sp-acts">
                {filtered && (
                  <Btn
                    size="sm"
                    icon="close"
                    onClick={() => {
                      setText("");
                      set({ q: null, category: null, purity: null, occasion: null, band: null, sort: null });
                    }}
                  >
                    Clear the filters
                  </Btn>
                )}
                <Btn size="sm" to={x.href("design")} iconEnd="arrow">
                  Ask us to make it
                </Btn>
              </div>
            </div>
          ) : (
            <>
              {data.note && <p className="sp-note">{data.note}</p>}
              <ul className="sp-cards" aria-label="Pieces for sale">
                {data.items.map((p, i) => (
                  <ShopCard key={p.id} x={x} info={info} p={p} i={i} />
                ))}
              </ul>
              {data.pages > 1 && (
                <nav className="sp-pages" aria-label="Pages of pieces">
                  <Btn size="sm" icon="back" disabled={data.page <= 1} onClick={() => set({ page: data.page > 2 ? String(data.page - 1) : null })}>
                    Previous page
                  </Btn>
                  <span className="mono">
                    {data.page} of {data.pages}
                  </span>
                  <Btn size="sm" iconEnd="chev" disabled={data.page >= data.pages} onClick={() => set({ page: String(data.page + 1) })}>
                    Next page
                  </Btn>
                </nav>
              )}
            </>
          )}
        </div>
        <div className="sp-policy">
          <Rule icon="shield">{info.delivery.text} {info.pickup.text}</Rule>
          <Rule icon="info">{info.returns.text}</Rule>
        </div>
      </Widget>
    </div>
  );
}

function SelectField({ id, label, value, onChange, options, any }: { id: string; label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; any: string }) {
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      <select className="input select" id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{any}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

// ---------- A piece's page ----------

function PiecePage({ x, info, id }: { x: SiteData; info: ShopInfo; id: string }) {
  const q = useShopPiece(id);
  const a = useAssistant();
  const loc = useLocation();
  const navigate = useNavigate();
  const [trying, setTrying] = useState(false);
  const d = q.data;
  // The page's title is the piece's name: once it's known, the head is drawn again with it.
  useEffect(() => {
    if (!d || names.get(d.id) === d.name) return;
    names.set(d.id, d.name);
    navigate(`${loc.pathname}${loc.search}${loc.hash}`, { replace: true, state: { named: d.id } });
  }, [d, loc.pathname, loc.search, loc.hash, navigate]);
  useEffect(() => setTrying(false), [id]);
  if (q.isLoading) return <ShopWait label="Opening the piece" />;
  if (q.error || !d) {
    const gone = q.error instanceof ApiError && q.error.status === 404;
    return (
      <div className="grid grid--flow">
        <Widget
          id="piece-gone"
          hue="a"
          icon="image"
          span={8}
          title={gone ? "This piece isn't in the online shop any more" : "The piece didn't open"}
          desc={gone ? "It may have been sold, or taken off the shop. There are more like it." : problem(q.error)}
          foot={
            <Btn variant="primary" size="sm" to={x.href("shop")} iconEnd="arrow">
              See the pieces in the shop
            </Btn>
          }
        />
      </div>
    );
  }
  const art = shopArt(d, 0);
  const askAbout = () => a.ask(`Tell me about the ${d.name} (${d.tag})`, { shown: `Tell me about the ${d.name}` });
  return (
    <div className="grid grid--flow sp-grid">
      <Widget id="piece-photo" span={7} className="sp-photo" icon="image" title={d.photo_url ? "Photo" : "How it looks"} meta={<span>{d.tag}</span>}>
        {trying && d.photo_url ? (
          <TryOn src={d.photo_url} name={d.name} onClose={() => setTrying(false)} />
        ) : (
          <>
            <PhotoSlot src={d.photo_url} alt={`${d.name}, ${d.detail}`} art={art.art} tone={art.tone} label={d.photo_url ? "" : "Photo to come"} className="sp-photo__img" />
            {d.photo_url && (
              <div className="sp-photo__acts">
                <Btn size="sm" icon="camera" onClick={() => setTrying(true)} aria-describedby="tryon-why">
                  Try it on
                </Btn>
                <p className="w__fine" id="tryon-why">
                  See it on a photo of yourself. Your photo stays on this device: it's never uploaded.
                </p>
              </div>
            )}
          </>
        )}
      </Widget>
      <Widget id="piece-buy" span={5} hue="a" icon="tag" title={d.can_buy ? "Buy it online" : "Buying it"} meta={<span>{d.purity_label}</span>}>
        <p className="sp-price">{d.price_label}</p>
        <p className="w__fine">
          <PricesWhen x={x} info={info} />
        </p>
        <div className="sp-tags">
          <Tag>{d.weight_label}</Tag>
          {d.stones_label && <Tag>{d.stones_label}</Tag>}
          {d.hallmark.huid && (
            <Tag tone="ok" icon="shield">
              HUID {d.hallmark.huid}
            </Tag>
          )}
        </div>
        {!d.can_buy && d.reason && (
          <Rule icon="info">
            {d.reason}
          </Rule>
        )}
        <div className="sp-buy__acts">
          {d.can_buy ? <AddToBag x={x} info={info} p={d} size="md" block={false} /> : null}
          <Btn icon="chat" onClick={askAbout}>
            Ask about this piece
          </Btn>
        </div>
        {!info.selling && <ContactActions x={x} />}
        <Rule icon="shield">{d.delivery_line}</Rule>
        <Rule icon="info">{d.return_line}</Rule>
      </Widget>
      <Widget id="piece-price" span={6} hue="d" icon="scale" title="How the price is worked out" desc={d.breakdown ? d.breakdown.rate_label : undefined}>
        {d.breakdown ? (
          <>
            <Slip lines={d.breakdown.lines} gst={d.breakdown.gst} total={d.breakdown.total.label} totalLabel="Price" basis />
            <p className="calc__fine">{d.breakdown.note} The bill has the same lines.</p>
          </>
        ) : (
          <p className="calc__fine">{info.message || "The price will be up once the studio sets today's rates."}</p>
        )}
      </Widget>
      <Widget id="piece-facts" span={6} hue="c" icon="gem" title="The piece">
        {d.description && <p className="sp-desc">{d.description}</p>}
        <KV
          items={(
            [
              ["Purity", d.purity_label],
              ["Gross weight", d.gross_label],
              ["Net metal weight", d.net_label],
              ["Stones' weight", d.stone_weight_label],
              ...d.stones.map((s) => [s.type_label, [s.count ? `${s.count}` : "", s.carat ? `${s.carat} ct` : "", s.weight_label].filter(Boolean).join(", ")] as [string, string]),
              ["Certificate", d.certificate],
              ["Tag", d.tag],
            ] as [string, string][]
          ).filter(([, v]) => v)}
        />
        <Rule icon="shield">{d.hallmark.text}</Rule>
      </Widget>
      {d.similar.length > 0 && (
        <Widget id="piece-similar" span={12} icon="image" title="Like this one" desc="The same kind of piece, close in weight and price.">
          <ul className="sp-cards sp-cards--four" aria-label="Pieces like this one">
            {d.similar.map((p, i) => (
              <ShopCard key={p.id} x={x} info={info} p={p} i={i + 1} />
            ))}
          </ul>
        </Widget>
      )}
    </div>
  );
}

function ShopBody(x: ScreenProps) {
  const [search] = useSearchParams();
  const piece = pieceIn(`?${search.toString()}`);
  return <ShopGate x={x} wait={piece ? "Opening the piece" : "Opening the shop"}>{(info) => (piece ? <PiecePage x={x} info={info} id={piece} /> : <ShopList x={x} info={info} />)}</ShopGate>;
}

export const shopScreen: Screen = {
  path: "shop",
  nav: "shop",
  grid: "flow",
  title: () => {
    const id = pieceIn(location.search);
    return id ? (names.get(id) ?? "A piece from the shop") : "Shop online";
  },
  description: (x) => `Buy jewellery online from ${x.site.brand.name}: pieces in stock, each priced exactly at today's rate with making, stones and GST, with insured delivery or collection from the studio.`,
  head: (x) => {
    const id = pieceIn(location.search);
    const r = jOf(x)?.rates;
    if (id)
      return {
        kicker: (
          <Link className="sp-back" to={x.href("shop")}>
            <Icon name="back" />
            All pieces in the shop
          </Link>
        ),
        title: names.get(id) ?? "A piece from the shop",
        end: <BagLink x={x} />,
      };
    return {
      kicker: r?.today ? `Prices at the rates for ${r.date_label}` : undefined,
      title: "Shop online",
      lede: "Pieces in stock you can buy here, each priced exactly at today's rate with GST.",
      end: <BagLink x={x} />,
    };
  },
  body: ShopBody,
};

