// A client's contacts: the people you work with there, who can approve
// work, who can use the portal, and how they get updates. Account managers
// and owners add, change and remove them; each contact also shows the
// actions features add (contactActions() in slots.ts, such as the portal
// link). Removing asks first and says what happens.
import { useQueryClient } from "@tanstack/react-query";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { useCan } from "../../../app/boot.tsx";
import { Button } from "../../../components/ui.tsx";
import { ConfirmDialog, Dialog } from "../../../components/Dialog.tsx";
import { Icon } from "../../../components/Icons.tsx";
import { useToast } from "../../../components/Toast.tsx";
import { ApiError, del, patch, post } from "../../../lib/api.ts";
import { DIGEST_OPTIONS, NOTIFY_CHANNELS } from "../../../../shared/products/studio/entities/clients.ts";
import { optionLabel } from "../../../../shared/schema.ts";
import { phone } from "../../../../shared/format.ts";
import { Avatar, EmptyState } from "../ui/index.ts";
import { contactActions } from "../slots.ts";
import type { ClientData } from "./ClientPage.tsx";
export interface ContactView {
  id: string;
  client_id: string;
  name: string;
  title: string;
  email: string;
  phone: string;
  can_approve: boolean;
  portal: boolean;
  notify: "email" | "whatsapp" | "none";
  digest: "instant" | "daily";
  status: string;
  last_seen: string;
}
type Draft = Pick<ContactView, "name" | "title" | "email" | "phone" | "can_approve" | "portal" | "notify" | "digest">;
const EMPTY: Draft = { name: "", title: "", email: "", phone: "", can_approve: false, portal: false, notify: "email", digest: "instant" };
export function ContactsTab({ data }: { data: ClientData }) {
  const can = useCan();
  const qc = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState<ContactView | "new" | null>(null);
  const [removing, setRemoving] = useState<ContactView | null>(null);
  const [busy, setBusy] = useState(false);
  const edit = data.rights.clients;
  const actions = contactActions().filter((a) => can(a.module));
  const refresh = () => void qc.invalidateQueries({ queryKey: ["api"] });
  return (
    <div className="sx-contacts">
      <div className="sx-tabhead">
        <p className="sx-hint">The people you work with at {data.client.name}. Only people with &quot;Can use the portal&quot; see the portal, and only those who can approve work can approve it.</p>
        {edit && (
          <Button variant="primary" icon="plus" onClick={() => setForm("new")}>
            Add a contact
          </Button>
        )}
      </div>
      {data.contacts.length === 0 ? (
        <EmptyState icon="users" title="No contacts yet" action={edit ? <Button variant="primary" icon="plus" onClick={() => setForm("new")}>Add a contact</Button> : undefined}>
          <p>Add the people you work with, and say who can approve work and who can use the portal.</p>
        </EmptyState>
      ) : (
        <ul className="sx-people">
          {data.contacts.map((ct) => (
            <li key={ct.id} className="sx-person">
              <div className="sx-person__who">
                <Avatar name={ct.name} size={40} />
                <div>
                  <p className="sx-person__name">{ct.name}</p>
                  {ct.title && <p className="sx-person__title">{ct.title}</p>}
                </div>
              </div>
              <dl className="sx-person__facts">
                <div>
                  <dt>Email</dt>
                  <dd>{ct.email ? <a href={`mailto:${ct.email}`}>{ct.email}</a> : "None given"}</dd>
                </div>
                <div>
                  <dt>Phone</dt>
                  <dd>{ct.phone ? <a href={`tel:${ct.phone.replace(/\s+/g, "")}`}>{phone(ct.phone)}</a> : "None given"}</dd>
                </div>
                <div>
                  <dt>How we contact them</dt>
                  <dd>
                    {optionLabel(NOTIFY_CHANNELS, ct.notify)}
                    {ct.notify !== "none" && `, ${ct.digest === "daily" ? "once a day" : "as it happens"}`}
                  </dd>
                </div>
              </dl>
              <p className="sx-person__flags">
                <Flag on={ct.can_approve} yes="Can approve work" no="Can't approve work" />
                <Flag on={ct.portal} yes="Can use the portal" no="No portal access" />
              </p>
              {(actions.length > 0 || edit) && (
                <div className="sx-person__actions">
                  {actions.map((a) => (
                    <span key={a.id}>{a.element({ id: ct.id, client_id: ct.client_id, name: ct.name })}</span>
                  ))}
                  {edit && (
                    <>
                      <Button size="small" icon="edit" onClick={() => setForm(ct)}>
                        Edit
                      </Button>
                      <Button size="small" variant="quiet" icon="trash" onClick={() => setRemoving(ct)}>
                        Remove
                      </Button>
                    </>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <Dialog open={!!form} onClose={() => setForm(null)} title={form && form !== "new" ? `Edit ${form.name}` : `Add a contact at ${data.client.name}`} size="medium">
        {form && <ContactForm key={form === "new" ? "new" : form.id} clientId={data.client.id} contact={form === "new" ? null : form} onClose={() => setForm(null)} onSaved={refresh} />}
      </Dialog>
      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        title={`Remove ${removing?.name ?? "this contact"}?`}
        body={<p>They stop getting updates from {data.client.name}&apos;s work, and their portal links and sign-ins stop working at once. Messages already sent to them stay in the log.</p>}
        confirmLabel="Remove the contact"
        danger
        busy={busy}
        onConfirm={async () => {
          if (!removing) return;
          setBusy(true);
          try {
            await del(`/studio/clients/${data.client.id}/contacts/${removing.id}`);
            toast(`${removing.name} was removed`);
            setRemoving(null);
            refresh();
          } catch (e) {
            toast(`Couldn't remove ${removing.name}: ${e instanceof Error ? e.message : "something went wrong."}`, "error");
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}
function Flag({ on, yes, no }: { on: boolean; yes: string; no: string }) {
  return (
    <span className="sx-flag" data-on={on || undefined}>
      <Icon name={on ? "check" : "minus"} />
      {on ? yes : no}
    </span>
  );
}
/** A field with its label, an optional "why" line tied to the control, and the server's error. */
function Row({ label, why, error, children, required }: { label: string; why?: ReactNode; error?: string; required?: boolean; children: (id: string, describedBy: string | undefined) => ReactNode }) {
  const id = useId();
  const by = error ? `${id}-e` : why ? `${id}-w` : undefined;
  return (
    <div className="field" data-error={error || undefined}>
      <label htmlFor={id} className="field__label">
        {label}
        {required && <span className="field__req"> (needed)</span>}
      </label>
      {children(id, by)}
      {why && !error && (
        <p id={`${id}-w`} className="field__hint">
          {why}
        </p>
      )}
      {error && (
        <p id={`${id}-e`} className="field__error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
function ContactForm({ clientId, contact, onClose, onSaved }: { clientId: string; contact: ContactView | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [v, setV] = useState<Draft>(() => (contact ? { name: contact.name, title: contact.title, email: contact.email, phone: contact.phone, can_approve: contact.can_approve, portal: contact.portal, notify: contact.notify, digest: contact.digest } : EMPTY));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Draft>(k: K, x: Draft[K]) => setV((cur) => ({ ...cur, [k]: x }));
  const losing = !!contact?.portal && !v.portal;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!v.name.trim()) return setErrors({ name: "Give the contact's name." });
    setBusy(true);
    setErrors({});
    try {
      if (contact) await patch(`/studio/clients/${clientId}/contacts/${contact.id}`, v);
      else await post(`/studio/clients/${clientId}/contacts`, v);
      toast(contact ? `${v.name.trim()} was saved` : `${v.name.trim()} was added`);
      onSaved();
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.field) setErrors({ [err.field]: err.message });
      else setErrors({ form: err instanceof Error ? err.message : "Couldn't save the contact." });
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="sx-form" onSubmit={submit} noValidate>
        <div className="form-grid">
          <Row label="Name" required error={errors.name}>
            {(id, by) => <input id={id} value={v.name} maxLength={120} autoFocus aria-invalid={errors.name ? true : undefined} aria-describedby={by} onChange={(e) => set("name", e.target.value)} />}
          </Row>
          <Row label="Job title" error={errors.title}>
            {(id, by) => <input id={id} value={v.title} maxLength={120} aria-describedby={by} placeholder="e.g. Marketing manager" onChange={(e) => set("title", e.target.value)} />}
          </Row>
          <Row label="Email" error={errors.email}>
            {(id, by) => <input id={id} type="email" autoComplete="off" value={v.email} aria-invalid={errors.email ? true : undefined} aria-describedby={by} onChange={(e) => set("email", e.target.value)} />}
          </Row>
          <Row label="Phone" error={errors.phone} why="A mobile number, for WhatsApp updates.">
            {(id, by) => <input id={id} type="tel" inputMode="tel" value={v.phone} aria-invalid={errors.phone ? true : undefined} aria-describedby={by} placeholder="98450 12345" onChange={(e) => set("phone", e.target.value)} />}
          </Row>
        </div>
        <Check label="Can approve work" checked={v.can_approve} onChange={(x) => set("can_approve", x)} why="They can approve work you send, or ask for changes. Each approval keeps their name, the version and the time." />
        <Check label="Can use the portal" checked={v.portal} onChange={(x) => set("portal", x)} why={losing ? "Turning this off stops their portal links and sign-ins at once." : "Only people you invite see the portal. Turning this off later stops their links and sign-ins at once."} />
        <div className="form-grid">
          <Row label="How we contact them" error={errors.notify} why="Where their updates, approvals and portal links go.">
            {(id, by) => (
              <select id={id} value={v.notify} aria-describedby={by} onChange={(e) => set("notify", e.target.value as Draft["notify"])}>
                {NOTIFY_CHANNELS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            )}
          </Row>
          <Row label="Updates" error={errors.digest} why={v.notify === "none" ? "They get no messages, so this doesn't apply." : "Once a day puts everything from that day in one message."}>
            {(id, by) => (
              <select id={id} value={v.digest} disabled={v.notify === "none"} aria-describedby={by} onChange={(e) => set("digest", e.target.value as Draft["digest"])}>
                {DIGEST_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            )}
          </Row>
        </div>
        {errors.form && (
          <p className="field__error" role="alert">
            {errors.form}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={busy}>
            {contact ? "Save the contact" : "Add the contact"}
          </Button>
        </div>
      </form>
  );
}
function Check({ label, checked, onChange, why }: { label: string; checked: boolean; onChange: (v: boolean) => void; why: string }) {
  const id = useId();
  return (
    <div className="field sx-check">
      <label className="check">
        <input type="checkbox" checked={checked} aria-describedby={`${id}-w`} onChange={(e) => onChange(e.target.checked)} />
        <span>{label}</span>
      </label>
      <p id={`${id}-w`} className="field__hint">
        {why}
      </p>
    </div>
  );
}
