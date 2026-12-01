// Jewellery OS's own fields in Settings → Website (back office code: it may
// use src/pages/shared/settings-kit.tsx, never the website's src/site/).
// Shown under the shared fields and saved with them (PUT
// /api/admin/settings/site, checked by worker/products/jewellery/site.ts
// jewelleryWeb.clean): the care tips (jewellery_care: at most 12, each a
// title of up to 60 characters and its text of up to 800) and the line
// under the ring size guide (ring_note, up to 200 characters).
import type { JewelleryCareTip } from "../../../../shared/products/jewellery/site.ts";
import { Button } from "../../../components/ui.tsx";
import { Icon } from "../../../components/Icons.tsx";
import type { SiteEditorProps } from "../../../site/registry.ts";
import { Section } from "../../shared/settings-kit.tsx";

const MAX_TIPS = 12;

export function JewellerySiteEditor({ value, set, defaults }: SiteEditorProps) {
  const tips: JewelleryCareTip[] = value.jewellery_care ?? [];
  const put = (next: JewelleryCareTip[]) => set({ jewellery_care: next });
  const up = (i: number, f: Partial<JewelleryCareTip>) => put(tips.map((x, j) => (j === i ? { ...x, ...f } : x)));
  const usual = defaults.jewellery_care ?? [];
  return (
    <>
      <Section
        title="Care tips"
        sub="How to look after each kind of piece, in your own words. The website shows them on its ring sizes and care page, and the assistant answers from them. Until you add your own, the website shows the usual tips."
        actions={
          usual.length > 0 && tips.length === 0 ? (
            <Button size="small" variant="quiet" onClick={() => put(usual)}>
              Start from the usual tips
            </Button>
          ) : undefined
        }
      >
        <ul className="site-faqs">
          {tips.map((t, i) => (
            <li key={i} className="site-faq">
              <div className="site-faq__fields">
                <div className="field">
                  <label className="field__label" htmlFor={`jewel-care-title-${i}`}>
                    For
                  </label>
                  <input id={`jewel-care-title-${i}`} maxLength={60} value={t.title} onChange={(e) => up(i, { title: e.target.value })} placeholder="Gold, Silver, Polki and kundan" />
                </div>
                <div className="field">
                  <label className="field__label" htmlFor={`jewel-care-text-${i}`}>
                    How to care for it
                  </label>
                  <textarea id={`jewel-care-text-${i}`} rows={3} maxLength={800} value={t.text} onChange={(e) => up(i, { text: e.target.value })} placeholder="Wash it now and then in lukewarm water with a drop of mild soap, then pat it dry." />
                </div>
              </div>
              <div className="site-faq__end">
                <button type="button" className="icon-btn" aria-label={`Remove the care tip${t.title ? ` for ${t.title}` : ""}`} onClick={() => put(tips.filter((_, j) => j !== i))}>
                  <Icon name="trash" />
                </button>
              </div>
            </li>
          ))}
        </ul>
        {tips.length < MAX_TIPS ? (
          <Button size="small" variant="quiet" icon="plus" onClick={() => put([...tips, { title: "", text: "" }])}>
            Add a care tip
          </Button>
        ) : (
          <p className="field__hint">That's the most the website shows: {MAX_TIPS} tips.</p>
        )}
      </Section>
      <Section title="Ring sizes" sub="A line shown under the ring size chart, and given by the assistant when someone asks about sizes.">
        <div className="field">
          <label className="field__label" htmlFor="jewel-ring-note">
            The line under the chart
          </label>
          <input id="jewel-ring-note" maxLength={200} value={value.ring_note ?? ""} onChange={(e) => set({ ring_note: e.target.value })} placeholder="In the studio we measure your finger free, and resizing usually takes 3 to 7 days." aria-describedby="jewel-ring-note-h" />
          <p className="field__hint" id="jewel-ring-note-h">
            Up to 200 characters. Leave it empty to show no line.
          </p>
        </div>
      </Section>
    </>
  );
}
