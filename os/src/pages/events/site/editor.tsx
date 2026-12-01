// Event OS's own fields in Settings → Website (back office code: it may use
// src/pages/shared/settings-kit.tsx, never the website's src/site/). Shown
// under the shared fields and saved with them (PUT /api/admin/settings/site,
// checked by worker/site.ts eventsClean): past events with their photos for
// the Portfolio, idea themes (a name, two to six colours and décor lines)
// for Ideas, and the cities served.

import { useState } from "react";
import { EVENT_TYPES } from "../../../../shared/products/events/entities.ts";
import type { SitePortfolioItem, SiteTheme } from "../../../../shared/products/events/site.ts";
import { SITE_LIMITS } from "../../../../shared/site.ts";
import { upload } from "../../../lib/api.ts";
import { Button } from "../../../components/ui.tsx";
import { Icon } from "../../../components/Icons.tsx";
import { useToast } from "../../../components/Toast.tsx";
import type { SiteEditorProps } from "../../../site/registry.ts";
import { Section, Text } from "../../shared/settings-kit.tsx";
import "./editor.css";

const moved = <T,>(xs: T[], from: number, to: number) => {
  const out = [...xs];
  const [x] = out.splice(from, 1);
  out.splice(to, 0, x!);
  return out;
};

/** Up, down and remove for one row. */
function RowEnd({ i, n, what, put, remove }: { i: number; n: number; what: string; put: (from: number, to: number) => void; remove: () => void }) {
  return (
    <div className="site-faq__end">
      <span className="site-row__move">
        <button type="button" className="icon-btn" aria-label={`Move ${what} up`} disabled={i === 0} onClick={() => put(i, i - 1)}>
          <Icon name="chevronDown" className="icon icon--up" />
        </button>
        <button type="button" className="icon-btn" aria-label={`Move ${what} down`} disabled={i === n - 1} onClick={() => put(i, i + 1)}>
          <Icon name="chevronDown" />
        </button>
      </span>
      <button type="button" className="icon-btn" aria-label={`Remove ${what}`} onClick={remove}>
        <Icon name="trash" />
      </button>
    </div>
  );
}

function Portfolio({ value, set, defaults }: SiteEditorProps) {
  const toast = useToast();
  const [busy, setBusy] = useState<number | null>(null);
  const items: SitePortfolioItem[] = value.portfolio ?? [];
  const put = (next: SitePortfolioItem[]) => set({ portfolio: next });
  const up = (i: number, f: Partial<SitePortfolioItem>) => put(items.map((x, j) => (j === i ? { ...x, ...f } : x)));
  const photo = async (i: number, file: File | undefined) => {
    if (!file) return;
    setBusy(i);
    const form = new FormData();
    form.append("file", file);
    // Photos for the website belong to the brand, never to a customer's record.
    form.append("entity", "brand");
    try {
      up(i, { photo: (await upload<{ id: string }>("/files", form)).id });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't upload it.", "error");
    } finally {
      setBusy(null);
    }
  };
  return (
    <Section
      title="Portfolio"
      sub={`Past events you choose to show, up to ${SITE_LIMITS.portfolio}. The first three show on the home screen and all of them on Portfolio. Show only events the family or company agreed to share; nothing comes from your customer records.`}
      actions={
        (defaults.portfolio ?? []).length > 0 && items.length === 0 ? (
          <Button size="small" variant="quiet" onClick={() => put(defaults.portfolio)}>
            Start from the examples
          </Button>
        ) : undefined
      }
    >
      <ul className="site-faqs">
        {items.map((p, i) => (
          <li key={i} className="site-faq">
            <div className="site-faq__fields">
              <Text label={`Event ${i + 1}`} value={p.title} onChange={(v) => up(i, { title: v.slice(0, 100) })} placeholder="A haveli wedding" />
              <div className="form-grid">
                <div className="field">
                  <label className="field__label" htmlFor={`ev-folio-type-${i}`}>
                    Type
                  </label>
                  <select id={`ev-folio-type-${i}`} value={p.type} onChange={(e) => up(i, { type: e.target.value })}>
                    {EVENT_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <Text label="City" value={p.city} onChange={(v) => up(i, { city: v.slice(0, 60) })} placeholder="Jaipur" />
                <Text label="Month" type="month" value={p.month} onChange={(v) => up(i, { month: v })} />
                <Text label="Guests" type="number" value={p.guests === null ? "" : String(p.guests)} onChange={(v) => up(i, { guests: v.trim() === "" ? null : Math.max(1, Math.round(Number(v)) || 1) })} placeholder="Optional" />
              </div>
              <div className="field">
                <label className="field__label" htmlFor={`ev-folio-about-${i}`}>
                  What it was like
                </label>
                <textarea id={`ev-folio-about-${i}`} rows={2} maxLength={600} value={p.about} onChange={(e) => up(i, { about: e.target.value })} />
              </div>
              <div className="ev-folio-photo">
                {p.photo ? <img src={`/api/files/${p.photo}`} alt={`Photo of ${p.title || `event ${i + 1}`}`} width={120} height={90} /> : <span className="ev-folio-photo__none">No photo yet: the website shows designed artwork.</span>}
                <label className="btn" data-size="small">
                  <span className="btn__label">
                    <Icon name="upload" />
                    {busy === i ? "Uploading" : p.photo ? "Change photo" : "Add a photo"}
                  </span>
                  <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" disabled={busy !== null} onChange={(e) => void photo(i, e.target.files?.[0]).then(() => (e.target.value = ""))} />
                </label>
                {p.photo && (
                  <Button size="small" variant="quiet" onClick={() => up(i, { photo: null })}>
                    Remove photo
                  </Button>
                )}
              </div>
            </div>
            <RowEnd i={i} n={items.length} what={`event ${i + 1}`} put={(a, b) => put(moved(items, a, b))} remove={() => put(items.filter((_, j) => j !== i))} />
          </li>
        ))}
      </ul>
      {items.length < SITE_LIMITS.portfolio && (
        <Button size="small" variant="quiet" icon="plus" onClick={() => put([...items, { title: "", type: "wedding", city: value.cities?.[0] ?? "", month: "", guests: null, about: "", photo: null }])}>
          Add a past event
        </Button>
      )}
    </Section>
  );
}

const HEX = /^#[0-9a-f]{6}$/i;

/** A theme's décor lines, one a line: empty lines are dropped from what's saved, but kept while typing. */
function LinesField({ id, lines, onChange }: { id: string; lines: string[]; onChange: (lines: string[]) => void }) {
  const [text, setText] = useState(lines.join("\n"));
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        Décor, one line each (up to six)
      </label>
      <textarea
        id={id}
        rows={3}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          onChange(
            e.target.value
              .split("\n")
              .map((l) => l.trim().slice(0, 160))
              .filter(Boolean)
              .slice(0, 6),
          );
        }}
      />
    </div>
  );
}

function Themes({ value, set, defaults }: SiteEditorProps) {
  const items: SiteTheme[] = value.themes ?? [];
  const put = (next: SiteTheme[]) => set({ themes: next });
  const up = (i: number, f: Partial<SiteTheme>) => put(items.map((x, j) => (j === i ? { ...x, ...f } : x)));
  return (
    <Section
      title="Idea themes"
      sub={`Looks you know how to build, up to ${SITE_LIMITS.themes}. Each needs a name, two to six colours and at least one line about the décor. Ideas shows them, and the assistant suggests the closest when someone describes a look.`}
      actions={
        (defaults.themes ?? []).length > 0 && items.length === 0 ? (
          <Button size="small" variant="quiet" onClick={() => put(defaults.themes)}>
            Start from the examples
          </Button>
        ) : undefined
      }
    >
      <ul className="site-faqs">
        {items.map((t, i) => (
          <li key={i} className="site-faq">
            <div className="site-faq__fields">
              <Text label={`Theme ${i + 1}`} value={t.name} onChange={(v) => up(i, { name: v.slice(0, 60) })} placeholder="Pastel garden" />
              <fieldset className="ev-palette">
                <legend className="field__label">Colours</legend>
                <div className="ev-palette__row">
                  {t.palette.map((c, k) => (
                    <span key={k} className="ev-swatch">
                      <input type="color" aria-label={`Colour ${k + 1} of theme ${i + 1}`} value={HEX.test(c) ? c : "#ffffff"} onChange={(e) => up(i, { palette: t.palette.map((x, m) => (m === k ? e.target.value.toLowerCase() : x)) })} />
                      {t.palette.length > 2 && (
                        <button type="button" className="icon-btn" aria-label={`Remove colour ${k + 1} of theme ${i + 1}`} onClick={() => up(i, { palette: t.palette.filter((_, m) => m !== k) })}>
                          <Icon name="close" />
                        </button>
                      )}
                    </span>
                  ))}
                  {t.palette.length < 6 && (
                    <Button size="small" variant="quiet" icon="plus" onClick={() => up(i, { palette: [...t.palette, "#ffffff"] })}>
                      Add a colour
                    </Button>
                  )}
                </div>
              </fieldset>
              <LinesField id={`ev-theme-lines-${i}`} lines={t.lines} onChange={(lines) => up(i, { lines })} />
            </div>
            <RowEnd i={i} n={items.length} what={`theme ${i + 1}`} put={(a, b) => put(moved(items, a, b))} remove={() => put(items.filter((_, j) => j !== i))} />
          </li>
        ))}
      </ul>
      {items.length < SITE_LIMITS.themes && (
        <Button size="small" variant="quiet" icon="plus" onClick={() => put([...items, { name: "", palette: ["#be185d", "#fbcfe8"], lines: [""] }])}>
          Add a theme
        </Button>
      )}
    </Section>
  );
}

function Cities({ value, set, defaults }: SiteEditorProps) {
  const items: string[] = value.cities ?? [];
  const [text, setText] = useState("");
  const add = () => {
    const c = text.trim().slice(0, 60);
    if (!c || items.some((x) => x.toLowerCase() === c.toLowerCase())) return setText("");
    set({ cities: [...items, c] });
    setText("");
  };
  return (
    <Section
      title="Cities you plan events in"
      sub={`Up to ${SITE_LIMITS.cities}. The enquiry form suggests them, and the assistant mentions them when someone asks where you work.`}
      actions={
        (defaults.cities ?? []).length > 0 && items.length === 0 ? (
          <Button size="small" variant="quiet" onClick={() => set({ cities: defaults.cities })}>
            Start from the examples
          </Button>
        ) : undefined
      }
    >
      {items.length > 0 && (
        <ul className="ev-cities">
          {items.map((c, i) => (
            <li key={c}>
              {c}
              <button type="button" className="icon-btn" aria-label={`Remove ${c}`} onClick={() => set({ cities: items.filter((_, j) => j !== i) })}>
                <Icon name="close" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {items.length < SITE_LIMITS.cities && (
        // Not a form: this sits inside the Website settings. Enter adds the city.
        <div
          className="ev-cities__add"
          onKeyDown={(e) => {
            if (e.key !== "Enter" || !(e.target instanceof HTMLInputElement)) return;
            e.preventDefault();
            add();
          }}
        >
          <Text label="Add a city" value={text} onChange={setText} placeholder="Udaipur" />
          <Button size="small" variant="quiet" icon="plus" onClick={add}>
            Add
          </Button>
        </div>
      )}
    </Section>
  );
}

export function EventsSiteEditor(p: SiteEditorProps) {
  return (
    <>
      <Portfolio {...p} />
      <Themes {...p} />
      <Cities {...p} />
    </>
  );
}
