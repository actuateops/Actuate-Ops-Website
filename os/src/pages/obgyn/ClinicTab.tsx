// OB/GYN OS's Settings tab, "Clinic": the clinic core's (opening hours,
// messages, online booking, doctors, rooms and services), then OB/GYN's own
// setting ("obgyn"), one part at a time: the pregnancy schedule, the blood
// pressure limit and screening interval, week-by-week notes, the maternity
// home's beds, the PCPNDT registration, what each doctor sees patients for,
// and the discharge summary's template. Each part saves on its own; the
// server checks it and keeps the rest.

import { useId, useState } from "react";
import { SCAN_TYPES, LAB_TESTS, VACCINES } from "../../../shared/products/obgyn/entities.ts";
import { DEFAULT_SCHEDULE, STEP_KIND_LABEL, mentionsFoetalSex, type ScheduleStep, type StepKind } from "../../../shared/products/obgyn/pregnancy.ts";
import type { Option } from "../../../shared/schema.ts";
import { useList } from "../../lib/data.ts";
import { Button, Explained, Note } from "../../components/ui.tsx";
import { Icon } from "../../components/Icons.tsx";
import { ClinicTab } from "../clinic/ClinicTab.tsx";
import { Section, Toggle, useSaveSetting, type SettingsData } from "../shared/settings-kit.tsx";
import { useToast } from "../../components/Toast.tsx";
import { labelOf, numOrNull, numText, type Provider, type Service } from "./kit.tsx";
import "./obgyn.css";

interface Bed {
  id: string;
  name: string;
  kind: "labour" | "ward" | "private";
  active: boolean;
}

interface ObgynSettings {
  schedule: ScheduleStep[];
  bp: { sys: number; dia: number };
  screening_months: number;
  weekly: { on: boolean; notes: { week: number; text: string }[] };
  beds: Bed[];
  pcpndt: { reg_no: string; valid_until: string; authority: string; machines: string };
  doctors: { provider_id: string; focus: string }[];
  discharge: string;
}

const KINDS: Option[] = (["visit", "scan", "test", "vaccine"] as StepKind[]).map((k) => ({ value: k, label: STEP_KIND_LABEL[k] }));
const RECORDS: Record<StepKind, Option[]> = { visit: [], scan: SCAN_TYPES, test: LAB_TESTS, vaccine: VACCINES };
const BED_KINDS: Option[] = [
  { value: "labour", label: "Labour room" },
  { value: "ward", label: "Ward" },
  { value: "private", label: "Private room" },
];

export function ObgynClinicTab({ d }: { d: SettingsData }) {
  const s = d.obgyn as ObgynSettings;
  // og-clinictab makes no box of its own (obgyn.css); it only lets OB/GYN's styles reach the core's sections, such as wider opening-hours times.
  return (
    <div className="og-clinictab">
      <ClinicTab d={d} />
      <ScheduleSection initial={s.schedule} />
      <LimitsSection bp={s.bp} months={s.screening_months} />
      <WeeklySection initial={s.weekly} />
      <BedsSection initial={s.beds} />
      <PcpndtSection initial={s.pcpndt} />
      <DoctorsSection initial={s.doctors} />
      <DischargeSection initial={s.discharge} />
    </div>
  );
}

// ---------- The pregnancy schedule ----------

function ScheduleSection({ initial }: { initial: ScheduleStep[] }) {
  const [steps, setSteps] = useState<ScheduleStep[]>(initial);
  const [error, setError] = useState<string | null>(null);
  const save = useSaveSetting("obgyn");
  const services = useList<Service>("treatment", { limit: 300 });
  const base = useId();
  const set = (i: number, patch: Partial<ScheduleStep>) => setSteps(steps.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const services_ = (services.data?.items ?? []).filter((t) => t.data.active !== false);

  const check = (): string | null => {
    for (const [i, x] of steps.entries()) {
      const n = x.name.trim() || `Step ${i + 1}`;
      if (!x.name.trim()) return `Step ${i + 1} needs a name.`;
      if (x.to < x.from) return `${n}: the last week can't be before the first.`;
      if (x.every && x.kind !== "visit") return `${n}: only visits repeat.`;
    }
    return null;
  };

  return (
    <Section title="Pregnancy schedule" sub="Each pregnancy's timeline: what's due in which weeks, and the service it's booked as. Today's overdue list, the reminders and the website all follow it.">
      <div className="og-sched" role="table" aria-label="The pregnancy schedule">
        <div className="og-sched__row og-sched__head" role="row" aria-hidden="true">
          <span>Step</span>
          <span>Kind</span>
          <span>From week</span>
          <span>To week</span>
          <span>Every</span>
          <span>Booked as</span>
          <span>Recorded as</span>
          <span>After the birth</span>
          <span />
        </div>
        {steps.map((x, i) => {
          const label = x.name || `step ${i + 1}`;
          return (
            <div key={x.id} className="og-sched__row" role="row">
              <label className="og-sched__cell">
                <span className="og-sched__cap">Step</span>
                <input aria-label={`Name of ${label}`} value={x.name} maxLength={80} onChange={(e) => set(i, { name: e.target.value })} />
              </label>
              <label className="og-sched__cell">
                <span className="og-sched__cap">Kind</span>
                <select aria-label={`Kind of step: ${label}`} value={x.kind} onChange={(e) => set(i, { kind: e.target.value as StepKind, record: "", every: e.target.value === "visit" ? x.every : null })}>
                  {KINDS.map((k) => (
                    <option key={k.value} value={k.value}>
                      {k.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="og-sched__cell">
                <span className="og-sched__cap">From week</span>
                <input aria-label={`First week of ${label}`} inputMode="numeric" value={numText(x.from)} onChange={(e) => set(i, { from: numOrNull(e.target.value) ?? 0 })} />
              </label>
              <label className="og-sched__cell">
                <span className="og-sched__cap">To week</span>
                <input aria-label={`Last week of ${label}`} inputMode="numeric" value={numText(x.to)} onChange={(e) => set(i, { to: numOrNull(e.target.value) ?? 0 })} />
              </label>
              <label className="og-sched__cell">
                <span className="og-sched__cap">Every (weeks)</span>
                <input aria-label={`Weeks between visits for ${label}`} inputMode="numeric" value={numText(x.every)} placeholder={x.kind === "visit" ? "Once" : "–"} disabled={x.kind !== "visit"} onChange={(e) => set(i, { every: numOrNull(e.target.value) })} />
              </label>
              <label className="og-sched__cell">
                <span className="og-sched__cap">Booked as</span>
                <select aria-label={`Service booked for ${label}`} value={x.service_id} onChange={(e) => set(i, { service_id: e.target.value })}>
                  <option value="">No service yet</option>
                  {services_.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.data.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="og-sched__cell">
                <span className="og-sched__cap">Recorded as</span>
                <select aria-label={`What records ${label} as done`} value={x.record} disabled={x.kind === "visit"} onChange={(e) => set(i, { record: e.target.value })}>
                  <option value="">{x.kind === "visit" ? "A visit" : "Choose"}</option>
                  {RECORDS[x.kind].map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="check og-sched__check">
                <input type="checkbox" checked={x.after_birth} onChange={(e) => set(i, { after_birth: e.target.checked })} />
                <span className="og-sched__capcheck">After the birth</span>
                <span className="sr-only">: {label}</span>
              </label>
              <button type="button" className="icon-btn og-sched__remove" aria-label={`Remove ${label}`} onClick={() => setSteps(steps.filter((_, j) => j !== i))}>
                <Icon name="close" />
              </button>
            </div>
          );
        })}
      </div>
      <p className="muted small og-gap">A step with "Every" is a series of visits between its weeks. One "Recorded as" a scan, test or vaccine counts as done when that's recorded for her. Weeks after the birth count from the birth.</p>
      <div className="og-settings-row">
        <Button size="small" variant="quiet" icon="plus" onClick={() => setSteps([...steps, { id: `step_${Date.now().toString(36)}`, name: "", kind: "visit", from: 6, to: 10, every: null, service_id: "", record: "", after_birth: false }])}>
          Add a step
        </Button>
        <Explained why="Puts back the 11 standard steps, from the first visit to the postnatal check. A step that's already linked to a service keeps it. Nothing changes until you save.">
          {(db) => (
            <Button
              size="small"
              variant="quiet"
              icon="refresh"
              aria-describedby={db}
              onClick={() => setSteps(DEFAULT_SCHEDULE.map((x) => ({ ...x, service_id: steps.find((y) => y.id === x.id)?.service_id ?? "" })))}
            >
              Go back to the standard schedule
            </Button>
          )}
        </Explained>
      </div>
      {error && (
        <p className="form-error" role="alert" id={`${base}-err`}>
          {error}
        </p>
      )}
      <div className="form-actions">
        <Button
          variant="primary"
          busy={save.pending}
          onClick={async () => {
            const problem = check();
            setError(problem);
            if (!problem) await save.save({ schedule: steps.map((x) => ({ ...x, name: x.name.trim() })) }, "Pregnancy schedule saved. Every pregnancy's timeline follows it now.");
          }}
        >
          Save the schedule
        </Button>
      </div>
    </Section>
  );
}

// ---------- Limits ----------

function LimitsSection({ bp, months }: { bp: { sys: number; dia: number }; months: number }) {
  const [sys, setSys] = useState(String(bp.sys));
  const [dia, setDia] = useState(String(bp.dia));
  const [m, setM] = useState(String(months));
  const save = useSaveSetting("obgyn");
  const base = useId();
  return (
    <Section title="Blood pressure and screening" sub="When a reading goes to the doctor, and how often a Pap smear or HPV test is due.">
      <div className="form-grid">
        <div className="field">
          <span className="field__label" id={`${base}-bp`}>
            Blood pressure limit
          </span>
          <div className="og-bp" role="group" aria-labelledby={`${base}-bp`}>
            <label className="og-bp__part">
              <span className="sr-only">Upper number</span>
              <input inputMode="numeric" value={sys} onChange={(e) => setSys(e.target.value.replace(/[^\d]/g, ""))} />
            </label>
            <span className="og-bp__slash" aria-hidden="true">
              /
            </span>
            <label className="og-bp__part">
              <span className="sr-only">Lower number</span>
              <input inputMode="numeric" value={dia} onChange={(e) => setDia(e.target.value.replace(/[^\d]/g, ""))} />
            </label>
            <span className="og-bp__unit">mmHg</span>
          </div>
          <p className="field__hint">A visit reading at or over either number goes to her doctor in Needs a person. It's a flag for review, not a diagnosis.</p>
        </div>
        <div className="field">
          <label className="field__label" htmlFor={`${base}-m`}>
            Screening every
          </label>
          <span className="suffix-input">
            <input id={`${base}-m`} inputMode="numeric" value={m} onChange={(e) => setM(e.target.value.replace(/[^\d]/g, ""))} aria-describedby={`${base}-m-hint`} />
            <span aria-hidden="true">months</span>
          </span>
          <p className="field__hint" id={`${base}-m-hint`}>
            Counted from her last Pap smear or HPV test. The recall goes on WhatsApp at 11 am, never during a pregnancy.
          </p>
        </div>
      </div>
      <div className="form-actions">
        <Button variant="primary" busy={save.pending} onClick={() => void save.save({ bp: { sys: Number(sys), dia: Number(dia) }, screening_months: Number(m) }, "Limits saved")}>
          Save the limits
        </Button>
      </div>
    </Section>
  );
}

// ---------- Week-by-week notes ----------

function WeeklySection({ initial }: { initial: ObgynSettings["weekly"] }) {
  const [on, setOn] = useState(initial.on);
  const [notes, setNotes] = useState(initial.notes);
  const [error, setError] = useState<string | null>(null);
  const save = useSaveSetting("obgyn");
  const sorted = [...notes.entries()];
  return (
    <Section title="Week-by-week notes" sub="For patients who ask for them: on the day her week turns, a message says this week's note is waiting on her page. The message never names the week's scan or test.">
      <Toggle label="Send week-by-week notes to patients who asked for them" checked={on} onChange={setOn} hint="Each pregnancy also has its own switch, so only those who ask get them." />
      <div className="og-rows">
        {sorted.map(([i, n]) => (
          <div key={i} className="og-row og-row--note">
            <div className="field">
              <label className="field__label" htmlFor={`wk-${i}`}>
                Week
              </label>
              <input id={`wk-${i}`} inputMode="numeric" value={numText(n.week)} onChange={(e) => setNotes(notes.map((x, j) => (j === i ? { ...x, week: numOrNull(e.target.value) ?? 0 } : x)))} />
            </div>
            <div className="field">
              <label className="field__label" htmlFor={`wt-${i}`}>
                Note for that week
              </label>
              <textarea id={`wt-${i}`} rows={2} value={n.text} maxLength={600} onChange={(e) => setNotes(notes.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} />
            </div>
            <button type="button" className="icon-btn og-sched__remove" aria-label={`Remove the note for week ${n.week}`} onClick={() => setNotes(notes.filter((_, j) => j !== i))}>
              <Icon name="close" />
            </button>
          </div>
        ))}
      </div>
      <Button size="small" variant="quiet" icon="plus" onClick={() => setNotes([...notes, { week: Math.min(42, (notes.at(-1)?.week ?? 8) + 4), text: "" }])}>
        Add a note
      </Button>
      <p className="muted small og-gap">Notes can't mention the baby's sex: the PCPNDT Act forbids it.</p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="form-actions">
        <Button
          variant="primary"
          busy={save.pending}
          onClick={async () => {
            const bad = notes.find((n) => mentionsFoetalSex(n.text));
            const empty = notes.find((n) => !n.text.trim());
            const problem = bad ? `The note for week ${bad.week} mentions the baby's sex, which the PCPNDT Act forbids.` : empty ? `The note for week ${empty.week} is empty.` : null;
            setError(problem);
            if (!problem) await save.save({ weekly: { on, notes: [...notes].sort((a, b) => a.week - b.week).map((n) => ({ week: n.week, text: n.text.trim() })) } }, "Week-by-week notes saved");
          }}
        >
          Save the notes
        </Button>
      </div>
    </Section>
  );
}

// ---------- Beds ----------

function BedsSection({ initial }: { initial: Bed[] }) {
  const [beds, setBeds] = useState(initial);
  const save = useSaveSetting("obgyn");
  return (
    <Section title="Maternity home beds" sub="The labour room, ward beds and private rooms, as the bed board shows them. Leave the list empty if the clinic has no beds, and switch the Maternity home module off.">
      {!beds.length && <Note>No beds yet. Add each bed the maternity home has.</Note>}
      <div className="og-rows">
        {beds.map((b, i) => (
          <div key={b.id || `new-${i}`} className="og-row">
            <div className="field">
              <label className="field__label" htmlFor={`bn-${i}`}>
                Bed
              </label>
              <input id={`bn-${i}`} value={b.name} maxLength={40} onChange={(e) => setBeds(beds.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
            </div>
            <div className="field">
              <label className="field__label" htmlFor={`bk-${i}`}>
                Kind
              </label>
              <select id={`bk-${i}`} value={b.kind} onChange={(e) => setBeds(beds.map((x, j) => (j === i ? { ...x, kind: e.target.value as Bed["kind"] } : x)))}>
                {BED_KINDS.map((k) => (
                  <option key={k.value} value={k.value}>
                    {k.label}
                  </option>
                ))}
              </select>
            </div>
            <label className="check">
              <input type="checkbox" checked={b.active} onChange={(e) => setBeds(beds.map((x, j) => (j === i ? { ...x, active: e.target.checked } : x)))} />
              <span>In use</span>
            </label>
            <button type="button" className="icon-btn og-sched__remove" aria-label={`Remove ${b.name || "this bed"}`} onClick={() => setBeds(beds.filter((_, j) => j !== i))}>
              <Icon name="close" />
            </button>
          </div>
        ))}
      </div>
      <Button size="small" variant="quiet" icon="plus" onClick={() => setBeds([...beds, { id: "", name: `Ward bed ${beds.filter((x) => x.kind === "ward").length + 1}`, kind: "ward", active: true }])}>
        Add a bed
      </Button>
      <p className="muted small og-gap">A bed someone is in can't be removed or taken out of use: move or discharge her first.</p>
      <div className="form-actions">
        <Button variant="primary" busy={save.pending} onClick={() => void save.save({ beds: beds.map((b) => ({ ...b, name: b.name.trim() })) }, "Beds saved")}>
          Save the beds
        </Button>
      </div>
    </Section>
  );
}

// ---------- PCPNDT ----------

function PcpndtSection({ initial }: { initial: ObgynSettings["pcpndt"] }) {
  const [p, setP] = useState(initial);
  const save = useSaveSetting("obgyn");
  const base = useId();
  return (
    <Section title="PCPNDT registration" sub="The clinic's registration under the PCPNDT Act. It goes on every Form F and the monthly report, and Today warns two months before it ends.">
      <div className="form-grid">
        <div className="field">
          <label className="field__label" htmlFor={`${base}-no`}>
            Registration number
          </label>
          <input id={`${base}-no`} value={p.reg_no} maxLength={60} onChange={(e) => setP({ ...p, reg_no: e.target.value })} />
        </div>
        <div className="field">
          <label className="field__label" htmlFor={`${base}-until`}>
            Valid until
          </label>
          <input id={`${base}-until`} type="date" value={p.valid_until} onChange={(e) => setP({ ...p, valid_until: e.target.value })} />
        </div>
        <div className="field" data-wide>
          <label className="field__label" htmlFor={`${base}-auth`}>
            Appropriate Authority
          </label>
          <input id={`${base}-auth`} value={p.authority} maxLength={200} placeholder="For example: Appropriate Authority (PCPNDT), Pune Municipal Corporation" onChange={(e) => setP({ ...p, authority: e.target.value })} />
        </div>
        <div className="field" data-wide>
          <label className="field__label" htmlFor={`${base}-mach`}>
            Registered ultrasound machines
          </label>
          <textarea id={`${base}-mach`} rows={2} value={p.machines} maxLength={300} placeholder="Make, model and where each one is" onChange={(e) => setP({ ...p, machines: e.target.value })} />
        </div>
      </div>
      <div className="form-actions">
        <Button variant="primary" busy={save.pending} onClick={() => void save.save({ pcpndt: { ...p, reg_no: p.reg_no.trim(), authority: p.authority.trim(), machines: p.machines.trim() } }, "PCPNDT registration saved")}>
          Save the registration
        </Button>
      </div>
    </Section>
  );
}

// ---------- Doctors' focus ----------

function DoctorsSection({ initial }: { initial: ObgynSettings["doctors"] }) {
  const providers = useList<Provider>("provider", { limit: 100 });
  const [focus, setFocus] = useState<Record<string, string>>(() => Object.fromEntries(initial.map((x) => [x.provider_id, x.focus])));
  const save = useSaveSetting("obgyn");
  const list = (providers.data?.items ?? []).filter((p) => p.data.active !== false);
  return (
    <Section title="What each doctor sees patients for" sub="The website and the assistant say this when a patient asks who to see, and the assistant books her with the right doctor.">
      {!list.length && <p className="muted">Add doctors in the list above first.</p>}
      <div className="og-rows">
        {list.map((p) => (
          <div key={p.id} className="og-row og-row--doctor">
            <div className="field">
              <span className="field__label">{p.data.name}</span>
              <span className="muted small">{labelOf("provider", "specialty", p.data.specialty) || "Doctor"}</span>
            </div>
            <div className="field">
              <label className="sr-only" htmlFor={`focus-${p.id}`}>
                What {p.data.name} sees patients for
              </label>
              <input id={`focus-${p.id}`} value={focus[p.id] ?? ""} maxLength={120} placeholder="For example: pregnancy care, deliveries" onChange={(e) => setFocus({ ...focus, [p.id]: e.target.value })} />
            </div>
          </div>
        ))}
      </div>
      <div className="form-actions">
        <Button variant="primary" busy={save.pending} disabled={!list.length} onClick={() => void save.save({ doctors: list.filter((p) => (focus[p.id] ?? "").trim()).map((p) => ({ provider_id: p.id, focus: focus[p.id]!.trim() })) }, "Saved")}>
          Save what they see patients for
        </Button>
      </div>
    </Section>
  );
}

// ---------- The discharge summary ----------

const PLACEHOLDERS: [string, string][] = [
  ["name", "her name"],
  ["age", "her age"],
  ["ip_no", "the IP no."],
  ["admitted", "when she was admitted"],
  ["discharged", "when she's discharged"],
  ["days", "how many days"],
  ["reason", "why she was admitted"],
  ["doctor", "her doctor"],
  ["outcome", "the birth, or her week"],
  ["medicines", "her latest prescription"],
  ["follow_up", "the postnatal check"],
  ["clinic", "the clinic's name"],
  ["address", "its address"],
  ["phone", "its phone"],
];

function DischargeSection({ initial }: { initial: string }) {
  const [text, setText] = useState(initial);
  const save = useSaveSetting("obgyn");
  const toast = useToast();
  const base = useId();
  return (
    <Section title="Discharge summary" sub="The template each discharge summary starts from. The doctor reads and completes it before she goes home.">
      <div className="field">
        <label className="field__label" htmlFor={`${base}-t`}>
          Template
        </label>
        <textarea id={`${base}-t`} className="og-template" rows={18} value={text} maxLength={4000} onChange={(e) => setText(e.target.value)} aria-describedby={`${base}-hint`} />
        <p className="field__hint" id={`${base}-hint`}>
          Words in curly brackets are filled in from her records:
        </p>
        <div className="og-placeholders">
          {PLACEHOLDERS.map(([k, v]) => (
            <span key={k} className="og-placeholder">
              <code>{`{${k}}`}</code> {v}
            </span>
          ))}
        </div>
      </div>
      <div className="form-actions">
        <Button
          variant="primary"
          busy={save.pending}
          onClick={() => {
            if (!text.trim()) return toast("The template can't be empty.", "error");
            void save.save({ discharge: text }, "Discharge summary template saved");
          }}
        >
          Save the template
        </Button>
      </div>
    </Section>
  );
}
