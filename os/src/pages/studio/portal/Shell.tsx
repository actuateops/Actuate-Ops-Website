// The portal's frame, phone first: the agency's brand and the client's
// name at the top, the tabs (a bar at the bottom on phones, tabs under the
// header on wider screens), "How this portal works" and Sign out. In a
// preview a bar says whose portal this is, and Sign out isn't there.
import { useState, type ReactNode } from "react";
import { phone } from "../../../../shared/format.ts";
import { NavLink, useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Avatar, brandLetters, Button } from "../../../components/ui.tsx";
import { Icon } from "../../../components/Icons.tsx";
import { useToast } from "../../../components/Toast.tsx";
import type { PortalPage } from "../kit.ts";
import { portalPost, usePortal } from "./api.ts";
import { HelpPanel } from "./Help.tsx";
/** How many tabs fit the phone's bar before the rest go under More. */
const BAR = 4;
export function PortalShell({ pages, children }: { pages: PortalPage[]; children: ReactNode }) {
  const { me, base, preview } = usePortal();
  const [help, setHelp] = useState(false);
  const [more, setMore] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const tabs = pages.filter((p) => p.tab).sort((a, b) => a.tab!.order - b.tab!.order);
  const main = tabs.filter((t) => !t.tab!.more);
  const bar = main.length > BAR ? main.slice(0, BAR - 1) : main;
  const extra = [...main.slice(bar.length), ...tabs.filter((t) => t.tab!.more)];
  const to = (p: PortalPage) => (p.path ? `${base}/${p.path}` : base);
  const leave = async () => {
    setLeaving(true);
    try {
      await portalPost("/leave", {});
      qc.removeQueries({ queryKey: ["portal"] });
      navigate("/p/studio/signed-out", { replace: true });
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't sign out. Try again.", "error");
      setLeaving(false);
    }
  };
  const tab = (p: PortalPage, cls: string) => (
    <NavLink key={p.path} to={to(p)} end={p.path === ""} className={cls} onClick={() => setMore(false)}>
      <Icon name={p.tab!.icon} />
      <span>{p.tab!.label}</span>
    </NavLink>
  );
  return (
    <div className="portal pt" data-preview={preview ? "" : undefined}>
      <a className="pt-skip" href="#pt-main">
        Skip to the page
      </a>
      {me.preview && (
        <div className="pt-preview" role="note">
          <div className="pt-preview__in">
          <Icon name="eye" />
          <p>
            <strong>Preview of what {me.contact.name} sees.</strong> {me.preview.refused ? `${me.preview.refused} ` : "Nothing can be changed here. "}
            <a href={`/clients/${me.client.id}`}>Back to {me.client.name}</a>
          </p>
          </div>
        </div>
      )}
      <header className="pt-head">
        <div className="pt-head__row">
          <div className="pt-brand">
            {me.brand.logo ? <img src="/api/brand/logo" alt="" width={36} height={36} className="pt-brand__logo" /> : <Avatar name={me.brand.short || me.brand.name} letters={brandLetters(me.brand)} colour="var(--brand)" size={36} />}
            <div className="pt-brand__words">
              <strong>{me.brand.name}</strong>
              <span>
                Client portal · <span className="pt-brand__client">{me.client.name}</span>
              </span>
            </div>
          </div>
          <div className="pt-head__actions">
            {/* Client messages (task 10): wider screens only; phones have the Messages tab in the bottom bar. */}
            {pages.some((p) => p.path === "messages/new") && (
              <span className="pt-hide-phone">
                <NavLink className="btn" data-variant="primary" data-size="small" to={`${base}/messages/new`}>
                  <Icon name="chat" />
                  <span className="btn__label">Message us</span>
                </NavLink>
              </span>
            )}
            <Button variant="quiet" icon="help" onClick={() => setHelp(true)} aria-haspopup="dialog">
              <span className="pt-hide-phone">How this portal works</span>
              <span className="pt-show-phone">Help</span>
            </Button>
            {!preview && (
              <Button variant="quiet" icon="logout" onClick={() => void leave()} busy={leaving} aria-label="Sign out" title="Sign out on this device">
                <span className="pt-hide-phone">Sign out</span>
              </Button>
            )}
          </div>
        </div>
        <nav className="pt-tabs" aria-label="Portal">
          {tabs.map((p) => tab(p, "pt-tabs__tab"))}
        </nav>
      </header>
      <main className="pt-main" id="pt-main" tabIndex={-1}>
        {children}
      </main>
      <footer className="pt-foot">
        <p>
          {me.agency.name}
          {me.agency.phone ? ` · ${phone(me.agency.phone)}` : ""}
          {me.agency.email ? ` · ${me.agency.email}` : ""}
        </p>
        <p>Only the people at {me.client.name} we've invited can open this portal.</p>
        {me.brand.powered && <p>Powered by Actuate Ops</p>}
      </footer>
      <nav className="pt-bar" aria-label="Portal">
        {bar.map((p) => tab(p, "pt-bar__tab"))}
        {extra.length > 0 && (
          <div className="pt-bar__more">
            <button type="button" className="pt-bar__tab" aria-expanded={more} aria-controls="pt-more" onClick={() => setMore((m) => !m)}>
              <Icon name="more" />
              <span>More</span>
            </button>
            <div id="pt-more" className="pt-more" hidden={!more}>
              {extra.map((p) => tab(p, "pt-more__tab"))}
            </div>
          </div>
        )}
      </nav>
      <HelpPanel open={help} onClose={() => setHelp(false)} />
    </div>
  );
}
