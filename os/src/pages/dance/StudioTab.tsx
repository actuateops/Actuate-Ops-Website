// Dance OS's Settings tab ("Studio"): rooms with their hire rates, styles
// and levels, opening hours, holidays, the make-up rule, fees (fee day,
// due day, reminders, registration, the sibling discount, GST), how
// instructors are paid, choreography packages and the private lesson rate.
// Below: the batches, fee plans and instructors, to set up first.

import { useId, useState, type ReactNode } from "react";
import { WEEKDAYS } from "../../../shared/dates.ts";
import { money } from "../../../shared/format.ts";
import { CHOREO_KINDS } from "../../../shared/products/dance/entities.ts";
import { EntityList } from "../../components/EntityList.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { MoneyInput, Select } from "../../components/fields.tsx";
import { Icon } from "../../components/Icons.tsx";
import { Button } from "../../components/ui.tsx";
import { Section, Toggle, useSaveSetting, type SettingsData } from "../shared/settings-kit.tsx";
import { BatchDialog } from "./BatchDialog.tsx";
import { NumberInput, type Holiday, type Package } from "./common.tsx";

interface DanceSettings {
  rooms: { id: string; name: string; about: string; capacity: number; hire_rate: number }[];
  styles: { id: string; label: string; classical: boolean }[];
  levels: { id: string; label: string }[];
  hours: Record<string, [string, string][]>;
  holidays: Holiday[];
  makeup: { enabled: boolean; window: "month" | "30_days"; absent_earns: boolean; age_leeway: number; per_month: number };
  fees: { invoice_day: number; due_day: number; reminders: number[]; registration: number; registration_note: string; sibling_pct: number; tax: number; hsn: string };
  payouts: { basis: "per_class" | "share"; per_class: number; share_pct: number; extras: boolean };
  choreo: { packages: Package[]; extra_song: number; extra_session: number; note: string };
  private_rate: number;
  trials: { online: boolean };
  birthdays: boolean;
}

const DAY_NAMES: Record<string, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

/** A labelled input in a settings row; the label is visible above it on its own row's first line. */
function Cell({ label, children, wide }: { label: string; children: (id: string) => ReactNode; wide?: boolean }) {
  const id = useId();
  return (
    <div className="field dn-setcell" data-wide={wide || undefined}>
      <label htmlFor={id} className="field__label">
        {label}
      </label>
      {children(id)}
    </div>
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="icon-btn dn-setrow__x" aria-label={label} onClick={onClick}>
      <Icon name="close" />
    </button>
  );
}

export function StudioTab({ d }: { d: SettingsData }) {
  const [s, setS] = useState(d.dance as DanceSettings);
  const save = useSaveSetting("dance");
  const [dialog, setDialog] = useState<string | null>(null);
  const [batch, setBatch] = useState<string | null>(null);
  const [reminders, setReminders] = useState((d.dance as DanceSettings).fees.reminders.join(", "));
  const order = [...WEEKDAYS.slice(1), WEEKDAYS[0]];
  const set = <K extends keyof DanceSettings>(k: K, v: DanceSettings[K]) => setS((x) => ({ ...x, [k]: v }));
  const setDay = (day: string, ranges: [string, string][]) => set("hours", { ...s.hours, [day]: ranges });
  const submit = () => {
    const days = reminders
      .split(/[,\s]+/)
      .map((x) => Number(x))
      .filter((n) => Number.isInteger(n) && n > 0);
    void save.save({ ...s, fees: { ...s.fees, reminders: days } }, "Studio settings saved");
  };
  const saveBar = (
    <div className="form-actions">
      <Button variant="primary" busy={save.pending} onClick={submit}>
        Save the studio settings
      </Button>
    </div>
  );

  return (
    <>
      <Section title="Rooms" sub="Where classes happen. Studio hire is priced by each room's hourly rate, and nothing can be booked into a room that's in use.">
        <ul className="dn-setrows dn-setrows--labels-once">
          {s.rooms.map((r, i) => (
            <li key={r.id || i} className="dn-setrow dn-setrow--room">
              <Cell label="Room">{(id) => <input id={id} value={r.name} onChange={(e) => set("rooms", s.rooms.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />}</Cell>
              <Cell label="About">{(id) => <input id={id} value={r.about} placeholder="the big room" onChange={(e) => set("rooms", s.rooms.map((x, j) => (j === i ? { ...x, about: e.target.value } : x)))} />}</Cell>
              <Cell label="Fits">{(id) => <NumberInput id={id} value={r.capacity} min={1} max={500} onChange={(n) => set("rooms", s.rooms.map((x, j) => (j === i ? { ...x, capacity: n ?? 1 } : x)))} />}</Cell>
              <Cell label="Hire, an hour">{(id) => <MoneyInput id={id} value={r.hire_rate} onChange={(n) => set("rooms", s.rooms.map((x, j) => (j === i ? { ...x, hire_rate: n ?? 0 } : x)))} />}</Cell>
              {s.rooms.length > 1 && <RemoveButton label={`Remove ${r.name || "this room"}`} onClick={() => set("rooms", s.rooms.filter((_, j) => j !== i))} />}
            </li>
          ))}
        </ul>
        <Button size="small" variant="quiet" icon="plus" onClick={() => set("rooms", [...s.rooms, { id: "", name: "", about: "", capacity: 20, hire_rate: 0 }])}>
          Add a room
        </Button>
      </Section>

      <Section title="Styles and levels" sub="What batches are taught in. A style or level a batch still uses can't be removed: change the batch first. Classical styles can have grade exams.">
        <div className="dn-twocol">
          <div>
            <h3 className="dn-label">Styles</h3>
            <ul className="dn-setrows dn-setrows--labels-once">
              {s.styles.map((st, i) => (
                <li key={st.id || i} className="dn-setrow dn-setrow--style">
                  <Cell label="Style">{(id) => <input id={id} value={st.label} onChange={(e) => set("styles", s.styles.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />}</Cell>
                  <label className="check dn-setrow__check">
                    <input type="checkbox" checked={st.classical} onChange={(e) => set("styles", s.styles.map((x, j) => (j === i ? { ...x, classical: e.target.checked } : x)))} />
                    <span>Classical</span>
                  </label>
                  {s.styles.length > 1 && <RemoveButton label={`Remove ${st.label || "this style"}`} onClick={() => set("styles", s.styles.filter((_, j) => j !== i))} />}
                </li>
              ))}
            </ul>
            <Button size="small" variant="quiet" icon="plus" onClick={() => set("styles", [...s.styles, { id: "", label: "", classical: false }])}>
              Add a style
            </Button>
          </div>
          <div>
            <h3 className="dn-label">Levels</h3>
            <ul className="dn-setrows dn-setrows--labels-once">
              {s.levels.map((lv, i) => (
                <li key={lv.id || i} className="dn-setrow dn-setrow--level">
                  <Cell label="Level">{(id) => <input id={id} value={lv.label} onChange={(e) => set("levels", s.levels.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />}</Cell>
                  <RemoveButton label={`Remove ${lv.label || "this level"}`} onClick={() => set("levels", s.levels.filter((_, j) => j !== i))} />
                </li>
              ))}
            </ul>
            <Button size="small" variant="quiet" icon="plus" onClick={() => set("levels", [...s.levels, { id: "", label: "" }])}>
              Add a level
            </Button>
          </div>
        </div>
      </Section>

      <Section title="Opening hours" sub="Studio hire is offered only inside these hours, and the website and WhatsApp give them when asked.">
        <div className="hours">
          {order.map((day) => {
            const ranges = (s.hours[day] ?? []) as [string, string][];
            return (
              <div key={day} className="hours__row">
                <span className="hours__day">{DAY_NAMES[day]}</span>
                {ranges.length === 0 ? (
                  <span className="muted">Closed</span>
                ) : (
                  ranges.map((r, i) => (
                    <span key={i} className="hours__range">
                      <input type="time" aria-label={`${DAY_NAMES[day]} opens`} value={r[0]} onChange={(e) => setDay(day, ranges.map((x, j) => (j === i ? [e.target.value, x[1]] : x)))} />
                      <span aria-hidden="true">to</span>
                      <input type="time" aria-label={`${DAY_NAMES[day]} closes`} value={r[1]} onChange={(e) => setDay(day, ranges.map((x, j) => (j === i ? [x[0], e.target.value] : x)))} />
                      <button type="button" className="icon-btn" aria-label={`Close on ${DAY_NAMES[day]}`} onClick={() => setDay(day, ranges.filter((_, j) => j !== i))}>
                        <Icon name="close" />
                      </button>
                    </span>
                  ))
                )}
                {ranges.length < 2 && (
                  <Button size="small" variant="quiet" icon="plus" onClick={() => setDay(day, [...ranges, ranges.length ? ["17:00", "21:00"] : ["09:00", "21:00"]])}>
                    {ranges.length ? "Add a second session" : "Open this day"}
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      </Section>

      <Section title="Holidays" sub="The studio is closed: no classes, and families are told on WhatsApp two days before with how to make the class up.">
        {s.holidays.length ? (
          <ul className="dn-setrows dn-setrows--labels-once">
            {s.holidays.map((h, i) => (
              <li key={i} className="dn-setrow dn-setrow--holiday">
                <Cell label="Holiday">{(id) => <input id={id} value={h.name} placeholder="Diwali" onChange={(e) => set("holidays", s.holidays.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />}</Cell>
                <Cell label="From">{(id) => <input id={id} type="date" value={h.date} onChange={(e) => set("holidays", s.holidays.map((x, j) => (j === i ? { ...x, date: e.target.value, end: !x.end || x.end < e.target.value ? e.target.value : x.end } : x)))} />}</Cell>
                <Cell label="To">{(id) => <input id={id} type="date" value={h.end || h.date} min={h.date} onChange={(e) => set("holidays", s.holidays.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))} />}</Cell>
                <RemoveButton label={`Remove ${h.name || "this holiday"}`} onClick={() => set("holidays", s.holidays.filter((_, j) => j !== i))} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No holidays yet.</p>
        )}
        <Button size="small" variant="quiet" icon="plus" onClick={() => set("holidays", [...s.holidays, { date: "", end: "", name: "" }])}>
          Add a holiday
        </Button>
      </Section>

      <Section title="Make-up classes" sub="A missed class can be made up in another batch of the same style and level that has a free place.">
        <Toggle label="Offer make-up classes" checked={s.makeup.enabled} onChange={(v) => set("makeup", { ...s.makeup, enabled: v })} hint="Off: missed classes earn nothing, and WhatsApp doesn't offer make-ups." />
        {s.makeup.enabled && (
          <div className="form-grid">
            <Cell label="Make it up">
              {(id) => (
                <Select
                  id={id}
                  required
                  value={s.makeup.window}
                  options={[
                    { value: "month", label: "By the end of the same month" },
                    { value: "30_days", label: "Within 30 days" },
                  ]}
                  onChange={(v) => set("makeup", { ...s.makeup, window: v as "month" | "30_days" })}
                />
              )}
            </Cell>
            <Cell label="Make-ups a month, at most">{(id) => <NumberInput id={id} value={s.makeup.per_month} min={0} max={31} onChange={(n) => set("makeup", { ...s.makeup, per_month: n ?? 0 })} />}</Cell>
            <Cell label="Years outside a batch's ages still allowed">{(id) => <NumberInput id={id} value={s.makeup.age_leeway} min={0} max={10} onChange={(n) => set("makeup", { ...s.makeup, age_leeway: n ?? 0 })} />}</Cell>
            <div className="field" data-wide>
              <Toggle label="An absence without notice earns a make-up too" checked={s.makeup.absent_earns} onChange={(v) => set("makeup", { ...s.makeup, absent_earns: v })} hint="Off: only absences the studio was told about (excused) earn one." />
            </div>
          </div>
        )}
      </Section>

      <Section title="Fees" sub="Monthly invoices are made on the fee day at 8 am and sent on WhatsApp; reminders follow after the due day.">
        <div className="form-grid">
          <Cell label="Fee day (day of the month)">{(id) => <NumberInput id={id} value={s.fees.invoice_day} min={1} max={28} onChange={(n) => set("fees", { ...s.fees, invoice_day: n ?? 1 })} />}</Cell>
          <Cell label="Due by (day of the month)">{(id) => <NumberInput id={id} value={s.fees.due_day} min={1} max={28} onChange={(n) => set("fees", { ...s.fees, due_day: n ?? 5 })} />}</Cell>
          <Cell label="Reminders, days after the due day">
            {(id) => (
              <>
                <input id={id} value={reminders} placeholder="1, 7" onChange={(e) => setReminders(e.target.value)} aria-describedby={`${id}-h`} />
                <p className="field__hint" id={`${id}-h`}>
                  Up to five, with commas: 1, 7 sends one the day after and one a week after.
                </p>
              </>
            )}
          </Cell>
          <Cell label="Brother or sister discount (%)">{(id) => <NumberInput id={id} value={s.fees.sibling_pct} min={0} max={100} onChange={(n) => set("fees", { ...s.fees, sibling_pct: n ?? 0 })} />}</Cell>
          <Cell label="Registration fee, once">{(id) => <MoneyInput id={id} value={s.fees.registration} onChange={(n) => set("fees", { ...s.fees, registration: n ?? 0 })} />}</Cell>
          <Cell label="What registration includes">{(id) => <input id={id} value={s.fees.registration_note} placeholder="with a studio T-shirt" onChange={(e) => set("fees", { ...s.fees, registration_note: e.target.value })} />}</Cell>
          <Cell label="GST on fees (%)">
            {(id) => (
              <>
                <NumberInput id={id} value={s.fees.tax} min={0} max={28} onChange={(n) => set("fees", { ...s.fees, tax: n ?? 0 })} />
                <p className="field__hint">0 if the studio isn't registered for GST.</p>
              </>
            )}
          </Cell>
          <Cell label="SAC code on invoices">{(id) => <input id={id} value={s.fees.hsn} maxLength={12} placeholder="999293" onChange={(e) => set("fees", { ...s.fees, hsn: e.target.value })} />}</Cell>
        </div>
      </Section>

      <Section title="Instructor pay" sub="How instructors are paid unless their own record says otherwise. Covers count for whoever took the class.">
        <div className="form-grid">
          <Cell label="Paid">
            {(id) => (
              <Select
                id={id}
                required
                value={s.payouts.basis}
                options={[
                  { value: "per_class", label: "Per class taught" },
                  { value: "share", label: "A share of the fees for their batches" },
                ]}
                onChange={(v) => set("payouts", { ...s.payouts, basis: v as "per_class" | "share" })}
              />
            )}
          </Cell>
          {s.payouts.basis === "per_class" ? (
            <Cell label="Pay per class">{(id) => <MoneyInput id={id} value={s.payouts.per_class} onChange={(n) => set("payouts", { ...s.payouts, per_class: n ?? 0 })} />}</Cell>
          ) : (
            <Cell label="Share of the fees collected (%)">{(id) => <NumberInput id={id} value={s.payouts.share_pct} min={0} max={100} onChange={(n) => set("payouts", { ...s.payouts, share_pct: n ?? 0 })} />}</Cell>
          )}
          <div className="field" data-wide>
            <Toggle label="Private lessons and choreography sessions count as classes" checked={s.payouts.extras} onChange={(v) => set("payouts", { ...s.payouts, extras: v })} hint={`Paid at the per-class rate${s.payouts.basis === "per_class" ? ` (${money(s.payouts.per_class)})` : ""}.`} />
          </div>
        </div>
      </Section>

      <Section title="Sangeet and wedding choreography" sub="Enquiries are priced from these packages, with extra songs and sessions on top.">
        <ul className="dn-setrows dn-setrows--labels-once">
          {s.choreo.packages.map((p, i) => {
            const up = (patch: Partial<Package>) => set("choreo", { ...s.choreo, packages: s.choreo.packages.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
            return (
              <li key={p.id || i} className="dn-setrow dn-setrow--package">
                <Cell label="Package">{(id) => <input id={id} value={p.name} onChange={(e) => up({ name: e.target.value })} />}</Cell>
                <Cell label="For">{(id) => <Select id={id} required value={p.kind} options={CHOREO_KINDS} onChange={(v) => up({ kind: v })} />}</Cell>
                <Cell label="Songs">{(id) => <NumberInput id={id} value={p.songs} min={0} max={50} onChange={(n) => up({ songs: n ?? 1 })} />}</Cell>
                <Cell label="Sessions">{(id) => <NumberInput id={id} value={p.sessions} min={0} max={100} onChange={(n) => up({ sessions: n ?? 1 })} />}</Cell>
                <Cell label="Price">{(id) => <MoneyInput id={id} value={p.price} onChange={(n) => up({ price: n ?? 0 })} />}</Cell>
                <Cell label="What's included" wide>
                  {(id) => <input id={id} value={p.about} placeholder="Up to 4 songs and 6 sessions, at your home or the studio" onChange={(e) => up({ about: e.target.value })} />}
                </Cell>
                <RemoveButton label={`Remove ${p.name || "this package"}`} onClick={() => set("choreo", { ...s.choreo, packages: s.choreo.packages.filter((_, j) => j !== i) })} />
              </li>
            );
          })}
        </ul>
        {s.choreo.packages.length < 8 && (
          <Button size="small" variant="quiet" icon="plus" onClick={() => set("choreo", { ...s.choreo, packages: [...s.choreo.packages, { id: "", name: "", kind: "sangeet", songs: 4, sessions: 6, price: 0, about: "" }] })}>
            Add a package
          </Button>
        )}
        <div className="form-grid dn-gap-top">
          <Cell label="Each extra song">{(id) => <MoneyInput id={id} value={s.choreo.extra_song} onChange={(n) => set("choreo", { ...s.choreo, extra_song: n ?? 0 })} />}</Cell>
          <Cell label="Each extra session">{(id) => <MoneyInput id={id} value={s.choreo.extra_session} onChange={(n) => set("choreo", { ...s.choreo, extra_session: n ?? 0 })} />}</Cell>
          <Cell label="A note on every estimate (optional)" wide>
            {(id) => <input id={id} value={s.choreo.note} maxLength={300} placeholder="Travel outside Mumbai is extra." onChange={(e) => set("choreo", { ...s.choreo, note: e.target.value })} />}
          </Cell>
          <Cell label="Private lessons, an hour">{(id) => <MoneyInput id={id} value={s.private_rate} onChange={(n) => set("private_rate", n ?? 0)} />}</Cell>
        </div>
      </Section>

      <Section title="On the website and WhatsApp">
        <Toggle label="Free trials can be booked online" checked={s.trials.online} onChange={(v) => set("trials", { online: v })} hint="On the website and in WhatsApp replies, into batches that allow it." />
        <Toggle label="Birthday wishes on WhatsApp" checked={s.birthdays} onChange={(v) => set("birthdays", v)} hint="At 9 am on the day, for students whose families said yes." />
      </Section>
      {saveBar}

      <Section
        title="Batches"
        sub="Each batch meets on the same days and times every week. Its classes, roll calls and places come from here."
        actions={
          <Button icon="plus" onClick={() => setBatch("new")}>
            Add a batch
          </Button>
        }
      >
        <EntityList entity="batch" searchable={false} statusFilter={false} onOpen={(r) => setBatch(r.id)} hide={["style", "level"]} />
      </Section>
      <Section
        title="Fee plans"
        sub="Monthly and quarterly plans, class packs, drop-ins and the free trial."
        actions={
          <Button icon="plus" onClick={() => setDialog("fee_plan")}>
            Add a fee plan
          </Button>
        }
      >
        <EntityList entity="fee_plan" searchable={false} statusFilter={false} onOpen={(r) => setDialog(`fee_plan:${r.id}`)} />
      </Section>
      <Section
        title="Instructors"
        sub="Link each one to their team member in Team, so they sign in to their own classes."
        actions={
          <Button icon="plus" onClick={() => setDialog("instructor")}>
            Add an instructor
          </Button>
        }
      >
        <EntityList entity="instructor" searchable={false} statusFilter={false} onOpen={(r) => setDialog(`instructor:${r.id}`)} />
      </Section>
      {dialog && <RecordDialog entity={dialog.split(":")[0]!} id={dialog.split(":")[1] ?? null} open onClose={() => setDialog(null)} canDelete={false} />}
      <BatchDialog id={batch && batch !== "new" ? batch : null} open={!!batch} onClose={() => setBatch(null)} />
    </>
  );
}
