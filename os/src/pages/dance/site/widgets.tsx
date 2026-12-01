// Dance OS's own widgets, each a factory like the shared ones
// (src/site/widgets.tsx) whose options give the fuller version on its own
// screen: find a batch (age, style and day to batches with live free
// places), this week's timetable, fees and plans, sangeet, the annual
// show's countdown, and on phones the next classes as a board and quick
// tiles. Everything comes from the site's "dance" block and its routes.

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import type { DanceBatchSummary, SiteDance } from "../../../../shared/products/dance/site.ts";
import type { SiteAnswer } from "../../../../shared/site.ts";
import { addDays, formatDate } from "../../../../shared/dates.ts";
import { get, post } from "../../../lib/api.ts";
import { useAssistant } from "../../../site/assistant/context.tsx";
import { Icon, type IconName } from "../../../site/icons.tsx";
import { Board, Btn, Flaps, Live, MetaLink, Widget, type WidgetProps } from "../../../site/kit.tsx";
import type { ScreenProps } from "../../../site/registry.ts";
import { hasScreen } from "../../../site/widgets.tsx";
import { batchesFor, fitLine, type FinderPick } from "./find.ts";
import { batchWhen, danceOf, flapDay, flapTime, FreeTag, styleHue } from "./parts.tsx";

type Box = { id?: string; span?: WidgetProps["span"]; rows?: WidgetProps["rows"] };

const AiTag = () => (
  <span className="ai-tag">
    <Icon name="spark" />
    Assistant
  </span>
);

// ---------- Find a batch ----------

export { batchesFor, fitLine, type FinderPick };

/** The sentence of choices: "For a 7-year-old, any style, on any day". */
export function FinderSentence({ d, p, set, id }: { d: SiteDance; p: FinderPick; set: (p: FinderPick) => void; id: string }) {
  return (
    <p className="sentence">
      For{" "}
      <select className="pick" id={`${id}-age`} aria-label="Age" value={p.age} onChange={(e) => set({ ...p, age: e.target.value })}>
        {d.ages.map((a) => (
          <option key={a.value} value={a.value}>
            {a.label}
          </option>
        ))}
      </select>{" "}
      <span aria-hidden="true">·</span>{" "}
      <select className="pick" id={`${id}-style`} aria-label="Style" value={p.style} onChange={(e) => set({ ...p, style: e.target.value })}>
        <option value="any">any style</option>
        {d.styles.map((s) => (
          <option key={s.id} value={s.id}>
            {s.label}
          </option>
        ))}
      </select>{" "}
      <span aria-hidden="true">·</span> on{" "}
      <select className="pick" id={`${id}-days`} aria-label="Days" value={p.days} onChange={(e) => set({ ...p, days: e.target.value as FinderPick["days"] })}>
        <option value="any">any day</option>
        <option value="weekdays">weekdays</option>
        <option value="weekends">weekends</option>
      </select>
    </p>
  );
}

/** One batch that fits, with "Try free" (the assistant books it: its trial form opens in the chat). */
export function BatchRow({ b, d }: { b: DanceBatchSummary; d: SiteDance }) {
  const a = useAssistant();
  return (
    <li className="batch">
      <span className="batch__dot" style={{ ["--dot" as string]: styleHue(d, b.style) }} aria-hidden="true" />
      <div className="batch__what">
        <p className="batch__name">
          {b.name}
          <span>{b.ages_label}</span>
        </p>
        <p className="batch__when">{batchWhen(b)}</p>
        <p className="batch__spots">
          <FreeTag b={b} />
        </p>
      </div>
      {b.trial && b.free > 0 && b.next ? (
        <Btn variant="primary" size="sm" className="batch__go" aria-label={`Try ${b.name} free`} onClick={() => a.ask(`Book a free trial of ${b.name}`)}>
          Try free
        </Btn>
      ) : (
        <Btn size="sm" className="batch__go" aria-label={`Ask about a place in ${b.name}`} onClick={() => a.ask(`When will ${b.name} have a free place?`)}>
          Ask
        </Btn>
      )}
    </li>
  );
}

export function FindBatchWidget(o: Box & { count?: number } = {}) {
  return function FindBatch(x: ScreenProps) {
    const a = useAssistant();
    const d = danceOf(x);
    const [p, setP] = useState<FinderPick>({ age: d?.ages.find((g) => g.value === "7")?.value ?? d?.ages[0]?.value ?? "adult", style: "any", days: "any" });
    if (!d || !d.batches.length) return <Widget id={o.id ?? "find"} hue="a" span={o.span ?? 5} rows={o.rows ?? 2} icon="search" title="Find a batch" desc="The timetable will be here soon. Ask the studio which classes are running." />;
    const items = batchesFor(d, p);
    const shown = items.slice(0, o.count ?? 3);
    const more = items.length - shown.length;
    return (
      <Widget
        id={o.id ?? "find"}
        hue="a"
        span={o.span ?? 5}
        rows={o.rows ?? 2}
        icon="search"
        title="Find a batch"
        meta={<AiTag />}
        foot={more > 0 && hasScreen(x, "find") ? <MetaLink to={x.href("find")}>{more === 1 ? "1 more batch fits" : `${more} more batches fit`}</MetaLink> : undefined}
      >
        <form className="finder" onSubmit={(e) => e.preventDefault()}>
          <FinderSentence d={d} p={p} set={setP} id={o.id ?? "home"} />
        </form>
        <p className="finder__k mono" aria-live="polite">
          {fitLine(items)}
        </p>
        {shown.length > 0 ? (
          <ul className="batches">
            {shown.map((b) => (
              <BatchRow key={b.id} b={b} d={d} />
            ))}
          </ul>
        ) : (
          <p className="finder__none">
            Nothing fits that yet.{" "}
            <button type="button" className="link-btn" onClick={() => a.ask("What could fit instead?")}>
              Ask what could fit instead
            </button>
          </p>
        )}
      </Widget>
    );
  };
}

// ---------- This week ----------

type WeekBlock = SiteDance["week"];
const LETTER: Record<string, string> = { mon: "M", tue: "T", wed: "W", thu: "T", fri: "F", sat: "S", sun: "S" };

/** "Mon 30 Nov to Sun 6 Dec". */
const weekLabel = (w: WeekBlock) => `${formatDate(w.from, { weekday: true, noYear: true }).replace(/^(\w+) /, "$1 ")} to ${formatDate(w.to, { weekday: true, noYear: true })}`;

/** The week as a grid: a row per class, a dot on each day it runs. Tap a class to ask about it. */
export function WeekTable({ w, d }: { w: WeekBlock; d: SiteDance }) {
  const a = useAssistant();
  const styleOf = (id: string) => d.batches.find((b) => b.id === id)?.style ?? "";
  return (
    <div className="tt-scroll">
      <table className="tt">
        <caption className="sr-only">The weekly timetable, {weekLabel(w)}. Today is {formatDate(w.today, { weekday: true, noYear: true })}.</caption>
        <thead>
          <tr>
            <th scope="col" className="tt__class">
              Class
            </th>
            {w.days.map((day) => (
              <th key={day.date} scope="col" className={`tt__day${day.date === w.today ? " is-today" : ""}`} title={day.holiday ? `Closed: ${day.holiday}` : undefined}>
                <span aria-hidden="true">{LETTER[day.weekday]}</span>
                <b aria-hidden="true">{day.label.split(" ")[1]}</b>
                <i className="sr-only">
                  {day.label}
                  {day.date === w.today ? ", today" : ""}
                  {day.holiday ? `, closed for ${day.holiday}` : ""}
                </i>
              </th>
            ))}
            <th scope="col" className="tt__time">
              Starts
            </th>
          </tr>
        </thead>
        <tbody>
          {w.classes.map((c) => (
            <tr key={c.batch_id} style={{ ["--dot" as string]: styleHue(d, styleOf(c.batch_id)) }}>
              <th scope="row">
                <button type="button" className="tt__name" onClick={() => a.ask(`Tell me about ${c.name}`)} aria-label={`Ask about ${c.name}, ${c.ages_label}`}>
                  <i aria-hidden="true" />
                  {c.name}
                  <small>{c.ages_label}</small>
                </button>
              </th>
              {c.days.map((cell) => {
                const today = cell.date === w.today;
                const words = { on: "On", done: "Done", later: "Later today", now: "On now", cancelled: "Cancelled", holiday: "Closed", off: "" }[cell.state];
                return (
                  <td key={cell.date} className={`tt__cell${today ? " is-today" : ""}`}>
                    {cell.state === "off" ? null : cell.state === "cancelled" || cell.state === "holiday" ? (
                      <span className="tt__x" title={words}>
                        <Icon name="close" className="i--xs" />
                        <span className="sr-only">{words}</span>
                      </span>
                    ) : (
                      <span className={`tt__on${cell.state === "done" ? " is-done" : cell.state === "later" || cell.state === "now" ? " is-next" : ""}`} title={words}>
                        <span className="sr-only">{words}</span>
                      </span>
                    )}
                  </td>
                );
              })}
              <td className="tt__time">{c.time_label}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const TtKey = () => (
  <p className="tt__k mono" aria-hidden="true">
    <span>
      <i className="tt__on" />
      On
    </span>
    <span>
      <i className="tt__on is-done" />
      Done today
    </span>
    <span>
      <i className="tt__on is-next" />
      Later today
    </span>
    <span className="tt__k-end">Tap a class to ask about it</span>
  </p>
);

export function WeekWidget(o: Box & { full?: boolean } = {}) {
  return function ThisWeek(x: ScreenProps) {
    const d = danceOf(x);
    const [from, setFrom] = useState<string | null>(null);
    const other = useQuery({
      queryKey: ["site", "dance", "week", from],
      queryFn: () => get<{ week: WeekBlock }>(`/public/site/week?from=${from}`).then((r) => r.week),
      enabled: !!from,
      staleTime: 60_000,
      retry: false,
    });
    if (!d) return null;
    const w = from && other.data ? other.data : d.week;
    const first = d.week.from;
    const shownFrom = from ?? first;
    const link = !o.full && hasScreen(x, "timetable") ? <MetaLink to={x.href("timetable")}>{weekLabel(w)}</MetaLink> : weekLabel(w);
    return (
      <Widget
        id={o.id ?? "this-week"}
        hue="plain"
        span={o.span ?? 8}
        rows={o.rows ?? 2}
        icon="cal"
        title={shownFrom === first ? "This week" : "That week"}
        meta={link}
        foot={
          o.full ? (
            <span className="week-nav">
              <Btn size="sm" icon="back" disabled={shownFrom <= first} onClick={() => setFrom(addDays(shownFrom, -7) <= first ? null : addDays(shownFrom, -7))}>
                Week before
              </Btn>
              <Btn size="sm" iconEnd="chev" disabled={addDays(shownFrom, 7) > addDays(first, 56)} onClick={() => setFrom(addDays(shownFrom, 7))}>
                Next week
              </Btn>
              <span className="w__fine">{other.isError ? "Couldn't load that week. Try again in a moment." : "See the classes up to eight weeks ahead."}</span>
            </span>
          ) : undefined
        }
      >
        {w.classes.length ? <WeekTable w={w} d={d} /> : <p className="w__fine">No classes this week.</p>}
        {w.classes.length > 0 && <TtKey />}
      </Widget>
    );
  };
}

// ---------- Fees and plans ----------

/** "₹4,000 for 10 classes, valid 3 months" → "for 10 classes, valid 3 months". */
const planRest = (label: string) => label.replace(/^₹[\d,]+\s*/, "");
const ORDER = ["monthly", "quarterly", "pack", "dropin"];

export function FeesWidget(o: Box & { count?: number; link?: boolean } = {}) {
  return function FeesPlans(x: ScreenProps) {
    const d = danceOf(x);
    if (!d) return null;
    const plans = d.plans
      .filter((p) => p.kind !== "trial" && p.amount > 0)
      .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || b.amount - a.amount)
      .slice(0, o.count ?? 4);
    const line = [d.first_free ? "First class free." : "", d.sibling_pct ? `${d.sibling_pct}% off for a brother or sister.` : ""].filter(Boolean).join(" ");
    return (
      <Widget
        id={o.id ?? "fees"}
        hue="c"
        span={o.span ?? 4}
        rows={o.rows ?? 2}
        icon="tag"
        title="Fees and plans"
        desc={line || undefined}
        foot={o.link !== false && hasScreen(x, "fees") ? <Btn to={x.href("fees")} size="sm" icon="sliders">Work out my fees</Btn> : undefined}
      >
        <div className="fees">
          {plans.map((p) => (
            <p key={p.id} className="menu__item">
              <span>
                {p.name}
                <small>{planRest(p.label) || p.about}</small>
              </span>
              <span className="lead" aria-hidden="true" />
              <span className="menu__amt">{p.label.match(/^₹[\d,]+/)?.[0] ?? p.label}</span>
            </p>
          ))}
          {d.registration.amount > 0 && (
            <p className="menu__item">
              <span>
                Registration
                <small>once{d.registration.note ? `, ${d.registration.note}` : ""}</small>
              </span>
              <span className="lead" aria-hidden="true" />
              <span className="menu__amt">{d.registration.label}</span>
            </p>
          )}
        </div>
      </Widget>
    );
  };
}

// ---------- Sangeet ----------

/** The choreography packages: pick one for its price; "Plan it" asks for the estimate in the chat (POST /choreo/estimate). */
export function SangeetWidget(o: Box = {}) {
  return function Sangeet(x: ScreenProps) {
    const a = useAssistant();
    const d = danceOf(x);
    const pk = d?.choreo.packages ?? [];
    const [id, setId] = useState(pk[0]?.id ?? "");
    if (!pk.length) return null;
    const p = pk.find((k) => k.id === id) ?? pk[0]!;
    const words = (k: (typeof pk)[number]) => (k.kind === "first_dance" ? "First dance" : k.kind === "sangeet" ? "Group" : k.name);
    return (
      <Widget
        id={o.id ?? "sangeet"}
        hue="b"
        span={o.span ?? 4}
        rows={o.rows}
        icon="music"
        title="Sangeet"
        meta={
          <span className="ai-tag">
            <Icon name="spark" />
            Estimate
          </span>
        }
      >
        {pk.length > 1 && (
          <div className="seg seg--fill" role="group" aria-label="What it's for">
            {pk.map((k) => (
              <button key={k.id} type="button" aria-pressed={k.id === p.id} onClick={() => setId(k.id)}>
                {words(k)}
              </button>
            ))}
          </div>
        )}
        <div className="sangeet-out">
          <p className="sangeet-out__v" aria-live="polite">
            {p.price.label}
          </p>
          <Btn
            variant="secondary"
            size="sm"
            iconEnd="arrow"
            onClick={() => a.run({ you: `An estimate for ${p.kind === "first_dance" ? "a couple's first dance" : "a sangeet"}`, src: "From the studio's packages" }, () => post<SiteAnswer>("/public/site/choreo/estimate", { kind: p.kind }))}
          >
            Plan it
          </Btn>
        </div>
        <p className="w__fine">{p.about}</p>
      </Widget>
    );
  };
}

// ---------- The annual show ----------

export function ShowWidget(o: Box & { full?: boolean } = {}) {
  return function Show(x: ScreenProps) {
    const a = useAssistant();
    const s = danceOf(x)?.show;
    if (!s) return null;
    const days = String(Math.max(0, s.days_to_go));
    return (
      <Widget
        id={o.id ?? "rang"}
        hue="d"
        span={o.span ?? 4}
        rows={o.rows}
        icon="ticket"
        title={x.phone ? `${s.name}, our ${s.kind === "annual" ? "annual show" : s.kind_label.toLowerCase()}` : s.name}
        meta={x.phone ? undefined : s.kind_label}
      >
        <div className="count-row">
          <p className="countdown">
            <Flaps text={days} />
            <span>
              <span className="sr-only">{days} </span>
              {s.days_to_go === 1 ? "day to go" : "days to go"}
            </span>
          </p>
          {!x.phone && (
            <Btn size="sm" onClick={() => a.say({ you: `Tell me about ${s.name}`, cards: [{ type: "dance_show", show: s, actions: [] }], src: "From the studio's calendar" })}>
              Details
            </Btn>
          )}
        </div>
        <p className="w__fine">
          {formatDate(s.date, { weekday: true })}, {s.venue}. {s.rehearsals_label}
        </p>
      </Widget>
    );
  };
}

// ---------- Phones: the next classes and quick tiles ----------

/** The next classes with a free place, as a split-flap board, each with "Try free". */
export function NextClassesWidget(o: Box & { count?: number } = {}) {
  return function NextClasses(x: ScreenProps) {
    const a = useAssistant();
    const d = danceOf(x);
    const items = (d?.next ?? []).slice(0, o.count ?? 3);
    if (!d || !items.length) return null;
    const who = (id: string) => d.batches.find((b) => b.id === id);
    return (
      <Widget
        id={o.id ?? "next"}
        look="board"
        span={o.span ?? 7}
        rows={o.rows}
        icon="clock"
        title="Next classes"
        meta={hasScreen(x, "timetable") ? <MetaLink to={x.href("timetable")}>Timetable</MetaLink> : undefined}
        desc={<Live>{`Free places, live from the timetable, ${x.site.now.slice(11, 16)}`}</Live>}
      >
        <Board
          who
          rows={items.map((s) => {
            const b = who(s.batch_id);
            return {
              key: `${s.batch_id}-${s.date}-${s.start}`,
              flaps: [flapDay(s, x.site.today), flapTime(s.start)],
              label: `${s.label}, ${s.batch}, ${s.instructor}, ${s.ages_label}`,
              who: (
                <>
                  <b>{s.batch}</b> {s.instructor}, {s.ages_label.toLowerCase()}
                </>
              ),
              action:
                b?.trial !== false ? (
                  <Btn variant="light" size="sm" aria-label={`Try ${s.batch} free, ${s.label}`} onClick={() => a.ask(`Book a free trial of ${s.batch}`)}>
                    Try free
                  </Btn>
                ) : undefined,
            };
          })}
        />
      </Widget>
    );
  };
}

/** On phones: Free trial, Timetable, Fees and Sangeet. */
export function QuickTiles(x: ScreenProps) {
  const a = useAssistant();
  const items: { label: string; icon: IconName; hue: "a" | "b" | "c" | "d" | "e"; to?: string; ask?: string }[] = [
    { label: "Free trial", icon: "calplus", hue: "a", ask: "Book a free trial" },
    { label: "Timetable", icon: "cal", hue: "b", to: "timetable" },
    { label: "Fees", icon: "tag", hue: "c", to: "fees" },
    { label: "Sangeet", icon: "music", hue: "e", to: "sangeet" },
  ];
  return (
    <nav className="quick" aria-label="Quick links">
      {items.map((q) => {
        const style = { ["--q-tone" as string]: `var(--tone-${q.hue})`, ["--q-ink" as string]: `var(--hue-${q.hue})` };
        const inner = (
          <>
            <span className="q-icon" aria-hidden="true">
              <Icon name={q.icon} />
            </span>
            {q.label}
          </>
        );
        return q.to !== undefined && hasScreen(x, q.to) ? (
          <Link key={q.label} to={x.href(q.to)} style={style}>
            {inner}
          </Link>
        ) : (
          <a
            key={q.label}
            href="#ask"
            style={style}
            onClick={(e) => {
              e.preventDefault();
              a.ask(q.ask ?? q.label);
            }}
          >
            {inner}
          </a>
        );
      })}
    </nav>
  );
}
