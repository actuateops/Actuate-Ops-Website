// Dance OS's own fields in Settings → Website (back office code: it may use
// src/pages/shared/settings-kit.tsx, never the website's src/site/). Shown
// under the shared fields and saved with them (PUT /api/admin/settings/site,
// checked by worker/products/dance/site.ts danceClean: two lists of up to
// 12 lines, each 200 characters at most): what to wear and bring, and the
// studio's rules ("Good to know"). Both show on Find a class; the
// assistant gives them when someone asks.

import type { SiteDanceContent } from "../../../../shared/products/dance/site.ts";
import { Button } from "../../../components/ui.tsx";
import { Icon } from "../../../components/Icons.tsx";
import type { SiteEditorProps } from "../../../site/registry.ts";
import { Section } from "../../shared/settings-kit.tsx";

const MAX = 12;

function Lines({ id, label, items, put, placeholder, add }: { id: string; label: string; items: string[]; put: (next: string[]) => void; placeholder: string; add: string }) {
  return (
    <>
      <ul className="site-faqs">
        {items.map((t, i) => (
          <li key={i} className="site-faq">
            <div className="site-faq__fields">
              <div className="field">
                <label className="field__label" htmlFor={`${id}-${i}`}>
                  {label} {i + 1}
                </label>
                <input id={`${id}-${i}`} type="text" maxLength={200} value={t} placeholder={placeholder} onChange={(e) => put(items.map((x, j) => (j === i ? e.target.value : x)))} />
              </div>
            </div>
            <div className="site-faq__end">
              <button type="button" className="icon-btn" aria-label={`Remove ${label.toLowerCase()} ${i + 1}`} onClick={() => put(items.filter((_, j) => j !== i))}>
                <Icon name="trash" />
              </button>
            </div>
          </li>
        ))}
      </ul>
      {items.length < MAX && (
        <Button size="small" variant="quiet" icon="plus" onClick={() => put([...items, ""])}>
          {add}
        </Button>
      )}
    </>
  );
}

export function DanceSiteEditor({ value, set, defaults }: SiteEditorProps) {
  const d: SiteDanceContent = { wear: value.dance?.wear ?? [], rules: value.dance?.rules ?? [] };
  const put = (patch: Partial<SiteDanceContent>) => set({ dance: { ...d, ...patch } });
  const start = defaults.dance;
  return (
    <>
      <Section
        title="What to wear and bring"
        sub={`One line each, up to ${MAX}. Shown on Find a class and after someone books a free trial, and the assistant gives them when someone asks what to wear.`}
        actions={
          (start?.wear.length ?? 0) > 0 && d.wear.length === 0 ? (
            <Button size="small" variant="quiet" onClick={() => put({ wear: start!.wear })}>
              Start from the usual list
            </Button>
          ) : undefined
        }
      >
        <Lines id="dance-wear" label="Line" items={d.wear} put={(wear) => put({ wear })} placeholder="A water bottle and a small towel" add="Add a line" />
      </Section>
      <Section title="Good to know" sub={`The studio's rules in plain words, one line each, up to ${MAX}: make-ups, fees, punctuality, photos at shows. Shown on Find a class.`}>
        <Lines id="dance-rules" label="Rule" items={d.rules} put={(rules) => put({ rules })} placeholder="Fees are due by the 5th." add="Add a rule" />
      </Section>
    </>
  );
}
