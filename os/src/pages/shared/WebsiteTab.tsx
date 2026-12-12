// Settings → Website: the client's public website (src/site/), as the owner
// edits it: on or off, its look, its own address, what it says, questions
// and answers, photos and links, then the product's own fields from its
// editor (src/pages/<id>/site/editor.tsx, listed in src/site/products.ts:
// only that file loads here, never the website). Everything saves together
// with PUT /api/admin/settings/site, which checks each field
// (worker/site.ts cleanSite).

import { useEffect, useId, useState, type ComponentType } from "react";
import type { SiteContent, SiteFaq } from "../../../shared/site.ts";
import { upload } from "../../lib/api.ts";
import { useBoot } from "../../app/boot.tsx";
import { Button, Explained, Note, Segmented } from "../../components/ui.tsx";
import { Icon } from "../../components/Icons.tsx";
import { useToast } from "../../components/Toast.tsx";
import { loadEditor } from "../../site/products.ts";
import type { SiteEditorProps } from "../../site/registry.ts";
import { Section, Text, Toggle, useSaveSetting, type SettingsData } from "./settings-kit.tsx";

const LIMITS = { highlights: 6, faqs: 20, photos: 12 };

/** The product's own editor, loaded on its own. */
function useProductEditor(product: string): ComponentType<SiteEditorProps> | null {
  const [E, setE] = useState<ComponentType<SiteEditorProps> | null>(null);
  useEffect(() => {
    let live = true;
    void loadEditor(product).then((c) => live && setE(() => c));
    return () => {
      live = false;
    };
  }, [product]);
  return E;
}

/** Up and down for a list's rows. */
function Move({ i, n, what, move }: { i: number; n: number; what: string; move: (from: number, to: number) => void }) {
  return (
    <span className="site-row__move">
      <button type="button" className="icon-btn" aria-label={`Move ${what} up`} disabled={i === 0} onClick={() => move(i, i - 1)}>
        <Icon name="chevronDown" className="icon icon--up" />
      </button>
      <button type="button" className="icon-btn" aria-label={`Move ${what} down`} disabled={i === n - 1} onClick={() => move(i, i + 1)}>
        <Icon name="chevronDown" />
      </button>
    </span>
  );
}

const moved = <T,>(xs: T[], from: number, to: number) => {
  const out = [...xs];
  const [x] = out.splice(from, 1);
  out.splice(to, 0, x!);
  return out;
};

function Highlights({ s, set }: { s: SiteContent; set: (p: Partial<SiteContent>) => void }) {
  const id = useId();
  return (
    <div className="field" data-wide>
      <span className="field__label" id={id}>
        Highlights
      </span>
      <p className="field__hint">Up to {LIMITS.highlights} short lines on what to expect, shown on the home screen. Plain facts, like "Prices on the site, before you visit".</p>
      <ul className="site-rows" aria-labelledby={id}>
        {s.highlights.map((h, i) => (
          <li key={i} className="site-row">
            <input aria-label={`Highlight ${i + 1}`} value={h} maxLength={120} onChange={(e) => set({ highlights: s.highlights.map((x, j) => (j === i ? e.target.value : x)) })} />
            <Move i={i} n={s.highlights.length} what={`highlight ${i + 1}`} move={(a, b) => set({ highlights: moved(s.highlights, a, b) })} />
            <button type="button" className="icon-btn" aria-label={`Remove highlight ${i + 1}`} onClick={() => set({ highlights: s.highlights.filter((_, j) => j !== i) })}>
              <Icon name="close" />
            </button>
          </li>
        ))}
      </ul>
      {s.highlights.length < LIMITS.highlights && (
        <Button size="small" variant="quiet" icon="plus" onClick={() => set({ highlights: [...s.highlights, ""] })}>
          Add a highlight
        </Button>
      )}
    </div>
  );
}

function Faqs({ s, set }: { s: SiteContent; set: (p: Partial<SiteContent>) => void }) {
  const up = (i: number, f: Partial<SiteFaq>) => set({ faqs: s.faqs.map((x, j) => (j === i ? { ...x, ...f } : x)) });
  return (
    <>
      <ul className="site-faqs">
        {s.faqs.map((f, i) => (
          <li key={i} className="site-faq">
            <div className="site-faq__fields">
              <Text label={`Question ${i + 1}`} value={f.q} onChange={(v) => up(i, { q: v })} />
              <div className="field">
                <label className="field__label" htmlFor={`faq-a-${i}`}>
                  Answer
                </label>
                <textarea id={`faq-a-${i}`} rows={3} maxLength={1200} value={f.a} onChange={(e) => up(i, { a: e.target.value })} />
              </div>
            </div>
            <div className="site-faq__end">
              <Move i={i} n={s.faqs.length} what={`question ${i + 1}`} move={(a, b) => set({ faqs: moved(s.faqs, a, b) })} />
              <button type="button" className="icon-btn" aria-label={`Remove question ${i + 1}`} onClick={() => set({ faqs: s.faqs.filter((_, j) => j !== i) })}>
                <Icon name="trash" />
              </button>
            </div>
          </li>
        ))}
      </ul>
      {s.faqs.length < LIMITS.faqs && (
        <Button size="small" variant="quiet" icon="plus" onClick={() => set({ faqs: [...s.faqs, { q: "", a: "" }] })}>
          Add a question
        </Button>
      )}
    </>
  );
}

function Photos({ s, set }: { s: SiteContent; set: (p: Partial<SiteContent>) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    const ids: string[] = [];
    for (const f of [...files].slice(0, LIMITS.photos - s.photos.length)) {
      const form = new FormData();
      form.append("file", f);
      // Photos for the website belong to the brand, never to a customer's record.
      form.append("entity", "brand");
      try {
        ids.push((await upload<{ id: string }>("/files", form)).id);
      } catch (err) {
        toast(err instanceof Error ? err.message : "Couldn't upload it.", "error");
      }
    }
    setBusy(false);
    if (ids.length) set({ photos: [...s.photos, ...ids] });
  };
  return (
    <>
      {s.photos.length > 0 && (
        <ul className="site-photos">
          {s.photos.map((id, i) => (
            <li key={id} className="site-photo">
              <img src={`/api/files/${id}`} alt={`Photo ${i + 1}`} width={160} height={120} />
              <div className="site-photo__bar">
                <Move i={i} n={s.photos.length} what={`photo ${i + 1}`} move={(a, b) => set({ photos: moved(s.photos, a, b) })} />
                <button type="button" className="icon-btn" aria-label={`Remove photo ${i + 1}`} onClick={() => set({ photos: s.photos.filter((x) => x !== id) })}>
                  <Icon name="trash" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {s.photos.length < LIMITS.photos && (
        <Explained why={`JPEG, PNG or WebP, up to ${LIMITS.photos} in all. The first one is used beside "About". Until you add some, the website shows designed artwork in their place.`}>
          {(db) => (
            <label className="btn" data-size="small" aria-describedby={db}>
              <span className="btn__label">
                <Icon name="upload" />
                {busy ? "Uploading" : "Add photos"}
              </span>
              <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} onChange={(e) => void add(e.target.files).then(() => (e.target.value = ""))} />
            </label>
          )}
        </Explained>
      )}
    </>
  );
}

export function WebsiteTab({ d }: { d: SettingsData }) {
  const boot = useBoot();
  const initial = d.site as SiteContent;
  const defaults = (d.defaults as { site?: SiteContent } | undefined)?.site ?? initial;
  const [s, setS] = useState<SiteContent>(initial);
  const save = useSaveSetting("site");
  const set = (patch: Partial<SiteContent>) => setS((cur) => ({ ...cur, ...patch }));
  const Editor = useProductEditor(boot.product);
  const own = s.host ? `https://${s.host}` : null;
  const preview = `/site${s.theme === "mono" ? "?theme=mono" : "?theme=colour"}`;
  const social = (k: keyof SiteContent["socials"]) => (v: string) => set({ socials: { ...s.socials, [k]: v } });
  return (
    <>
      <Section title="Your website" sub={`A website for ${boot.brand.name}, with an assistant that answers from your own records. Visitors can ask, book and get the link to their own page.`}>
        <div className="form-grid">
          <Toggle
            label="The website is on"
            checked={s.enabled}
            onChange={(v) => set({ enabled: v })}
            hint="While it's off, the website and the links to customers' own pages show nothing. Switch it on, then save."
          />
          <div className="field site-look" data-wide>
            <span className="field__label">Look</span>
            <Segmented
              label="Look"
              value={s.theme}
              onChange={(v) => set({ theme: v })}
              options={[
                { value: "colour", label: "Colour" },
                { value: "mono", label: "Black and white" },
              ]}
            />
            <p className="field__hint">Colour uses your brand colour and colours that go with it. Black and white keeps your colour for the logo only.</p>
          </div>
        </div>
        <div className="site-open">
          <Explained why="Opens the website in a new tab, in the look chosen above, even before you save. It needs to be switched on (and saved) to open.">
            {(db) => (
              <a className="btn" href={preview} target="_blank" rel="noopener" aria-describedby={db}>
                <span className="btn__label">
                  <Icon name="eye" />
                  Preview this look
                </span>
              </a>
            )}
          </Explained>
          <Explained why={own ? `Opens it at its own address, ${s.host}, as visitors see it.` : `Opens it at ${location.origin}/site, as visitors see it, until it has its own address.`}>
            {(db) => (
              <a className="btn" href={own ?? "/site"} target="_blank" rel="noopener" aria-describedby={db}>
                <span className="btn__label">
                  <Icon name="link" />
                  Open the website
                </span>
              </a>
            )}
          </Explained>
        </div>
        <div className="form-grid">
          <Text
            label="Its own address"
            value={s.host}
            placeholder="smileline.in"
            wide
            onChange={(v) => set({ host: v.trim().toLowerCase() })}
            hint={`Your own domain, without https://, once it's connected to this install as a custom domain (Actuate Ops sets this up on Cloudflare for you). Visitors then see the website at that address, and the links to customers' pages use it. Until then, leave it empty: the website is at ${location.origin}/site.`}
          />
        </div>
      </Section>

      <Section title="What it says" sub="The words on the home screen and in search results. The assistant also answers from them.">
        <div className="form-grid">
          <Text label="Headline" value={s.headline} wide onChange={(v) => set({ headline: v })} hint="One line under the greeting on the home screen (120 characters at most). Needed." />
          <Text label="Introduction" type="textarea" value={s.intro} wide onChange={(v) => set({ intro: v })} hint="Two or three sentences on what visitors can do here. Shown under About, and to search engines when the description below is empty." />
          <div className="field" data-wide>
            <label className="field__label" htmlFor="site-about">
              About
            </label>
            <textarea id="site-about" rows={5} maxLength={2000} value={s.about} onChange={(e) => set({ about: e.target.value })} />
            <p className="field__hint">Who you are and what you do, in your own words. The home screen shows the start of it.</p>
          </div>
          <Highlights s={s} set={set} />
          <Text label="Search description" value={s.seo_description} wide onChange={(v) => set({ seo_description: v })} hint="What search engines show under your name, in a sentence (200 characters at most)." />
        </div>
      </Section>

      <Section title="Questions and answers" sub={`Up to ${LIMITS.faqs}. The first four show on the home screen and all of them on Questions; the assistant answers from them too.`}>
        <Faqs s={s} set={set} />
      </Section>

      <Section title="Photos" sub="Of the place and the team, never of customers.">
        <Photos s={s} set={set} />
      </Section>

      <Section title="Links" sub="Full links, starting with https://. Leave out any you don't use.">
        <div className="form-grid">
          <Text label="Instagram" value={s.socials.instagram} placeholder="https://instagram.com/…" onChange={social("instagram")} />
          <Text label="Facebook" value={s.socials.facebook} placeholder="https://facebook.com/…" onChange={social("facebook")} />
          <Text label="YouTube" value={s.socials.youtube} placeholder="https://youtube.com/…" onChange={social("youtube")} />
          <Text label="Map" value={s.socials.maps} placeholder="https://maps.app.goo.gl/…" onChange={social("maps")} hint="Your map listing. Without it, Directions searches for your address." />
          <Text label="Review page" value={s.review_link} placeholder="https://g.page/r/…" wide onChange={(v) => set({ review_link: v })} hint="Where people can leave a review. The website links to it; it never shows ratings or review counts itself." />
        </div>
      </Section>

      {Editor && <Editor value={s} set={set} defaults={defaults} />}

      {!s.enabled && <Note>The website is off. Switch it on above, then save, to open it.</Note>}
      <div className="form-actions">
        <Button variant="primary" busy={save.pending} onClick={() => void save.save(s, s.enabled ? "Website saved" : "Saved. The website stays off until you switch it on.")}>
          Save the website
        </Button>
      </div>
    </>
  );
}
