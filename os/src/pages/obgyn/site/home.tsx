// OB/GYN OS's home screen widgets, from the approved mocks
// (os/mocks/app/obgyn-home.html and obgyn-phone-home.html): the due date
// from the first day of the last period (week, due date, trimester and
// what's next), the doctors, scans and tests with their prices (a tap and
// the assistant explains one), and the phone's quick actions. The Ask, Next
// free, Today and Your page widgets are shared.

import { Link } from "react-router";
import { useAssistant } from "../../../site/assistant/context.tsx";
import { Icon, type IconName } from "../../../site/icons.tsx";
import { Avatar, Btn, cx, MetaLink, People, Widget, type WidgetProps } from "../../../site/kit.tsx";
import type { ScreenProps } from "../../../site/registry.ts";
import { hasScreen } from "../../../site/widgets.tsx";
import { doctorRole, doctorTone, LawLine, lowerFirst, lowerLead, Trimesters, useDue } from "./parts.tsx";

type Span = WidgetProps["span"];

/** "20 weeks 3 days" with its number large, in the API's own words. */
export function WeekLabel({ label }: { label: string }) {
  const m = /^(\d+)(.*)$/.exec(label);
  return <p className="preg__week">{m ? <><b>{m[1]}</b>{m[2]}</> : <b>{label}</b>}</p>;
}

/** The due date: the first day of the last period in; the week, due date, trimester and next step out. */
export function DueDateWidget(o: { span?: Span; rows?: 1 | 2 } = {}) {
  return function DueDate(x: ScreenProps) {
    const d = useDue();
    const card = d.card;
    const rule = x.site.obgyn?.rule ?? "";
    return (
      <Widget
        id="due"
        hue="a"
        span={o.span ?? 4}
        rows={o.rows ?? 2}
        icon="sprout"
        title="Due date"
        foot={
          hasScreen(x, "pregnancy") ? (
            <Btn to={x.href("pregnancy")} size="sm" iconEnd="arrow">
              Your week by week
            </Btn>
          ) : undefined
        }
      >
        <form
          className="lmp"
          onSubmit={(e) => {
            e.preventDefault();
            void d.work(d.lmp);
          }}
        >
          <label className="field__label" htmlFor="due-lmp">
            First day of your last period
          </label>
          <div className="lmp--row">
            <input
              className="input"
              id="due-lmp"
              type="date"
              required
              max={x.site.today}
              value={d.lmp}
              aria-describedby={d.error ? "due-lmp-e" : undefined}
              aria-invalid={!!d.error || undefined}
              onChange={(e) => {
                d.set(e.target.value);
                if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value) && e.target.value.slice(0, 4) > "1999") void d.work(e.target.value);
              }}
            />
            <Btn type="submit" size="sm" busy={d.busy} aria-label="Work out my due date">
              Work it out
            </Btn>
          </div>
          {d.error && (
            <p className="field__err" id="due-lmp-e">
              {d.error}
            </p>
          )}
        </form>
        <div aria-live="polite">
          {card ? (
            <>
              <div className="preg preg--row">
                <WeekLabel label={card.label} />
                <p className="preg__due">
                  Due <b>{card.edd_label}</b>
                </p>
              </div>
              <Trimesters progress={card.progress} trimester={card.trimester} />
              <p className="sr-only">{`${card.trimester_label} trimester.`}</p>
              {card.next && (
                <p className="preg__next">
                  <Icon name="arrow" />
                  <span>
                    Next: <b>the {lowerFirst(card.next.name)}</b>, {lowerLead(card.next.window_label)}
                  </span>
                </p>
              )}
            </>
          ) : (
            <>
              <Trimesters progress={0} trimester={0} />
              <p className="w__fine tri__fine">{d.busy ? "Working it out" : `Your week, due date and trimester show here. ${rule}`}</p>
            </>
          )}
        </div>
      </Widget>
    );
  };
}

/** The doctors, what each sees, and a visiting doctor's days; "Which doctor do I need?" asks the assistant. */
export function DoctorsWidget(o: { span?: Span; rows?: 1 | 2 } = {}) {
  return function Doctors(x: ScreenProps) {
    const a = useAssistant();
    const list = x.site.obgyn?.doctors ?? [];
    if (!list.length) return null;
    return (
      <Widget
        id="doctors"
        hue="b"
        span={o.span ?? 4}
        rows={o.rows ?? 2}
        icon="stethoscope"
        title="Doctors"
        meta={hasScreen(x, "doctors") ? <MetaLink to={x.href("doctors")}>All</MetaLink> : undefined}
        foot={
          <Btn size="sm" icon="spark" onClick={() => a.ask("Which doctor do I need?")}>
            Which doctor do I need?
          </Btn>
        }
      >
        <People
          lined
          items={list.slice(0, 4).map((d) => ({
            key: d.id,
            name: d.name,
            tone: doctorTone(x, d.id),
            role: doctorRole(d),
            next: d.kind === "visiting" && d.days_label ? d.days_label : undefined,
          }))}
        />
      </Widget>
    );
  };
}

/** Scans and tests with their weeks and prices; a tap and the assistant explains one in plain words. */
export function ScansTestsWidget(o: { span?: Span; rows?: 1 | 2; count?: number } = {}) {
  return function ScansTests(x: ScreenProps) {
    const a = useAssistant();
    const items = (x.site.obgyn?.scans_tests ?? []).slice(0, o.count ?? 6);
    if (!items.length) return null;
    const wide = (o.span ?? 8) >= 8 && !x.phone;
    return (
      <Widget
        id="tests"
        hue="c"
        span={o.span ?? 8}
        rows={o.rows}
        icon="scan"
        title="Scans and tests"
        meta={hasScreen(x, "scans") ? <MetaLink to={x.href("scans")}>All prices and packages</MetaLink> : undefined}
        desc={x.phone ? "Tap one to hear what it is, in plain words." : "Tap one: the assistant says what it is, in plain words."}
      >
        <ul className={cx("tests", wide && "tests--3")}>
          {items.map((t) => (
            <li key={t.id}>
              <button type="button" className="test" onClick={() => a.ask(`What is the ${lowerFirst(t.name)}?`)} aria-label={`${t.name}${t.weeks_label ? `, ${t.weeks_label}` : ""}, ${t.price_label}. Ask what it is`}>
                <span className="test__name">
                  {t.name}
                  {t.weeks_label && <small>{t.weeks_label}</small>}
                </span>
                <span className="test__fee">{t.price_label}</span>
                <Icon name="spark" className="test__ai" />
              </button>
            </li>
          ))}
        </ul>
        <LawLine text={x.site.obgyn?.law ?? ""} className="ob-law--fine" />
      </Widget>
    );
  };
}

/** On phones: the doctors as small cards in a row. */
export function PhoneDoctors(x: ScreenProps) {
  const a = useAssistant();
  const list = (x.site.obgyn?.doctors ?? []).slice(0, 3);
  if (!list.length) return null;
  return (
    <section aria-labelledby="p-docs">
      <div className="p-sec-k">
        <h2 id="p-docs">Doctors</h2>
        <button type="button" className="meta-link" onClick={() => a.ask("Which doctor do I need?")}>
          Which one do I need?
        </button>
      </div>
      <ul className="p-people">
        {list.map((d) => (
          <li key={d.id} className={`p-person w w--${doctorTone(x, d.id)}`}>
            <Avatar name={d.name} tone={doctorTone(x, d.id)} />
            <p className="person__name">{d.name}</p>
            <p className="person__role">{d.specialty_label}</p>
            <p className="person__next">{d.kind === "visiting" && d.days_label ? d.days_label : d.next ? <b>{d.next.label}</b> : "Ask for a time"}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** On phones: Book a scan, Pregnancy, Prices and Which doctor. */
export function QuickActions(x: ScreenProps) {
  const a = useAssistant();
  const items: { label: string; icon: IconName; hue: "a" | "b" | "c" | "d" | "e"; to?: string; ask?: string }[] = [
    { label: "Book a scan", icon: "scan", hue: "c", ask: "Book a scan" },
    ...(hasScreen(x, "pregnancy") ? [{ label: "Pregnancy", icon: "sprout" as IconName, hue: "a" as const, to: "pregnancy" }] : []),
    ...(hasScreen(x, "scans") ? [{ label: "Prices", icon: "tag" as IconName, hue: "d" as const, to: "scans" }] : []),
    { label: "Which doctor", icon: "stethoscope", hue: "e", ask: "Which doctor do I need?" },
  ];
  return (
    <nav className="quick" aria-label="Quick actions">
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
        return q.to !== undefined ? (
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
              a.ask(q.ask!);
            }}
          >
            {inner}
          </a>
        );
      })}
    </nav>
  );
}
