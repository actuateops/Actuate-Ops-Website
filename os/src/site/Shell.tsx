// The website's frame, as in the approved mocks. Tablets and desktops: the
// sidebar (the client's mark and name, the menu, whether it's open now,
// Call and WhatsApp), the screen, and the assistant always on the right.
// Phones: a top bar, the screen, a tab bar, and the assistant as a
// full-screen chat. One H1 per screen; focus moves to it when the screen
// changes.

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { AssistantPanel, PhoneChat, type PanelProps } from "./assistant/Assistant.tsx";
import { useAssistantState } from "./assistant/context.tsx";
import { DemoControls } from "./demo.tsx";
import { Icon } from "./icons.tsx";
import { BrandMark, cx } from "./kit.tsx";
import { shownNav, type NavItem, type OpenStatus, type ScreenHead, type SiteData } from "./registry.ts";
import { inkOn, type Look } from "./theme.ts";

/** The compact layout: phones, and tablets held upright (the sidebar and the panel beside the page need a landscape width). */
const PHONE = "(max-width: 1023px)";

/** True on phone-width screens; follows the window as it changes. */
export function usePhone(): boolean {
  const [phone, setPhone] = useState(() => typeof matchMedia === "function" && matchMedia(PHONE).matches);
  useEffect(() => {
    const m = matchMedia(PHONE);
    const on = () => setPhone(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return phone;
}

/** The .site root: the theme, the brand colour, the layout. */
export function Root({ look, product, phone, demo, children }: { look: Look; product: string; phone: boolean; demo: boolean; children: ReactNode }) {
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", look.theme === "mono" ? "#f2f2f2" : look.brand);
  }, [look.theme, look.brand]);
  const style = { "--brand": look.brand, "--brand-ink": inkOn(look.brand) } as CSSProperties;
  return (
    <div className={cx("site", phone && "is-phone", look.clean && "is-clean", demo && "has-demo")} data-theme={look.theme} data-product={product} style={style}>
      {children}
    </div>
  );
}

/** The page's title, description and indexing, set as the screen changes. */
export function useDocumentMeta(o: { title: string; description: string; index: boolean; canonical: string | null }) {
  useEffect(() => {
    document.title = o.title;
    const meta = (name: string, content: string | null) => {
      let el = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
      if (content === null) return el?.remove();
      if (!el) {
        el = document.createElement("meta");
        el.name = name;
        document.head.append(el);
      }
      el.content = content;
    };
    meta("description", o.description || null);
    // Previews and customers' pages stay out of search; the site's own address is open to it.
    meta("robots", o.index ? "index, follow" : "noindex, nofollow");
    let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (o.canonical) {
      if (!link) {
        link = document.createElement("link");
        link.rel = "canonical";
        document.head.append(link);
      }
      link.href = o.canonical;
    } else link?.remove();
  }, [o.title, o.description, o.index, o.canonical]);
}

function Status({ rows }: { rows: OpenStatus[] }) {
  if (!rows.length) return null;
  if (rows.length === 1) {
    const s = rows[0]!;
    return (
      <div className="status">
        <i className={s.open ? "dot dot--open" : "dot"} aria-hidden="true" />
        <div>
          <p className="status__now">{s.now}</p>
          {s.more && <p className="status__more">{s.more}</p>}
        </div>
      </div>
    );
  }
  return (
    <div className="status status--two">
      {rows.map((s) => (
        <div key={s.now} className="status__row">
          <i className={s.open ? "dot dot--open" : "dot"} aria-hidden="true" />
          <div>
            <p className="status__now">{s.now}</p>
            {s.more && <p className="status__more">{s.more}</p>}
          </div>
        </div>
      ))}
    </div>
  );
}

/** A menu item: a screen of the site, or the assistant. */
function NavLink({ item, x, current, className, children }: { item: NavItem; x: SiteData; current: string; className: string; children: ReactNode }) {
  const a = useAssistantState();
  if (item.ask)
    return (
      <a
        className={className}
        href="#assistant"
        aria-current={x.phone && a.open ? "page" : undefined}
        onClick={(e) => {
          e.preventDefault();
          a.focus();
        }}
      >
        {children}
      </a>
    );
  const here = current === item.id && !(x.phone && a.open);
  return (
    <Link className={className} to={x.href(item.to ?? "")} aria-current={here ? "page" : undefined}>
      {children}
    </Link>
  );
}

function Sidebar({ x, current }: { x: SiteData; current: string }) {
  const b = x.site.brand;
  const c = x.site.contact;
  const status = x.product.hours(x.site)?.status ?? [];
  return (
    <aside className="side" aria-label={b.name}>
      <Link className="brand" to={x.href("")} aria-label={`${b.name}, home`}>
        <BrandMark brand={b} />
        <span className="brand__text">
          <span className="brand__name">{b.name}</span>
          <span className="brand__place">{x.product.place(x.site)}</span>
        </span>
      </Link>
      <nav className="nav" aria-label="Main">
        {shownNav(x.product.nav, x).map((n) => (
          <NavLink key={n.id} item={n} x={x} current={current} className="nav__item">
            <Icon name={n.icon} />
            <span>{n.label}</span>
            {n.ask && (
              <span className="nav__ai" aria-hidden="true">
                <Icon name="spark" />
              </span>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="side__end">
        <Status rows={status} />
        {(c.call || c.whatsapp) && (
          <div className="side__calls">
            {c.call && (
              <a className="btn btn--secondary btn--sm" href={c.call} aria-label={`Call ${c.phone_label}`}>
                <Icon name="phone" />
                Call
              </a>
            )}
            {c.whatsapp && (
              <a className="btn btn--secondary btn--sm" href={c.whatsapp} target="_blank" rel="noopener" aria-label={`WhatsApp ${c.phone_label}`}>
                <Icon name="wa" />
                WhatsApp
              </a>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}

function PhoneTop({ x }: { x: SiteData }) {
  const b = x.site.brand;
  const c = x.site.contact;
  const s = x.product.hours(x.site)?.status[0];
  // A long name shows its short form, with the rest of it underneath ("Janani" / "Women's Clinic and Maternity Home").
  const long = b.name.length > 24 && !!b.short && b.name.startsWith(b.short);
  const rest = long ? b.name.slice(b.short.length).replace(/^[\s,&’']+/, "") : "";
  return (
    <header className="p-top">
      <Link className="brand" to={x.href("")} aria-label={`${b.name}, home`}>
        <BrandMark brand={b} />
        <span className="brand__text">
          <span className="brand__name">{long ? b.short : b.name}</span>
          <span className="brand__place">{rest || x.product.place(x.site)}</span>
        </span>
      </Link>
      {s && (
        <p className="p-top__status">
          <i className={s.open ? "dot dot--open" : "dot"} aria-hidden="true" />
          {s.open ? "Open" : "Closed"}
        </p>
      )}
      {c.call && (
        <a className="icon-btn" href={c.call} aria-label={`Call ${c.phone_label}`}>
          <Icon name="phone" />
        </a>
      )}
    </header>
  );
}

function PhoneTabs({ x, current }: { x: SiteData; current: string }) {
  const nav = shownNav(x.product.nav, x);
  const tabs = x.product.tabs.map((id) => (id === "ask" ? (nav.find((n) => n.ask) ?? { id: "ask", label: "Ask", icon: "chat" as const, ask: true }) : nav.find((n) => n.id === id))).filter((n): n is NavItem => !!n);
  return (
    <nav className="p-tabs" aria-label="Main" style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }}>
      {tabs.map((t) => (
        <NavLink key={t.id} item={t} x={x} current={current} className="p-tab">
          <span className="p-tab__pill">
            <Icon name={t.icon} />
          </span>
          {t.label}
        </NavLink>
      ))}
    </nav>
  );
}

function Head({ head }: { head: ScreenHead }) {
  const ref = useRef<HTMLHeadingElement>(null);
  const loc = useLocation();
  const first = useRef(true);
  // A new screen: its title gets the focus, as the back office does (not on the first load).
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    ref.current?.focus({ preventScroll: true });
  }, [loc.pathname]);
  return (
    <header className="head">
      <div>
        {head.kicker && <p className="head__kicker mono">{head.kicker}</p>}
        <h1 className="head__title" tabIndex={-1} ref={ref}>
          {head.title}
        </h1>
        {head.lede && <p className="head__lede">{head.lede}</p>}
      </div>
      {head.end && <div className="head__end">{head.end}</div>}
    </header>
  );
}

/** The frame around a screen. `panel` is the assistant's copy and contacts. */
export function Shell({ x, current, head, panel, children }: { x: SiteData; current: string; head: ScreenHead; panel: PanelProps; children: ReactNode }) {
  const a = useAssistantState();
  const main = useRef<HTMLElement>(null);
  const loc = useLocation();
  useLayoutEffect(() => {
    main.current?.scrollTo({ top: 0 });
  }, [loc.pathname]);
  // On a tablet or desktop, #ask means "go to the assistant".
  const focus = a.focus;
  useEffect(() => {
    if (!x.phone && loc.hash === "#ask") focus();
  }, [x.phone, loc.hash, focus]);
  const skip = (
    <a className="skip" href="#main">
      Skip to the content
    </a>
  );
  if (x.phone)
    return (
      <div className="p-app">
        {skip}
        <div className="p-screen" hidden={a.open} inert={a.open || undefined}>
          <PhoneTop x={x} />
          <main className="p-main" id="main" tabIndex={-1} ref={main}>
            <Head head={head} />
            {children}
          </main>
        </div>
        <PhoneChat {...panel} />
        <PhoneTabs x={x} current={current} />
        {/* Not over the chat, where it would cover the send button */}
        {x.demo && !a.open && <DemoControls x={x} />}
      </div>
    );
  return (
    <div className="app">
      {skip}
      <Sidebar x={x} current={current} />
      <main className="main" id="main" tabIndex={-1} ref={main}>
        <Head head={head} />
        {children}
      </main>
      <AssistantPanel {...panel} />
      {x.demo && <DemoControls x={x} />}
    </div>
  );
}
