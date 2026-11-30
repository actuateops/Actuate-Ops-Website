// Event OS's Settings tab: payment milestones, the SAC code on invoices and
// the enquiry form's link.

import { useState } from "react";
import { Button, CopyButton } from "../../components/ui.tsx";
import { Icon } from "../../components/Icons.tsx";
import { Section, Text, useSaveSetting, type SettingsData } from "../shared/settings-kit.tsx";

interface EventsSettings {
  milestones: { label: string; pct: number; before: number | null }[];
  sac: string;
}

export function CompanyTab({ d }: { d: SettingsData }) {
  const [e, setE] = useState(d.events as EventsSettings);
  const s = useSaveSetting("events");
  const total = e.milestones.reduce((x, m) => x + (Number(m.pct) || 0), 0);
  const formLink = `${location.origin}/enquire`;
  return (
    <>
      <Section title="Payment milestones" sub="When a customer accepts a proposal, a draft invoice is made for each milestone. They must add up to 100%.">
        <div className="milestones">
          {e.milestones.map((m, i) => (
            <div key={i} className="milestones__row">
              <Text label="Name" value={m.label} onChange={(v) => setE({ ...e, milestones: e.milestones.map((x, j) => (j === i ? { ...x, label: v } : x)) })} />
              <Text label="Share (%)" type="number" value={String(m.pct)} onChange={(v) => setE({ ...e, milestones: e.milestones.map((x, j) => (j === i ? { ...x, pct: Number(v) } : x)) })} />
              <Text label="Days before the event" type="number" value={m.before === null ? "" : String(m.before)} placeholder="On booking" onChange={(v) => setE({ ...e, milestones: e.milestones.map((x, j) => (j === i ? { ...x, before: v === "" ? null : Number(v) } : x)) })} />
              <button type="button" className="icon-btn" aria-label={`Remove ${m.label || "this milestone"}`} onClick={() => setE({ ...e, milestones: e.milestones.filter((_, j) => j !== i) })}>
                <Icon name="close" />
              </button>
            </div>
          ))}
        </div>
        <p className={total === 100 ? "muted small" : "form-error"}>They add up to {total}%.</p>
        <Button size="small" variant="quiet" icon="plus" onClick={() => setE({ ...e, milestones: [...e.milestones, { label: "Another payment", pct: 0, before: 7 }] })}>
          Add a milestone
        </Button>
        <div className="form-grid" style={{ marginBlockStart: 12 }}>
          <Text label="SAC code on invoices" value={e.sac} onChange={(v) => setE({ ...e, sac: v })} hint="998596 is event management services." />
        </div>
        <div className="form-actions">
          <Button variant="primary" busy={s.pending} disabled={total !== 100} onClick={() => void s.save(e)}>
            Save milestones
          </Button>
        </div>
      </Section>
      <Section title="Enquiry form" sub="A form for your website or Instagram bio. Enquiries land in Enquiries with a follow-up for today.">
        <p className="link-line">
          <a href="/enquire" target="_blank" rel="noopener">
            {formLink}
          </a>
          <CopyButton value={formLink} label="Copy the enquiry form link" />
        </p>
      </Section>
    </>
  );
}
