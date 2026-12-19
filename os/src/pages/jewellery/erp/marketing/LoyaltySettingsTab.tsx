// Settings → Loyalty (key "jewellery_loyalty"): points on or off, how many
// a bill earns and on what, what a point is worth when it's used, the most
// of a bill points can pay, when they expire and the smallest balance that
// can be used. A worked example shows what the settings mean for a bill.
import { useId, useState } from "react";
import { Link } from "react-router";
import { money } from "../../../../../shared/format.ts";
import { MoneyInput } from "../../../../components/fields.tsx";
import { Button, Note, Segmented } from "../../../../components/ui.tsx";
import { Section, Toggle, useSaveSetting, type SettingsData } from "../../../shared/settings-kit.tsx";
import { NumInput } from "../../common.tsx";
import type { LoyaltySettings } from "./types.ts";
import "../../jewellery.css";
import "./marketing.css";

export function LoyaltySettingsTab({ d }: { d: SettingsData }) {
  const on = !d.modules || d.modules.includes("marketing");
  const initial = d.jewellery_loyalty as LoyaltySettings | null | undefined;
  if (!initial) return <Note tone="warn">The loyalty settings couldn't be read. Reload the page.</Note>;
  return (
    <>
      {!on && (
        <Note tone="warn" icon="settings">
          Campaigns and loyalty is switched off, so no points are earned or used. These settings are kept for when it's back on: switch it on in <Link to="/settings/modules">Settings, Modules</Link>.
        </Note>
      )}
      <LoyaltyForm initial={initial} />
    </>
  );
}

/** What a bill with ₹50,000 of gold and ₹8,000 of making and stones earns, at these settings. */
function example(s: LoyaltySettings) {
  const gold = 50_000_00;
  const making = 8_000_00;
  const base = s.basis === "making" ? making : gold + making;
  const points = Math.floor((base * s.per_100) / 10_000);
  return `A bill with ${money(gold)} of gold and ${money(making)} of making and stones, before GST, earns ${points.toLocaleString("en-IN")} points, worth ${money(points * s.point_value)} on a later bill.`;
}

function LoyaltyForm({ initial }: { initial: LoyaltySettings }) {
  const id = useId();
  const [s, setS] = useState<LoyaltySettings>(initial);
  const save = useSaveSetting("jewellery_loyalty");
  const set = <K extends keyof LoyaltySettings>(k: K, v: LoyaltySettings[K]) => setS((cur) => ({ ...cur, [k]: v }));
  return (
    <div className="jw-stack">
      <Section title="Loyalty points" sub="Customers earn points when a bill is paid in full, and use them to pay part of a later bill. Their balance and history show on their record and on their own page.">
        <Toggle label="Earn and use loyalty points" checked={s.on} onChange={(v) => set("on", v)} hint={s.started ? `Bills paid in full from ${new Date(`${s.started}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })} earn points. Off, balances are kept but nothing is earned or used.` : "Off, balances are kept but nothing is earned or used."} />
      </Section>
      <Section title="Earning" sub="Points are worked out on the bill's value before GST, once, when it's paid in full. If it stops being paid in full, they're taken back.">
        <div className="form-grid">
          <div className="field">
            <label className="field__label" htmlFor={`${id}-p`}>
              Points for each ₹100
            </label>
            <NumInput id={`${id}-p`} value={s.per_100} onChange={(v) => set("per_100", v ?? 1)} suffix="points" describedBy={`${id}-p-h`} />
            <p className="field__hint" id={`${id}-p-h`}>
              1 is usual. Up to two decimals, like 0.5.
            </p>
          </div>
          <div className="field" data-wide>
            <span className="field__label">Earned on</span>
            <Segmented
              label="Earned on"
              value={s.basis}
              onChange={(v) => set("basis", v)}
              options={[
                { value: "making", label: "Making and stones only" },
                { value: "value", label: "The whole value" },
              ]}
            />
            <p className="field__hint">Making and stones is usual: the margin on gold itself is thin, and points on its value would give much of it away.</p>
          </div>
        </div>
        <p className="mk-example">{example(s)}</p>
      </Section>
      <Section title="Using points" sub="Points pay part of a bill with the bill's Use points button. Cash limits don't apply to them.">
        <div className="form-grid">
          <div className="field">
            <label className="field__label" htmlFor={`${id}-v`}>
              One point is worth
            </label>
            <MoneyInput id={`${id}-v`} value={s.point_value} onChange={(v) => set("point_value", v ?? 100)} describedBy={`${id}-v-h`} />
            <p className="field__hint" id={`${id}-v-h`}>
              ₹1 is usual.
            </p>
          </div>
          <div className="field">
            <label className="field__label" htmlFor={`${id}-m`}>
              Points pay at most
            </label>
            <NumInput id={`${id}-m`} value={s.max_pct} onChange={(v) => set("max_pct", v ?? 10)} suffix="% of a bill" describedBy={`${id}-m-h`} />
            <p className="field__hint" id={`${id}-m-h`}>
              Of the bill's total with GST. 10% is usual.
            </p>
          </div>
          <div className="field">
            <label className="field__label" htmlFor={`${id}-b`}>
              Smallest balance to use
            </label>
            <NumInput id={`${id}-b`} value={s.min_balance} onChange={(v) => set("min_balance", v ?? 0)} suffix="points" describedBy={`${id}-b-h`} />
            <p className="field__hint" id={`${id}-b-h`}>
              0 lets any balance be used.
            </p>
          </div>
          <div className="field">
            <label className="field__label" htmlFor={`${id}-e`}>
              Points expire after
            </label>
            <NumInput id={`${id}-e`} value={s.expiry_months} onChange={(v) => set("expiry_months", v ?? 0)} suffix="months" describedBy={`${id}-e-h`} />
            <p className="field__hint" id={`${id}-e-h`}>
              Unused points, oldest first, on the 1st of each month. 0 for never.
            </p>
          </div>
        </div>
      </Section>
      <div className="form-actions">
        <Button variant="primary" busy={save.pending} onClick={() => void save.save(s, "The loyalty settings are saved")}>
          Save the loyalty settings
        </Button>
      </div>
    </div>
  );
}
