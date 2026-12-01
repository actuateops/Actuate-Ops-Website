// Jewellery OS's own screens: today's rates with the price-it calculator
// beside them, the catalogue with filters (POST /api/public/site/
// jewellery/catalogue), design with us (the brief and consultation times),
// old gold (the estimate and how it's worked out), and ring sizes with care
// and the hallmark. Every figure is the API's.

import { useEffect, useState } from "react";
import { useLocation } from "react-router";
import type { CatalogueCard } from "../../../../shared/products/jewellery/site.ts";
import type { SiteAnswer } from "../../../../shared/site.ts";
import { post } from "../../../lib/api.ts";
import { problem } from "../../../site/api.ts";
import { useAssistant } from "../../../site/assistant/context.tsx";
import { Btn, Chip, KV, MetaLink, Note, People, Steps, Widget } from "../../../site/kit.tsx";
import type { Screen, ScreenProps } from "../../../site/registry.ts";
import { RingChart } from "./cards.tsx";
import { BriefForm, ConsultPicker, hallmarkLine, jOf, PieceTile, Rule } from "./parts.tsx";
import { OldGoldWidget, PriceItWidget, RatesWidget } from "./widgets.tsx";

// ---------- Today's rates ----------

/** The making ranges and the hallmarking charge: what goes on top of the gold. */
function MakingWidget(x: ScreenProps) {
  const j = jOf(x);
  if (!j) return null;
  return (
    <Widget id="making" hue="c" icon="sliders" span={6} title="Making, by kind of work" desc="A percentage of the gold's value, set by how much handwork a piece takes.">
      <KV items={j.making.map((m) => [m.label, m.text])} />
      <Note icon="shield">{j.hallmark.text}</Note>
    </Widget>
  );
}

/** The rules on large bills: PAN above the limit, and the cash limit. */
function RulesWidget(x: ScreenProps) {
  const j = jOf(x);
  if (!j) return null;
  return (
    <Widget id="rules" hue="d" icon="shield" span={6} title="Large bills" desc={`GST is ${j.gst.jewellery}% on jewellery and ${j.gst.job_work}% on job work such as repairs.`}>
      <Rule icon="shield">{j.rules.text}</Rule>
      {j.hallmark.check && <Rule icon="info">{hallmarkLine(j)}</Rule>}
    </Widget>
  );
}

const ratesScreen: Screen = {
  path: "rates",
  nav: "rates",
  grid: "flow",
  title: () => "Today's rates",
  description: (x) => `Today's gold, silver and platinum rates at ${x.site.brand.name}, set by the studio each morning, with a price for any piece.`,
  head: (x) => {
    const r = jOf(x)?.rates;
    return {
      kicker: r?.date_label ? `Rates for ${r.date_label}` : undefined,
      title: "Today's rates",
      lede: "The studio's own rates for today, entered each morning. Every price on this site is worked out from them.",
    };
  },
  widgets: [RatesWidget({ span: 6, rows: 1, change: true, link: false }), PriceItWidget({ span: 6, rows: 1, full: true }), MakingWidget, RulesWidget],
};

// ---------- The catalogue ----------

const BUDGETS: { label: string; max: number | null }[] = [
  { label: "Any price", max: null },
  { label: "Under ₹25,000", max: 2500000 },
  { label: "Under ₹50,000", max: 5000000 },
  { label: "Under ₹1 lakh", max: 10000000 },
  { label: "Under ₹2 lakh", max: 20000000 },
  { label: "Under ₹5 lakh", max: 50000000 },
];

function CatalogueBody(x: ScreenProps) {
  const j = jOf(x);
  const a = useAssistant();
  const loc = useLocation();
  const [text, setText] = useState(() => new URLSearchParams(loc.search).get("q") ?? "");
  const [category, setCategory] = useState<string | null>(null);
  const [purity, setPurity] = useState("");
  const [budget, setBudget] = useState(0);
  const [query, setQuery] = useState(text);
  const [card, setCard] = useState<CatalogueCard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    let live = true;
    setBusy(true);
    const max = BUDGETS[budget]?.max;
    post<SiteAnswer>("/public/site/jewellery/catalogue", { text: query, ...(category ? { category } : {}), ...(purity ? { purity } : {}), ...(max ? { max } : {}) })
      .then((res) => {
        if (!live) return;
        setCard((res.cards.find((c) => c.type === "catalogue") as CatalogueCard | undefined) ?? null);
        setError(null);
      })
      .catch((e) => live && setError(problem(e)))
      .finally(() => live && setBusy(false));
    return () => {
      live = false;
    };
  }, [query, category, purity, budget]);
  if (!j) return null;
  const purities = j.rates.items;
  return (
    <div className="grid grid--flow">
      <Widget id="filters" hue="a" icon="search" span={4} title="Find a piece" desc="Search in your own words, or narrow it down. Prices are at today's rate.">
        <form
          className="cat__search cat__search--full"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(text.trim());
          }}
        >
          <label className="sr-only" htmlFor="catalogue-q">
            Search the catalogue in your own words
          </label>
          <textarea className="cat__q" id="catalogue-q" rows={2} maxLength={300} value={text} placeholder="A light diamond pendant for a gift" onChange={(e) => setText(e.target.value)} />
          <div className="cat__bar">
            <span />
            <Btn type="submit" variant="primary" size="sm" icon="search" busy={busy && query === text.trim()}>
              Search
            </Btn>
          </div>
        </form>
        <p className="filters__k mono" id="f-kind">
          Kind of piece
        </p>
        <div className="chips" role="group" aria-labelledby="f-kind">
          <Chip pressed={category === null} onClick={() => setCategory(null)}>
            All
          </Chip>
          {j.categories.map((c) => (
            <Chip key={c.value} pressed={category === c.value} onClick={() => setCategory(category === c.value ? null : c.value)}>
              {c.label} <span className="chip__n">{c.count}</span>
            </Chip>
          ))}
        </div>
        <div className="pair">
          <div className="field">
            <label className="field__label" htmlFor="f-purity">
              Metal
            </label>
            <select className="input select" id="f-purity" value={purity} onChange={(e) => setPurity(e.target.value)}>
              <option value="">Any</option>
              {purities.map((r) => (
                <option key={r.purity} value={r.purity}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field__label" htmlFor="f-budget">
              Budget
            </label>
            <select className="input select" id="f-budget" value={budget} onChange={(e) => setBudget(Number(e.target.value))}>
              {BUDGETS.map((b, i) => (
                <option key={b.label} value={i}>
                  {b.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        {(category || purity || budget || query) && (
          <Btn
            size="sm"
            variant="quiet"
            icon="close"
            onClick={() => {
              setCategory(null);
              setPurity("");
              setBudget(0);
              setText("");
              setQuery("");
            }}
          >
            Clear the search
          </Btn>
        )}
      </Widget>
      <Widget
        id="results"
        span={8}
        icon="image"
        title={card ? card.title : "The catalogue"}
        meta={card && card.more > 0 ? <span>{card.items.length} shown</span> : undefined}
        desc={card?.note}
        foot={
          <Btn size="sm" icon="cal" onClick={() => a.ask("Book a visit to try pieces in the studio")}>
            Book a visit to try them on
          </Btn>
        }
      >
        <div aria-live="polite" aria-busy={busy || undefined}>
          {error ? (
            <p className="form__err" role="alert">
              {error}
            </p>
          ) : card && card.items.length === 0 ? (
            <div className="cat__none">
              <p>Nothing in stock fits that just now. We can make it for you.</p>
              <Btn size="sm" to={x.href("design")} iconEnd="arrow">
                Design it with us
              </Btn>
            </div>
          ) : (
            <ul className="cat__grid cat__grid--full">
              {(card?.items ?? j.highlights).map((p, i) => (
                <PieceTile key={p.id} p={p} i={i} detail />
              ))}
            </ul>
          )}
        </div>
      </Widget>
    </div>
  );
}

const catalogueScreen: Screen = {
  path: "catalogue",
  nav: "catalogue",
  grid: "flow",
  title: () => "Catalogue",
  description: (x) => `Pieces in stock at ${x.site.brand.name}, priced at today's rate with making, stones and GST.`,
  head: (x) => ({ kicker: jOf(x)?.rates.date_label ? `Prices at the rates for ${jOf(x)!.rates.date_label}` : undefined, title: "Catalogue", lede: "Pieces in stock, each priced at today's rate with making, the stones and GST." }),
  body: CatalogueBody,
};

// ---------- Design with us ----------

function BriefWidget(x: ScreenProps) {
  if (!jOf(x)) return null;
  return (
    <Widget id="brief" hue="b" icon="edit" span={6} title="Send a brief" desc="A photo of something you like, a few words, or both. The designer replies on WhatsApp.">
      <BriefForm bare />
    </Widget>
  );
}

function ConsultWidget(x: ScreenProps) {
  const j = jOf(x);
  if (!j) return null;
  return (
    <Widget id="consult" hue="a" icon="cal" span={6} title="Book a consultation" desc={j.consult.text}>
      <ConsultPicker x={x} />
    </Widget>
  );
}

function HowWidget(x: ScreenProps) {
  const j = jOf(x);
  if (!j) return null;
  return (
    <Widget id="how" hue="c" icon="list" span={12} title="How a custom piece is made" desc={`Usually ${j.durations.orders} from the brief to ready. You approve the design before anything is made.`}>
      <Steps
        label="How a custom piece is made"
        items={[
          { icon: "doc", when: "First", what: "Your brief" },
          { icon: "edit", when: "Then", what: "A sketch" },
          { icon: "cube", when: "Then", what: "A CAD design" },
          { icon: "check", when: "You", what: "Approve it" },
          { icon: "gem", when: "Then", what: "Casting and setting" },
          { icon: "shield", when: "Before you collect", what: "Hallmarking" },
        ]}
      />
      <Note icon="wallet">An advance of {j.durations.advance_pct}% starts the work and locks the gold rate. The balance uses the final weight.</Note>
    </Widget>
  );
}

function TeamWidget(x: ScreenProps) {
  const j = jOf(x);
  if (!j?.team.length) return null;
  return (
    <Widget id="team" hue="d" icon="users" span={12} title="Who you'll work with">
      <People items={j.team.map((t, i) => ({ key: t.name, name: t.name, role: t.title, tone: (["b", "c", "d"] as const)[i % 3] }))} />
    </Widget>
  );
}

const designScreen: Screen = {
  path: "design",
  nav: "design",
  grid: "flow",
  title: () => "Design with us",
  description: (x) => `Custom jewellery at ${x.site.brand.name}: send a brief from a photo, book a design consultation, and approve the design before it's made.`,
  head: (x) => ({ title: "Design with us", lede: jOf(x) ? `A brief from a photo or a few words, a consultation, then a design you approve. Usually ${jOf(x)!.durations.orders}.` : "A brief from a photo or a few words, a consultation, then a design you approve." }),
  widgets: [BriefWidget, ConsultWidget, HowWidget, TeamWidget],
};

// ---------- Old gold ----------

function WorkedWidget(x: ScreenProps) {
  const j = jOf(x);
  const a = useAssistant();
  if (!j) return null;
  return (
    <Widget
      id="worked"
      hue="c"
      icon="scale"
      span={6}
      title="How it's worked out"
      desc={j.old_gold.text}
      foot={
        <Btn variant="primary" size="sm" icon="cal" onClick={() => a.ask("Book a visit to test my old gold")}>
          Book a free test
        </Btn>
      }
    >
      <p className="filters__k mono">After the {j.old_gold.deduction_pct}% for melting, a gram</p>
      <KV items={j.old_gold.per_gram.map((p) => [p.label, p.amount.label])} />
      <Rule icon="shield">{j.rules.text}</Rule>
    </Widget>
  );
}

const oldGoldScreen: Screen = {
  path: "old-gold",
  nav: "old",
  grid: "flow",
  title: () => "Old gold",
  description: (x) => `What your old gold is worth towards a new piece at ${x.site.brand.name}: tested free, at today's rate.`,
  head: () => ({ title: "Old gold", lede: "What it might be worth towards a new piece, at today's rate. The free test in the studio decides the purity." }),
  widgets: [OldGoldWidget({ span: 6, rows: 1, full: true, desc: "Enter the weight, and the purity it might test at." }), WorkedWidget],
};

// ---------- Ring sizes and care ----------

function SizesWidget(x: ScreenProps) {
  const j = jOf(x);
  const a = useAssistant();
  if (!j?.ring_sizes.length) return null;
  return (
    <Widget
      id="sizes"
      hue="c"
      icon="ring"
      span={6}
      title="Ring sizes"
      desc="Measure the inside of a ring that fits, then find the size."
      foot={
        <Btn size="sm" icon="spark" onClick={() => a.ask("Ring size help")}>
          Help me find my size
        </Btn>
      }
    >
      <RingChart rows={j.ring_sizes} />
      {j.ring_note && <Note icon="ruler">{j.ring_note}</Note>}
    </Widget>
  );
}

function CareWidget(x: ScreenProps) {
  const j = jOf(x);
  if (!j?.care.length) return null;
  return (
    <Widget id="care" hue="b" icon="heart" span={6} title="Caring for your jewellery" meta={<MetaLink to={x.href("questions")}>Questions</MetaLink>}>
      <ul className="care-list">
        {j.care.map((t) => (
          <li key={t.title}>
            <p className="care-list__t">{t.title}</p>
            <p className="answer-card__sub">{t.text}</p>
          </li>
        ))}
      </ul>
      {j.hallmark.check && <Rule icon="shield">{hallmarkLine(j)}</Rule>}
    </Widget>
  );
}

const sizesScreen: Screen = {
  path: "sizes",
  nav: "catalogue",
  grid: "flow",
  title: () => "Ring sizes and care",
  head: () => ({ title: "Ring sizes and care", lede: "Find your ring size, and keep your pieces looking their best." }),
  widgets: [SizesWidget, CareWidget],
};

export const JEWELLERY_SCREENS: Screen[] = [ratesScreen, catalogueScreen, designScreen, oldGoldScreen, sizesScreen];
