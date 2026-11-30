// The website's building blocks, as in the approved mocks
// (os/mocks/app/tools/kit.mjs and app.css): the widget card, buttons and
// chips, the split-flap board, today's timeline, stat tiles, photo slots
// with designed art, people, steps, notes and form fields. Products build
// their widgets from these; the styles are in site.css.

import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router";
import type { Brand } from "../../shared/api.ts";
import { formatTime, minutesOf } from "../../shared/dates.ts";
import { artStyle, artSvg, type ArtName, type ArtTone } from "./art.ts";
import { Icon, type IconName } from "./icons.tsx";
import type { Hue } from "./registry.ts";

const cx = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");

/** True when the visitor asked for less motion. */
export const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- The widget ----------

export interface WidgetProps {
  /** Unique on the screen: its anchor and its title's id. */
  id: string;
  /** The widget's job, as its h2. */
  title: ReactNode;
  icon?: IconName;
  /** Its colour (default plain white). */
  hue?: Hue;
  /** A special look: the dark split-flap "board", the brand-coloured "vivid", the luminous "ask". */
  look?: "board" | "vivid" | "ask";
  /** Columns of the 12 it takes beside others (phones: always the full width). */
  span?: 3 | 4 | 5 | 6 | 7 | 8 | 9 | 12;
  /** Rows it takes on a filled screen. */
  rows?: 1 | 2 | 3;
  /** The head's right side: a short mono fact, or a corner link (MetaLink). */
  meta?: ReactNode;
  /** One line saying what it does. */
  desc?: ReactNode;
  /** Its one primary action (and at most one more). */
  foot?: ReactNode;
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
}

/** A widget: a title, one line saying what it does, the body and one primary action. */
export function Widget({ id, title, icon, hue, look, span = 4, rows, meta, desc, foot, children, className, style }: WidgetProps) {
  const hid = `${id}-title`;
  return (
    <section className={cx("w", hue && `w--${hue}`, look && `w--${look}`, `s-${span}`, rows && rows > 1 && `r-${rows}`, className)} id={id} aria-labelledby={hid} style={style}>
      <div className="w__head">
        {icon && (
          <span className="w__icon" aria-hidden="true">
            <Icon name={icon} />
          </span>
        )}
        <h2 className="w__title" id={hid}>
          {title}
        </h2>
        {meta && <div className="w__meta mono">{meta}</div>}
      </div>
      {desc && <p className="w__desc">{desc}</p>}
      {children !== undefined && children !== null && children !== false && <div className="w__body">{children}</div>}
      {foot && <div className="w__foot">{foot}</div>}
    </section>
  );
}

/** The link in a widget's corner ("All times →"): a screen of the site, a page, or a button. */
export function MetaLink({ to, href, onClick, icon, children }: { to?: string; href?: string; onClick?: () => void; icon?: IconName; children: ReactNode }) {
  const inner = (
    <>
      {icon && <Icon name={icon} />}
      {children}
      <Icon name="arrow" />
    </>
  );
  if (to !== undefined) return <Link to={to}>{inner}</Link>;
  if (href) return <a href={href} {...external(href)}>{inner}</a>;
  return (
    <button type="button" className="meta-link" onClick={onClick}>
      {inner}
    </button>
  );
}

// ---------- Buttons, chips, tags ----------

/** New tab for web pages (maps, WhatsApp, an invoice); tel: and mailto: open in place. */
export const external = (href: string) => (/^https?:\/\//.test(href) ? { target: "_blank", rel: "noopener" } : {});

interface BtnBase {
  variant?: "primary" | "secondary" | "quiet" | "light" | "alert";
  size?: "sm";
  block?: boolean;
  icon?: IconName;
  /** An arrow (or another icon) after the label. */
  iconEnd?: IconName;
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
  "aria-describedby"?: string;
}

/** A button, a link to a page or app (href), or a link to one of the site's screens (to). */
export function Btn(p: BtnBase & ({ to: string } | { href: string; download?: string } | { onClick?: () => void; type?: "button" | "submit"; disabled?: boolean; busy?: boolean })) {
  const cls = cx("btn", `btn--${p.variant ?? "secondary"}`, p.size === "sm" && "btn--sm", p.block && "btn--block", p.iconEnd && "btn--go", p.className);
  const inner = (
    <>
      {p.icon && <Icon name={p.icon} />}
      {p.children}
      {p.iconEnd && <Icon name={p.iconEnd} />}
    </>
  );
  const a11y = { "aria-label": p["aria-label"], "aria-describedby": p["aria-describedby"] };
  if ("to" in p)
    return (
      <Link className={cls} to={p.to} {...a11y}>
        {inner}
      </Link>
    );
  if ("href" in p)
    return (
      <a className={cls} href={p.href} download={p.download} {...external(p.href)} {...a11y}>
        {inner}
      </a>
    );
  return (
    <button type={p.type ?? "button"} className={cx(cls, p.busy && "is-busy")} onClick={p.onClick} disabled={p.disabled || p.busy} aria-busy={p.busy || undefined} {...a11y}>
      {inner}
    </button>
  );
}

/** A chip: a suggestion to tap, a filter, a short link. */
export function Chip({ icon, children, onClick, href, pressed, lang, className }: { icon?: IconName; children: ReactNode; onClick?: () => void; href?: string; pressed?: boolean; lang?: string; className?: string }) {
  const inner = (
    <>
      {icon && <Icon name={icon} />}
      {children}
    </>
  );
  if (href)
    return (
      <a className={cx("chip", className)} href={href} lang={lang} {...external(href)}>
        {inner}
      </a>
    );
  return (
    <button type="button" className={cx("chip", className)} onClick={onClick} aria-pressed={pressed} lang={lang}>
      {inner}
    </button>
  );
}

export function Tag({ tone, icon, children }: { tone?: "ok" | "warn" | "accent"; icon?: IconName; children: ReactNode }) {
  return (
    <span className={cx("tag", tone && `tag--${tone}`)}>
      {icon && <Icon name={icon} />}
      {children}
    </span>
  );
}

/** "Live from the diary, 11:42" with the green dot. */
export const Live = ({ children }: { children: ReactNode }) => <span className="live">{children}</span>;

// ---------- The split-flap board ----------

const CH = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

/**
 * Split-flap tiles ("Mon 30", "10:30 am"), hidden from screen readers: give
 * the words beside them (Board does). They roll into place once, unless the
 * visitor asked for less motion or the page is ?clean.
 */
export function Flaps({ text, roll = true }: { text: string; roll?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !roll || reducedMotion() || el.closest(".is-clean")) return;
    const timers: number[] = [];
    const tiles = [...el.querySelectorAll<HTMLElement>(".t")];
    tiles.forEach((t, i) => {
      const final = t.dataset.c ?? "";
      let n = 5 + ((i * 7) % 6);
      const tick = () => {
        if (n-- <= 0) {
          t.textContent = final;
          t.classList.remove("is-flip");
          return;
        }
        t.textContent = CH[Math.floor(Math.random() * CH.length)]!;
        t.classList.remove("is-flip");
        void t.offsetWidth;
        t.classList.add("is-flip");
        timers.push(window.setTimeout(tick, 60));
      };
      timers.push(window.setTimeout(tick, 150 + i * 25));
    });
    return () => {
      for (const id of timers) clearTimeout(id);
      for (const t of tiles) {
        t.textContent = t.dataset.c ?? "";
        t.classList.remove("is-flip");
      }
    };
  }, [text, roll]);
  return (
    <span className="flaps" aria-hidden="true" ref={ref}>
      {[...text].map((ch, i) =>
        ch === " " ? (
          <span key={i} className="sp" />
        ) : ch === "," ? (
          <span key={i} className="cm">
            ,
          </span>
        ) : (
          <span key={i} className="t" data-c={ch}>
            {ch}
          </span>
        ),
      )}
    </span>
  );
}

export interface BoardRow {
  key: string;
  /** The tiles, a group each: ["Mon 30", "10:30 am"]. */
  flaps: string[];
  /** The row in words, for screen readers: "Monday 30 November, 10:30 am, Dr Ananya Rao". */
  label: string;
  /** Under the tiles: who, or what. */
  who?: ReactNode;
  /** Its button: Book. */
  action?: ReactNode;
}

/** The departures board: a row per free time (or rate), tiles and a button. Put it in a <Widget look="board">. */
export function Board({ rows, who }: { rows: BoardRow[]; who?: boolean }) {
  return (
    <ol className={cx("board", who && "board--who")}>
      {rows.map((r, i) => (
        <li key={r.key} className="board__row">
          <div className="board__main">
            <span className="board__flaps">
              {r.flaps.map((f, j) => (
                <Flaps key={`${i}-${j}`} text={f} />
              ))}
            </span>
            <span className="sr-only">{r.label}</span>
            {r.who && <span className="board__who">{r.who}</span>}
          </div>
          {r.action}
        </li>
      ))}
    </ol>
  );
}

// ---------- Today, as a timeline ----------

/**
 * Today's opening hours as a strip from opening to closing, with the closed
 * gaps hatched and a line at the time now. `sessions` are "HH:MM" pairs;
 * `now` is the install's local time ("2026-11-30T11:42" or "11:42").
 */
export function DayTimeline({ sessions, now, label }: { sessions: { from: string; to: string }[]; now: string; label: string }) {
  const t = minutesOf(now.length > 5 ? now.slice(11, 16) : now);
  const list = [...sessions].sort((a, b) => minutesOf(a.from) - minutesOf(b.from));
  const start = minutesOf(list[0]!.from);
  const end = Math.max(start + 60, minutesOf(list[list.length - 1]!.to));
  const pct = (m: number) => `${(((m - start) / (end - start)) * 100).toFixed(2)}%`;
  const marks = [...new Set(list.flatMap((s) => [s.from, s.to]))];
  const blocks: ReactNode[] = [];
  list.forEach((s, i) => {
    const a = minutesOf(s.from);
    const b = minutesOf(s.to);
    const isNow = t >= a && t < b;
    // The words sit at the block's foot, unless the line for now would cross them.
    const top = isNow && (t - a) / (b - a) > 0.45;
    blocks.push(
      <div key={`o${i}`} className={cx("day__open", isNow && "is-now", top && "is-top")} style={{ top: pct(a), height: `calc(${pct(b)} - ${pct(a)})` }}>
        <span>
          {isNow ? "Open now" : "Open"}
          <small>
            {formatTime(s.from)} to {formatTime(s.to)}
          </small>
        </span>
      </div>,
    );
    const next = list[i + 1];
    if (next && minutesOf(next.from) > b)
      blocks.push(
        <div key={`c${i}`} className="day__closed" style={{ top: pct(b), height: `calc(${pct(minutesOf(next.from))} - ${pct(b)})` }}>
          <span>Closed</span>
        </div>,
      );
  });
  const inRange = t >= start && t <= end;
  const time = now.length > 5 ? now.slice(11, 16) : now;
  return (
    <div className={cx("day", marks.some((m) => formatTime(m).length > 5) && "day--short")} role="img" aria-label={label}>
      <div className="day__scale" aria-hidden="true">
        {marks.map((m) => (
          <span key={m} style={{ top: pct(minutesOf(m)) }}>
            {formatTime(m)}
          </span>
        ))}
      </div>
      <div className="day__track" aria-hidden="true">
        {blocks}
        {inRange && (
          <div className="day__now" style={{ top: pct(t) }}>
            <span>Now {time}</span>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------- Stat tiles ----------

/** A row of figures: [{ value: "78", label: "days to go" }]. Real figures from the API only. */
export function Stats({ items }: { items: { value: ReactNode; label: ReactNode }[] }) {
  return (
    <dl className="stats" style={{ ["--n" as string]: String(items.length) }}>
      {items.map((s, i) => (
        <div key={i}>
          <dt>{s.label}</dt>
          <dd>{s.value}</dd>
        </div>
      ))}
    </dl>
  );
}

// ---------- Photos ----------

/**
 * A photo slot: the client's own photo when there is one, else designed art
 * (with a small "Photo" tag, as the mocks show), until they upload photos in
 * Settings → Website.
 */
export function PhotoSlot({ src, alt = "", art = "desk", tone = "a", label = "Photo", className }: { src?: string | null; alt?: string; art?: ArtName; tone?: ArtTone; label?: string; className?: string }) {
  if (src)
    return (
      <figure className={cx("art", "art--photo", className)}>
        <img src={src} alt={alt} loading="lazy" decoding="async" />
      </figure>
    );
  return (
    <figure className={cx("art", `art--${art}`, className)} style={artStyle(tone)}>
      <svg viewBox="0 0 160 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: artSvg(art) }} />
      {label && (
        <figcaption className="art__tag">
          <Icon name="camera" />
          {label}
        </figcaption>
      )}
    </figure>
  );
}

/** The same art as a small square, for lists. */
export function ArtThumb({ art = "desk", tone = "a" }: { art?: ArtName; tone?: ArtTone }) {
  return (
    <span className="thumb art" style={artStyle(tone)} aria-hidden="true">
      <svg viewBox="0 0 160 120" preserveAspectRatio="xMidYMid slice" focusable="false" dangerouslySetInnerHTML={{ __html: artSvg(art) }} />
    </span>
  );
}

// ---------- People and the brand ----------

/** "Dr Ananya Rao" → "AR" (titles skipped). */
export function initialsOf(name: string): string {
  const words = name.replace(/^(dr|ca|mr|mrs|ms)\.?\s+/i, "").split(/[\s&]+/).filter(Boolean);
  return words
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

export function Avatar({ name, tone = "a", size }: { name: string; tone?: Exclude<Hue, "plain">; size?: "sm" | "lg" | "xl" }) {
  return (
    <span className={cx("avatar", tone !== "a" && `avatar--${tone}`, size && `avatar--${size}`)} aria-hidden="true">
      {initialsOf(name)}
    </span>
  );
}

/** The client's mark: their logo, else their initials on the brand colour (as the favicon). */
export function BrandMark({ brand, className }: { brand: Brand; className?: string }) {
  if (brand.logo) return <img className={cx("brand__mark", "brand__mark--logo", className)} src="/api/brand/logo" alt="" width={40} height={40} />;
  const short = brand.short.trim();
  const letters = /^[A-Z0-9]{2,3}$/.test(short)
    ? short
    : (short || brand.name)
        .split(/[\s&]+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]!.toUpperCase())
        .join("")
        .replace(/[^A-Z0-9]/g, "");
  return (
    <svg className={cx("brand__mark", className)} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <circle cx="20" cy="20" r="20" className="mark-bg" />
      <text x="20" y="20" dy=".35em" textAnchor="middle" className="mark-text" fontSize={letters.length > 2 ? 12 : letters.length > 1 ? 15 : 18}>
        {letters || "•"}
      </text>
    </svg>
  );
}

export interface PersonRow {
  key: string;
  name: string;
  role?: ReactNode;
  /** "Next free Mon 10:30 am". */
  next?: ReactNode;
  tone?: Exclude<Hue, "plain">;
}

/** People as rows: an initials avatar (until a photo), name, role and a line. */
export function People({ items, lined }: { items: PersonRow[]; lined?: boolean }) {
  return (
    <ul className={cx("people", lined && "people--lined")}>
      {items.map((p) => (
        <li key={p.key} className={cx("person", !lined && "inner")}>
          <Avatar name={p.name} tone={p.tone} />
          <div className="person__text">
            <p className="person__name">{p.name}</p>
            {p.role && <p className="person__role">{p.role}</p>}
            {p.next && <p className="person__next">{p.next}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}

// ---------- Steps, notes, facts ----------

/** What happens next, step by step ("After you book"). */
export function Steps({ items, label }: { items: { icon: IconName; when: string; what: string }[]; label: string }) {
  return (
    <ol className="journey" aria-label={label} style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((s, i) => (
        <li key={i} className="step">
          <span className="step__icon" aria-hidden="true">
            <Icon name={s.icon} />
          </span>
          <span className="step__when">{s.when}</span>
          <span className="step__what">{s.what}</span>
        </li>
      ))}
    </ol>
  );
}

/** A quiet note with an icon: "This isn't a diagnosis". */
export function Note({ icon = "info", children }: { icon?: IconName; children: ReactNode }) {
  return (
    <p className="msg__note">
      <Icon name={icon} />
      <span>{children}</span>
    </p>
  );
}

/** Facts as label and value rows. */
export function KV({ items }: { items: [ReactNode, ReactNode][] }) {
  return (
    <dl className="kv">
      {items.map(([k, v], i) => (
        <div key={i} className="kv__row">
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A bar from 0 to 1, with the words beside it given by the caller. */
export function Progress({ value }: { value: number }) {
  return (
    <div className="progress" aria-hidden="true">
      <i style={{ width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%` }} />
    </div>
  );
}

// ---------- Form fields ----------

/** A labelled input with its error under it. */
export function Field({ label, error, hint, children }: { label: string; error?: string | null; hint?: string; children: (id: string, describedBy: string | undefined) => ReactNode }) {
  const id = useId();
  const described = [error ? `${id}-e` : "", hint ? `${id}-h` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      {children(id, described)}
      {hint && (
        <p className="field__hint" id={`${id}-h`}>
          {hint}
        </p>
      )}
      {error && (
        <p className="field__err" id={`${id}-e`}>
          {error}
        </p>
      )}
    </div>
  );
}

export { cx };
