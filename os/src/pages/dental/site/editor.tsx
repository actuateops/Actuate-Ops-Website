// Dental OS's own fields in Settings → Website (back office code: it may use
// src/pages/shared/settings-kit.tsx, never the website's src/site/). Shown
// under the shared fields and saved with them (PUT /api/admin/settings/site,
// checked by worker/site.ts dentalClean): the aftercare notes and the
// plain-words explanations, one per treatment category, each explanation
// with an optional short Hindi line.
import { CATEGORY_LABEL } from "../../../../shared/ask.ts";
import type { SiteAftercare, SiteExplain } from "../../../../shared/products/dental/site.ts";
import { SITE_LIMITS } from "../../../../shared/site.ts";
import { Button } from "../../../components/ui.tsx";
import { Icon } from "../../../components/Icons.tsx";
import type { SiteEditorProps } from "../../../site/registry.ts";
import { Section } from "../../shared/settings-kit.tsx";

const CATEGORIES = Object.keys(CATEGORY_LABEL);

/** The category picker: each category once in a list. */
function CategorySelect({ id, value, used, onChange }: { id: string; value: string; used: string[]; onChange: (v: string) => void }) {
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        Treatment category
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {CATEGORIES.map((c) => (
          <option key={c} value={c} disabled={c !== value && used.includes(c)}>
            {CATEGORY_LABEL[c]}
          </option>
        ))}
      </select>
    </div>
  );
}

const firstFree = (used: string[]) => CATEGORIES.find((c) => !used.includes(c)) ?? CATEGORIES[0]!;

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <div className="site-faq__end">
      <button type="button" className="icon-btn" aria-label={label} onClick={onClick}>
        <Icon name="trash" />
      </button>
    </div>
  );
}

export function DentalSiteEditor({ value, set, defaults }: SiteEditorProps) {
  const care: SiteAftercare[] = value.aftercare ?? [];
  const explain: SiteExplain[] = value.explain ?? [];
  const putCare = (next: SiteAftercare[]) => set({ aftercare: next });
  const putExplain = (next: SiteExplain[]) => set({ explain: next });
  const upCare = (i: number, f: Partial<SiteAftercare>) => putCare(care.map((x, j) => (j === i ? { ...x, ...f } : x)));
  const upExplain = (i: number, f: Partial<SiteExplain>) => putExplain(explain.map((x, j) => (j === i ? { ...x, ...f } : x)));
  const careUsed = care.map((c) => c.category);
  const explainUsed = explain.map((c) => c.category);
  return (
    <>
      <Section
        title="Aftercare notes"
        sub="What to do after each kind of treatment, in your own words. Patients see the notes for their recent treatment on their own page, and the assistant gives them when someone asks. One note per category."
        actions={
          (defaults.aftercare ?? []).length > 0 && care.length === 0 ? (
            <Button size="small" variant="quiet" onClick={() => putCare(defaults.aftercare)}>
              Start from the usual notes
            </Button>
          ) : undefined
        }
      >
        <ul className="site-faqs">
          {care.map((c, i) => (
            <li key={i} className="site-faq">
              <div className="site-faq__fields">
                <CategorySelect id={`dental-care-cat-${i}`} value={c.category} used={careUsed} onChange={(v) => upCare(i, { category: v })} />
                <div className="field">
                  <label className="field__label" htmlFor={`dental-care-text-${i}`}>
                    What to do afterwards
                  </label>
                  <textarea id={`dental-care-text-${i}`} rows={4} maxLength={1500} value={c.text} onChange={(e) => upCare(i, { text: e.target.value })} placeholder="Bite on the gauze for 30 minutes. Eat soft, cool food for the first day." />
                </div>
              </div>
              <RemoveButton label={`Remove the ${CATEGORY_LABEL[c.category] ?? "aftercare"} note`} onClick={() => putCare(care.filter((_, j) => j !== i))} />
            </li>
          ))}
        </ul>
        {care.length < Math.min(SITE_LIMITS.aftercare, CATEGORIES.length) && (
          <Button size="small" variant="quiet" icon="plus" onClick={() => putCare([...care, { category: firstFree(careUsed), text: "" }])}>
            Add an aftercare note
          </Button>
        )}
      </Section>
      <Section
        title="Treatments in plain words"
        sub="A short explanation of each kind of treatment, for people who aren't sure what it involves. The assistant shows it when someone asks, with your Hindi line when they ask for Hindi. Explain; don't promise results or diagnose."
        actions={
          (defaults.explain ?? []).length > 0 && explain.length === 0 ? (
            <Button size="small" variant="quiet" onClick={() => putExplain(defaults.explain)}>
              Start from the usual explanations
            </Button>
          ) : undefined
        }
      >
        <ul className="site-faqs">
          {explain.map((c, i) => (
            <li key={i} className="site-faq">
              <div className="site-faq__fields">
                <CategorySelect id={`dental-exp-cat-${i}`} value={c.category} used={explainUsed} onChange={(v) => upExplain(i, { category: v })} />
                <div className="field">
                  <label className="field__label" htmlFor={`dental-exp-text-${i}`}>
                    In plain words
                  </label>
                  <textarea id={`dental-exp-text-${i}`} rows={3} maxLength={1200} value={c.text} onChange={(e) => upExplain(i, { text: e.target.value })} placeholder="A root canal cleans out the inside of the tooth and seals it. The area is numbed first." />
                </div>
                <div className="field">
                  <label className="field__label" htmlFor={`dental-exp-hi-${i}`}>
                    The same in Hindi (optional)
                  </label>
                  <textarea id={`dental-exp-hi-${i}`} lang="hi" rows={2} maxLength={400} value={c.hi} onChange={(e) => upExplain(i, { hi: e.target.value })} aria-describedby={`dental-exp-hi-${i}-h`} />
                  <p className="field__hint" id={`dental-exp-hi-${i}-h`}>
                    One or two short sentences. Shown when someone asks in Hindi or taps "Explain in Hindi".
                  </p>
                </div>
              </div>
              <RemoveButton label={`Remove the ${CATEGORY_LABEL[c.category] ?? "treatment"} explanation`} onClick={() => putExplain(explain.filter((_, j) => j !== i))} />
            </li>
          ))}
        </ul>
        {explain.length < Math.min(SITE_LIMITS.explain, CATEGORIES.length) && (
          <Button size="small" variant="quiet" icon="plus" onClick={() => putExplain([...explain, { category: firstFree(explainUsed), text: "", hi: "" }])}>
            Add an explanation
          </Button>
        )}
      </Section>
    </>
  );
}
