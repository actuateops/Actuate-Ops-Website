// Dental OS's home screen widgets, from the approved mock
// (os/mocks/app/dental-home.html and dental-phone-home.html): where does it
// hurt (a small tooth arch that opens the estimate), the dentists with their
// next free times, what happens after you book, and the phone's quick
// actions. The Ask, Next free, Today and Your page widgets are shared.

import { Link } from "react-router";
import type { SiteDentist } from "../../../../shared/products/dental/site.ts";
import { formatDate } from "../../../../shared/dates.ts";
import { useAssistant } from "../../../site/assistant/context.tsx";
import { Icon, type IconName } from "../../../site/icons.tsx";
import { Avatar, Btn, MetaLink, People, Steps, Widget } from "../../../site/kit.tsx";
import type { Hue, ScreenProps, SiteData } from "../../../site/registry.ts";
import { MiniArch } from "./arch.tsx";

/** What each kind of dentist does, in plain words (the API gives the specialty). */
const DOES: Record<string, [string, string]> = {
  prosthodontist: ["Crowns, dentures and implants", "Crowns, implants"],
  endodontist: ["Root canals and painful teeth", "Root canals, pain"],
  orthodontist: ["Braces and aligners", "Braces, aligners"],
  periodontist: ["Gums and deep cleaning", "Gums"],
  pedodontist: ["Children's teeth", "Children"],
  paediatric: ["Children's teeth", "Children"],
  oral_surgeon: ["Removals and wisdom teeth", "Removals"],
  surgeon: ["Removals and wisdom teeth", "Removals"],
  general: ["Check-ups, cleaning and fillings", "Check-ups"],
};

export const doesOf = (d: { specialty: string; specialty_label: string }, short = false) => DOES[d.specialty]?.[short ? 1 : 0] ?? d.specialty_label;

const TONES: Exclude<Hue, "plain">[] = ["b", "c", "d", "e", "a"];
export const toneOf = (x: SiteData, id: string) => TONES[Math.max(0, (x.site.dental?.dentists ?? []).findIndex((d) => d.id === id)) % TONES.length]!;

/** "Today 6 pm", "Wed 1:15 pm": short enough for one line under a dentist. */
const nextShort = (d: SiteDentist) => (d.next ? `${d.next.day_label === "Today" ? "Today" : formatDate(d.next.date, { weekday: true }).split(" ")[0]} ${d.next.time_label}` : "");

/** Where does it hurt: the small arch opens the full chart and estimate. */
export function WhereWidget(o: { span?: 4 | 5 | 6 | 12 } = {}) {
  return function Where(x: ScreenProps) {
    return (
      <Widget
        id="where"
        hue="c"
        span={o.span ?? 4}
        rows={2}
        icon="tooth"
        title="Where does it hurt?"
        desc="Tap a tooth to see what it might cost."
        foot={
          <Btn to={x.href("prices")} size="sm" iconEnd="arrow">
            Get an estimate
          </Btn>
        }
      >
        <Link className="where__arch" to={x.href("prices")} aria-label="Open the tooth chart and estimate">
          <MiniArch />
        </Link>
      </Widget>
    );
  };
}

/** The dentists, what they do and their next free time; "Which dentist do I need?" asks the assistant. */
export function DentistsWidget(o: { span?: 4 | 5 | 6 | 12 } = {}) {
  return function Dentists(x: ScreenProps) {
    const a = useAssistant();
    const list = x.site.dental?.dentists ?? [];
    if (!list.length) return null;
    return (
      <Widget
        id="dentists"
        hue="b"
        span={o.span ?? 4}
        rows={2}
        icon="users"
        title="Dentists"
        foot={
          <Btn size="sm" icon="spark" onClick={() => a.ask("Which dentist do I need?")}>
            Which dentist do I need?
          </Btn>
        }
      >
        <People
          items={list.slice(0, 4).map((d) => ({
            key: d.id,
            name: d.name,
            tone: toneOf(x, d.id),
            role: doesOf(d),
            next: d.next ? (
              <>
                Next free <b>{nextShort(d)}</b>
              </>
            ) : d.kind === "visiting" && d.days_label ? (
              d.days_label
            ) : (
              "Ask for a time"
            ),
          }))}
        />
      </Widget>
    );
  };
}

/** On phones: the dentists as small cards in a row. */
export function PhoneDentists(x: ScreenProps) {
  const a = useAssistant();
  const list = (x.site.dental?.dentists ?? []).slice(0, 3);
  if (!list.length) return null;
  return (
    <section aria-labelledby="p-docs">
      <div className="p-sec-k">
        <h2 id="p-docs">Dentists</h2>
        <button type="button" className="meta-link" onClick={() => a.ask("Which dentist do I need?")}>
          Which one do I need?
        </button>
      </div>
      <ul className="p-people">
        {list.map((d) => (
          <li key={d.id} className={`p-person w w--${toneOf(x, d.id)}`}>
            <Avatar name={d.name} tone={toneOf(x, d.id)} />
            <p className="person__name">{d.name}</p>
            <p className="person__role">{doesOf(d, true)}</p>
            <p className="person__next">{d.next ? <b>{nextShort(d)}</b> : "Ask for a time"}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** On phones: Book, Tooth pain, Prices and Kids. */
export function QuickActions(x: ScreenProps) {
  const a = useAssistant();
  const items: { label: string; icon: IconName; hue: "a" | "b" | "c" | "d" | "e"; to?: string; ask?: string }[] = [
    { label: "Book", icon: "cal", hue: "a", to: "book" },
    { label: "Tooth pain", icon: "bolt", hue: "e", ask: "I have tooth pain" },
    { label: "Prices", icon: "tag", hue: "c", to: "prices" },
    { label: "Kids", icon: "child", hue: "d", ask: "Do you see children?" },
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

/** What happens after booking, step by step. */
export function AfterWidget(o: { span?: 4 | 6 | 8 | 12 } = {}) {
  return function After(x: ScreenProps) {
    return (
      <Widget id="after" hue="e" span={o.span ?? 8} icon="repeat" title="After you book" meta={<MetaLink to={x.href("book")}>Book a visit</MetaLink>}>
        <Steps
          label="What happens after you book"
          items={[
            { icon: "wa", when: "Right away", what: "Confirmed on WhatsApp" },
            { icon: "bell", when: "The day before", what: "A reminder" },
            { icon: "tooth", when: "On the day", what: "Your visit" },
            { icon: "heart", when: "That evening", what: "An aftercare check" },
            { icon: "repeat", when: "In six months", what: "A recall" },
          ]}
        />
      </Widget>
    );
  };
}
