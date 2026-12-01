// CA OS's own fields in Settings → Website (back office code: it may use
// src/pages/shared/settings-kit.tsx, never the website's src/site/). Shown
// under the shared fields and saved with them (PUT /api/admin/settings/site,
// checked by worker/site.ts caClean): the services and the fees they start
// from, as the website's Services and fees shows them.

import type { SiteService } from "../../../../shared/products/ca/site.ts";
import { SITE_LIMITS } from "../../../../shared/site.ts";
import { Button } from "../../../components/ui.tsx";
import { Icon } from "../../../components/Icons.tsx";
import type { SiteEditorProps } from "../../../site/registry.ts";
import { Section, Text } from "../../shared/settings-kit.tsx";

const moved = <T,>(xs: T[], from: number, to: number) => {
  const out = [...xs];
  const [x] = out.splice(from, 1);
  out.splice(to, 0, x!);
  return out;
};

/** Rupees as typed ("2,500") to paise, or null when it's left empty (quoted after a call). */
const toPaise = (v: string): number | null => {
  const n = Number(v.replace(/[,₹\s]/g, ""));
  return v.trim() === "" || !Number.isFinite(n) || n < 0 ? null : Math.round(n * 100);
};

export function CaSiteEditor({ value, set, defaults }: SiteEditorProps) {
  const items: SiteService[] = value.services ?? [];
  const put = (next: SiteService[]) => set({ services: next });
  const up = (i: number, f: Partial<SiteService>) => put(items.map((x, j) => (j === i ? { ...x, ...f } : x)));
  return (
    <Section
      title="Services and fees"
      sub={`Up to ${SITE_LIMITS.services}. The first six show on the home screen and all of them on Services; the assistant quotes the fees they start from. Leave the fee empty for work you quote after a call.`}
      actions={
        (defaults.services ?? []).length > 0 && items.length === 0 ? (
          <Button size="small" variant="quiet" onClick={() => put(defaults.services)}>
            Start from the usual list
          </Button>
        ) : undefined
      }
    >
      <ul className="site-faqs">
        {items.map((s, i) => (
          <li key={i} className="site-faq">
            <div className="site-faq__fields">
              <Text label={`Service ${i + 1}`} value={s.name} onChange={(v) => up(i, { name: v.slice(0, 80) })} placeholder="GST returns" />
              <div className="field">
                <label className="field__label" htmlFor={`ca-svc-about-${i}`}>
                  What it covers
                </label>
                <textarea id={`ca-svc-about-${i}`} rows={2} maxLength={300} value={s.about} onChange={(e) => up(i, { about: e.target.value })} />
              </div>
              <div className="form-grid">
                <Text label="Fee from, in rupees" value={s.from_fee === null ? "" : String(s.from_fee / 100)} onChange={(v) => up(i, { from_fee: toPaise(v) })} placeholder="Quoted after a call" hint="Your own starting fee. Empty: quoted after a short call." />
                <Text label="Per" value={s.unit} onChange={(v) => up(i, { unit: v.slice(0, 40) })} placeholder="a month" hint={'"a month", "a return", "a year", or empty.'} />
              </div>
            </div>
            <div className="site-faq__end">
              <span className="site-row__move">
                <button type="button" className="icon-btn" aria-label={`Move service ${i + 1} up`} disabled={i === 0} onClick={() => put(moved(items, i, i - 1))}>
                  <Icon name="chevronDown" className="icon icon--up" />
                </button>
                <button type="button" className="icon-btn" aria-label={`Move service ${i + 1} down`} disabled={i === items.length - 1} onClick={() => put(moved(items, i, i + 1))}>
                  <Icon name="chevronDown" />
                </button>
              </span>
              <button type="button" className="icon-btn" aria-label={`Remove service ${i + 1}`} onClick={() => put(items.filter((_, j) => j !== i))}>
                <Icon name="trash" />
              </button>
            </div>
          </li>
        ))}
      </ul>
      {items.length < SITE_LIMITS.services && (
        <Button size="small" variant="quiet" icon="plus" onClick={() => put([...items, { name: "", about: "", from_fee: null, unit: "" }])}>
          Add a service
        </Button>
      )}
    </Section>
  );
}
