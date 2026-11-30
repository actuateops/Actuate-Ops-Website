// The clinic core's Settings tab ("Clinic"): opening hours and the slot
// step, reminders, recalls and review requests, what patients can book
// online, and the lists of providers, rooms and services, in the product's
// words (dentists, chairs and treatments on Dental OS).

import { useState } from "react";
import { useNavigate } from "react-router";
import { entity } from "../../../shared/entities.ts";
import type { Hours } from "../../../shared/slots.ts";
import { WEEKDAYS } from "../../../shared/dates.ts";
import { useList } from "../../lib/data.ts";
import { Button, CopyButton, Explained } from "../../components/ui.tsx";
import { EntityList } from "../../components/EntityList.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { Select } from "../../components/fields.tsx";
import { Icon } from "../../components/Icons.tsx";
import { Section, Toggle, useSaveSetting, type SettingsData } from "../shared/settings-kit.tsx";
import { useClinic } from "./kit.tsx";

interface ClinicSettings {
  hours: Hours;
  step: number;
  reminders: boolean;
  recall: boolean;
  review: boolean;
  online: string[];
}

const DAY_NAMES: Record<string, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

export function ClinicTab({ d }: { d: SettingsData }) {
  const nav = useNavigate();
  const { w, W, text } = useClinic();
  const [c, setC] = useState(d.clinic as ClinicSettings);
  const s = useSaveSetting("clinic");
  const treatments = useList<{ name: string; category: string }>("treatment", { limit: 200 });
  const [dialog, setDialog] = useState<string | null>(null);
  const order = [...WEEKDAYS.slice(1), WEEKDAYS[0]];
  const setDay = (day: string, ranges: [string, string][]) => setC({ ...c, hours: { ...c.hours, [day]: ranges } });
  const bookingLink = `${location.origin}/book`;
  return (
    <>
      <Section title="Opening hours" sub={`Free times offered on WhatsApp and the booking page come from these hours, each ${w.provider}'s own hours and what's already booked.`}>
        <div className="hours">
          {order.map((day) => {
            const ranges = (c.hours[day as keyof Hours] ?? []) as [string, string][];
            return (
              <div key={day} className="hours__row">
                <span className="hours__day">{DAY_NAMES[day]}</span>
                {ranges.length === 0 ? (
                  <span className="muted">Closed</span>
                ) : (
                  ranges.map((r, i) => (
                    <span key={i} className="hours__range">
                      <input type="time" aria-label={`${DAY_NAMES[day]} session ${i + 1} opens`} value={r[0]} onChange={(e) => setDay(day, ranges.map((x, j) => (j === i ? [e.target.value, x[1]] : x)))} />
                      <span aria-hidden="true">to</span>
                      <input type="time" aria-label={`${DAY_NAMES[day]} session ${i + 1} closes`} value={r[1]} onChange={(e) => setDay(day, ranges.map((x, j) => (j === i ? [x[0], e.target.value] : x)))} />
                      <button type="button" className="icon-btn" aria-label={`Remove ${DAY_NAMES[day]} session ${i + 1}`} onClick={() => setDay(day, ranges.filter((_, j) => j !== i))}>
                        <Icon name="close" />
                      </button>
                    </span>
                  ))
                )}
                {ranges.length < 3 && (
                  <Button size="small" variant="quiet" icon="plus" onClick={() => setDay(day, [...ranges, ranges.length ? ["17:00", "21:00"] : ["10:00", "14:00"]])}>
                    {ranges.length ? "Add a session" : "Open this day"}
                  </Button>
                )}
              </div>
            );
          })}
        </div>
        <div className="form-grid" style={{ marginBlockStart: 14 }}>
          <div className="field">
            <label htmlFor="step" className="field__label">
              Appointments start every
            </label>
            <Select id="step" required value={String(c.step)} options={[5, 10, 15, 20, 30].map((n) => ({ value: String(n), label: `${n} minutes` }))} onChange={(v) => setC({ ...c, step: Number(v) })} />
          </div>
        </div>
      </Section>
      <Section title="Messages to patients" sub="Each one follows the mode set for reminders in AI and WhatsApp.">
        <Toggle label="Day-before reminders (sent at 6 pm)" checked={c.reminders} onChange={(v) => setC({ ...c, reminders: v })} hint="Patients reply YES to confirm or MOVE to change the time." />
        <Toggle label={text.recalls} checked={c.recall} onChange={(v) => setC({ ...c, recall: v })} />
        <Toggle label="Review requests (an hour after a visit, at most once in six months)" checked={c.review} onChange={(v) => setC({ ...c, review: v })} hint="Needs your review link in Business." />
      </Section>
      <Section title="Online booking" sub={`Patients can book these ${w.services} themselves on your booking page. Leave all off to offer consultations and check-ups.`}>
        <div className="chips">
          {(treatments.data?.items ?? []).map((t) => {
            const on = c.online.includes(t.id);
            return (
              <button key={t.id} type="button" className="chip" aria-pressed={on} onClick={() => setC({ ...c, online: on ? c.online.filter((x) => x !== t.id) : [...c.online, t.id] })}>
                {on && <Icon name="check" />}
                {t.title}
              </button>
            );
          })}
        </div>
        <Explained why="Put this link on your website, Google profile and Instagram. Bookings go straight into the calendar and the patient gets a WhatsApp confirmation.">
          {(db) => (
            <p className="link-line" aria-describedby={db}>
              <a href="/book" target="_blank" rel="noopener">
                {bookingLink}
              </a>
              <CopyButton value={bookingLink} label="Copy the booking page link" />
            </p>
          )}
        </Explained>
      </Section>
      <div className="form-actions">
        <Button variant="primary" busy={s.pending} onClick={() => void s.save(c, "Clinic settings saved")}>
          Save clinic settings
        </Button>
      </div>
      <Section
        title={W.providers}
        sub={text.providersAbout}
        actions={
          <Button icon="plus" onClick={() => setDialog("provider")}>
            Add a {w.provider}
          </Button>
        }
      >
        <EntityList entity="provider" searchable={false} statusFilter={false} onOpen={(r) => setDialog(`provider:${r.id}`)} />
      </Section>
      <Section
        title={W.rooms}
        actions={
          <Button icon="plus" onClick={() => setDialog("chair")}>
            Add a {w.room}
          </Button>
        }
      >
        <EntityList entity="chair" searchable={false} statusFilter={false} onOpen={(r) => setDialog(`chair:${r.id}`)} />
      </Section>
      <Section
        title={entity("treatment")?.plural ?? `${W.services} and prices`}
        sub={text.servicesAbout}
        actions={
          <>
            <Button icon="upload" onClick={() => nav("/import/treatment")}>
              Import a price list
            </Button>
            <Button icon="plus" onClick={() => setDialog("treatment")}>
              Add a {w.service}
            </Button>
          </>
        }
      >
        <EntityList entity="treatment" statusFilter={false} onOpen={(r) => setDialog(`treatment:${r.id}`)} />
      </Section>
      {dialog && <RecordDialog entity={dialog.split(":")[0]!} id={dialog.split(":")[1] ?? null} open onClose={() => setDialog(null)} />}
    </>
  );
}
