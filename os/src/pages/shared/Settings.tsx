// Settings, for the owner (or a partner): the brand everyone sees, business
// details, the team, which modules are on, how much the assistant does on
// its own, message wording, the product's own settings, scheduled messages,
// backups and, on demos, rebranding and reset.

import { useEffect, useId, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import type { AiMode, AiWorkflow, Brand, Business, UserRow } from "../../../shared/api.ts";
import { AI_MODES } from "../../../shared/api.ts";
import type { Template } from "../../../shared/templates.ts";
import type { TallyLedgers } from "../../../shared/tally.ts";
import type { Hours } from "../../../shared/slots.ts";
import { WEEKDAYS, formatDate } from "../../../shared/dates.ts";
import { post, put, upload, patch } from "../../lib/api.ts";
import { useAction, useApi, useList, useTeam } from "../../lib/data.ts";
import { BOOT_KEY, useBoot, useIsAdmin, useProduct } from "../../app/boot.tsx";
import { Badge, Button, Card, CopyButton, Empty, ErrorNote, Explained, Loading, Note, PageHead, Segmented, Table } from "../../components/ui.tsx";
import { Tabs } from "../../components/Tabs.tsx";
import { Dialog, ConfirmDialog } from "../../components/Dialog.tsx";
import { EntityList } from "../../components/EntityList.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { Select } from "../../components/fields.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Icon } from "../../components/Icons.tsx";

interface SettingsData {
  brand: Brand;
  business: Business;
  modules: string[] | null;
  ai: { modes: Record<string, AiMode>; workflows: AiWorkflow[]; live: boolean; runs: { task: string; provider: string; n: number; ms: number; ok: number }[] };
  templates: { overrides: Record<string, Record<string, string>>; defs: Template[] };
  clinic: { hours: Hours; step: number; reminders: boolean; recall: boolean; review: boolean; online: string[] } | null;
  firm: { signoff: boolean } | null;
  tally: TallyLedgers | null;
  events: { milestones: { label: string; pct: number; before: number | null }[]; sac: string } | null;
  jobs: { id: string; label: string; when: string }[];
  whatsapp: { connected: boolean };
  links: boolean;
  email: boolean;
}

const TASKS: Record<string, string> = {
  "dental.intent": "Reading patients' WhatsApp messages",
  "ca.document": "Reading documents",
  "ca.notice": "Summarising notices",
  "events.enquiry": "Reading enquiries",
  "events.rsvp": "Reading RSVPs",
};

const COLOURS = ["#0f766e", "#1d4ed8", "#be185d", "#7c3aed", "#c2410c", "#15803d", "#0e7490", "#b91c1c", "#334155", "#a16207"];

export function Settings() {
  const admin = useIsAdmin();
  const boot = useBoot();
  const p = useProduct();
  const { tab = "brand" } = useParams();
  const nav = useNavigate();
  const s = useApi<SettingsData>(admin ? "/admin/settings" : null);
  if (!admin)
    return (
      <>
        <PageHead title="Settings" />
        <Note>Only the {p.roles.find((r) => r.admin)?.label.toLowerCase() ?? "owner"} can change settings. Ask them if something needs changing.</Note>
      </>
    );
  if (s.isLoading) return <Loading />;
  if (s.error || !s.data) return <ErrorNote error={s.error} retry={() => void s.refetch()} />;
  const d = s.data;
  const tabs = [
    { id: "brand", label: "Brand", panel: <BrandTab d={d} /> },
    { id: "business", label: "Business", panel: <BusinessTab d={d} /> },
    { id: "team", label: "Team", panel: <TeamTab /> },
    ...(p.id === "dental" ? [{ id: "clinic", label: "Clinic", panel: <ClinicTab d={d} /> }] : []),
    ...(p.id === "ca" ? [{ id: "firm", label: "Firm", panel: <FirmTab d={d} /> }] : []),
    ...(p.id === "events" ? [{ id: "company", label: "Company", panel: <CompanyTab d={d} /> }] : []),
    { id: "modules", label: "Modules", panel: <ModulesTab d={d} /> },
    { id: "assistant", label: "AI and WhatsApp", panel: <AssistantTab d={d} /> },
    { id: "messages", label: "Messages", panel: <MessagesTab d={d} /> },
    { id: "jobs", label: "Scheduled", panel: <JobsTab d={d} /> },
    { id: "data", label: "Data", panel: <DataTab /> },
    ...(boot.demo ? [{ id: "demo", label: "Demo", panel: <DemoTab d={d} /> }] : []),
    { id: "activity", label: "Activity", panel: <ActivityTab /> },
  ];
  return (
    <>
      <PageHead title="Settings" sub={`How ${boot.brand.name} looks and works. Changes apply to everyone on the team straight away.`} />
      <Tabs label="Settings" value={tabs.some((t) => t.id === tab) ? tab : "brand"} onChange={(t) => nav(`/settings/${t}`, { replace: true })} tabs={tabs} />
    </>
  );
}

/** Saves one setting, then refreshes the app (the brand and modules live in boot). */
function useSaveSetting(key: string) {
  const qc = useQueryClient();
  const toast = useToast();
  const m = useAction((value: unknown) => put(`/admin/settings/${key}`, value));
  return {
    pending: m.isPending,
    save: async (value: unknown, ok = "Saved") => {
      try {
        await m.mutateAsync(value);
        await qc.invalidateQueries({ queryKey: BOOT_KEY });
        toast(ok);
        return true;
      } catch (err) {
        toast(err instanceof Error ? err.message : "Couldn't save.", "error");
        return false;
      }
    },
  };
}

function Section({ title, sub, children, actions }: { title: string; sub?: ReactNode; children: ReactNode; actions?: ReactNode }) {
  return (
    <Card title={title} sub={sub} actions={actions}>
      {children}
    </Card>
  );
}

function Text({ label, value, onChange, hint, type = "text", wide, placeholder }: { label: string; value: string; onChange: (v: string) => void; hint?: string; type?: string; wide?: boolean; placeholder?: string }) {
  const id = useId();
  return (
    <div className="field" data-wide={wide || undefined}>
      <label htmlFor={id} className="field__label">
        {label}
      </label>
      {type === "textarea" ? <textarea id={id} rows={2} value={value} onChange={(e) => onChange(e.target.value)} /> : <input id={id} type={type} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />}
      {hint && <p className="field__hint">{hint}</p>}
    </div>
  );
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <div className="field">
      <label className="check" htmlFor={id}>
        <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-describedby={hint ? `${id}-h` : undefined} />
        <span>{label}</span>
      </label>
      {hint && (
        <p className="field__hint" id={`${id}-h`}>
          {hint}
        </p>
      )}
    </div>
  );
}

// ---------- Brand and business ----------

export function BrandEditor({ initial, onSave, pending, saveLabel = "Save the brand" }: { initial: Brand; onSave: (b: Brand) => void; pending: boolean; saveLabel?: string }) {
  const [b, setB] = useState(initial);
  const toast = useToast();
  useEffect(() => setB(initial), [initial]);
  return (
    <div className="brand-editor">
      <div className="form-grid">
        <Text label="Name people know you by" value={b.name} onChange={(v) => setB({ ...b, name: v })} />
        <Text label="Short name" value={b.short} onChange={(v) => setB({ ...b, short: v })} hint="For the menu and the browser tab." />
        <div className="field" data-wide>
          <span className="field__label">Colour</span>
          <div className="swatches" role="radiogroup" aria-label="Brand colour">
            {COLOURS.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={b.colour === c} aria-label={c} className="swatch-btn" style={{ background: c }} onClick={() => setB({ ...b, colour: c })} />
            ))}
            <input type="color" aria-label="Another colour" value={b.colour} onChange={(e) => setB({ ...b, colour: e.target.value })} />
            <span className="muted small">{b.colour}</span>
          </div>
        </div>
        <div className="field" data-wide>
          <span className="field__label">Logo</span>
          <div className="logo-row">
            {b.logo ? <img src={`/api/files/${b.logo}`} alt="Current logo" width={48} height={48} className="brand-mark--logo" /> : <span className="muted small">No logo: your initials are used.</span>}
            <label className="btn" data-size="small">
              <span className="btn__label">
                <Icon name="upload" />
                {b.logo ? "Change the logo" : "Upload a logo"}
              </span>
              <input
                type="file"
                className="sr-only"
                accept="image/png,image/jpeg,image/webp"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const form = new FormData();
                  form.append("file", f);
                  form.append("entity", "brand");
                  try {
                    const r = await upload<{ id: string }>("/files", form);
                    setB({ ...b, logo: r.id });
                  } catch (err) {
                    toast(err instanceof Error ? err.message : "Couldn't upload it.", "error");
                  }
                }}
              />
            </label>
            {b.logo && (
              <Button size="small" variant="quiet" onClick={() => setB({ ...b, logo: null })}>
                Remove the logo
              </Button>
            )}
          </div>
        </div>
        <Text label="Tagline (optional)" value={b.tagline} onChange={(v) => setB({ ...b, tagline: v })} wide hint="Shown on the sign-in page." />
        <Toggle label='Show "Powered by Suvriti" on public pages' checked={b.powered} onChange={(v) => setB({ ...b, powered: v })} hint="Off by default. Public pages are invoices, passes, proposals and upload links." />
      </div>
      <div className="brand-preview" aria-label="Preview" style={{ ["--brand" as string]: b.colour }}>
        <span className="avatar" style={{ width: 36, height: 36, background: b.colour }}>
          {(b.short || b.name).split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase()}
        </span>
        <span>
          <strong>{b.name || "Your name"}</strong>
          <span className="muted small"> preview</span>
        </span>
        <span className="btn" data-variant="primary" data-size="small" style={{ background: b.colour, borderColor: b.colour }}>
          <span className="btn__label">A button</span>
        </span>
      </div>
      <div className="form-actions">
        <Button variant="primary" busy={pending} onClick={() => onSave(b)}>
          {saveLabel}
        </Button>
      </div>
    </div>
  );
}

function BrandTab({ d }: { d: SettingsData }) {
  const s = useSaveSetting("brand");
  return (
    <Section title="Your brand" sub="Your team, and everyone you send a link to, sees your name, logo and colour.">
      <BrandEditor initial={d.brand} pending={s.pending} onSave={(b) => void s.save(b, "Brand saved")} />
    </Section>
  );
}

function BusinessTab({ d }: { d: SettingsData }) {
  const p = useProduct();
  const [b, setB] = useState(d.business);
  const s = useSaveSetting("business");
  const set = (k: keyof Business) => (v: string) => setB({ ...b, [k]: v });
  return (
    <Section title="Business details" sub="These go on invoices, receipts and messages.">
      <div className="form-grid">
        <Text label="Legal name" value={b.legal_name} onChange={set("legal_name")} />
        <Text label="Phone" value={b.phone} onChange={set("phone")} type="tel" hint="Your WhatsApp business number, if it's the same." />
        <Text label="Email" value={b.email} onChange={set("email")} type="email" />
        <Text label="City" value={b.city} onChange={set("city")} />
        <Text label="Address" value={b.address} onChange={set("address")} type="textarea" wide />
        <Text label="GSTIN" value={b.gstin} onChange={set("gstin")} hint="Leave blank if you're not registered. With it, invoices become tax invoices." />
        <Text label="UPI ID" value={b.upi} onChange={set("upi")} placeholder="name@bank" hint="Payment links and QR codes on invoices pay this UPI ID directly, with no gateway fees." />
        <Text label="Website" value={b.website} onChange={set("website")} placeholder="https://" />
        {p.id === "dental" && <Text label="Review link" value={b.review_link} onChange={set("review_link")} placeholder="https://" hint="Your Google review link. Happy patients are asked for a review an hour after their visit." />}
      </div>
      <div className="form-actions">
        <Button variant="primary" busy={s.pending} onClick={() => void s.save(b, "Business details saved")}>
          Save business details
        </Button>
      </div>
    </Section>
  );
}

// ---------- Team ----------

function TeamTab() {
  const team = useTeam();
  const p = useProduct();
  const boot = useBoot();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<UserRow | null>(null);
  const roleLabel = (id: string) => p.roles.find((r) => r.id === id)?.label ?? id;
  if (team.isLoading) return <Loading />;
  const users = team.data?.users ?? [];
  return (
    <>
      <Section
        title="Team"
        sub="Who can sign in and what each person can do. People sign in with a code sent to their email."
        actions={
          <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
            Add someone
          </Button>
        }
      >
        <Table
          rows={users}
          columns={[
            { key: "name", label: "Name", render: (u) => u.name },
            { key: "email", label: "Email", render: (u) => u.email, wide: true },
            { key: "role", label: "Role", render: (u) => roleLabel(u.role) },
            { key: "status", label: "Status", render: (u) => <Badge tone={u.status === "active" ? "good" : u.status === "invited" ? "info" : "neutral"}>{u.status === "active" ? "Active" : u.status === "invited" ? "Invited" : "Can't sign in"}</Badge> },
            { key: "last", label: "Last signed in", wide: true, render: (u) => (u.last_login_at ? formatDate(u.last_login_at.slice(0, 10)) : <span className="muted">Never</span>) },
          ]}
          onOpen={(u) => setEditing(u)}
        />
      </Section>
      <Section title="What each role can do">
        <ul className="role-list">
          {p.roles.map((r) => (
            <li key={r.id}>
              <strong>{r.label}:</strong> {r.about}
            </li>
          ))}
        </ul>
      </Section>
      {(adding || editing) && (
        <PersonDialog
          person={editing}
          me={boot.me?.id ?? ""}
          onClose={() => (setAdding(false), setEditing(null))}
          onDone={(msg) => (toast(msg), setAdding(false), setEditing(null), void team.refetch())}
        />
      )}
    </>
  );
}

function PersonDialog({ person, me, onClose, onDone }: { person: UserRow | null; me: string; onClose: () => void; onDone: (msg: string) => void }) {
  const p = useProduct();
  const [v, setV] = useState({ email: person?.email ?? "", name: person?.name ?? "", role: person?.role ?? p.roles[1]?.id ?? p.roles[0]!.id, phone: person?.phone ?? "", link_id: person?.link_id ?? "", status: person?.status ?? "invited" });
  const [error, setError] = useState<string | null>(null);
  const dentists = useList("provider", { limit: 50 }, p.id === "dental");
  const save = useAction(() => (person ? patch(`/admin/team/${person.id}`, { name: v.name, role: v.role, phone: v.phone, link_id: v.link_id || null, status: v.status }) : post("/admin/team", v)));
  const role = p.roles.find((r) => r.id === v.role);
  return (
    <Dialog open onClose={onClose} title={person ? `Change ${person.name}` : "Add someone to the team"} size="small">
      <form
        className="dialog__body"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await save.mutateAsync(undefined);
            onDone(person ? "Saved" : `${v.name} added. They can sign in with their email.`);
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't save.");
          }
        }}
      >
        {!person && <Text label="Email" type="email" value={v.email} onChange={(x) => setV({ ...v, email: x })} />}
        <Text label="Name" value={v.name} onChange={(x) => setV({ ...v, name: x })} />
        <div className="field">
          <label htmlFor="pd-role" className="field__label">
            Role
          </label>
          <Select id="pd-role" value={v.role} required options={p.roles.map((r) => ({ value: r.id, label: r.label }))} onChange={(x) => setV({ ...v, role: x })} />
          {role && <p className="field__hint">{role.about}</p>}
        </div>
        <Text label="Mobile (optional)" type="tel" value={v.phone} onChange={(x) => setV({ ...v, phone: x })} />
        {p.id === "dental" && (
          <div className="field">
            <label htmlFor="pd-dentist" className="field__label">
              They are this dentist (optional)
            </label>
            <Select id="pd-dentist" value={v.link_id} options={(dentists.data?.items ?? []).map((d) => ({ value: d.id, label: d.title }))} onChange={(x) => setV({ ...v, link_id: x })} placeholder="Not a dentist" />
            <p className="field__hint">So their calendar and prescriptions start with them.</p>
          </div>
        )}
        {person && person.id !== me && (
          <Toggle label="Can sign in" checked={v.status !== "disabled"} onChange={(on) => setV({ ...v, status: on ? "active" : "disabled" })} hint="Turn this off when someone leaves. Their history stays." />
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={save.isPending}>
            {person ? "Save changes" : "Add to the team"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

// ---------- Product settings ----------

const DAY_NAMES: Record<string, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

function ClinicTab({ d }: { d: SettingsData }) {
  const nav = useNavigate();
  const [c, setC] = useState(d.clinic!);
  const s = useSaveSetting("clinic");
  const treatments = useList<{ name: string; category: string }>("treatment", { limit: 200 });
  const [dialog, setDialog] = useState<string | null>(null);
  const order = [...WEEKDAYS.slice(1), WEEKDAYS[0]];
  const setDay = (day: string, ranges: [string, string][]) => setC({ ...c, hours: { ...c.hours, [day]: ranges } });
  const bookingLink = `${location.origin}/book`;
  return (
    <>
      <Section title="Opening hours" sub="Free times offered on WhatsApp and the booking page come from these hours, each dentist's own hours and what's already booked.">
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
        <Toggle label="Six-monthly recalls (sent at 11 am when a check-up is due)" checked={c.recall} onChange={(v) => setC({ ...c, recall: v })} />
        <Toggle label="Review requests (an hour after a visit, at most once in six months)" checked={c.review} onChange={(v) => setC({ ...c, review: v })} hint="Needs your review link in Business." />
      </Section>
      <Section title="Online booking" sub="Patients can book these treatments themselves on your booking page. Leave all off to offer consultations and check-ups.">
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
        title="Dentists"
        sub="Everyone who sees patients. Visiting consultants' share of fees shows in Reports."
        actions={
          <Button icon="plus" onClick={() => setDialog("provider")}>
            Add a dentist
          </Button>
        }
      >
        <EntityList entity="provider" searchable={false} statusFilter={false} onOpen={(r) => setDialog(`provider:${r.id}`)} />
      </Section>
      <Section
        title="Chairs"
        actions={
          <Button icon="plus" onClick={() => setDialog("chair")}>
            Add a chair
          </Button>
        }
      >
        <EntityList entity="chair" searchable={false} statusFilter={false} onOpen={(r) => setDialog(`chair:${r.id}`)} />
      </Section>
      <Section
        title="Treatments and prices"
        sub="Chair time sets how long appointments are; prices fill treatment plans and bills."
        actions={
          <>
            <Button icon="upload" onClick={() => nav("/import/treatment")}>
              Import a price list
            </Button>
            <Button icon="plus" onClick={() => setDialog("treatment")}>
              Add a treatment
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

function FirmTab({ d }: { d: SettingsData }) {
  const [firm, setFirm] = useState(d.firm!);
  const [ledgers, setLedgers] = useState(d.tally!);
  const sf = useSaveSetting("firm");
  const st = useSaveSetting("tally");
  const LABELS: Record<keyof TallyLedgers, string> = { purchase: "Purchases", sales: "Sales", inputCgst: "Input CGST", inputSgst: "Input SGST", inputIgst: "Input IGST", outputCgst: "Output CGST", outputSgst: "Output SGST", outputIgst: "Output IGST", cess: "Cess" };
  return (
    <>
      <Section title="Partner sign-off" sub="How returns move to Filed.">
        <Toggle label="A partner signs off each return before it's marked filed" checked={firm.signoff} onChange={(v) => setFirm({ signoff: v })} hint="Staff move a return to For partner review; a partner signs it off; then anyone can mark it filed with the ARN." />
        <div className="form-actions">
          <Button variant="primary" busy={sf.pending} onClick={() => void sf.save(firm)}>
            Save
          </Button>
        </div>
      </Section>
      <Section title="Tally ledger names" sub="The Tally export uses these ledger names. They must match the ledgers in the client's Tally company; party ledgers are created if they're missing.">
        <div className="form-grid">
          {(Object.keys(LABELS) as (keyof TallyLedgers)[]).map((k) => (
            <Text key={k} label={LABELS[k]} value={ledgers[k]} onChange={(v) => setLedgers({ ...ledgers, [k]: v })} />
          ))}
        </div>
        <div className="form-actions">
          <Button variant="primary" busy={st.pending} onClick={() => void st.save(ledgers, "Ledger names saved")}>
            Save ledger names
          </Button>
        </div>
      </Section>
    </>
  );
}

function CompanyTab({ d }: { d: SettingsData }) {
  const [e, setE] = useState(d.events!);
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

function ModulesTab({ d }: { d: SettingsData }) {
  const p = useProduct();
  const [on, setOn] = useState<string[]>(d.modules ?? p.modules.map((m) => m.id));
  const s = useSaveSetting("modules");
  return (
    <Section title="Modules" sub="Switch off what this business doesn't use: it leaves the menu for everyone. Nothing is deleted, and switching it back on brings it all back.">
      <ul className="modules">
        {p.modules.map((m) => (
          <li key={m.id}>
            <label className="check">
              <input type="checkbox" checked={m.core || on.includes(m.id)} disabled={m.core} onChange={(e) => setOn(e.target.checked ? [...on, m.id] : on.filter((x) => x !== m.id))} />
              <span>
                <strong>{m.label}</strong>
                {m.core && <Badge>Always on</Badge>}
                <span className="muted small modules__about">{m.about}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="form-actions">
        <Button variant="primary" busy={s.pending} onClick={() => void s.save({ on }, "Modules saved")}>
          Save modules
        </Button>
      </div>
    </Section>
  );
}

function AssistantTab({ d }: { d: SettingsData }) {
  const [modes, setModes] = useState<Record<string, AiMode>>(d.ai.modes);
  const s = useSaveSetting("ai");
  const webhook = `${location.origin}/api/whatsapp/webhook`;
  return (
    <>
      <Section title="How much the assistant does on its own" sub="Set each workflow on its own. Start in Shadow or Assisted; move to Within limits once you trust it.">
        <div className="modes">
          {d.ai.workflows.map((w) => {
            const mode = modes[w.id] ?? "assisted";
            return (
              <div key={w.id} className="modes__row">
                <div>
                  <p className="list__title">{w.label}</p>
                  <p className="muted small">{w.about}</p>
                </div>
                <Segmented label={w.label} value={mode} onChange={(v) => setModes({ ...modes, [w.id]: v })} options={AI_MODES.map((m) => ({ value: m.value, label: m.label }))} />
                <p className="small modes__what">{mode === "auto" ? w.auto : AI_MODES.find((m) => m.value === mode)!.about}</p>
              </div>
            );
          })}
        </div>
        <div className="form-actions">
          <Button variant="primary" busy={s.pending} onClick={() => void s.save({ modes }, "Saved")}>
            Save modes
          </Button>
        </div>
      </Section>
      <Section title="AI models" sub={d.ai.live ? "AI models are on: they read messages and documents, and every answer is checked before it's used." : "AI models are off on this install. Built-in rules read messages and documents instead: they handle the clear cases and pass the rest to a person."}>
        {d.ai.runs.length ? (
          <Table
            rows={d.ai.runs.map((r) => ({ ...r, id: `${r.task}-${r.provider}` }))}
            columns={[
              { key: "task", label: "Task", render: (r) => TASKS[r.task] ?? r.task },
              { key: "by", label: "Read by", render: (r) => (r.provider === "model" ? "AI model" : "Rules") },
              { key: "n", label: "Last 30 days", align: "end", render: (r) => r.n },
              { key: "ms", label: "Average time", align: "end", render: (r) => `${Math.round(r.ms)} ms` },
            ]}
          />
        ) : (
          <p className="muted">Nothing read in the last 30 days.</p>
        )}
      </Section>
      <Section title="WhatsApp" sub={d.whatsapp.connected ? "Connected: messages go to and from your business number." : "Not connected yet, so WhatsApp runs in the simulator and nothing reaches a real person."}>
        {!d.whatsapp.connected && (
          <ol className="steps-list">
            <li>Suvriti connects your number through Meta's WhatsApp Cloud API. With coexistence you keep using the WhatsApp Business app on your phone too.</li>
            <li>Meta approves the message templates for reminders and other messages that start a chat (the wording is in Messages).</li>
            <li>The webhook below goes into the Meta app, and the access keys into this install's secrets.</li>
          </ol>
        )}
        <p className="link-line">
          <span className="muted small">Webhook address:</span> <code>{webhook}</code>
          <CopyButton value={webhook} label="Copy the webhook address" />
        </p>
      </Section>
    </>
  );
}

function MessagesTab({ d }: { d: SettingsData }) {
  const [o, setO] = useState(d.templates.overrides);
  const s = useSaveSetting("templates");
  const LANGS: Record<string, string> = { en: "English", hi: "Hindi", kn: "Kannada", gu: "Gujarati", ta: "Tamil", te: "Telugu", ml: "Malayalam", mr: "Marathi", bn: "Bengali" };
  return (
    <>
      <Note>
        Words in braces, like {"{name}"} and {"{time}"}, are filled in for each person. Messages marked <strong>starts a chat</strong> also need Meta's approval as templates before they can go on real WhatsApp.
      </Note>
      {d.templates.defs.map((t) => (
        <Section key={t.key} title={t.label} actions={t.starts ? <Badge tone="info">Starts a chat</Badge> : undefined}>
          {Object.entries(t.text).map(([lang, standard]) => {
            const id = `${t.key}-${lang}`;
            const value = o[t.key]?.[lang] ?? standard!;
            return (
              <div key={lang} className="field" style={{ marginBlockEnd: 10 }}>
                <label htmlFor={id} className="field__label">
                  {LANGS[lang] ?? lang}
                </label>
                <textarea id={id} rows={2} value={value} onChange={(e) => setO({ ...o, [t.key]: { ...o[t.key], [lang]: e.target.value } })} />
                {o[t.key]?.[lang] !== undefined && o[t.key]?.[lang] !== standard && (
                  <Button size="small" variant="quiet" onClick={() => setO({ ...o, [t.key]: Object.fromEntries(Object.entries(o[t.key] ?? {}).filter(([l]) => l !== lang)) })}>
                    Go back to the standard wording
                  </Button>
                )}
              </div>
            );
          })}
        </Section>
      ))}
      <div className="form-actions">
        <Button
          variant="primary"
          busy={s.pending}
          onClick={() => {
            // Only keep wording that differs from the standard.
            const clean: Record<string, Record<string, string>> = {};
            for (const t of d.templates.defs)
              for (const [lang, text] of Object.entries(o[t.key] ?? {})) if (text.trim() && text !== (t.text as Record<string, string>)[lang]) (clean[t.key] ??= {})[lang] = text;
            void s.save(clean, "Messages saved");
          }}
        >
          Save messages
        </Button>
      </div>
    </>
  );
}

function JobsTab({ d }: { d: SettingsData }) {
  const toast = useToast();
  const run = useAction((job: string) => post<{ result: Record<string, number> }>("/admin/jobs/run", { job }));
  return (
    <Section title="Scheduled messages and checks" sub="These run by themselves at the times shown. Run one now to see what it does, or to catch up after a change.">
      <ul className="list">
        {d.jobs.map((j) => (
          <li key={j.id}>
            <div className="list__main">
              <span className="list__title">{j.label}</span>
              <span className="list__sub">{j.when}</span>
            </div>
            <div className="list__end">
              <Button
                size="small"
                icon="play"
                busy={run.isPending && run.variables === j.id}
                onClick={() =>
                  void run.mutateAsync(j.id).then(
                    (r) => {
                      const n = r.result[j.id] ?? 0;
                      toast(n < 0 ? "It didn't finish. Try again in a moment." : n === 0 ? "Nothing to do right now." : `Done: ${n} ${n === 1 ? "item" : "items"}. Anything to approve is in Needs a person.`);
                    },
                    (e: unknown) => toast(e instanceof Error ? e.message : "Couldn't run it.", "error"),
                  )
                }
              >
                Run now
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function DataTab() {
  const p = useProduct();
  const MAIN: Record<string, [string, string][]> = {
    dental: [["patient", "Patients"], ["appointment", "Appointments"], ["invoice", "Invoices"], ["payment", "Payments"], ["treatment", "Treatments and prices"], ["stock_item", "Stock"]],
    ca: [["client", "Clients"], ["compliance", "Compliance calendar"], ["doc", "Documents"], ["invoice", "Invoices"], ["payment", "Payments"], ["timesheet", "Timesheets"]],
    events: [["enquiry", "Enquiries"], ["event", "Events"], ["guest", "Guests"], ["vendor", "Vendors"], ["invoice", "Invoices"], ["package", "Price list"]],
  };
  const IMPORTS: Record<string, [string, string][]> = {
    dental: [["patient", "Patients"], ["treatment", "Treatments and prices"], ["stock_item", "Stock"]],
    ca: [["client", "Clients"], ["dsc", "DSC register"]],
    events: [["package", "Price list"], ["vendor", "Vendors"], ["customer", "Customers"]],
  };
  return (
    <>
      <Section title="Backup" sub="Everything in this install as one file.">
        <Explained why="Download a backup before big changes, and keep one each month somewhere safe. It holds every record, setting and message, so store it carefully.">
          {(db) => (
            <a className="btn" href="/api/export" download aria-describedby={db}>
              <span className="btn__label">
                <Icon name="download" />
                Download a backup
              </span>
            </a>
          )}
        </Explained>
      </Section>
      <Section title="Spreadsheets" sub="One kind of record as a CSV file that opens in Excel. Amounts are in rupees.">
        <ul className="link-list link-list--grid">
          {MAIN[p.id]!.map(([e, label]) => (
            <li key={e}>
              <a href={`/api/export/${e}`} download>
                {label}
                <Icon name="download" />
              </a>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Import" sub="Bring an existing list from Excel or a CSV file. You'll match its columns and see any problems before anything is saved.">
        <ul className="link-list link-list--grid">
          {IMPORTS[p.id]!.map(([e, label]) => (
            <li key={e}>
              <Link to={`/import/${e}`}>
                {label}
                <Icon name="upload" />
              </Link>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}

function DemoTab({ d }: { d: SettingsData }) {
  const s = useSaveSetting("brand");
  const qc = useQueryClient();
  const toast = useToast();
  const [confirm, setConfirm] = useState<"data" | "all" | null>(null);
  const reset = useAction((brand: boolean) => post("/admin/demo/reset", { brand }));
  return (
    <>
      <Section title="Show it in a prospect's name" sub="Before a meeting, put the prospect's name, logo and colour on the demo. Everything they see, from the sign-in page to invoices and WhatsApp messages, then carries their brand.">
        <BrandEditor initial={d.brand} pending={s.pending} saveLabel="Put this brand on the demo" onSave={(b) => void s.save(b, "The demo now carries this brand")} />
      </Section>
      <Section title="Reset the demo" sub="The sample data resets by itself each morning so it's always about today.">
        <div className="reset-row">
          <Explained why="Use this after a demo where things were changed. The brand stays as it is.">
            {(db) => (
              <Button aria-describedby={db} icon="refresh" onClick={() => setConfirm("data")}>
                Reset the sample data
              </Button>
            )}
          </Explained>
          <Explained why="Goes back to the made-up business's own name and colour as well.">
            {(db) => (
              <Button variant="quiet" aria-describedby={db} onClick={() => setConfirm("all")}>
                Reset everything, including the brand
              </Button>
            )}
          </Explained>
        </div>
      </Section>
      <ConfirmDialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title={confirm === "all" ? "Reset everything?" : "Reset the sample data?"}
        body={<p>Every change made in this demo is replaced with fresh sample data for today{confirm === "all" ? ", and the brand goes back to the demo's own" : ""}. This takes a few seconds.</p>}
        confirmLabel={confirm === "all" ? "Reset everything" : "Reset the sample data"}
        busy={reset.isPending}
        onConfirm={async () => {
          try {
            await reset.mutateAsync(confirm === "all");
            await qc.invalidateQueries();
            toast("The demo is fresh again");
          } catch (err) {
            toast(err instanceof Error ? err.message : "Couldn't reset it.", "error");
          }
          setConfirm(null);
        }}
      />
    </>
  );
}

function ActivityTab() {
  const a = useApi<{ items: { id: string; at: string; action: string; entity: string | null; summary: string; who: string | null }[] }>("/admin/audit");
  if (a.isLoading) return <Loading />;
  if (!a.data?.items.length) return <Empty icon="clock" title="No activity yet">Changes people make appear here, newest first.</Empty>;
  return (
    <Section title="Activity" sub="Who changed what, newest first.">
      <Table
        rows={a.data.items}
        columns={[
          { key: "at", label: "When", render: (r) => new Date(r.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) },
          { key: "who", label: "Who", render: (r) => r.who ?? <span className="muted">The system</span> },
          { key: "what", label: "What", render: (r) => `${r.action === "create" ? "Added" : r.action === "update" ? "Changed" : r.action === "delete" ? "Deleted" : r.action}: ${r.summary}` },
        ]}
      />
    </Section>
  );
}

