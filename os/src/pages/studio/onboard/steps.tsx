// The wizard's four steps. Each shows the server's errors on their fields
// (aria-invalid, with the message tied to the input) and clears a field's
// error as soon as it's changed.
import type { ReactNode } from "react";
import type { UserRow } from "../../../../shared/api.ts";
import { formatDate } from "../../../../shared/dates.ts";
import { money } from "../../../../shared/format.ts";
import { CLIENT_STATUSES, NOTIFY_CHANNELS } from "../../../../shared/products/studio/entities/clients.ts";
import { SERVICE_GROUPS, SERVICES, serviceLineOf, type Service } from "../../../../shared/products/studio/vocab.ts";
import { Button, ErrorNote, Note, Segmented } from "../../../components/ui.tsx";
import { Field, MoneyInput } from "../../../components/fields.tsx";
import { Icon } from "../../../components/Icons.tsx";
import { Skeleton } from "../ui/index.ts";
import { AskList, plural, StageChips, type PlaybookInUse } from "../playbooks/common.tsx";
import { chosen, newPerson, type Draft, type PersonDraft, type Preview, type ServiceDraft } from "./model.ts";

export interface StepProps {
  draft: Draft;
  /** Changes the draft; `clear` names the fields whose errors go (with everything under them). */
  set: (change: (d: Draft) => Draft, clear?: string[]) => void;
  errors: Record<string, string>;
  team: UserRow[];
  playbooks: PlaybookInUse[] | null;
  playbooksError: unknown;
  withFee: boolean;
  today: string;
  preview: Preview | null;
  go?: (step: number) => void;
}

/** The input's side of a field: its id, whether it's invalid, and what describes it. */
const wire = (id: string, error?: string, hint?: boolean) => ({ id, "aria-invalid": error ? true : undefined, "aria-describedby": error ? `${id}-err` : hint ? `${id}-hint` : undefined });

function TeamSelect({ id, value, team, onChange, error, hint, none = "Nobody yet" }: { id: string; value: string; team: UserRow[]; onChange: (v: string) => void; error?: string; hint?: boolean; none?: string }) {
  return (
    <select {...wire(id, error, hint)} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{none}</option>
      {team.map((u) => (
        <option key={u.id} value={u.id}>
          {u.name}
        </option>
      ))}
    </select>
  );
}

/** An error that isn't on one field (no people yet, no room for so many services). */
function StepError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div data-error-anchor tabIndex={-1} className="ob-steperr">
      <Note tone="bad">{message}</Note>
    </div>
  );
}

// ---------- Step 1: the company ----------
const STATUS_HINTS: Record<string, string> = {
  lead: "Not signed yet: you're still talking to them.",
  onboarding: "You're setting up their work: access, files and the kick-off.",
  active: "Work is under way.",
  paused: "Their work is on hold for now.",
};
export function CompanyStep({ draft, set, errors, team }: StepProps) {
  const c = draft.client;
  const put = (k: keyof Draft["client"]) => (v: string) => set((d) => ({ ...d, client: { ...d.client, [k]: v } }), [`client.${k}`]);
  const text = (k: keyof Draft["client"], label: string, o: { required?: boolean; hint?: string; placeholder?: string; inputMode?: "url"; autoComplete?: string; max?: number } = {}) => {
    const id = `ob-client-${k}`;
    const error = errors[`client.${k}`];
    return (
      <Field id={id} label={label} required={o.required} hint={o.hint} error={error}>
        <input {...wire(id, error, !!o.hint)} value={c[k]} onChange={(e) => put(k)(e.target.value)} placeholder={o.placeholder} inputMode={o.inputMode} autoComplete={o.autoComplete ?? "off"} maxLength={o.max ?? 200} />
      </Field>
    );
  };
  return (
    <>
      <p className="ob-step__sub">Who the client is, and who on your team looks after them.</p>
      <StepError message={errors.client} />
      <div className="form-grid">
        {text("name", "Client's name", { required: true, autoComplete: "organization" })}
        {text("industry", "Industry", { placeholder: "e.g. Restaurant group" })}
        {text("city", "City")}
        {text("website", "Website", { placeholder: "https://", inputMode: "url", hint: "Leave it empty if they don't have one yet.", max: 300 })}
        <Field id="ob-client-manager" label="Account manager" hint="Their main contact on your team. They lead the new projects too, unless you choose someone else in step 3." error={errors["client.manager"]}>
          <TeamSelect id="ob-client-manager" value={c.manager} team={team} onChange={put("manager")} error={errors["client.manager"]} hint />
        </Field>
        <div className="field" data-error={errors["client.status"] ? true : undefined}>
          <span className="field__label" id="ob-client-status-label">
            Status
          </span>
          <Segmented label="Status" value={c.status} options={CLIENT_STATUSES.filter((s) => s.value !== "left").map((s) => ({ value: s.value, label: s.label }))} onChange={put("status")} />
          {errors["client.status"] ? (
            <p className="field__error" role="alert">
              {errors["client.status"]}
            </p>
          ) : (
            <p className="field__hint">{STATUS_HINTS[c.status]}</p>
          )}
        </div>
      </div>
    </>
  );
}

// ---------- Step 2: the people ----------
export function PeopleStep({ draft, set, errors }: StepProps) {
  const people = draft.contacts;
  const approvers = people.filter((p) => p.can_approve && p.name.trim());
  const put = (i: number, change: Partial<PersonDraft>, fields: string[]) =>
    set(
      (d) => ({ ...d, contacts: d.contacts.map((p, j) => (j === i ? { ...p, ...change } : p)) }),
      fields.map((f) => `contacts[${i}].${f}`).concat("contacts"),
    );
  // Errors are by position: removing someone moves the people after them up, so their errors go too.
  const remove = (i: number) => set((d) => ({ ...d, contacts: d.contacts.filter((_, j) => j !== i) }), people.map((_, j) => `contacts[${j}]`).filter((_, j) => j >= i));
  return (
    <>
      <p className="ob-step__sub">The people at the client you'll work with: who can approve work, who can use the portal, and how we send them updates.</p>
      <StepError message={errors.contacts} />
      {approvers.length ? (
        <Note tone="info">
          {approvers.map((p) => p.name.trim()).join(", ")} can approve work. One person who approves is usually enough; more is fine.
        </Note>
      ) : (
        <Note tone="warn">Choose at least one person who can approve work, so designs and wording have someone to say yes to them.</Note>
      )}
      <div className="ob-people">
        {people.map((p, i) => {
          const at = `contacts[${i}]`;
          const id = (f: string) => `ob-contact-${p.key}-${f}`;
          const err = (f: string) => errors[`${at}.${f}`];
          const input = (f: "name" | "title" | "email" | "phone", label: string, o: { required?: boolean; type?: string; autoComplete?: string; hint?: string; inputMode?: "email" | "tel" } = {}) => (
            <Field id={id(f)} label={label} required={o.required} error={err(f)} hint={o.hint}>
              <input {...wire(id(f), err(f), !!o.hint)} type={o.type ?? "text"} inputMode={o.inputMode} value={p[f]} autoComplete={o.autoComplete ?? "off"} maxLength={f === "email" ? 120 : 200} onChange={(e) => put(i, { [f]: e.target.value }, [f, ...(f === "email" || f === "phone" ? ["email", "phone", "notify"] : [])])} />
            </Field>
          );
          return (
            <div key={p.key} className="ob-person" role="group" aria-labelledby={id("head")}>
              <div className="ob-person__head">
                <h3 className="ob-person__title" id={id("head")}>
                  Person {i + 1}
                  {p.name.trim() && <span className="ob-person__name">{p.name.trim()}</span>}
                </h3>
                {people.length > 1 && (
                  <Button size="small" variant="quiet" icon="trash" aria-label={`Remove person ${i + 1}${p.name.trim() ? `, ${p.name.trim()}` : ""}`} onClick={() => remove(i)}>
                    Remove
                  </Button>
                )}
              </div>
              <div className="form-grid">
                {input("name", "Name", { required: true, autoComplete: "off" })}
                {input("title", "Job title")}
                {input("email", "Email", { type: "email", inputMode: "email" })}
                {input("phone", "Mobile", { type: "tel", inputMode: "tel", hint: "With the country code for numbers outside India." })}
                <Field id={id("notify")} label="How we send them updates" error={err("notify")} hint="Approvals waiting, requests and replies from your team reach them this way.">
                  <select {...wire(id("notify"), err("notify"), true)} value={p.notify} onChange={(e) => put(i, { notify: e.target.value as PersonDraft["notify"] }, ["notify", "email", "phone"])}>
                    {NOTIFY_CHANNELS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <div className="ob-person__checks">
                <Check id={id("approve")} checked={p.can_approve} onChange={(v) => put(i, { can_approve: v }, ["can_approve"])} label="Can approve work" why="They can approve designs, wording and other work in the portal, or ask for changes. Their name is kept with each decision." />
                <Check id={id("portal")} checked={p.portal} onChange={(v) => put(i, { portal: v }, ["portal"])} label="Can use the portal" why="They can sign in to the client portal with a private link, to see shared work, messages and files. Only people you invite can see it." />
              </div>
            </div>
          );
        })}
      </div>
      <Button icon="plus" onClick={() => set((d) => ({ ...d, contacts: [...d.contacts, newPerson(false)] }), ["contacts"])} disabled={people.length >= 20}>
        Add another person
      </Button>
    </>
  );
}

function Check({ id, checked, onChange, label, why }: { id: string; checked: boolean; onChange: (v: boolean) => void; label: string; why: string }) {
  return (
    <div className="ob-check">
      <label className="check" htmlFor={id}>
        <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-describedby={`${id}-why`} />
        <span>{label}</span>
      </label>
      <p className="field__hint" id={`${id}-why`}>
        {why}
      </p>
    </div>
  );
}

// ---------- Step 3: the services ----------
/** Moves focus to a service's tick box, scrolling it into view (instantly when motion is reduced). */
function jumpTo(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
  el.focus({ preventScroll: true });
}

/** How many services are chosen, how many board items they plan, and a button for each that goes to it. */
function ChosenSummary({ chosenOnes }: { chosenOnes: PlaybookInUse[] }) {
  const items = chosenOnes.reduce((n, pb) => n + pb.counts.items, 0);
  return (
    <div className="ob-chosen" data-empty={chosenOnes.length ? undefined : true}>
      <p className="ob-chosen__count" aria-live="polite">
        {chosenOnes.length ? (
          <>
            <strong>{chosenOnes.length} chosen</strong> · {plural(items, "board item", "board items")} to plan
          </>
        ) : (
          <>
            <strong>None chosen yet.</strong> Tick a service below to add a project for it.
          </>
        )}
      </p>
      {chosenOnes.length > 0 && (
        <ul className="ob-chosen__list" aria-label="Chosen services">
          {chosenOnes.map((pb) => (
            <li key={pb.service}>
              <button type="button" className="ob-chosen__chip" onClick={() => jumpTo(`ob-svc-${pb.service}-on`)}>
                <Icon name="check" />
                <span className="sr-only">Go to </span>
                {pb.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ServicesStep({ draft, set, errors, team, playbooks, playbooksError, withFee, today }: StepProps) {
  if (playbooksError) return <ErrorNote error={playbooksError} />;
  if (!playbooks) return <Skeleton rows={6} label="Loading the playbooks" />;
  const order = chosen(draft);
  const byService = new Map(playbooks.map((pb) => [pb.service, pb]));
  const chosenOnes = order.map((s) => byService.get(s)).filter((pb): pb is PlaybookInUse => !!pb);
  const toggle = (pb: PlaybookInUse, on: boolean) =>
    set(
      (d) => {
        const cur = d.services[pb.service];
        const next: ServiceDraft = cur ? { ...cur, on } : { on, name: pb.label, start: today, billing: pb.playbook.billing, fee: null, lead: d.client.manager };
        return { ...d, services: { ...d.services, [pb.service]: next } };
      },
      ["services"],
    );
  const card = (pb: PlaybookInUse) => {
    const s = draft.services[pb.service];
    const on = !!s?.on;
    const i = order.indexOf(pb.service);
    const at = `services[${i}]`;
    const err = (f: string) => (i >= 0 ? errors[`${at}.${f}`] : undefined);
    const id = (f: string) => `ob-svc-${pb.service}-${f}`;
    const put = (change: Partial<ServiceDraft>, f: string) => set((d) => ({ ...d, services: { ...d.services, [pb.service]: { ...d.services[pb.service]!, ...change } } }), [`${at}.${f}`]);
    const p = pb.playbook;
    return (
      <article key={pb.service} className="ob-svc" data-on={on || undefined} aria-labelledby={id("name-label")}>
        <div className="ob-svc__head">
          <label className="ob-svc__pick" htmlFor={id("on")}>
            <input id={id("on")} type="checkbox" checked={on} onChange={(e) => toggle(pb, e.target.checked)} aria-describedby={id("line")} />
            <span className="ob-svc__name" id={id("name-label")}>
              <span className="sr-only">Add a project for </span>
              {pb.label}
            </span>
          </label>
          <span className="ob-svc__tags">
            {pb.source === "saved" && (
              <span className="badge" data-tone="info">
                Your edited playbook
              </span>
            )}
            <span className="badge">{p.billing === "monthly" ? "Monthly" : "One-time"}</span>
          </span>
        </div>
        <p className="ob-svc__line" id={id("line")}>
          {serviceLineOf(pb.service)}
        </p>
        <details className="ob-svc__more">
          <summary>
            More details<span className="sr-only"> about the {pb.label} playbook</span>
          </summary>
          <div className="ob-svc__detail">
            <p className="ob-svc__about">{p.about}</p>
            <StageChips stages={p.stages} label={`${pb.label} stages`} />
            <p className="ob-svc__counts">
              {plural(pb.counts.items, "board item", "board items")} · {plural(pb.counts.deliverables, "piece of work to approve", "pieces of work to approve")} · {p.billing === "monthly" ? "billed monthly" : "billed once"} by default
            </p>
            <div className="ob-svc__ask">
              <p className="ob-svc__label">The client will be asked for</p>
              <AskList playbook={p} max={3} />
            </div>
          </div>
        </details>
        {err("service") && (
          <p className="field__error" role="alert" id={id("service-err")}>
            {err("service")}
          </p>
        )}
        {on && s && (
          <div className="ob-svc__set">
            <Field id={id("name")} label="Project name" error={err("name")}>
              <input {...wire(id("name"), err("name"))} value={s.name} maxLength={200} onChange={(e) => put({ name: e.target.value }, "name")} />
            </Field>
            <Field id={id("start")} label="Starts on" error={err("start")}>
              <input {...wire(id("start"), err("start"))} type="date" value={s.start} onChange={(e) => put({ start: e.target.value }, "start")} />
            </Field>
            <div className="field" data-error={err("billing") ? true : undefined}>
              <span className="field__label">Billing</span>
              <Segmented
                label={`Billing for ${pb.label}`}
                value={s.billing}
                options={[
                  { value: "one_time", label: "One-time" },
                  { value: "monthly", label: "Monthly" },
                ]}
                onChange={(v) => put({ billing: v }, "billing")}
              />
              {err("billing") && (
                <p className="field__error" role="alert">
                  {err("billing")}
                </p>
              )}
            </div>
            {withFee && (
              <Field id={id("fee")} label={s.billing === "monthly" ? "Fee each month" : "Fee"} hint="Optional. Only roles with Billing see it." error={err("fee")}>
                <MoneyInput id={id("fee")} value={s.fee} onChange={(v) => put({ fee: v }, "fee")} invalid={!!err("fee")} describedBy={err("fee") ? `${id("fee")}-err` : `${id("fee")}-hint`} />
              </Field>
            )}
            <Field id={id("lead")} label="Project lead" error={err("lead")}>
              <TeamSelect id={id("lead")} value={s.lead} team={team} onChange={(v) => put({ lead: v }, "lead")} error={err("lead")} none="The account manager" />
            </Field>
          </div>
        )}
      </article>
    );
  };
  // The website's groups (every service is in exactly one: test/studio/catalogue.test.ts).
  const groups = SERVICE_GROUPS.map((g) => ({ ...g, list: g.services.map((sv) => byService.get(sv)).filter((pb): pb is PlaybookInUse => !!pb) })).filter((g) => g.list.length);
  return (
    <>
      <p className="ob-step__sub">Choose the work you'll do for them. Each service becomes a project planned from its playbook: the stages, board items with dates, work for the client to approve, and what we'll ask them for. You can choose none and add projects later.</p>
      <StepError message={errors.services} />
      <ChosenSummary chosenOnes={chosenOnes} />
      <div className="ob-groups">
        {groups.map((g) => {
          const k = g.list.filter((pb) => draft.services[pb.service]?.on).length;
          return (
            <section key={g.id} className="ob-group" aria-labelledby={`ob-group-${g.id}`}>
              <header className="ob-group__head">
                <h3 className="ob-group__title" id={`ob-group-${g.id}`}>
                  {g.label}
                </h3>
                <p className="ob-group__line">{g.line}</p>
                {k > 0 && (
                  <span className="badge" data-tone="info">
                    {k} chosen
                  </span>
                )}
              </header>
              <div className="ob-svcs">{g.list.map(card)}</div>
            </section>
          );
        })}
      </div>
    </>
  );
}

// ---------- Step 4: check and create ----------
export function CheckStep({ draft, team, preview, withFee, go }: StepProps) {
  if (!preview) return <Skeleton rows={6} label="Working out what will be made" />;
  const name = (id: string) => team.find((u) => u.id === id)?.name ?? "";
  const c = draft.client;
  const n = preview.counts;
  const totals: [string, number][] = [
    ["People", n.contacts],
    ["Projects", n.projects],
    ["Board items", n.items],
    ["Work to approve", n.deliverables],
    ["Requests to the client", n.requests],
    ["Access to ask for", n.access],
  ];
  const change = (step: number, what: string) =>
    go && (
      <Button size="small" variant="quiet" icon="edit" onClick={() => go(step)}>
        Change {what}
      </Button>
    );
  return (
    <>
      <p className="ob-step__sub">Everything below is made when you create the client. Nothing is sent to the client: you decide when to share the portal with them.</p>
      <dl className="ob-totals">
        {totals.map(([label, v]) => (
          <div key={label} className="ob-totals__item">
            <dt>{label}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <Summary title="Company" action={change(1, "the company")}>
        <dl className="ob-kv">
          <Row k="Name" v={c.name} />
          <Row k="Industry" v={c.industry} />
          <Row k="City" v={c.city} />
          <Row k="Website" v={c.website} />
          <Row k="Account manager" v={name(c.manager) || "Nobody yet"} />
          <Row k="Status" v={CLIENT_STATUSES.find((s) => s.value === c.status)?.label ?? c.status} />
        </dl>
      </Summary>
      <Summary title={plural(draft.contacts.length, "person", "people")} action={change(2, "the people")}>
        <ul className="ob-list">
          {draft.contacts.map((p) => (
            <li key={p.key}>
              <span className="ob-list__main">
                {p.name}
                {p.title && <span className="ob-muted"> · {p.title}</span>}
              </span>
              <span className="ob-tags">
                {p.can_approve && <span className="badge" data-tone="good">Can approve</span>}
                <span className="badge" data-tone={p.portal ? "info" : "neutral"}>
                  {p.portal ? "Uses the portal" : "No portal"}
                </span>
                <span className="badge">{p.notify === "none" ? "No messages" : `Updates by ${p.notify === "email" ? "email" : "WhatsApp"}`}</span>
              </span>
            </li>
          ))}
        </ul>
      </Summary>
      <Summary title={n.projects ? plural(n.projects, "project", "projects") : "No projects yet"} action={change(3, "the services")}>
        {preview.projects.length === 0 ? (
          <p className="ob-muted">The client is made without projects. You can add them from the client's page later.</p>
        ) : (
          <ul className="ob-projects">
            {preview.projects.map((p) => {
              const s = draft.services[p.service];
              return (
                <li key={p.service} className="ob-project">
                  <div className="ob-project__head">
                    <h4>{p.name}</h4>
                    <span className="ob-muted">
                      {SERVICES.find((x) => x.value === p.service)?.label} playbook{p.source === "saved" ? ", your edited copy" : ""}
                    </span>
                  </div>
                  <p className="ob-project__line">
                    {p.billing === "monthly" ? `Monthly, from ${formatDate(p.start)}` : `${formatDate(p.start)} to ${formatDate(p.due)}`}
                    {withFee && s?.fee != null && ` · ${money(s.fee)}${p.billing === "monthly" ? " a month" : ""}`}
                    {` · Lead: ${name(s?.lead || c.manager) || "nobody yet"}`}
                  </p>
                  <StageChips stages={p.stages} label={`${p.name} stages`} />
                  <p className="ob-project__line ob-muted">
                    {plural(p.items, "board item", "board items")}, {plural(p.deliverables, "piece of work to approve", "pieces of work to approve")}, {plural(p.requests, "request", "requests")}
                    {p.access ? `, ${plural(p.access, "access item", "access items")}` : ""}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </Summary>
    </>
  );
}

function Summary({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="ob-summary">
      <header className="ob-summary__head">
        <h3>{title}</h3>
        {action}
      </header>
      {children}
    </section>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  if (!v) return null;
  return (
    <div className="ob-kv__row">
      <dt>{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}

export type { Service };
