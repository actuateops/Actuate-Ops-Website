// Jewellery OS's Settings tab, "Studio": the metals sold, making charges by
// category and the making ranges customers are told, wastage, hallmarking,
// old gold's melting deduction and GST, advances and lead times, the PAN
// and cash limits, opening and consultation hours, savings plan terms and
// the team the website shows. The calculator, bills, WhatsApp and the
// website all use these.

import { useId, useState } from "react";
import { CATEGORIES } from "../../../shared/products/jewellery/entities.ts";
import { PURITIES } from "../../../shared/products/jewellery/pricing.ts";
import { Button } from "../../components/ui.tsx";
import { MoneyInput, Select } from "../../components/fields.tsx";
import { Icon } from "../../components/Icons.tsx";
import { Section, Text, Toggle, useSaveSetting, type SettingsData } from "../shared/settings-kit.tsx";
import { NumInput, type JewellerySettings, type MakingRule } from "./common.tsx";
import "./jewellery.css";

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const DAY_NAMES: Record<string, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };
type Hours = JewellerySettings["hours"];

export function StudioTab({ d }: { d: SettingsData }) {
  const id = useId();
  const [s, setS] = useState(d.jewellery as JewellerySettings);
  const save = useSaveSetting("jewellery");
  const set = <K extends keyof JewellerySettings>(k: K, v: JewellerySettings[K]) => setS((cur) => ({ ...cur, [k]: v }));
  const setMaking = (cat: string, m: MakingRule) => set("making", { ...s.making, [cat]: m });
  const pair = (v: [number, number], i: 0 | 1, n: number | null): [number, number] => (i === 0 ? [n ?? 0, v[1]] : [v[0], n ?? 0]);
  return (
    <div className="jw-stack">
      <Section title="Metals the studio sells" sub="Today's rates ask for each one, and the calculator, catalogue and old gold offer only these.">
        <div className="chips" role="group" aria-label="Metals sold">
          {PURITIES.map((p) => {
            const on = s.purities.includes(p.key);
            return (
              <button key={p.key} type="button" className="chip" aria-pressed={on} onClick={() => set("purities", on ? s.purities.filter((x) => x !== p.key) : PURITIES.map((x) => x.key).filter((k) => k === p.key || s.purities.includes(k)))}>
                {on && <Icon name="check" />}
                {p.metal === "gold" ? `${p.label} gold` : p.label} <span className="muted small">{p.about}</span>
              </button>
            );
          })}
        </div>
      </Section>
      <Section title="Making charges" sub="The usual making for each kind of piece, used when a piece or order doesn't set its own. Customers are told the ranges below.">
        <div className="jw-making">
          {CATEGORIES.map((c) => {
            const m = s.making[c.value] ?? { kind: "percent", value: 15 };
            return (
              <div key={c.value} className="jw-making__row">
                <span className="jw-making__name">{c.label}</span>
                <label className="sr-only" htmlFor={`${id}-${c.value}-k`}>
                  How making is charged on {c.label.toLowerCase()}
                </label>
                <Select
                  id={`${id}-${c.value}-k`}
                  value={m.kind}
                  options={[
                    { value: "percent", label: "A percentage" },
                    { value: "per_gram", label: "An amount a gram" },
                    { value: "flat", label: "One amount" },
                  ]}
                  onChange={(k) => setMaking(c.value, { kind: (k || "percent") as MakingRule["kind"], value: k === m.kind ? m.value : 0 })}
                  required
                />
                {m.kind === "percent" ? (
                  <NumInput id={`${id}-${c.value}-v`} value={m.value} onChange={(v) => setMaking(c.value, { ...m, value: v ?? 0 })} suffix="%" label={`Making on ${c.label.toLowerCase()}, percent`} />
                ) : (
                  <MoneyInput id={`${id}-${c.value}-v`} value={m.value} onChange={(v) => setMaking(c.value, { ...m, value: v ?? 0 })} />
                )}
              </div>
            );
          })}
        </div>
        <h3 className="jw-label jw-gap-top">Ranges customers are told</h3>
        <div className="jw-ranges">
          {(["plain", "studio", "polki"] as const).map((k) => (
            <div key={k} className="jw-ranges__row">
              <span>{k === "plain" ? "Plain gold" : k === "studio" ? "The studio's designs" : "Polki and temple work"}</span>
              <NumInput id={`${id}-${k}-lo`} value={s.styles[k][0]} onChange={(v) => set("styles", { ...s.styles, [k]: pair(s.styles[k], 0, v) })} suffix="%" label={`${k} making from`} />
              <span aria-hidden="true">to</span>
              <NumInput id={`${id}-${k}-hi`} value={s.styles[k][1]} onChange={(v) => set("styles", { ...s.styles, [k]: pair(s.styles[k], 1, v) })} suffix="%" label={`${k} making to`} />
            </div>
          ))}
        </div>
        <p className="muted small">Polki and temple pieces with no making of their own are charged at the middle of their range.</p>
      </Section>
      <Section title="Charges, deductions and GST">
        <div className="form-grid">
          <div className="field">
            <label className="field__label" htmlFor={`${id}-w`}>
              Usual wastage
            </label>
            <NumInput id={`${id}-w`} value={s.wastage} onChange={(v) => set("wastage", v ?? 0)} suffix="%" describedBy={`${id}-w-h`} />
            <p className="field__hint" id={`${id}-w-h`}>
              Charged on the weight, at the same rate. 0 for none.
            </p>
          </div>
          <div className="field">
            <label className="field__label" htmlFor={`${id}-h`}>
              Hallmarking, a piece
            </label>
            <MoneyInput id={`${id}-h`} value={s.hallmark} onChange={(v) => set("hallmark", v ?? 0)} />
          </div>
          <div className="field">
            <label className="field__label" htmlFor={`${id}-og`}>
              Old gold's melting deduction
            </label>
            <NumInput id={`${id}-og`} value={s.old_gold_deduction} onChange={(v) => set("old_gold_deduction", v ?? 0)} suffix="%" />
          </div>
          <div className="field">
            <label className="field__label" htmlFor={`${id}-g1`}>
              GST on jewellery
            </label>
            <NumInput id={`${id}-g1`} value={s.gst.jewellery} onChange={(v) => set("gst", { ...s.gst, jewellery: v ?? 0 })} suffix="%" describedBy={`${id}-g1-h`} />
            <p className="field__hint" id={`${id}-g1-h`}>
              On metal, making, stones and hallmarking.
            </p>
          </div>
          <div className="field">
            <label className="field__label" htmlFor={`${id}-g2`}>
              GST on job work
            </label>
            <NumInput id={`${id}-g2`} value={s.gst.job_work} onChange={(v) => set("gst", { ...s.gst, job_work: v ?? 0 })} suffix="%" describedBy={`${id}-g2-h`} />
            <p className="field__hint" id={`${id}-g2-h`}>
              Making on a customer's own metal, and repairs.
            </p>
          </div>
        </div>
      </Section>
      <Section title="Custom orders, repairs and large bills">
        <div className="form-grid">
          <div className="field">
            <label className="field__label" htmlFor={`${id}-adv`}>
              Advance on a custom order
            </label>
            <NumInput id={`${id}-adv`} value={s.advance_pct} onChange={(v) => set("advance_pct", v ?? 0)} suffix="%" describedBy={`${id}-adv-h`} />
            <p className="field__hint" id={`${id}-adv-h`}>
              Of the estimate. The first payment locks the rate.
            </p>
          </div>
          <div className="field">
            <span className="field__label">Custom orders take</span>
            <span className="jw-ranges__row jw-ranges__row--inline">
              <NumInput id={`${id}-ow1`} value={s.order_weeks[0]} onChange={(v) => set("order_weeks", pair(s.order_weeks, 0, v))} label="Shortest, in weeks" />
              <span aria-hidden="true">to</span>
              <NumInput id={`${id}-ow2`} value={s.order_weeks[1]} onChange={(v) => set("order_weeks", pair(s.order_weeks, 1, v))} suffix="weeks" label="Longest, in weeks" />
            </span>
          </div>
          <div className="field">
            <span className="field__label">Repairs take</span>
            <span className="jw-ranges__row jw-ranges__row--inline">
              <NumInput id={`${id}-rd1`} value={s.repair_days[0]} onChange={(v) => set("repair_days", pair(s.repair_days, 0, v))} label="Shortest, in days" />
              <span aria-hidden="true">to</span>
              <NumInput id={`${id}-rd2`} value={s.repair_days[1]} onChange={(v) => set("repair_days", pair(s.repair_days, 1, v))} suffix="days" label="Longest, in days" />
            </span>
          </div>
          <div className="field">
            <label className="field__label" htmlFor={`${id}-pan`}>
              PAN needed on bills above
            </label>
            <MoneyInput id={`${id}-pan`} value={s.pan_limit} onChange={(v) => set("pan_limit", v ?? 0)} describedBy={`${id}-pan-h`} />
            <p className="field__hint" id={`${id}-pan-h`}>
              The law says ₹2 lakh. Form 60 if they have no PAN.
            </p>
          </div>
          <div className="field">
            <label className="field__label" htmlFor={`${id}-cash`}>
              No cash on one bill of
            </label>
            <MoneyInput id={`${id}-cash`} value={s.cash_limit} onChange={(v) => set("cash_limit", v ?? 0)} describedBy={`${id}-cash-h`} />
            <p className="field__hint" id={`${id}-cash-h`}>
              Or more. The law says ₹2 lakh.
            </p>
          </div>
        </div>
      </Section>
      <Section title="Opening hours" sub="Shown on the website and in WhatsApp replies.">
        <HoursEditor value={s.hours} onChange={(h) => set("hours", h)} label="Open" />
      </Section>
      <Section title="Design consultations" sub="Free times offered on WhatsApp, the website and Consultations come from these hours, less what's booked.">
        <HoursEditor value={s.consult.hours} onChange={(h) => set("consult", { ...s.consult, hours: h })} label="Consultations" />
        <div className="form-grid jw-gap-top">
          <div className="field">
            <label className="field__label" htmlFor={`${id}-cm`}>
              A consultation lasts
            </label>
            <NumInput id={`${id}-cm`} value={s.consult.minutes} onChange={(v) => set("consult", { ...s.consult, minutes: v ?? 45 })} suffix="minutes" />
          </div>
          <Text label="Usually with" value={s.consult.host} onChange={(v) => set("consult", { ...s.consult, host: v })} hint="The designer's name, as on the team list." />
          <Toggle label="Offer video calls too" checked={s.consult.video} onChange={(v) => set("consult", { ...s.consult, video: v })} />
        </div>
      </Section>
      <Section title="Savings plans" sub="The usual terms for a new plan, and the note the team sees before offering one.">
        <div className="form-grid">
          <div className="field">
            <label className="field__label" htmlFor={`${id}-pm`}>
              Months
            </label>
            <NumInput id={`${id}-pm`} value={s.plan.months} onChange={(v) => set("plan", { ...s.plan, months: v ?? 11 })} />
          </div>
          <div className="field">
            <label className="field__label" htmlFor={`${id}-pb`}>
              The studio's bonus, in months' instalments
            </label>
            <NumInput id={`${id}-pb`} value={s.plan.bonus_months} onChange={(v) => set("plan", { ...s.plan, bonus_months: v ?? 0 })} />
          </div>
          <Text label="The note on plans' legal set-up" type="textarea" wide value={s.plan.note} onChange={(v) => set("plan", { ...s.plan, note: v })} hint="Shown at the top of Savings plans. Check it with your CA or lawyer." />
        </div>
      </Section>
      <Section title="The team on the website" sub="Who customers see on the website and their own page. Leave it empty to show the team list's names and roles.">
        <div className="jw-team">
          {s.team.map((t, i) => (
            <div key={i} className="jw-team__row">
              <Text label="Name" value={t.name} onChange={(v) => set("team", s.team.map((x, j) => (j === i ? { ...x, name: v } : x)))} />
              <Text label="Title" value={t.title} onChange={(v) => set("team", s.team.map((x, j) => (j === i ? { ...x, title: v } : x)))} />
              <Text label="What they do for the customer" value={t.about} onChange={(v) => set("team", s.team.map((x, j) => (j === i ? { ...x, about: v } : x)))} />
              <button type="button" className="icon-btn" aria-label={`Remove ${t.name || "this person"}`} onClick={() => set("team", s.team.filter((_, j) => j !== i))}>
                <Icon name="close" />
              </button>
            </div>
          ))}
          <Button size="small" variant="quiet" icon="plus" onClick={() => set("team", [...s.team, { name: "", title: "", about: "" }])}>
            Add someone
          </Button>
        </div>
      </Section>
      <div className="form-actions">
        <Button variant="primary" busy={save.pending} onClick={() => void save.save(s, "The studio's settings are saved")}>
          Save the studio's settings
        </Button>
      </div>
    </div>
  );
}

function HoursEditor({ value, onChange, label }: { value: Hours; onChange: (h: Hours) => void; label: string }) {
  const setDay = (day: (typeof DAYS)[number], ranges: [string, string][]) => onChange({ ...value, [day]: ranges });
  return (
    <div className="hours jw-hours">
      {DAYS.map((day) => {
        const ranges = (value[day] ?? []) as [string, string][];
        return (
          <div key={day} className="hours__row">
            <span className="hours__day">{DAY_NAMES[day]}</span>
            {ranges.length === 0 ? (
              <span className="muted">Closed</span>
            ) : (
              ranges.map((r, i) => (
                <span key={i} className="hours__range">
                  <input type="time" aria-label={`${label}: ${DAY_NAMES[day]} session ${i + 1} starts`} value={r[0]} onChange={(e) => setDay(day, ranges.map((x, j) => (j === i ? [e.target.value, x[1]] : x)))} />
                  <span aria-hidden="true">to</span>
                  <input type="time" aria-label={`${label}: ${DAY_NAMES[day]} session ${i + 1} ends`} value={r[1]} onChange={(e) => setDay(day, ranges.map((x, j) => (j === i ? [x[0], e.target.value] : x)))} />
                  <button type="button" className="icon-btn" aria-label={`Remove ${DAY_NAMES[day]} session ${i + 1}`} onClick={() => setDay(day, ranges.filter((_, j) => j !== i))}>
                    <Icon name="close" />
                  </button>
                </span>
              ))
            )}
            {ranges.length < 3 && (
              <Button size="small" variant="quiet" icon="plus" onClick={() => setDay(day, [...ranges, ranges.length ? ["16:00", "20:00"] : ["11:00", "19:00"]])}>
                {ranges.length ? "Add a session" : "Open this day"}
              </Button>
            )}
          </div>
        );
      })}
    </div>
  );
}
