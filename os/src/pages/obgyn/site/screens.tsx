// OB/GYN OS's screens besides home: Pregnancy for visitors (the last
// period or the due date in; the week, due date and the clinic's schedule
// with dates out, each step bookable), Scans and tests (prices, weeks and
// the clinic's plain-words notes, with the law on the baby's sex), and
// Doctors (who sees what, visiting days, the next free time). Book is in
// book.tsx. Every date, price and medical word comes from the API.

import { useState } from "react";
import { PREGNANCY_DAYS } from "../../../../shared/products/obgyn/pregnancy.ts";
import type { ObgynExplain } from "../../../../shared/products/obgyn/site.ts";
import { addDays } from "../../../../shared/dates.ts";
import type { SlotsCard } from "../../../../shared/site.ts";
import { useAssistant } from "../../../site/assistant/context.tsx";
import { ActionButton } from "../../../site/cards/view.tsx";
import { BookingForm, SlotsView } from "../../../site/clinic/index.tsx";
import { Icon } from "../../../site/icons.tsx";
import { Avatar, Btn, Chip, Field, Note, Widget } from "../../../site/kit.tsx";
import type { Screen, ScreenProps, SiteData } from "../../../site/registry.ts";
import { WeekLabel } from "./home.tsx";
import { doctorRole, doctorTone, LawLine, lowerFirst, lowerLead, StepList, Trimesters, useDue } from "./parts.tsx";

const notesOf = (x: SiteData): ObgynExplain[] => x.site.site.obgyn_explain ?? [];
const bookAsk = (name: string) => `Book the ${lowerFirst(name)}`;

// ---------- Pregnancy ----------

/** The last period or the due date in; the week, due date and trimester out. */
function DatesWidget(x: ScreenProps) {
  const d = useDue();
  const [by, setBy] = useState<"lmp" | "edd">("lmp");
  const [edd, setEdd] = useState("");
  const card = d.card;
  // A due date counts back the same 280 days the clinic counts forward.
  const fromEdd = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? addDays(v, -PREGNANCY_DAYS) : "");
  const submit = () => void d.work(by === "lmp" ? d.lmp : fromEdd(edd));
  return (
    <Widget id="your-dates" hue="a" span={5} icon="sprout" title="Your dates" meta={<span className="ai-tag"><Icon name="spark" />Worked out for you</span>}>
      <form
        className="lmp"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="chips" role="group" aria-label="What you know">
          <Chip pressed={by === "lmp"} onClick={() => setBy("lmp")}>
            My last period
          </Chip>
          <Chip pressed={by === "edd"} onClick={() => setBy("edd")}>
            My due date
          </Chip>
        </div>
        {by === "lmp" ? (
          <Field label="First day of your last period" error={d.error}>
            {(id, desc) => <input className="input" id={id} type="date" required max={x.site.today} value={d.lmp} aria-describedby={desc} aria-invalid={!!d.error || undefined} onChange={(e) => d.set(e.target.value)} />}
          </Field>
        ) : (
          <Field label="Your due date" hint="The date your doctor or a scan gave you." error={d.error}>
            {(id, desc) => <input className="input" id={id} type="date" required min={x.site.today} value={edd} aria-describedby={desc} aria-invalid={!!d.error || undefined} onChange={(e) => setEdd(e.target.value)} />}
          </Field>
        )}
        <Btn type="submit" variant="primary" size="sm" busy={d.busy} icon="spark">
          Work out my dates
        </Btn>
      </form>
      <div aria-live="polite">
        {card ? (
          <>
            <dl className="preg-facts">
              <div>
                <dt>This week</dt>
                <dd>
                  <WeekLabel label={card.label} />
                </dd>
              </div>
              <div>
                <dt>Due date</dt>
                <dd>{card.edd_label}</dd>
              </div>
              <div>
                <dt>Trimester</dt>
                <dd>{card.trimester_label}</dd>
              </div>
            </dl>
            <Trimesters progress={card.progress} trimester={card.trimester} />
            <p className="w__fine tri__fine">{card.counted}</p>
            {card.note && <Note icon="stethoscope">{card.note}</Note>}
          </>
        ) : (
          <p className="w__fine tri__fine">{x.site.obgyn?.rule}</p>
        )}
      </div>
    </Widget>
  );
}

/** The clinic's schedule: with dates once she gives hers, else by weeks; each step with Book. */
function ScheduleWidget(x: ScreenProps) {
  const a = useAssistant();
  const d = useDue();
  const card = d.card;
  const plain = x.site.obgyn?.schedule ?? [];
  if (!card && !plain.length) return null;
  return (
    <Widget id="schedule" hue="plain" span={7} rows={3} className="sched-card" icon="list" title="The clinic's schedule" desc={card ? "Every step with its dates, from your last period. Tap Book on any step." : "Enter your dates to put a date on each step. Tap Book on any step."}>
      {card ? (
        <StepList
          label="The clinic's schedule, with your dates"
          steps={card.steps}
          next={card.next}
          on={x.site.today}
          today={`Today: ${card.label}`}
          due={{ weeks: "", label: card.edd_label }}
          sub={(s) => [s.window_label, s.service?.price_label].filter(Boolean).join(", ")}
          act={(s) =>
            s.status === "past" || !s.service ? null : (
              <Btn size="sm" variant={card.next?.id === s.id ? "primary" : "secondary"} aria-label={bookAsk(s.service.name)} onClick={() => a.ask(bookAsk(s.service!.name))}>
                Book
              </Btn>
            )
          }
        />
      ) : (
        <ol className="sched" aria-label="The clinic's schedule">
          {plain.map((s) => (
            <li key={s.id} className="sched__step is-later">
              <span className="sched__mark" aria-hidden="true" />
              <p className="sched__wk mono">{s.weeks_label}</p>
              <div className="sched__what">
                <p className="sched__name">{s.name}</p>
                {s.service && <p className="sched__sub">{s.service.price_label}</p>}
              </div>
              <div className="sched__act">
                {s.service && (
                  <Btn size="sm" aria-label={bookAsk(s.service.name)} onClick={() => a.ask(bookAsk(s.service!.name))}>
                    Book
                  </Btn>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      <LawLine text={x.site.obgyn?.law ?? ""} className="ob-law--fine" />
    </Widget>
  );
}

/** What's next from her dates, with the free times the API found for it. */
function NextWidget(x: ScreenProps) {
  const a = useAssistant();
  const d = useDue();
  const nx = d.card?.next;
  if (!nx) return null;
  const slots = (d.answer?.cards ?? []).find((c): c is SlotsCard => c.type === "slots" && c.treatment.id === nx.service?.id);
  return (
    <Widget
      id="next-step"
      hue="c"
      span={5}
      icon="scan"
      title={`Next: the ${lowerFirst(nx.name)}`}
      desc={[nx.window_label, nx.service?.price_label].filter(Boolean).join(". ") + "."}
      foot={
        nx.service && !slots ? (
          <Btn size="sm" variant="primary" icon="cal" onClick={() => a.ask(bookAsk(nx.service!.name))}>
            Find a time
          </Btn>
        ) : undefined
      }
    >
      {slots && <SlotsView card={{ ...slots, slots: slots.slots.slice(0, 4) }} />}
      {nx.kind === "scan" && <LawLine text={x.site.obgyn?.law ?? ""} className="ob-law--fine" />}
    </Widget>
  );
}

/** The pregnancy care package and the deliveries, with the insurance line and a call back about a policy. */
function PackagesWidget(o: { span?: 5 | 6 | 12 } = {}) {
  return function Packages(x: ScreenProps) {
    const items = x.site.obgyn?.packages ?? [];
    if (!items.length) return null;
    return (
      <Widget
        id="packages"
        hue="d"
        span={o.span ?? 5}
        icon="heart"
        title="Packages"
        desc="The clinic's own prices. Scans and tests are extra."
        foot={<ActionButton look="btn" action={{ kind: "lead", label: "Ask the desk to check my policy", lead: "insurance", message: "Please check my insurance policy for a cashless delivery.", details: {} }} />}
      >
        <ul className="ob-rows">
          {items.map((p) => (
            <li key={p.id}>
              <span className="ob-rows__name">
                {p.name}
                {p.includes && <small>{p.includes}</small>}
              </span>
              <span className="ob-rows__amt">{p.price_label}</span>
            </li>
          ))}
        </ul>
        {x.site.obgyn?.insurance && (
          <p className="ob-visit">
            <Icon name="shield" />
            <span>{x.site.obgyn.insurance}</span>
          </p>
        )}
      </Widget>
    );
  };
}

const Packages5 = PackagesWidget({ span: 5 });

function PregnancyBody(x: ScreenProps) {
  return (
    <div className="grid grid--flow grid--ppreg">
      <ScheduleWidget {...x} />
      <DatesWidget {...x} />
      <NextWidget {...x} />
      <Packages5 {...x} />
    </div>
  );
}

export const pregnancyScreen: Screen = {
  path: "pregnancy",
  nav: "pregnancy",
  grid: "flow",
  title: () => "Your pregnancy, week by week",
  description: (x) => `Work out your due date and week, and see ${x.site.brand.name}'s schedule of visits, scans and tests with dates for you.`,
  head: () => ({ title: "Your pregnancy", lede: "Your week, your due date and what comes next, from the clinic's schedule." }),
  body: PregnancyBody,
  assistant: () => ({ placeholder: "Ask about your dates, scans or visits" }),
};

// ---------- Scans and tests ----------

function ScansBody(x: ScreenProps) {
  const a = useAssistant();
  const items = x.site.obgyn?.scans_tests ?? [];
  const notes = notesOf(x);
  const others = (x.site.obgyn?.prices ?? []).filter((g) => g.category !== "scan" && g.category !== "lab_tests");
  return (
    <div className="grid grid--flow">
      <Widget id="scans-list" hue="plain" span={7} icon="scan" title="Scans and tests" desc={items.length ? "In the order they come in a pregnancy. Open one to read it in plain words." : "Ask the assistant about scans and tests."}>
        <LawLine text={x.site.obgyn?.law ?? ""} />
        <div className="qa ob-tests">
          {items.map((t) => {
            const n = notes.find((k) => k.key === t.key);
            return (
              <details key={t.id} className="qa__item">
                <summary>
                  <span className="ob-rows__name">
                    {t.name}
                    <small>{[t.weeks_label, t.duration_label].filter(Boolean).join(", ")}</small>
                  </span>
                  <span className="ob-rows__amt">{t.price_label}</span>
                  <Icon name="chev" />
                </summary>
                <div className="qa__a">
                  {n ? <p>{n.text}</p> : <p>Ask the assistant what it involves.</p>}
                  <div className="msg__acts">
                    <Btn size="sm" variant="primary" icon="cal" onClick={() => a.ask(bookAsk(t.name))}>
                      {`Book the ${lowerFirst(t.name)}`}
                    </Btn>
                    {n?.hi && (
                      <Chip icon="globe" onClick={() => a.say({ you: `${n.title}: in Hindi`, reply: n.hi, src: "From the clinic's notes" })}>
                        Explain in Hindi
                      </Chip>
                    )}
                  </div>
                </div>
              </details>
            );
          })}
        </div>
        <Note icon="stethoscope">General information, not a diagnosis. Your doctor explains your own results.</Note>
      </Widget>
      <Packages5 {...x} />
      {others.map((g) => (
        <Widget key={g.category} id={`prices-${g.category}`} hue="plain" span={6} icon="tag" title={g.label}>
          <ul className="ob-rows">
            {g.items.map((i) => (
              <li key={i.id}>
                <span className="ob-rows__name">
                  {i.name}
                  <small>{[i.weeks_label, i.duration_label].filter(Boolean).join(", ")}</small>
                </span>
                <span className="ob-rows__amt">{i.price_label}</span>
              </li>
            ))}
          </ul>
        </Widget>
      ))}
    </div>
  );
}

export const scansScreen: Screen = {
  path: "scans",
  nav: "scans",
  grid: "flow",
  title: () => "Scans, tests and prices",
  description: (x) => `${x.site.brand.name}'s scans, tests, visits and delivery packages, with prices and what each one is in plain words.`,
  head: () => ({ title: "Scans and tests", lede: "What each one is, when it comes and what it costs. Prices are the clinic's own." }),
  body: ScansBody,
  assistant: () => ({ placeholder: "Ask what a scan or test is" }),
};

// ---------- Doctors ----------

function DoctorsBody(x: ScreenProps) {
  const a = useAssistant();
  const list = x.site.obgyn?.doctors ?? [];
  return (
    <div className="grid grid--flow">
      {list.map((d) => (
        <Widget
          key={d.id}
          id={`doc-${d.id}`}
          hue={doctorTone(x, d.id)}
          span={list.length % 2 && list.length > 1 ? 4 : 6}
          title={d.name}
          foot={
            d.next ? (
              <Btn variant="primary" size="sm" icon="cal" onClick={() => a.say({ you: `Book ${lowerLead(d.next!.label)} with ${d.name}`, body: <BookingForm slot={d.next!} /> })}>
                {`Book ${lowerLead(d.next.label)}`}
              </Btn>
            ) : (
              <Btn size="sm" icon="spark" onClick={() => a.ask(`Book a visit with ${d.name}`)}>
                Ask for a time
              </Btn>
            )
          }
        >
          <div className="ob-doc">
            <Avatar name={d.name} tone={doctorTone(x, d.id)} size="lg" />
            <div>
              <p className="ob-doc__role">{doctorRole(d)}</p>
              {d.kind === "visiting" && d.days_label && (
                <p className="ob-visit">
                  <Icon name="cal" />
                  <span>{d.days_label}</span>
                </p>
              )}
            </div>
          </div>
          {d.visit && (
            <p className="ob-visit">
              <Icon name="clock" />
              <span>
                {d.visit.name}, {d.visit.price_label}
                {d.next && (
                  <>
                    . Next free <b>{lowerLead(d.next.label)}</b>
                  </>
                )}
              </span>
            </p>
          )}
        </Widget>
      ))}
      <Widget id="which-doctor" hue="a" span={12} icon="stethoscope" title="Not sure who to see?" desc="Tell the assistant what's going on, in your own words. It suggests the right doctor and never diagnoses." foot={<Btn size="sm" variant="primary" icon="spark" onClick={() => a.ask("Which doctor do I need?")}>Which doctor do I need?</Btn>} />
    </div>
  );
}

export const doctorsScreen: Screen = {
  path: "doctors",
  nav: "doctors",
  grid: "flow",
  title: () => "Doctors",
  description: (x) => `The doctors at ${x.site.brand.name}, what each one sees, and their next free times.`,
  head: (x) => ({ title: "Doctors", lede: `Who sees what at ${x.site.brand.short || x.site.brand.name}, and when they're next free.` }),
  body: DoctorsBody,
  assistant: () => ({ placeholder: "Tell me what's going on" }),
};
