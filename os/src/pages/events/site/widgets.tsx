// Event OS's own widgets: the plan from one line, the date check on the
// company's booked calendar, the budget builder, the mood board, the
// portfolio and "Your event". Each is a factory like the shared ones
// (src/site/widgets.tsx): its options give the fuller version on its own
// screen. Live data comes from the site's "events" block, the conversation
// (the latest plan or date the visitor asked about) and the product's routes.

import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import type { BudgetCard, Decor, IdeasCard, PlanCard } from "../../../../shared/products/events/site.ts";
import type { AskResponse, SiteAnswer } from "../../../../shared/site.ts";
import { formatDate } from "../../../../shared/dates.ts";
import { money } from "../../../../shared/format.ts";
import { post } from "../../../lib/api.ts";
import { useAssistant } from "../../../site/assistant/context.tsx";
import { MeLinkForm } from "../../../site/cards/forms.tsx";
import { Icon } from "../../../site/icons.tsx";
import { Btn, Chip, MetaLink, PhotoSlot, Widget, type WidgetProps } from "../../../site/kit.tsx";
import type { ScreenProps, SiteData } from "../../../site/registry.ts";
import { artFor, hasScreen, shortName } from "../../../site/widgets.tsx";
import { addMonths, dayLong, dayShort, enquiryAnswer, factsOf, Month, monthLabel, Mood, NO_FACTS, Split, useFacts, useLatestCard } from "./parts.tsx";

type Box = { id?: string; span?: WidgetProps["span"]; rows?: WidgetProps["rows"]; full?: boolean };

/** "Dec 2026". */
const monthShort = (month: string) => formatDate(`${month}-01`).replace(/^1 /, "");

const AiTag = ({ children = "Assistant" }: { children?: string }) => (
  <span className="ai-tag">
    <Icon name="spark" />
    {children}
  </span>
);

// ---------- Your plan ----------

/** The example line's plan, asked once (outside the conversation) so the widget shows real figures before the visitor types anything. */
function useExamplePlan(x: SiteData, line: string | undefined) {
  return useQuery({
    queryKey: ["site", "events", "example-plan", line],
    queryFn: () => post<AskResponse>("/public/site/ask", { message: line }).then((r) => (r.cards.find((c) => c.type === "plan") as PlanCard | undefined) ?? null),
    enabled: !!line,
    staleTime: Infinity,
    retry: false,
  });
}

/** The plan from one line: its functions, the budget split as bars, and "Get a proposal". */
export function PlanWidget(o: Box = {}) {
  return function Plan(x: ScreenProps) {
    const a = useAssistant();
    const mine = useLatestCard("plan");
    const told = useFacts();
    const line = x.site.suggestions.find((s) => /\d/.test(s) && /guest/i.test(s)) ?? x.site.suggestions[0];
    const example = useExamplePlan(x, mine ? undefined : line);
    const plan = mine ?? example.data ?? null;
    // The example's figures aren't theirs: its "Get a proposal" sends only what they've told the assistant.
    const facts = mine ? factsOf(mine.actions) : told;
    const from = mine ? (plan ? factsOf(plan.actions).message : "") : line;
    const full = !!o.full;
    return (
      <Widget
        id={o.id ?? "your-plan"}
        hue="a"
        span={o.span ?? 5}
        rows={o.rows ?? 2}
        icon="list"
        title={mine ? "Your plan" : "A plan from one line"}
        meta={mine ? <AiTag /> : "Example"}
        foot={
          plan ? (
            <>
              <Btn variant="primary" size="sm" icon="doc" onClick={() => a.say(enquiryAnswer(facts))}>
                Get a proposal
              </Btn>
              <p className="w__fine">
                {plan.budget ? (
                  <>
                    Split of <b>{plan.budget.label}</b>
                    {/* The bars are their budget; when it's below what this usually costs, say so beside it. */}
                    {plan.budget.amount < plan.estimate.low && (
                      <>
                        . Usually <b>{plan.estimate.label.replace(/ lakh to /, " to ")}</b>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    Usually <b>{plan.estimate.label.replace(/ lakh to /, " to ")}</b>
                  </>
                )}
              </p>
            </>
          ) : (
            <Btn variant="primary" size="sm" icon="spark" onClick={() => a.focus()}>
              Tell us in one line
            </Btn>
          )
        }
      >
        {plan ? (
          <>
            {from && (
              <p className="from-line">
                From <q>{from}</q>
              </p>
            )}
            <ul className="fns" aria-label="Functions">
              {plan.functions.map((f) => (
                <li key={f.name} className="fn" title={f.about}>
                  {f.name}
                </li>
              ))}
            </ul>
            {full && plan.functions.some((f) => f.about) && (
              <dl className="plan-fns">
                {plan.functions.map((f) => (
                  <div key={f.name}>
                    <dt>{f.name}</dt>
                    <dd>{f.about}</dd>
                  </div>
                ))}
              </dl>
            )}
            <Split split={plan.split} label={plan.budget ? `How ${plan.budget.label} splits` : "How a typical budget splits"} />
            {full && (
              <p className="w__fine plan-note">
                {plan.budget_note} {plan.availability ? `${plan.availability.label}.` : ""} A planner checks every proposal before it reaches you.
              </p>
            )}
          </>
        ) : (
          <p className="w__fine">{example.isLoading ? "Sketching an example plan" : `Tell us the occasion, the city, roughly how many guests and a budget. You'll see the functions and how the budget splits, from ${shortName(x)}'s own prices.`}</p>
        )}
      </Widget>
    );
  };
}

// ---------- Is your date free? ----------

/** A month calendar with the company's booked days; pick a free day to ask to hold it. */
export function DatesWidget(o: Box & { months?: number } = {}) {
  return function Dates(x: ScreenProps) {
    const a = useAssistant();
    const facts = useFacts();
    const asked = useLatestCard("availability");
    const today = x.site.today;
    const booked = useMemo(() => new Set(x.site.events?.booked ?? []), [x.site.events?.booked]);
    const first = today.slice(0, 7);
    const last = addMonths(first, 11);
    const fromChat = asked?.date ?? facts.date ?? null;
    const [picked, setPicked] = useState<string | null>(fromChat);
    const [month, setMonth] = useState((fromChat ?? today).slice(0, 7));
    // A date asked about in the conversation shows here too.
    useEffect(() => {
      if (!fromChat) return;
      setPicked(fromChat);
      if (fromChat.slice(0, 7) >= first && fromChat.slice(0, 7) <= last) setMonth(fromChat.slice(0, 7));
    }, [fromChat, first, last]);
    const free = picked ? !booked.has(picked) : null;
    const months = o.months ?? 1;
    const shown = Array.from({ length: months }, (_, i) => addMonths(month, i)).filter((m) => m <= last);
    const bookedIn = [...booked].filter((d) => shown.some((m) => d.startsWith(m)) && d >= today).length;
    return (
      <Widget
        id={o.id ?? "dates"}
        hue="c"
        span={o.span ?? 4}
        rows={o.rows ?? 2}
        icon="cal"
        title="Is your date free?"
        foot={
          picked && free ? (
            <Btn variant="secondary" size="sm" icon="cal" onClick={() => a.say(enquiryAnswer({ ...facts, date: picked, message: facts.message || `Can you hold ${dayLong(picked)} for us?` }, `Can you hold ${dayShort(picked)} for us?`, `Ask us to hold ${dayLong(picked)}`, "Leave your name and number. A planner calls you today to talk it through; the date is held once they confirm it."))}>
              Ask to hold {dayShort(picked).replace(/^\w+ /, "")}
            </Btn>
          ) : picked ? (
            <Btn variant="secondary" size="sm" icon="spark" onClick={() => a.ask(`Are you free on ${dayLong(picked)}?`, { shown: `Which days near ${dayShort(picked).replace(/^\w+ /, "")} are free?` })}>
              Find a free day nearby
            </Btn>
          ) : (
            <Btn variant="secondary" size="sm" icon="spark" onClick={() => a.ask("Which dates are free?")}>
              Ask which dates are free
            </Btn>
          )
        }
      >
        <div className="month-k">
          <span className="month-nav">
            <button type="button" className="icon-btn icon-btn--sm" aria-label="Previous month" disabled={month <= first} onClick={() => setMonth(addMonths(month, -1))}>
              <Icon name="back" />
            </button>
            <b aria-live="polite">{months > 1 && shown.length > 1 ? `${monthShort(shown[0]!)} to ${monthShort(shown[shown.length - 1]!)}` : monthLabel(month)}</b>
            <button type="button" className="icon-btn icon-btn--sm" aria-label="Next month" disabled={addMonths(month, months - 1) >= last} onClick={() => setMonth(addMonths(month, 1))}>
              <Icon name="chev" />
            </button>
          </span>
          <span className="mini-legend" aria-hidden="true">
            <span>
              <i className="is-booked" />
              Booked
            </span>
          </span>
        </div>
        <div className={months > 1 ? "months" : undefined}>
          {shown.map((m) => (
            <div key={m}>
              {months > 1 && <p className="month-k month-k--sub">{monthLabel(m)}</p>}
              <Month month={m} booked={booked} today={today} picked={picked} onPick={setPicked} />
            </div>
          ))}
        </div>
        <p className={`date-status${free === false ? " is-booked" : ""}`} aria-live="polite">
          {picked ? (
            <>
              <span className="badge" aria-hidden="true">
                <Icon name={free ? "check" : "close"} />
              </span>
              {dayShort(picked)} is {free ? "free" : "booked"}
            </>
          ) : (
            <span className="w__fine">{bookedIn ? "Pick a day to check it. Crossed-out days are booked." : "Pick a day to check it."}</span>
          )}
        </p>
      </Widget>
    );
  };
}

// ---------- Budget builder ----------

const DECOR: [Decor, string][] = [
  ["simple", "Simple"],
  ["classic", "Classic"],
  ["premium", "Premium"],
];

/** The dinner price a plate from the price list (the first plate price), in paise. */
const platePrice = (x: SiteData) => x.site.events?.packages.flatMap((g) => g.items).find((i) => i.unit === "plate")?.price ?? 180_000;

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Guests, dinner a plate and the décor level: a budget range from the company's own price list (POST /api/public/site/budget). */
export function BudgetWidget(o: Box = {}) {
  return function Budget(x: ScreenProps) {
    const a = useAssistant();
    const facts = useFacts();
    const [guests, setGuests] = useState(facts.guests && facts.guests >= 50 && facts.guests <= 800 ? Math.round(facts.guests / 10) * 10 : 300);
    const [plate, setPlate] = useState(Math.min(400_000, Math.max(90_000, Math.round(platePrice(x) / 10_000) * 10_000)));
    const [decor, setDecor] = useState<Decor>("classic");
    const req = useDebounced({ guests, per_plate: plate, decor, functions: facts.functions }, 250);
    const q = useQuery({
      queryKey: ["site", "events", "budget", req],
      queryFn: () => post<SiteAnswer>("/public/site/budget", req).then((r) => r.cards.find((c) => c.type === "budget") as BudgetCard),
      staleTime: 60_000,
      placeholderData: (prev) => prev,
      retry: false,
    });
    const card = q.data;
    const pct = (v: number, min: number, max: number) => `${(((v - min) / (max - min)) * 100).toFixed(1)}%`;
    const n = card?.functions.length ?? 0;
    return (
      <Widget
        id={o.id ?? "budget"}
        hue="b"
        span={o.span ?? 4}
        rows={o.rows ?? 2}
        icon="sliders"
        title="Budget builder"
        foot={
          <Btn variant="secondary" size="sm" icon="list" disabled={!card} onClick={() => a.run({ you: `A budget for ${guests} guests, ${money(plate)} a plate, ${decor} décor`, src: "From our price list" }, () => post<SiteAnswer>("/public/site/budget", { guests, per_plate: plate, decor, functions: facts.functions }))}>
            See the breakdown
          </Btn>
        }
      >
        <div className="sliders">
          <div className="slider">
            <p className="slider__k">
              <label htmlFor={`${o.id ?? "budget"}-guests`}>Guests</label>
              <output htmlFor={`${o.id ?? "budget"}-guests`}>{guests}</output>
            </p>
            <input className="range" id={`${o.id ?? "budget"}-guests`} type="range" min={50} max={800} step={10} value={guests} style={{ ["--p" as string]: pct(guests, 50, 800) }} onChange={(e) => setGuests(Number(e.target.value))} />
          </div>
          <div className="slider">
            <p className="slider__k">
              <label htmlFor={`${o.id ?? "budget"}-plate`}>Dinner, per plate</label>
              <output htmlFor={`${o.id ?? "budget"}-plate`}>{money(plate)}</output>
            </p>
            <input className="range" id={`${o.id ?? "budget"}-plate`} type="range" min={90_000} max={400_000} step={10_000} value={plate} aria-valuetext={money(plate)} style={{ ["--p" as string]: pct(plate, 90_000, 400_000) }} onChange={(e) => setPlate(Number(e.target.value))} />
          </div>
          <div className="slider slider--inline">
            <p className="slider__k" id={`${o.id ?? "budget"}-decor`}>
              Décor
            </p>
            <div className="seg" role="group" aria-labelledby={`${o.id ?? "budget"}-decor`}>
              {DECOR.map(([v, l]) => (
                <button key={v} type="button" aria-pressed={decor === v} onClick={() => setDecor(v)}>
                  {l}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="budget-out inner">
          <p className="budget-out__k">{card ? `About, for ${n === 1 ? "one function" : `${n} functions`}` : "About"}</p>
          <p className="budget-out__v" aria-live="polite">
            {card ? card.range_label.replace(/ lakh to /, " to ") : q.isError ? "Try again in a moment" : "Working it out"}
          </p>
          {o.full && card && <p className="w__fine">{card.per_guest_label}</p>}
        </div>
        {o.full && card && (
          <>
            <ul className="budget-lines">
              {card.lines.map((l) => (
                <li key={l.category} className="inner">
                  <span>
                    <b>{l.label}</b>
                    <small>{l.basis}</small>
                  </span>
                  <span className="budget-lines__v">{l.low === l.high ? l.low_label : `${l.low_label} to ${l.high_label}`}</span>
                </li>
              ))}
            </ul>
            <p className="w__fine">{card.note}</p>
          </>
        )}
      </Widget>
    );
  };
}

// ---------- Ideas ----------

/** A mood board: pick a theme for its palette and décor lines; on its screen, describe a look (POST /api/public/site/ideas). */
export function IdeasWidget(o: Box & { count?: number } = {}) {
  return function Ideas(x: ScreenProps) {
    const a = useAssistant();
    const themes = x.site.events?.themes ?? [];
    const asked = useLatestCard("ideas");
    const [name, setName] = useState<string | null>(null);
    const [found, setFound] = useState<IdeasCard | null>(null);
    const [look, setLook] = useState("");
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState<string | null>(null);
    const count = o.count ?? 2;
    const listed = themes.slice(0, count);
    const current = found && found.name === name ? found : (themes.find((t) => t.name === name) ?? (asked && !name ? asked : null) ?? listed[0] ?? null);
    if (!current)
      return (
        <Widget id={o.id ?? "ideas"} hue="e" span={o.span ?? 4} rows={o.rows ?? 2} icon="palette" title="Ideas" meta={<AiTag>Mood board</AiTag>} desc="Tell us the look you have in mind and a planner will suggest one." foot={<Btn variant="secondary" size="sm" icon="spark" onClick={() => a.ask("Show me decor ideas")}>Ask for ideas</Btn>} />
      );
    const inList = listed.some((t) => t.name === current.name);
    return (
      <Widget
        id={o.id ?? "ideas"}
        hue="e"
        span={o.span ?? 4}
        rows={o.rows ?? 2}
        icon="palette"
        title="Ideas"
        meta={<AiTag>Mood board</AiTag>}
        foot={
          <Btn variant="secondary" size="sm" icon="plus" onClick={() => a.say(enquiryAnswer({ ...NO_FACTS, message: `I like the ${current.name} look.` }, `Plan with the ${current.name} look`))}>
            Plan with this look
          </Btn>
        }
      >
        <div className="mood">
          {o.full ? (
            <div className="chips" role="group" aria-label="Themes">
              {themes.map((t) => (
                <Chip key={t.name} pressed={current.name === t.name} onClick={() => setName(t.name)}>
                  {t.name}
                </Chip>
              ))}
            </div>
          ) : (
            <div className="seg seg--fill" role="group" aria-label="Theme">
              {listed.map((t) => (
                <button key={t.name} type="button" aria-pressed={current.name === t.name} onClick={() => setName(t.name)}>
                  {t.name}
                </button>
              ))}
            </div>
          )}
          {!inList && !o.full && <p className="mood__name">{current.name}</p>}
          <Mood theme={current} />
          {o.full && (
            <form
              className="ask__box ask__box--sm"
              onSubmit={async (e) => {
                e.preventDefault();
                const t = look.trim();
                if (!t) return;
                setBusy(true);
                setErr(null);
                try {
                  const r = await post<SiteAnswer>("/public/site/ideas", { theme: t });
                  const c = r.cards.find((k) => k.type === "ideas") as IdeasCard | undefined;
                  if (c) {
                    setFound(c);
                    setName(c.name);
                  }
                } catch {
                  setErr("Couldn't find a look just now. Try again in a moment.");
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label className="sr-only" htmlFor="ideas-look">
                Describe a look
              </label>
              <input id="ideas-look" type="text" autoComplete="off" maxLength={200} placeholder="Describe a look: pastel, royal, white flowers" value={look} onChange={(e) => setLook(e.target.value)} />
              <Btn type="submit" variant="primary" size="sm" busy={busy}>
                Find a look
              </Btn>
            </form>
          )}
          {err && (
            <p className="form__err" role="alert">
              {err}
            </p>
          )}
          {found && found.name === current.name && found.fallback && <p className="w__fine">Nothing matched that exactly, so here's one of our favourites.</p>}
        </div>
      </Widget>
    );
  };
}

// ---------- Portfolio ----------

/** Past events the company chose to show, with their photos (or art until there are photos). */
export function PortfolioWidget(o: Box & { count?: number } = {}) {
  return function Portfolio(x: ScreenProps) {
    const items = (x.site.events?.portfolio ?? []).slice(0, o.count ?? 3);
    const link = !o.full && hasScreen(x, "portfolio") ? <MetaLink to={x.href("portfolio")}>See every event</MetaLink> : undefined;
    if (!items.length) return <Widget id={o.id ?? "portfolio"} span={o.span ?? 8} rows={o.rows} icon="image" title="Portfolio" desc="Photos of our past events will be here soon." meta={link} />;
    return (
      <Widget id={o.id ?? "portfolio"} span={o.span ?? 8} rows={o.rows} icon="image" title="Portfolio" meta={link} className={o.full ? "w--folio-full" : undefined}>
        <ul className={o.full ? "folio folio--full" : items.length === 2 ? "folio folio--2" : "folio"}>
          {items.map((p, i) => {
            const art = artFor(x, i);
            return (
              <li key={`${p.title}-${i}`} className="folio__item">
                <PhotoSlot src={p.photo_url} alt={p.title} art={art.art} tone={art.tone} />
                <p className="folio__cap">
                  {p.title}
                  <small>
                    {p.city}, {p.month_label}
                  </small>
                </p>
                {o.full && (
                  <p className="folio__about">
                    {p.about}
                    {p.guests ? ` About ${p.guests.toLocaleString("en-IN")} guests.` : ""}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </Widget>
    );
  };
}

// ---------- Your event ----------

/** The vivid "Your event" widget: what's on the private page, and the link on WhatsApp. */
export function YourEventWidget(o: Box = {}) {
  return function YourEvent(x: ScreenProps) {
    const a = useAssistant();
    return (
      <Widget
        id={o.id ?? "your-event"}
        look="vivid"
        span={o.span ?? 4}
        rows={o.rows}
        icon="heart"
        title="Your event"
        desc="The countdown, your functions and venues, payments and RSVPs, on one private page."
        foot={
          <Btn variant="light" size="sm" icon="wa" onClick={() => a.say({ you: "Send me the link to my event page", body: <MeLinkForm intro="Your event's functions, payments and RSVPs, on one private page. Enter the mobile number we have for you and we'll send the link on WhatsApp." /> })}>
            Get my link on WhatsApp
          </Btn>
        }
      />
    );
  };
}
