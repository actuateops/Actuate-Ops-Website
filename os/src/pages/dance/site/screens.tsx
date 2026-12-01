// Dance OS's own screens: Find a class (what was asked, as choices; the
// batch that fits with its places, teacher, room, fees and free trial;
// what else fits; what to wear; good to know), Timetable (the week, and
// the next classes with free places), Fees (plans and the fee calculator,
// POST /fees) and Sangeet (the estimate, POST /choreo/estimate, then the
// enquiry).

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { DanceChoreoCard, DanceChoreoFacts, DanceFeesCard } from "../../../../shared/products/dance/site.ts";
import type { SiteAnswer } from "../../../../shared/site.ts";
import { post } from "../../../lib/api.ts";
import { useAssistant } from "../../../site/assistant/context.tsx";
import { Icon } from "../../../site/icons.tsx";
import { Avatar, Btn, KV, Note, PhotoSlot, Steps, Tag, Widget } from "../../../site/kit.tsx";
import type { Screen, ScreenProps } from "../../../site/registry.ts";
import { artFor, shortName } from "../../../site/widgets.tsx";
import { BatchLine } from "./cards.tsx";
import { ChoreoForm, danceOf, styleHue, useLatestCard } from "./parts.tsx";
import { batchesFor, FeesWidget, FinderSentence, fitLine, WeekWidget, type FinderPick } from "./widgets.tsx";

// ---------- Find a class ----------

function FindBody(x: ScreenProps) {
  const a = useAssistant();
  const d = danceOf(x);
  const asked = useLatestCard("dance_classes");
  const fromChat = (): FinderPick => ({
    age: asked ? (asked.query.adult ? "adult" : String(asked.query.ages[0] ?? "7")) : (d?.ages.find((g) => g.value === "7")?.value ?? "adult"),
    style: asked?.query.style ?? "any",
    days: asked?.query.days ?? "any",
  });
  const [p, setP] = useState<FinderPick>(fromChat);
  // A new question in the chat fills the choices in again.
  useEffect(() => setP(fromChat()), [asked]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return null;
  const items = batchesFor(d, p);
  const match = items.find((b) => b.free > 0) ?? items[0] ?? null;
  const also = items.filter((b) => b !== match);
  const whoLabel = d.ages.find((g) => g.value === p.age)?.label ?? "you";
  const ins = match ? d.instructors.find((i) => i.name === match.instructor.name) : null;
  const art = artFor(x, 0);
  return (
    <div className="grid grid--find">
      <Widget id="asked" hue="a" span={12} icon="search" title="What you asked for" className="asked" meta={asked ? "Filled in from your message" : "Change any of these"}>
        <form className="finder finder--wide" onSubmit={(e) => e.preventDefault()}>
          <FinderSentence d={d} p={p} set={setP} id="find" />
          <span className="finder__also mono" aria-live="polite">
            {fitLine(items)}
          </span>
        </form>
      </Widget>
      {match ? (
        <section className="w w--plain s-7 match" id="match" aria-labelledby="match-title">
          <div className="match__art">
            <PhotoSlot art={art.art} tone={art.tone} label="Photo of the class" />
          </div>
          <p className="match__k mono">
            <span className="ai-tag">
              <Icon name="check" />
              The batch that fits
            </span>
            <Tag tone={match.free <= 3 ? "warn" : undefined}>{match.free_label}</Tag>
          </p>
          <h2 className="match__title" id="match-title">
            {match.name}, {match.ages_label}
          </h2>
          <ul className="match__facts">
            <li>
              <Icon name="cal" />
              <span>
                <b>{match.when_label}</b>
                {match.level_label}
              </span>
            </li>
            <li>
              <Icon name="user" />
              <span>
                <b>{match.instructor.name}</b>
                {match.instructor.styles_label}
              </span>
            </li>
            <li>
              <Icon name="pin" />
              <span>
                <b>{match.room.name}</b>
                {match.room.about}
              </span>
            </li>
            {match.fee && (
              <li>
                <Icon name="tag" />
                <span>
                  <b>{match.fee.label}</b>
                  {d.registration.amount > 0 ? `Registration ${d.registration.label} once${d.registration.note ? `, ${d.registration.note}` : ""}` : match.fee.plan}
                </span>
              </li>
            )}
          </ul>
          {match.capacity > 0 && match.capacity <= 40 && (
            <div className="spots">
              <span className="spots__k mono">Places now</span>
              <span className="spots__row" aria-hidden="true">
                {Array.from({ length: match.capacity }, (_, i) => (
                  <i key={i} className={i >= match.capacity - match.free ? "is-free" : undefined} />
                ))}
              </span>
              <span className="spots__n mono">{match.free} free</span>
            </div>
          )}
          {match.trial && match.next && match.free > 0 ? (
            <div className="match__trial">
              <div>
                <p className="match__trial-k mono">Free trial</p>
                <p className="match__trial-v">{match.next.label}</p>
              </div>
              <Btn variant="primary" size="sm" iconEnd="arrow" onClick={() => a.ask(`Book a free trial of ${match.name}`)}>
                Book the free trial
              </Btn>
            </div>
          ) : (
            <div className="match__trial">
              <p className="match__trial-v">Full for now</p>
              <Btn size="sm" onClick={() => a.ask(`When will ${match.name} have a free place?`)}>
                Ask about a place
              </Btn>
            </div>
          )}
        </section>
      ) : (
        <Widget id="match" hue="plain" span={7} icon="search" title="Nothing fits that yet" desc="Try another day or style, or ask the studio what could fit." foot={<Btn size="sm" icon="spark" onClick={() => a.ask("What could fit instead?")}>Ask what could fit instead</Btn>} />
      )}
      <Widget id="also" hue="plain" span={7} icon="list" title={`Also for ${whoLabel}`} meta={also.length ? undefined : asked?.also.length ? "Close, but not quite" : "Nothing else fits"}>
        {also.length > 0 || (asked?.also.length ?? 0) > 0 ? (
          <ul className="batches">
            {also.slice(0, 3).map((b) => (
              <BatchLine key={b.id} b={b} />
            ))}
            {also.length === 0 && asked?.also.slice(0, 3).map((x2) => <BatchLine key={x2.batch.id} b={x2.batch} why={x2.why} />)}
          </ul>
        ) : (
          <p className="w__fine">Change the age, style or days above to see more batches.</p>
        )}
      </Widget>
      <div className="find-side">
        {ins && (
          <Widget id="teacher" hue="e" span={5} icon="user" title="The teacher">
            <div className="teacher">
              <Avatar name={ins.name} size="xl" tone="e" />
              <div>
                <p className="teacher__name">{ins.name}</p>
                <p className="teacher__role">{ins.styles_label}</p>
                {ins.bio && <p className="teacher__also">{ins.bio}</p>}
              </div>
            </div>
          </Widget>
        )}
        <Widget id="wear" hue="b" span={5} icon="shirt" title="What to wear and bring" meta={`From ${shortName(x)}'s notes`} className="wear">
          {d.wear.length > 0 ? (
            <ul className="dance-list">
              {d.wear.map((w) => (
                <li key={w}>
                  <Icon name="check" />
                  {w}
                </li>
              ))}
            </ul>
          ) : (
            <p className="w__fine">Comfortable clothes you can move in. Ask the studio if you're not sure.</p>
          )}
          {(d.rules.length > 0 || d.makeup) && (
            <div className="good-to-know inner">
              <p className="good-to-know__k mono">Good to know</p>
              {(d.rules.length ? d.rules : [d.makeup]).map((r) => (
                <p key={r}>
                  <Icon name="info" />
                  <span>{r}</span>
                </p>
              ))}
            </div>
          )}
        </Widget>
      </div>
    </div>
  );
}

// ---------- Timetable ----------

function FreePlaces(x: ScreenProps) {
  const a = useAssistant();
  const d = danceOf(x);
  const items = (d?.next ?? []).slice(0, x.phone ? 4 : 3);
  if (!d) return null;
  return (
    <Widget id="free" hue="a" span={4} icon="calplus" title="Free places soon" desc="The next classes with a free place, live from the timetable. The first class is free.">
      {items.length ? (
        <ul className="batches">
          {items.map((s) => (
            <li key={`${s.batch_id}-${s.date}-${s.start}`} className="batch">
              <span className="batch__dot" style={{ ["--dot" as string]: styleHue(d, d.batches.find((b) => b.id === s.batch_id)?.style ?? "") }} aria-hidden="true" />
              <div className="batch__what">
                <p className="batch__name">
                  {s.batch}
                  <span>{s.ages_label}</span>
                </p>
                <p className="batch__when">
                  {s.label}, {s.instructor}
                </p>
                <p className="batch__spots">
                  <Tag tone={s.free <= 3 ? "warn" : undefined}>{s.free === 1 ? "1 place left" : `${s.free} places left`}</Tag>
                </p>
              </div>
              <Btn variant="primary" size="sm" className="batch__go" aria-label={`Try ${s.batch} free`} onClick={() => a.ask(`Book a free trial of ${s.batch}`)}>
                Try free
              </Btn>
            </li>
          ))}
        </ul>
      ) : (
        <p className="w__fine">Every class is full for now. Ask the studio, and they'll tell you when a place opens.</p>
      )}
      {d.holidays.length > 0 && (
        <p className="w__fine">
          Closed: {d.holidays.slice(0, 3).map((h) => `${h.label} (${h.name})`).join(", ")}.
        </p>
      )}
    </Widget>
  );
}

// ---------- Fees ----------

type Kid = { age: string; style: string };

function FeeCalculator(x: ScreenProps) {
  const a = useAssistant();
  const d = danceOf(x);
  const [kids, setKids] = useState<Kid[]>([{ age: "7", style: "any" }]);
  const body = { kids: kids.map((k) => ({ ...(k.age === "adult" ? { age: 30 } : { age: Number(k.age) }), ...(k.style !== "any" ? { style: k.style } : {}) })) };
  const q = useQuery({
    queryKey: ["site", "dance", "fees", body],
    queryFn: () => post<SiteAnswer>("/public/site/fees", body).then((r) => r.cards.find((c) => c.type === "dance_fees") as DanceFeesCard | undefined),
    staleTime: 60_000,
    placeholderData: (prev) => prev,
    retry: false,
  });
  if (!d) return null;
  const quote = q.data?.quote ?? null;
  const set = (i: number, k: Partial<Kid>) => setKids(kids.map((x2, j) => (j === i ? { ...x2, ...k } : x2)));
  return (
    <Widget
      id="calc"
      hue="c"
      span={7}
      icon="sliders"
      title="Work out your fees"
      desc={`Add each dancer: ${d.sibling_pct ? `a brother or sister gets ${d.sibling_pct}% off, ` : ""}priced on the batch that fits their age.`}
      foot={
        <Btn variant="primary" size="sm" icon="spark" disabled={!quote} onClick={() => a.run({ you: "Work out our fees", src: "From the studio's fees" }, () => post<SiteAnswer>("/public/site/fees", body))}>
          Send it to the chat
        </Btn>
      }
    >
      <ul className="kids">
        {kids.map((k, i) => (
          <li key={i} className="kid inner">
            <span className="kid__n mono">Dancer {i + 1}</span>
            <label className="sr-only" htmlFor={`kid-age-${i}`}>
              Dancer {i + 1}'s age
            </label>
            <select className="pick" id={`kid-age-${i}`} value={k.age} onChange={(e) => set(i, { age: e.target.value })}>
              {d.ages.map((g) => (
                <option key={g.value} value={g.value}>
                  {g.label}
                </option>
              ))}
            </select>
            <label className="sr-only" htmlFor={`kid-style-${i}`}>
              Dancer {i + 1}'s style
            </label>
            <select className="pick" id={`kid-style-${i}`} value={k.style} onChange={(e) => set(i, { style: e.target.value })}>
              <option value="any">any style</option>
              {d.styles.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
            {kids.length > 1 && (
              <button type="button" className="icon-btn icon-btn--sm" aria-label={`Remove dancer ${i + 1}`} onClick={() => setKids(kids.filter((_, j) => j !== i))}>
                <Icon name="close" />
              </button>
            )}
          </li>
        ))}
      </ul>
      {kids.length < 6 && (
        <Btn size="sm" icon="plus" onClick={() => setKids([...kids, { age: kids[kids.length - 1]?.age ?? "7", style: "any" }])}>
          Add a brother or sister
        </Btn>
      )}
      <div className="dance-out inner" aria-live="polite">
        <p className="dance-out__k">Each month</p>
        <p className="dance-out__v">{quote ? quote.monthly.label : q.isError ? "Try again in a moment" : "Working it out"}</p>
        {quote && (
          <p className="w__fine">
            Registration {quote.registration.label} once{quote.registration_note ? `, ${quote.registration_note}` : ""}.{quote.first_free ? " The first class is free." : ""}
          </p>
        )}
      </div>
      {quote && (
        <KV
          items={quote.lines.map((l) => [
            <span key="k">
              {l.label}
              <small className="dance-sub">{[l.batch ? `${l.batch}${l.likely ? ", the likeliest batch" : ""}` : "No batch fits yet", l.plan, l.discount ? `${l.discount.label} off` : ""].filter(Boolean).join(", ")}</small>
            </span>,
            l.amount.label,
          ])}
        />
      )}
      <div className="fee-how">
        <p className="fee-how__k mono">How fees work</p>
        <ul className="dance-list">
          {[d.due_label, d.sibling_pct ? `A brother or sister gets ${d.sibling_pct}% off.` : "", d.first_free ? "The first class is free, for anyone new." : "", d.makeup].filter(Boolean).map((r) => (
            <li key={r}>
              <Icon name="check" />
              {r}
            </li>
          ))}
        </ul>
      </div>
    </Widget>
  );
}

// ---------- Sangeet ----------

function Stepper({ label, value, set, min, max }: { label: string; value: number; set: (n: number) => void; min: number; max: number }) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <span className="stepper__k">{label}</span>
      <button type="button" className="stepper__b" aria-label={`Fewer ${label.toLowerCase()}`} disabled={value <= min} onClick={() => set(value - 1)}>
        <Icon name="minus" />
      </button>
      <output className="stepper__v" aria-live="polite">
        {value}
      </output>
      <button type="button" className="stepper__b" aria-label={`More ${label.toLowerCase()}`} disabled={value >= max} onClick={() => set(value + 1)}>
        <Icon name="plus" />
      </button>
    </div>
  );
}

function ChoreoPlanner(x: ScreenProps) {
  const a = useAssistant();
  const d = danceOf(x);
  const pk = d?.choreo.packages ?? [];
  const [kind, setKind] = useState<DanceChoreoFacts["kind"]>((pk[0]?.kind as DanceChoreoFacts["kind"]) ?? "sangeet");
  const base = pk.find((k) => k.kind === kind) ?? pk[0];
  const [dancers, setDancers] = useState(8);
  const [songs, setSongs] = useState(base?.songs ?? 4);
  const [sessions, setSessions] = useState(base?.sessions ?? 6);
  const [weeks, setWeeks] = useState(3);
  useEffect(() => {
    if (!base) return;
    setSongs(base.songs);
    setSessions(base.sessions);
    if (base.kind === "first_dance") setDancers(2);
  }, [base?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const facts: DanceChoreoFacts = { kind, dancers, songs, sessions, date: null, weeks, venue: null, location: null, message: "" };
  const q = useQuery({
    queryKey: ["site", "dance", "choreo", facts],
    queryFn: () => post<SiteAnswer>("/public/site/choreo/estimate", facts).then((r) => r.cards.find((c) => c.type === "dance_choreo") as DanceChoreoCard | undefined),
    staleTime: 60_000,
    placeholderData: (prev) => prev,
    retry: false,
  });
  if (!pk.length) return <Widget id="sangeet-plan" hue="b" span={7} icon="music" title="Sangeet and wedding dances" desc="Ask the studio about choreography for your wedding." />;
  const e = q.data?.estimate;
  return (
    <Widget
      id="sangeet-plan"
      hue="b"
      span={7}
      icon="music"
      title="Your estimate"
      desc="Set the dancers, songs and sessions. The estimate is from the studio's own packages; the studio confirms it when they call."
      foot={
        <Btn variant="primary" size="sm" icon="phone" onClick={() => a.say({ you: "Ask the studio to plan it", body: <ChoreoForm facts={facts} /> })}>
          Ask the studio to plan it
        </Btn>
      }
    >
      <div className="seg" role="group" aria-label="What it's for">
        {pk.map((k) => (
          <button key={k.id} type="button" aria-pressed={k.kind === kind} onClick={() => setKind(k.kind as DanceChoreoFacts["kind"])}>
            {k.name}
          </button>
        ))}
      </div>
      <div className="steppers steppers--wrap">
        <Stepper label="Dancers" value={dancers} set={setDancers} min={1} max={60} />
        <Stepper label="Songs" value={songs} set={setSongs} min={1} max={12} />
        <Stepper label="Sessions" value={sessions} set={setSessions} min={1} max={30} />
        <Stepper label="Weeks to go" value={weeks} set={setWeeks} min={1} max={26} />
      </div>
      <div className="dance-out inner" aria-live="polite">
        <p className="dance-out__k">{e ? e.package.name : "About"}</p>
        <p className="dance-out__v">{e ? e.total.label : q.isError ? "Try again in a moment" : "Working it out"}</p>
        {e?.pace && <p className="w__fine">{e.pace}</p>}
      </div>
      {e && <KV items={e.lines.map((l) => [l.label, l.amount.label])} />}
      {e?.notes.map((n) => <Note key={n}>{n}</Note>)}
    </Widget>
  );
}

function Packages(x: ScreenProps) {
  const d = danceOf(x);
  if (!d?.choreo.packages.length) return null;
  return (
    <Widget id="packages" hue="plain" span={5} icon="tag" title="Packages">
      <KV items={d.choreo.packages.map((p) => [<span key="k">{p.name}<small className="dance-sub">{p.about}</small></span>, p.price.label])} />
      <p className="w__fine">
        An extra song is {d.choreo.extra_song.label} and an extra session {d.choreo.extra_session.label}.{d.choreo.note ? ` ${d.choreo.note}` : ""}
      </p>
      <Steps
        label="How it works"
        items={[
          { icon: "sliders", when: "Now", what: "Your estimate, from these packages" },
          { icon: "phone", when: "Then", what: "The studio calls to plan the songs and dates" },
          { icon: "music", when: "Before the day", what: "Practice sessions, at your home or the studio" },
        ]}
      />
    </Widget>
  );
}

export const DANCE_SCREENS: Screen[] = [
  {
    path: "find",
    nav: "find",
    title: () => "Find a class",
    head: () => ({ title: "Find a class", lede: "Say who it's for and when you're free. What fits shows here; the trial books in the chat." }),
    body: FindBody,
    assistant: () => ({ placeholder: "Bollywood for my 7-year-old after school" }),
  },
  {
    path: "timetable",
    nav: "timetable",
    grid: "flow",
    title: () => "Timetable",
    head: () => ({ title: "Timetable", lede: "This week's classes, with the free places live. Tap a class to ask about it." }),
    widgets: [WeekWidget({ id: "week-full", span: 8, rows: 1, full: true }), FreePlaces],
    phoneWidgets: [WeekWidget({ id: "week-full", span: 12, rows: 1, full: true }), FreePlaces],
  },
  {
    path: "fees",
    nav: "fees",
    grid: "flow",
    title: () => "Fees",
    head: () => ({ title: "Fees", lede: "Plans, what a family pays each month, and how fees work." }),
    widgets: [FeeCalculator, FeesWidget({ id: "plans", span: 5, rows: 1, count: 12, link: false })],
  },
  {
    path: "sangeet",
    nav: "sangeet",
    grid: "flow",
    title: () => "Sangeet and wedding dances",
    head: () => ({ title: "Sangeet", lede: "Choreography for your wedding: the estimate first, then the studio calls to plan it." }),
    widgets: [ChoreoPlanner, Packages],
    assistant: () => ({ placeholder: "Sangeet for 8 people in 3 weeks" }),
  },
];
