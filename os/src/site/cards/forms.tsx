// The short forms that open in the conversation: "Ask us to call you" (a
// lead: name and mobile, POST /api/public/site/lead) and "Get my page" (a
// mobile number, POST /api/public/me/link). Each replaces itself with what
// happened. The clinic core's booking form is in src/site/clinic/.

import { useState, type ReactNode } from "react";
import type { SiteAction, SiteAnswer } from "../../../shared/site.ts";
import { ApiError, problem, requestMeLink, sendLead } from "../api.ts";
import { useSiteDataMaybe } from "../data.tsx";
import { Icon } from "../icons.tsx";
import { Btn, Field } from "../kit.tsx";
import type { ActionOf } from "../registry.ts";
import { CardList, Paras } from "./view.tsx";

/** A hidden field people leave empty and form-filling robots don't (the Worker ignores a filled one). */
export function Honeypot({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="hp" aria-hidden="true">
      <label>
        Leave this empty
        <input tabIndex={-1} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
      </label>
    </div>
  );
}

/** A form's error: on a field ("name", "phone") or the whole form. */
export interface FormError {
  field: string | null;
  text: string;
}
export const formError = (e: unknown): FormError => ({ field: e instanceof ApiError ? e.field : null, text: problem(e) });

/** The sentence under a form saying what happens with the number. */
export function Fine({ icon = "lock", children }: { icon?: "lock" | "wa" | "shield"; children: ReactNode }) {
  return (
    <p className="answer-card__fine">
      <Icon name={icon} />
      <span>{children}</span>
    </p>
  );
}

/** Name and mobile: the fields most forms need. */
export function NamePhone({ name, phone, setName, setPhone, error, nameLabel = "Your name" }: { name: string; phone: string; setName: (v: string) => void; setPhone: (v: string) => void; error: FormError | null; nameLabel?: string }) {
  return (
    <div className="fields fields--2">
      <Field label={nameLabel} error={error?.field === "name" ? error.text : null}>
        {(id, d) => <input className="input" id={id} autoComplete="name" required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={error?.field === "name" || undefined} aria-describedby={d} />}
      </Field>
      <Field label="Mobile" error={error?.field === "phone" ? error.text : null}>
        {(id, d) => <input className="input" id={id} type="tel" inputMode="tel" autoComplete="tel" placeholder="+91" required value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={error?.field === "phone" || undefined} aria-describedby={d} />}
      </Field>
    </div>
  );
}

/** A whole-form error, said out loud. */
export const FormProblem = ({ error }: { error: FormError | null }) =>
  error && !["name", "phone"].includes(error.field ?? "") ? (
    <p className="form__err" role="alert">
      {error.text}
    </p>
  ) : null;

/** "Ask us to call you": a person calls back about what the visitor asked. */
export function LeadForm({ action, title, text }: { action: ActionOf<"lead">; title?: string; text?: string }) {
  const data = useSiteDataMaybe();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [hp, setHp] = useState("");
  const [error, setError] = useState<FormError | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<SiteAnswer | null>(null);
  if (done) return done.cards.length ? <CardList cards={done.cards} /> : <Paras text={done.reply} />;
  const who = data?.site.brand.short || data?.site.brand.name || "we";
  return (
    <form
      className="answer-card"
      onSubmit={async (e) => {
        e.preventDefault();
        setSending(true);
        setError(null);
        try {
          setDone(await sendLead({ kind: action.lead, name: name.trim(), phone: phone.trim(), message: action.message, details: action.details, website: hp }));
        } catch (err) {
          setError(formError(err));
        } finally {
          setSending(false);
        }
      }}
    >
      <p className="answer-card__title">{title ?? action.label}</p>
      <p className="answer-card__sub">{text ?? `Leave your name and number, and someone from ${who} will call you back.`}</p>
      <NamePhone name={name} phone={phone} setName={setName} setPhone={setPhone} error={error} />
      <Honeypot value={hp} onChange={setHp} />
      <FormProblem error={error} />
      <Btn type="submit" variant="primary" block busy={sending}>
        {sending ? "Sending" : "Ask for a call back"}
      </Btn>
      <Fine>Only the team sees your number, to call you back.</Fine>
    </form>
  );
}

/** "Get my page": a private link to their own page, sent to their WhatsApp. */
export function MeLinkForm({ intro }: { intro?: string }) {
  const [phone, setPhone] = useState("");
  const [hp, setHp] = useState("");
  const [error, setError] = useState<FormError | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<{ message: string; links: string[] } | null>(null);
  if (done)
    return (
      <div className="answer-card" role="status">
        <p className="answer-card__title">
          <Icon name="wa" />
          Check your WhatsApp
        </p>
        <p className="answer-card__sub">{done.message}</p>
        {done.links.length > 0 && (
          <>
            <p className="answer-card__sub">This is a demo, so there's no real WhatsApp: the page opens from here instead.</p>
            <div className="msg__acts">
              {done.links.map((l, i) => (
                <a key={l} className="btn btn--primary btn--sm" href={l}>
                  <Icon name="user" />
                  {done.links.length > 1 ? `Open page ${i + 1} of ${done.links.length}` : "Open your page"}
                </a>
              ))}
            </div>
          </>
        )}
      </div>
    );
  return (
    <form
      className="answer-card"
      onSubmit={async (e) => {
        e.preventDefault();
        setSending(true);
        setError(null);
        try {
          const r = await requestMeLink(phone.trim(), hp);
          setDone({ message: r.message, links: r.links?.length ? r.links : r.link ? [r.link] : [] });
        } catch (err) {
          setError(formError(err));
        } finally {
          setSending(false);
        }
      }}
    >
      <p className="answer-card__title">Your own page</p>
      <p className="answer-card__sub">{intro ?? "Your visits, bills and records with us, on one private page. Enter the mobile number we have for you and we'll send the link on WhatsApp."}</p>
      <Field label="Mobile" error={error?.field === "phone" ? error.text : null}>
        {(id, d) => <input className="input" id={id} type="tel" inputMode="tel" autoComplete="tel" placeholder="+91" required value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={error?.field === "phone" || undefined} aria-describedby={d} />}
      </Field>
      <Honeypot value={hp} onChange={setHp} />
      <FormProblem error={error} />
      <Btn type="submit" variant="primary" block busy={sending} icon="wa">
        {sending ? "Sending" : "Send me the link"}
      </Btn>
      <Fine>The link goes only to a number on our records, and stops working after 30 days.</Fine>
    </form>
  );
}

/** Opens a lead form in the conversation (the "lead" action, and "A person"'s call back). */
export const leadAnswer = (a: SiteAction & { kind: "lead" }) => ({ you: a.label, body: <LeadForm action={a} /> });
