// Demo installs only: a small "Demo controls" pill for showing prospects the
// site in another client's look: Colour or black and white, and a few brand
// colours. The choice goes in the address (?theme=mono, ?brand=4f46e5), so
// every screen opened from here keeps it; ?clean hides the pill.

import { useId, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { Icon } from "./icons.tsx";
import type { SiteData } from "./registry.ts";

const OTHERS: [string, string][] = [
  ["4f46e5", "Indigo"],
  ["e11d48", "Rose"],
  ["f59e0b", "Amber"],
];

export function DemoControls({ x }: { x: SiteData }) {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const nav = useNavigate();
  const id = useId();
  const q = new URLSearchParams(loc.search);
  const own = x.site.brand.colour.replace("#", "").toLowerCase();
  const brand = (q.get("brand") ?? own).toLowerCase();
  const theme = q.get("theme") === "mono" ? "mono" : q.get("theme") === "colour" ? "colour" : x.site.site.theme;
  const set = (k: "theme" | "brand", v: string | null) => {
    const next = new URLSearchParams(loc.search);
    if (v === null) next.delete(k);
    else next.set(k, v);
    const s = next.toString();
    nav({ pathname: loc.pathname, search: s ? `?${s}` : "", hash: loc.hash }, { replace: true });
  };
  const swatches: [string, string][] = [[own, `${x.site.brand.short || x.site.brand.name}'s own colour`], ...OTHERS.filter(([h]) => h !== own)];
  return (
    <div className="demo">
      <button type="button" className="demo__toggle" aria-expanded={open} aria-controls={`${id}-panel`} onClick={() => setOpen(!open)}>
        <span className="demo__sw-now" aria-hidden="true" />
        <span>
          Demo<span className="demo__more"> controls</span>
        </span>
      </button>
      {open && (
        <div className="demo__panel" id={`${id}-panel`} role="group" aria-label="Demo controls">
          <p className="demo__why">See this site the way another client would. Pick a theme and a brand colour; every screen you open from here keeps them. Nothing is saved: the client's own look is in Settings, Website.</p>
          <div className="demo__row">
            <p className="demo__k" id={`${id}-theme`}>
              Theme
            </p>
            <div className="seg" role="group" aria-labelledby={`${id}-theme`}>
              <button type="button" aria-pressed={theme === "colour"} onClick={() => set("theme", x.site.site.theme === "colour" ? null : "colour")}>
                Colour
              </button>
              <button type="button" aria-pressed={theme === "mono"} onClick={() => set("theme", x.site.site.theme === "mono" ? null : "mono")}>
                Black and white
              </button>
            </div>
          </div>
          <div className="demo__row">
            <p className="demo__k" id={`${id}-brand`}>
              Brand colour
            </p>
            <div className="swatches" role="group" aria-labelledby={`${id}-brand`}>
              {swatches.map(([hex, name]) => (
                <button key={hex} type="button" style={{ ["--sw" as string]: `#${hex}` }} aria-pressed={brand === hex} aria-label={`${name}, #${hex}`} title={name} onClick={() => set("brand", hex === own ? null : hex)} />
              ))}
            </div>
          </div>
          <p className="demo__hint">Add ?clean to the address to hide this panel.</p>
          <button type="button" className="demo__close" onClick={() => setOpen(false)}>
            <Icon name="close" />
            Close
          </button>
        </div>
      )}
    </div>
  );
}
