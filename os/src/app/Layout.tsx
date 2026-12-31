// The signed-in frame: the client's brand and menu on the left (a drawer on
// phones), search, help, and the page. On demo installs a strip says it's
// sample data and how to reset or rebrand it.

import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { adminWord } from "../../shared/products.ts";
import { post } from "../lib/api.ts";
import { useApi } from "../lib/data.ts";
import { Icon } from "../components/Icons.tsx";
import { Avatar, brandLetters, Button } from "../components/ui.tsx";
import { BOOT_KEY, useBoot, useCan, useIsAdmin, useProduct } from "./boot.tsx";
import { SearchDialog } from "./Search.tsx";
import { HelpDialog } from "./Help.tsx";

export function BrandMark({ size = 36 }: { size?: number }) {
  const boot = useBoot();
  return boot.brand.logo ? <img className="brand-mark brand-mark--logo" src="/api/brand/logo" alt="" width={size} height={size} /> : <Avatar name={boot.brand.short || boot.brand.name} letters={brandLetters(boot.brand)} colour="var(--brand)" size={size} />;
}

export function Layout() {
  const boot = useBoot();
  const p = useProduct();
  const can = useCan();
  const admin = useIsAdmin();
  const nav = useNavigate();
  const loc = useLocation();
  const qc = useQueryClient();
  const [drawer, setDrawer] = useState(false);
  const [search, setSearch] = useState(false);
  const [help, setHelp] = useState(false);
  const counts = useApi<{ queue: number; urgent: number; unread: number }>("/counts", { refetchInterval: 20_000 });
  const main = useRef<HTMLElement>(null);
  const role = p.roles.find((r) => r.id === boot.me?.role);

  // A new page: close the drawer and move focus to its heading.
  useEffect(() => {
    setDrawer(false);
    const h = main.current?.querySelector("h1") as HTMLElement | null;
    h?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [loc.pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearch(true);
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  const signOut = async () => {
    await post("/auth/logout").catch(() => null);
    await qc.invalidateQueries({ queryKey: BOOT_KEY });
    nav("/");
  };

  const items = p.nav.filter((n) => can(n.module));
  const badge = (module: string) => (module === "queue" ? counts.data?.queue : module === "messages" ? counts.data?.unread : 0);

  return (
    <div className="shell" data-product={p.id} data-drawer={drawer || undefined}>
      <a className="skip" href="#main">
        Skip to the page
      </a>
      <header className="topbar">
        <button type="button" className="icon-btn" aria-label="Open the menu" aria-expanded={drawer} onClick={() => setDrawer(true)}>
          <Icon name="menu" />
        </button>
        <span className="topbar__brand">
          <BrandMark size={28} />
          <span>{boot.brand.short || boot.brand.name}</span>
        </span>
        <button type="button" className="icon-btn" aria-label="Search" onClick={() => setSearch(true)}>
          <Icon name="search" />
        </button>
      </header>
      <aside className="sidebar" aria-label="Menu">
        <div className="sidebar__brand">
          <BrandMark />
          <div>
            <p className="sidebar__name">{boot.brand.name}</p>
            <p className="sidebar__product">{p.name}</p>
          </div>
          <button type="button" className="icon-btn sidebar__close" aria-label="Close the menu" onClick={() => setDrawer(false)}>
            <Icon name="close" />
          </button>
        </div>
        <button type="button" className="sidebar__search" onClick={() => setSearch(true)}>
          <Icon name="search" />
          <span>Search</span>
          <kbd>{navigator.platform.includes("Mac") ? "⌘K" : "Ctrl K"}</kbd>
        </button>
        <nav className="sidebar__nav" data-long={items.length > 14 || undefined}>
          {items.map((n) => {
            const count = badge(n.module) ?? 0;
            return (
              <NavLink key={n.to} to={n.to} end={n.to === "/"} className="nav-item">
                <Icon name={n.icon} />
                <span>{n.label}</span>
                {count > 0 && (
                  <span className="nav-item__count" data-urgent={n.module === "queue" && (counts.data?.urgent ?? 0) > 0 ? true : undefined} aria-label={`${count} waiting`}>
                    {count}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>
        <div className="sidebar__foot">
          {admin && (
            <a className="nav-item nav-item--two" href="/site" target="_blank" rel="noopener">
              <Icon name="eye" />
              <span>
                Open the website
                <small>What visitors see, in a new tab</small>
              </span>
            </a>
          )}
          <button type="button" className="nav-item" onClick={() => setHelp(true)}>
            <Icon name="help" />
            <span>Help</span>
          </button>
          <div className="me">
            <Avatar name={boot.me?.name ?? "?"} size={32} />
            <div className="me__who">
              <p className="me__name">{boot.me?.name}</p>
              <p className="me__role">{role?.label}</p>
            </div>
            <button type="button" className="icon-btn" aria-label="Sign out" title="Sign out" onClick={() => void signOut()}>
              <Icon name="logout" />
            </button>
          </div>
        </div>
      </aside>
      <div className="scrim" aria-hidden="true" onClick={() => setDrawer(false)} />
      <main id="main" ref={main} className="main">
        {boot.demo && <DemoStrip admin={admin} />}
        <div className="page">
          <Outlet />
        </div>
      </main>
      {search && <SearchDialog onClose={() => setSearch(false)} />}
      {help && <HelpDialog onClose={() => setHelp(false)} />}
    </div>
  );
}

function DemoStrip({ admin }: { admin: boolean }) {
  const p = useProduct();
  const nav = useNavigate();
  return (
    <div className="demo-strip" role="note">
      <Icon name="sparkles" />
      <p>
        <strong>Demo:</strong> a made-up {p.business.noun} with sample data that resets each morning. WhatsApp and AI are simulated, so nothing reaches a real person. Its website, as {p.customer.many} see it, is at{" "}
        <a href="/site" target="_blank" rel="noopener">
          /site
        </a>
        .
      </p>
      {admin ? (
        <Button size="small" variant="quiet" onClick={() => nav("/settings/demo")}>
          Rebrand or reset the demo
        </Button>
      ) : (
        <span className="muted">Sign in as the {adminWord(p)} to rebrand it.</span>
      )}
    </div>
  );
}
