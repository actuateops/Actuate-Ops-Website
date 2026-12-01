// OB/GYN OS's own fields in Settings → Website (back office code: it may use
// src/pages/shared/settings-kit.tsx, never the website's src/site/). Shown
// under the shared fields and saved with them (PUT /api/admin/settings/site,
// checked by obgynWeb.clean in worker/products/obgyn/site.ts): the scans,
// tests and visits in plain words (obgyn_explain), one note per kind, each
// with a title, the text and an optional short Hindi line. The assistant
// and the Scans and tests screen show them; scans in pregnancy always add
// the line about the baby's sex and the law.

import { EXPLAIN_KEYS, EXPLAIN_MAX } from "../../../../shared/products/obgyn/explain.ts";
import type { ObgynExplain } from "../../../../shared/products/obgyn/site.ts";
import { Button } from "../../../components/ui.tsx";
import { Icon } from "../../../components/Icons.tsx";
import type { SiteEditorProps } from "../../../site/registry.ts";
import { Section } from "../../shared/settings-kit.tsx";

const KEYS = Object.keys(EXPLAIN_KEYS);
const firstFree = (used: string[]) => KEYS.find((k) => !used.includes(k)) ?? KEYS[0]!;

export function ObgynSiteEditor({ value, set, defaults }: SiteEditorProps) {
  const notes: ObgynExplain[] = value.obgyn_explain ?? [];
  const usual = defaults.obgyn_explain ?? [];
  const put = (next: ObgynExplain[]) => set({ obgyn_explain: next });
  const up = (i: number, f: Partial<ObgynExplain>) => put(notes.map((x, j) => (j === i ? { ...x, ...f } : x)));
  const used = notes.map((n) => n.key);
  return (
    <Section
      title="Scans, tests and visits in plain words"
      sub="What each one is and what happens, for people who aren't sure. The assistant shows a note when someone asks, the Scans and tests screen lists them, and your Hindi line shows when someone asks in Hindi. Say what happens; don't promise results or say what anyone has. Scans in pregnancy always add the line that nobody can tell the baby's sex, by law."
      actions={
        usual.length > 0 && notes.length === 0 ? (
          <Button size="small" variant="quiet" onClick={() => put(usual)}>
            Start from the usual notes
          </Button>
        ) : undefined
      }
    >
      {notes.length === 0 && <p className="muted">No notes yet, so the assistant uses the usual ones. Start from them to change the words.</p>}
      <ul className="site-faqs">
        {notes.map((n, i) => (
          <li key={i} className="site-faq">
            <div className="site-faq__fields">
              <div className="field">
                <label className="field__label" htmlFor={`obgyn-exp-key-${i}`}>
                  What it's about
                </label>
                <select id={`obgyn-exp-key-${i}`} value={n.key} onChange={(e) => up(i, { key: e.target.value, title: EXPLAIN_KEYS[e.target.value] ?? n.title })}>
                  {KEYS.map((k) => (
                    <option key={k} value={k} disabled={k !== n.key && used.includes(k)}>
                      {EXPLAIN_KEYS[k]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="field__label" htmlFor={`obgyn-exp-title-${i}`}>
                  Its name on the website
                </label>
                <input id={`obgyn-exp-title-${i}`} type="text" maxLength={80} value={n.title} onChange={(e) => up(i, { title: e.target.value })} placeholder={EXPLAIN_KEYS[n.key]} />
              </div>
              <div className="field">
                <label className="field__label" htmlFor={`obgyn-exp-text-${i}`}>
                  In plain words
                </label>
                <textarea id={`obgyn-exp-text-${i}`} rows={4} maxLength={1500} value={n.text} onChange={(e) => up(i, { text: e.target.value })} placeholder="What it checks, when it's done, how it feels, and how long it takes." />
              </div>
              <div className="field">
                <label className="field__label" htmlFor={`obgyn-exp-hi-${i}`}>
                  The same in Hindi (optional)
                </label>
                <textarea id={`obgyn-exp-hi-${i}`} lang="hi" rows={2} maxLength={600} value={n.hi} onChange={(e) => up(i, { hi: e.target.value })} aria-describedby={`obgyn-exp-hi-${i}-h`} />
                <p className="field__hint" id={`obgyn-exp-hi-${i}-h`}>
                  One or two short sentences. Shown when someone asks in Hindi or taps "Explain in Hindi".
                </p>
              </div>
            </div>
            <div className="site-faq__end">
              <button type="button" className="icon-btn" aria-label={`Remove the note about the ${(EXPLAIN_KEYS[n.key] ?? "scan").toLowerCase()}`} onClick={() => put(notes.filter((_, j) => j !== i))}>
                <Icon name="trash" />
              </button>
            </div>
          </li>
        ))}
      </ul>
      {notes.length < Math.min(EXPLAIN_MAX, KEYS.length) && (
        <Button size="small" variant="quiet" icon="plus" onClick={() => put([...notes, { key: firstFree(used), title: EXPLAIN_KEYS[firstFree(used)] ?? "", text: "", hi: "" }])}>
          Add a note
        </Button>
      )}
    </Section>
  );
}
