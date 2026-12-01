// Jewellery OS's widgets, from the approved mocks (os/mocks/app/
// jewellery-home.html and jewellery-phone-home.html): today's rates on the
// board (the studio's own, entered each morning), price it, design with us,
// old gold, the catalogue searched in plain words, "Your order", and on
// phones the quick actions and three pieces in a row. Fuller versions of
// each sit on their own screens (screens.tsx). Every figure is the API's.

import { useEffect, useState } from "react";
import { Link } from "react-router";
import type { CatalogueCard, PieceItem } from "../../../../shared/products/jewellery/site.ts";
import type { SiteAnswer } from "../../../../shared/site.ts";
import { post } from "../../../lib/api.ts";
import { problem } from "../../../site/api.ts";
import { useAssistant } from "../../../site/assistant/context.tsx";
import { MeLinkForm } from "../../../site/cards/forms.tsx";
import { Icon, type IconName } from "../../../site/icons.tsx";
import { Btn, MetaLink, Stats, Widget, type WidgetProps } from "../../../site/kit.tsx";
import type { ScreenProps } from "../../../site/registry.ts";
import { BriefForm, jOf, OldGold, PieceTile, PriceIt, RatesBoard, RatesWhen } from "./parts.tsx";

type Box = { span?: WidgetProps["span"]; rows?: WidgetProps["rows"] };

/** Today's rates on the split-flap board, with when the studio set them. */
export function RatesWidget(o: Box & { max?: number; change?: boolean; link?: boolean } = {}) {
  return function Rates(x: ScreenProps) {
    const card = jOf(x)?.rates;
    if (!card) return null;
    const phoneRows = x.phone && o.max ? [...card.items.filter((r) => ["k24", "k22", "k18", "silver"].includes(r.purity)), ...card.items.filter((r) => !["k24", "k22", "k18", "silver"].includes(r.purity))] : card.items;
    return (
      <Widget
        id="rates"
        look="board"
        icon="bars"
        span={o.span ?? 5}
        rows={o.rows ?? 2}
        title="Today's rates"
        meta={o.link === false || x.phone ? <span>{card.date_label}</span> : <MetaLink to={`${x.href("rates")}#price-it`}>Price a piece</MetaLink>}
        desc={<RatesWhen card={card} />}
      >
        {card.items.length ? <RatesBoard card={{ ...card, items: phoneRows }} max={o.max} change={o.change} /> : <p className="rates__none">{card.note}</p>}
      </Widget>
    );
  };
}

/** Price it: purity, weight and making to a worked price at today's rate. */
export function PriceItWidget(o: Box & { full?: boolean } = {}) {
  return function PriceItW(x: ScreenProps) {
    if (!jOf(x)) return null;
    return (
      <Widget id="price-it" hue="a" icon="scale" span={o.span ?? 4} rows={o.rows ?? 2} title="Price it" meta={<span>At today's rate</span>} desc={o.full ? "Choose the purity, the weight and the making. Every line below is worked out from the studio's rates." : undefined}>
        <PriceIt x={x} full={o.full} />
      </Widget>
    );
  };
}

/** Design with us: a photo or a few words become a brief; then a consultation. */
export function DesignWidget(o: Box = {}) {
  return function Design(x: ScreenProps) {
    const a = useAssistant();
    const j = jOf(x);
    if (!j) return null;
    const host = j.consult.next[0]?.host;
    return (
      <Widget
        id="design"
        hue="b"
        icon="edit"
        span={o.span ?? 4}
        rows={o.rows ?? 2}
        title="Design with us"
        desc="Show us what you like. You get a brief, then a consultation."
        foot={
          <Btn variant="primary" size="sm" icon="cal" onClick={() => a.ask("Book a design consultation")}>
            Book a consultation
          </Btn>
        }
      >
        <label className="drop">
          <input
            type="file"
            className="sr-only"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) a.say({ you: "Send a design brief with my photo", body: <BriefForm file={f} /> });
            }}
          />
          <Icon name="upload" />
          <span>
            <b>Upload a photo</b>or describe it in the chat
          </span>
        </label>
        <div className="found inner brief">
          <p className="found__k mono">
            <span>What happens next</span>
          </p>
          <ol className="brief__steps">
            <li>A designer turns it into a sketch, then a CAD design you approve.</li>
            {host && (
              <li>
                A consultation with {host}, {j.consult.minutes} minutes, {j.consult.modes.length > 1 ? "in the studio or on a video call" : "in the studio"}.
              </li>
            )}
            <li>Usually {j.durations.orders} from the brief to ready.</li>
          </ol>
        </div>
      </Widget>
    );
  };
}

/** Old gold: what it might be worth towards a new piece, at today's rate. */
export function OldGoldWidget(o: Box & { full?: boolean; desc?: string } = {}) {
  return function OldGoldW(x: ScreenProps) {
    const a = useAssistant();
    const j = jOf(x);
    if (!j) return null;
    return (
      <Widget
        id="old-gold"
        hue="d"
        icon="repeat"
        span={o.span ?? 4}
        rows={o.rows ?? 2}
        title="Old gold"
        meta={<span>Estimate</span>}
        desc={o.desc ?? `Tested free here, then valued at today's rate, less ${j.old_gold.deduction_pct}% for melting.`}
        foot={
          <Btn size="sm" icon="spark" onClick={() => a.ask("Remake my old gold")}>
            Remake it into something new
          </Btn>
        }
      >
        <OldGold x={x} full={o.full} />
      </Widget>
    );
  };
}

/** The catalogue searched in plain words (POST /api/public/site/jewellery/catalogue): what fits, at today's rate. */
export function CatalogueWidget(o: Box = {}) {
  return function Catalogue(x: ScreenProps) {
    const j = jOf(x);
    const [text, setText] = useState(() => x.site.suggestions.find((s) => /pendant|ring|chain|earring|necklace|bangle/i.test(s)) ?? "");
    const [card, setCard] = useState<CatalogueCard | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const run = async (t: string) => {
      setBusy(true);
      try {
        const res = await post<SiteAnswer>("/public/site/jewellery/catalogue", { text: t });
        setCard((res.cards.find((c) => c.type === "catalogue") as CatalogueCard | undefined) ?? null);
        setError(null);
      } catch (e) {
        setError(problem(e));
      } finally {
        setBusy(false);
      }
    };
    useEffect(() => {
      void run(text);
      // Once, with the example the box starts on.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    if (!j) return null;
    const items: PieceItem[] = card ? card.items : j.highlights;
    return (
      <Widget id="catalogue" icon="image" span={o.span ?? 8} rows={o.rows ?? 2} title="Catalogue" meta={<MetaLink to={x.href("catalogue")}>All pieces</MetaLink>}>
        <div className="cat">
          <form
            className="cat__search"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              void run(text.trim());
            }}
          >
            <label className="sr-only" htmlFor="cat-q">
              Search the catalogue in your own words
            </label>
            <textarea
              className="cat__q"
              id="cat-q"
              rows={2}
              maxLength={300}
              value={text}
              placeholder="A gold chain for daily wear"
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void run(text.trim());
                }
              }}
            />
            <div className="cat__bar">
              <p className="cat__n mono" aria-live="polite">
                {error ? "Try again" : card ? card.title : `${j.categories.reduce((n, c) => n + c.count, 0)} pieces`}
              </p>
              <button type="submit" className="send" aria-label="Search the catalogue" aria-busy={busy || undefined}>
                <Icon name="search" />
              </button>
            </div>
          </form>
          {items.length ? (
            <ul className="cat__grid" aria-label="Pieces that fit">
              {items.slice(0, 3).map((p, i) => (
                <PieceTile key={p.id} p={p} i={i} />
              ))}
            </ul>
          ) : (
            <div className="cat__none">
              <p>{error ?? card?.note ?? "Nothing fits that yet."}</p>
              <Btn size="sm" to={x.href("design")} iconEnd="arrow">
                Design it with us
              </Btn>
            </div>
          )}
        </div>
      </Widget>
    );
  };
}

/** "Your order": how orders work here, and the link to their own page. */
export function YourOrderWidget(o: Box = {}) {
  return function YourOrder(x: ScreenProps) {
    const a = useAssistant();
    const j = jOf(x);
    if (!j) return null;
    const split = (s: string): [string, string] => {
      const m = /^(.*\d)\s+(\D+)$/.exec(s);
      return m ? [m[1]!, m[2]!] : [s, ""];
    };
    const [ov, ou] = split(j.durations.orders);
    const [rv, ru] = split(j.durations.repairs);
    return (
      <Widget
        id="your-order"
        look="vivid"
        icon="gem"
        span={o.span ?? 4}
        rows={o.rows ?? 2}
        title="Your order"
        desc="Its stages, the design to approve and your payments, on your own page."
        foot={
          <Btn variant="light" size="sm" icon="wa" onClick={() => a.say({ you: "Send me the link to my order", body: <MeLinkForm /> })}>
            Get my link on WhatsApp
          </Btn>
        }
      >
        <Stats
          items={[
            { value: ov, label: `${ou} from brief to ready` },
            { value: `${j.durations.advance_pct}%`, label: "advance to start" },
            { value: rv, label: `${ru} for a repair` },
          ]}
        />
      </Widget>
    );
  };
}

// ---------- Phones ----------

/** On phones: Price it, Old gold, Ring size and Design. */
export function QuickActions(x: ScreenProps) {
  const items: { label: string; icon: IconName; hue: "a" | "b" | "c" | "d"; to: string }[] = [
    { label: "Price it", icon: "scale", hue: "a", to: "rates" },
    { label: "Old gold", icon: "repeat", hue: "d", to: "old-gold" },
    { label: "Ring size", icon: "ring", hue: "c", to: "sizes" },
    { label: "Design", icon: "edit", hue: "b", to: "design" },
  ];
  return (
    <nav className="quick" aria-label="Quick actions">
      {items.map((q) => (
        <Link key={q.label} to={x.href(q.to)} style={{ ["--q-tone" as string]: `var(--tone-${q.hue})`, ["--q-ink" as string]: `var(--hue-${q.hue})` }}>
          <span className="q-icon" aria-hidden="true">
            <Icon name={q.icon} />
          </span>
          {q.label}
        </Link>
      ))}
    </nav>
  );
}

/** On phones: three of the studio's highlighted pieces in a row. */
export function PhonePieces(x: ScreenProps) {
  const list = (jOf(x)?.highlights ?? []).slice(0, 3);
  if (!list.length) return null;
  return (
    <section aria-labelledby="p-cat">
      <div className="p-sec-k">
        <h2 id="p-cat">From the catalogue</h2>
        <Link to={x.href("catalogue")}>Search it</Link>
      </div>
      <ul className="p-pieces">
        {list.map((p, i) => (
          <PieceTile key={p.id} p={p} i={i} phone />
        ))}
      </ul>
    </section>
  );
}
