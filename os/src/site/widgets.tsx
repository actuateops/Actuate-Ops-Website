// Widgets built only from what every site has (GET /api/public/site): the
// Ask box, today's hours, where to find the business, about, highlights,
// questions and answers, photos, socials, and "Your page". Each is a
// factory: call it with options in a screen's `widgets` list, e.g.
// `AskWidget({ title: "What brings you in?" })`. Products mix these with
// their own.

import { useState, type ReactNode } from "react";
import type { SiteFaq } from "../../shared/site.ts";
import { formatDate, formatTime } from "../../shared/dates.ts";
import { useAssistant, useAssistantState } from "./assistant/context.tsx";
import { useSpeech } from "./assistant/speech.ts";
import { MeLinkForm } from "./cards/forms.tsx";
import { Icon, type IconName } from "./icons.tsx";
import { Btn, Chip, cx, DayTimeline, external, MetaLink, PhotoSlot, Widget, type WidgetProps } from "./kit.tsx";
import type { ArtName, ArtTone } from "./art.ts";
import type { ScreenProps, SiteData } from "./registry.ts";

type Span = WidgetProps["span"];
type Rows = WidgetProps["rows"];
type HueOpt = WidgetProps["hue"];

/** The short name people know the business by. */
export const shortName = (x: SiteData) => x.site.brand.short || x.site.brand.name;

/** "Good morning" by the install's time. */
export function greeting(now: string): string {
  const h = Number(now.slice(11, 13));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/** Whether the site has a screen at this path (so a widget only links to screens that exist). */
export const hasScreen = (x: SiteData, path: string) => x.product.screens.some((s) => s.path === path);

/** The art for the nth empty photo slot, cycling through the product's scenes and the brand's colours. */
export function artFor(x: SiteData, i: number): { art: ArtName; tone: ArtTone } {
  const arts = x.product.art.length ? x.product.art : (["desk"] as ArtName[]);
  return { art: arts[i % arts.length]!, tone: (["a", "d", "b", "e", "c"] as const)[i % 5]! };
}

// ---------- Ask ----------

export interface AskOptions {
  /** The big question: "What brings you in?" (default "How can we help?"). */
  title?: string | ((x: SiteData) => string);
  /** Under it (default: how it works). */
  desc?: string | ((x: SiteData) => string);
  placeholder?: string;
  /** Examples to tap (default: the site's own first suggestions). */
  examples?: (x: SiteData) => string[];
  /** A line under the box: a safety line ("Severe pain? Call us now"). */
  note?: (x: SiteData) => ReactNode;
  span?: Span;
  rows?: Rows;
}

const val = <T,>(v: T | ((x: SiteData) => T) | undefined, x: SiteData, d: T): T => (v === undefined ? d : typeof v === "function" ? (v as (x: SiteData) => T)(x) : v);

/** The luminous Ask widget: a box to type or speak into, and examples. Answers appear in the assistant. */
export function AskWidget(o: AskOptions = {}) {
  return function Ask(x: ScreenProps) {
    const a = useAssistantState();
    const [text, setText] = useState("");
    const speech = useSpeech(a.lang, (t) => setText(t));
    const title = val(o.title, x, "How can we help?");
    const desc = val(o.desc, x, x.phone ? "In your own words, English or Hindi. The answer opens in the chat." : "In your own words, English or Hindi. Answers appear on the right.");
    const examples = (o.examples?.(x) ?? x.site.suggestions).slice(0, 4);
    const submit = () => {
      const t = text.trim();
      if (!t) return a.focus();
      a.ask(t);
      setText("");
    };
    return (
      <section className={cx("w w--ask", `s-${o.span ?? 7}`, (o.rows ?? 2) > 1 && `r-${o.rows ?? 2}`)} id="ask" aria-labelledby="ask-title">
        <p className="ask__label mono">
          <span className="ai-tag">
            <Icon name="spark" />
            Assistant
          </span>
          {x.phone && <span>English or Hindi</span>}
        </p>
        <h2 className="ask__title" id="ask-title">
          {title}
        </h2>
        {!x.phone && <p className="w__desc">{desc}</p>}
        <form
          className="ask__box"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <label className="sr-only" htmlFor="ask-q">
            {title}
          </label>
          <input id="ask-q" type="text" autoComplete="off" enterKeyHint="send" maxLength={4000} lang={a.lang} placeholder={o.placeholder ?? (x.phone ? "Type or tap the mic" : "Type it the way you'd say it")} value={text} onChange={(e) => setText(e.target.value)} />
          {speech.supported && (
            <button type="button" className={cx("icon-btn mic", speech.listening && "is-listening")} aria-pressed={speech.listening} aria-label={speech.listening ? "Listening. Tap to stop" : "Speak instead of typing"} onClick={() => (speech.listening ? speech.stop() : speech.start())}>
              <Icon name="mic" />
            </button>
          )}
          {x.phone ? (
            <button type="submit" className="send" aria-label="Ask">
              <Icon name="arrow" />
            </button>
          ) : (
            <button type="submit" className="btn btn--primary ask__go">
              Ask
              <Icon name="arrow" />
            </button>
          )}
        </form>
        {speech.problem && (
          <p className="composer__note" role="status">
            {speech.problem}
          </p>
        )}
        {!x.phone && examples.length > 0 && (
          <div className="ask__tries chips" role="group" aria-label="Examples you can tap">
            {examples.map((s) => (
              <Chip key={s} onClick={() => a.ask(s)}>
                {s}
              </Chip>
            ))}
          </div>
        )}
        {o.note && <div className="ask__urgent">{o.note(x)}</div>}
      </section>
    );
  };
}

// ---------- Today and finding the business ----------

interface Box {
  id?: string;
  span?: Span;
  rows?: Rows;
  hue?: HueOpt;
}

/** Today's hours as a timeline, where to find the business, and Directions. Without hours: where to find it and how to get in touch. */
export function TodayWidget(o: Box = {}) {
  const Fallback = FindUsWidget(o);
  return function Today(x: ScreenProps) {
    const h = x.product.hours(x.site);
    const c = x.site.contact;
    if (!h) return <Fallback {...x} />;
    const date = formatDate(x.site.today, { weekday: true, noYear: true });
    const name = formatDate(x.site.today, { weekday: true, noYear: true, long: true }).split(" ")[0];
    const sessions = h.today ?? [];
    const s0 = h.status[0];
    const label = sessions.length
      ? `Today, ${name}: open ${sessions.map((s) => `${formatTime(s.from)} to ${formatTime(s.to)}`).join(" and ")}. ${s0?.now ?? ""}${s0?.more ? `, ${s0.more.replace(/^\w/, (ch) => ch.toLowerCase())}` : ""}. It is ${formatTime(x.site.now)} now.`
      : `Closed today. ${s0?.more ?? ""}`;
    return (
      <Widget
        id={o.id ?? "today"}
        hue={o.hue ?? "d"}
        span={o.span ?? 5}
        rows={o.rows ?? 2}
        icon="sun"
        title="Today"
        meta={date}
        foot={c.maps ? <Btn href={c.maps} size="sm" icon="route" iconEnd="arrow">Directions</Btn> : undefined}
      >
        {sessions.length ? (
          <DayTimeline sessions={sessions} now={x.site.now} label={label} />
        ) : h.today === null ? (
          <ul className="week-hours week-hours--short">
            {h.week.map((d) => (
              <li key={d.day}>
                <span className="week-hours__d">{d.name}</span>
                <span className="week-hours__t">{d.closed ? "Closed" : d.label}</span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="day-closed">
            <p className="day-closed__t">Closed today</p>
            {h.status[0]?.more && <p className="day-closed__s">{h.status[0].more}</p>}
          </div>
        )}
        {h.status.slice(1).map((s) => (
          <p key={s.now} className="always">
            <i className={s.open ? "dot dot--open" : "dot"} aria-hidden="true" />
            <span>
              <b>{s.now}</b>
              {s.more}
            </span>
          </p>
        ))}
        {c.address && (
          <p className="where-we-are">
            <Icon name="pin" />
            <span>{c.address}</span>
          </p>
        )}
      </Widget>
    );
  };
}

/** Where to find the business, and how to get in touch: Directions first. */
export function FindUsWidget(o: Box = {}) {
  return function FindUs(x: ScreenProps) {
    const k = x.site.contact;
    return (
      <Widget
        id={o.id ?? "find-us"}
        hue={o.hue ?? "d"}
        span={o.span ?? 5}
        rows={o.rows ?? 2}
        icon="pin"
        title="Find us"
        desc="Visit, call or message us."
        foot={k.maps ? <Btn href={k.maps} size="sm" icon="route" iconEnd="arrow">Directions</Btn> : undefined}
      >
        <ContactRows x={x} />
      </Widget>
    );
  };
}

/** The address, phone, WhatsApp and email as rows. */
export function ContactRows({ x }: { x: SiteData }) {
  const k = x.site.contact;
  const rows: { icon: IconName; text: string; href?: string; label?: string }[] = [];
  if (k.address) rows.push({ icon: "pin", text: k.address, href: k.maps || undefined, label: "Open the map" });
  if (k.call) rows.push({ icon: "phone", text: k.phone_label, href: k.call, label: "Call" });
  if (k.whatsapp) rows.push({ icon: "wa", text: "WhatsApp", href: k.whatsapp, label: "Message us" });
  if (k.email) rows.push({ icon: "mail", text: k.email, href: `mailto:${k.email}`, label: "Email" });
  return (
    <ul className="contact-rows">
      {rows.map((r) => (
        <li key={r.icon}>
          <Icon name={r.icon} />
          <span className="contact-rows__t">{r.text}</span>
          {r.href && (
            <a className="contact-rows__a" href={r.href} {...external(r.href)}>
              {r.label}
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}

/** The week's hours with today marked (for a "Visit us" screen). */
export function HoursWidget(o: Box = {}) {
  return function Hours(x: ScreenProps) {
    const h = x.product.hours(x.site);
    if (!h) return null;
    const today = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][new Date(`${x.site.today}T00:00:00Z`).getUTCDay()];
    const s = h.status[0];
    return (
      <Widget id={o.id ?? "hours"} hue={o.hue ?? "a"} span={o.span ?? 6} rows={o.rows} icon="clock" title="Opening hours" meta={s ? <span className={cx("open-tag", s.open && "is-open")}>{s.now}</span> : undefined} desc={s?.more}>
        <ul className="week-hours">
          {h.week.map((d) => (
            <li key={d.day} className={d.day === today ? "is-today" : undefined} aria-current={d.day === today ? "date" : undefined}>
              <span className="week-hours__d">{d.name}</span>
              <span className="week-hours__t">{d.closed ? "Closed" : d.label}</span>
            </li>
          ))}
        </ul>
        {h.status.slice(1).map((st) => (
          <p key={st.now} className="always">
            <i className={st.open ? "dot dot--open" : "dot"} aria-hidden="true" />
            <span>
              <b>{st.now}</b>
              {st.more}
            </span>
          </p>
        ))}
      </Widget>
    );
  };
}

// ---------- About, highlights, photos, socials ----------

/** About the business, in the owner's words (shortened on the home screen, with a link to the rest). */
export function AboutWidget(o: Box & { full?: boolean; title?: string } = {}) {
  return function About(x: ScreenProps) {
    const text = x.site.site.about || x.site.site.intro;
    if (!text) return null;
    const photo = x.site.site.photo_urls[0];
    const a = artFor(x, 0);
    return (
      <Widget
        id={o.id ?? "about"}
        hue={o.hue ?? "b"}
        span={o.span ?? 4}
        rows={o.rows ?? 2}
        icon="heart"
        // Short, so it stays on one line beside More; the About screen's own title names the business.
        title={o.title ?? (o.full ? "Who we are" : "About us")}
        meta={!o.full && hasScreen(x, "about") ? <MetaLink to={x.href("about")}>More</MetaLink> : undefined}
      >
        {o.full && <PhotoSlot src={photo} alt={`${x.site.brand.name}`} art={a.art} tone={a.tone} className="about__photo" />}
        <div className={cx("about__text", !o.full && "is-clamped")}>
          {text
            .split(/\n+/)
            .filter(Boolean)
            .map((p, i) => (
              <p key={i}>{p}</p>
            ))}
        </div>
      </Widget>
    );
  };
}

/** The owner's highlights: what to expect. */
export function HighlightsWidget(o: Box & { title?: string; link?: boolean } = {}) {
  return function Highlights(x: ScreenProps) {
    const items = x.site.site.highlights;
    if (!items.length) return null;
    return (
      <Widget id={o.id ?? "good-to-know"} hue={o.hue ?? "e"} span={o.span ?? 8} rows={o.rows} icon="check" title={o.title ?? "Good to know"} meta={o.link !== false && hasScreen(x, "about") ? <MetaLink to={x.href("about")}>About us</MetaLink> : undefined}>
        <ul className="highlights">
          {items.map((h, i) => (
            <li key={i}>
              <span className="highlights__i" aria-hidden="true">
                <Icon name="check" />
              </span>
              <span>{h}</span>
            </li>
          ))}
        </ul>
      </Widget>
    );
  };
}

/** The client's photos, or designed art in their place until they add some. */
export function PhotosWidget(o: Box & { count?: number; title?: string } = {}) {
  return function Photos(x: ScreenProps) {
    const urls = x.site.site.photo_urls;
    const n = Math.max(o.count ?? 3, 1);
    // Without photos: designed art in even tiles (two, or four in a taller widget), until the owner adds some.
    const shown = urls.length ? urls.slice(0, n) : Array.from({ length: (o.rows ?? 2) > 1 && n > 2 ? 4 : Math.min(n, 2) }, () => null);
    return (
      <Widget
        id={o.id ?? "photos"}
        hue={o.hue ?? "c"}
        span={o.span ?? 4}
        rows={o.rows ?? 2}
        icon="image"
        title={o.title ?? "A look inside"}
        meta={urls.length > n && hasScreen(x, "about") ? <MetaLink to={x.href("about")}>All photos</MetaLink> : undefined}
      >
        <div className={cx("photos", `photos--${Math.min(shown.length, 4)}`)}>
          {shown.map((src, i) => {
            const a = artFor(x, i);
            return <PhotoSlot key={i} src={src} alt={`${x.site.brand.name}, photo ${i + 1}`} art={a.art} tone={a.tone} />;
          })}
        </div>
      </Widget>
    );
  };
}

/** Instagram, Facebook, YouTube, the map and the review page, as the owner set them. */
export function SocialsWidget(o: Box = {}) {
  return function Socials(x: ScreenProps) {
    const s = x.site.site.socials;
    const links: [string, string, IconName][] = [
      [s.instagram, "Instagram", "image"],
      [s.facebook, "Facebook", "users"],
      [s.youtube, "YouTube", "video"],
      [s.maps || x.site.contact.maps, "The map", "pin"],
    ];
    const review = x.site.site.review_link;
    const shown = links.filter(([href]) => !!href);
    if (!shown.length && !review) return null;
    return (
      <Widget id={o.id ?? "online"} hue={o.hue ?? "plain"} span={o.span ?? 6} rows={o.rows} icon="globe" title="Find us online" desc={review ? "Our pages elsewhere. If we've helped you, a review helps others find us." : "Our pages elsewhere."} foot={review ? <Btn href={review} size="sm" icon="edit" iconEnd="arrow">Leave a review</Btn> : undefined}>
        <div className="chips">
          {shown.map(([href, label, icon]) => (
            <Chip key={label} href={href} icon={icon}>
              {label}
            </Chip>
          ))}
        </div>
      </Widget>
    );
  };
}

// ---------- Questions and answers ----------

/** A few of the owner's questions: a tap shows the answer in the assistant. */
export function FaqWidget(o: Box & { count?: number } = {}) {
  return function Faq(x: ScreenProps) {
    const a = useAssistant();
    const items = x.site.site.faqs.slice(0, o.count ?? 4);
    if (!items.length) return null;
    return (
      <Widget
        id={o.id ?? "questions"}
        hue={o.hue ?? "a"}
        span={o.span ?? 4}
        rows={o.rows ?? 2}
        icon="chat"
        title="What people ask"
        desc={x.phone ? "Tap one to see the answer." : "Tap one: the answer appears on the right."}
        meta={x.site.site.faqs.length > items.length && hasScreen(x, "questions") ? <MetaLink to={x.href("questions")}>All</MetaLink> : undefined}
      >
        <ul className="faq-taps">
          {items.map((f) => (
            <li key={f.q}>
              <button type="button" className="faq-taps__q" onClick={() => a.say({ you: f.q, reply: f.a, src: "From our questions and answers" })}>
                <span>{f.q}</span>
                <Icon name="chev" />
              </button>
            </li>
          ))}
        </ul>
      </Widget>
    );
  };
}

/** Every question and answer, to read here (the assistant answers anything else). */
export function QuestionsWidget(o: Box = {}) {
  return function Questions(x: ScreenProps) {
    const a = useAssistant();
    const faqs: SiteFaq[] = x.site.site.faqs;
    return (
      <Widget
        id={o.id ?? "all-questions"}
        hue={o.hue ?? "plain"}
        span={o.span ?? 12}
        rows={o.rows}
        icon="chat"
        title="What people ask"
        desc={faqs.length ? "Open one to read the answer." : `${shortName(x)} hasn't added any yet.`}
        foot={
          <Btn variant="secondary" size="sm" icon="spark" onClick={a.focus}>
            Ask something else
          </Btn>
        }
      >
        {faqs.length > 0 && (
          <div className="qa">
            {faqs.map((f, i) => (
              <details key={i} className="qa__item">
                <summary>
                  <span>{f.q}</span>
                  <Icon name="chev" />
                </summary>
                <div className="qa__a">
                  {f.a
                    .split(/\n+/)
                    .filter(Boolean)
                    .map((p, j) => (
                      <p key={j}>{p}</p>
                    ))}
                </div>
              </details>
            ))}
          </div>
        )}
      </Widget>
    );
  };
}

// ---------- Your page ----------

/** The vivid "Your page" widget: the private link opens in the assistant. */
export function YourPageWidget(o: Box & { desc?: string } = {}) {
  return function YourPage(x: ScreenProps) {
    const a = useAssistant();
    return (
      <Widget
        id={o.id ?? "your-page"}
        look="vivid"
        span={o.span ?? 4}
        rows={o.rows}
        icon="user"
        title="Your page"
        desc={o.desc ?? "Your own records with us, in one private link."}
        foot={
          <Btn variant="light" size="sm" icon="wa" onClick={() => a.say({ you: "Send me the link to my page", body: <MeLinkForm /> })}>
            Get my link on WhatsApp
          </Btn>
        }
      />
    );
  };
}

/** The "Get my page" form itself, on the Your page screen. */
export function MeLinkWidget(o: Box = {}) {
  return function MeLink(x: ScreenProps) {
    return (
      <Widget id={o.id ?? "get-link"} hue={o.hue ?? "a"} span={o.span ?? 7} rows={o.rows} icon="wa" title="Get your link" desc={`We send a private link to your WhatsApp. It opens your page at ${shortName(x)} and works for 30 days.`}>
        <MeLinkForm intro="Enter the mobile number we have for you. If it's on our records, the link arrives on WhatsApp in a moment." />
      </Widget>
    );
  };
}

/** What someone's own page holds (the product's list), and how it stays private. */
export function WhatsOnItWidget(o: Box = {}) {
  return function WhatsOnIt(x: ScreenProps) {
    const about = x.product.me.about?.length ? x.product.me.about : ["Your bookings and visits", "Your bills and payments", "Answers about your own records"];
    return (
      <Widget id={o.id ?? "on-it"} hue={o.hue ?? "b"} span={o.span ?? 5} rows={o.rows} icon="list" title="What's on it">
        <ul className="highlights highlights--one">
          {about.map((h) => (
            <li key={h}>
              <span className="highlights__i" aria-hidden="true">
                <Icon name="check" />
              </span>
              <span>{h}</span>
            </li>
          ))}
        </ul>
        <p className="private">
          <Icon name="lock" />
          <span>
            <b>Private.</b> The link goes only to a number on our records and stops working after 30 days. Without it, nobody can open your page.
          </span>
        </p>
      </Widget>
    );
  };
}
