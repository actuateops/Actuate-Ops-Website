// Dental OS's cards in the assistant's answers (shared/products/dental/site.ts):
// prices, an estimate slip with the crown choice, a treatment in plain words
// (with its Hindi line), which dentist to see, urgent care, a photo for the
// dentist, aftercare and treatment plans. And its actions: "Send a photo"
// (the upload form, then POST /api/public/site/photo) and "Get an estimate"
// (POST /api/public/site/estimate). Nothing here diagnoses: the API's notes
// say the dentist decides after looking.

import { useId, useState, type ReactNode } from "react";
import type { AftercareCard, DentistCard, EstimateCard, ExplainCard, PhotoCard, PlansCard, PriceCard, TreatmentPlan, UrgentCard } from "../../../../shared/products/dental/site.ts";
import { money } from "../../../../shared/format.ts";
import { PHOTO_TYPES, SITE_LIMITS, type SiteAnswer } from "../../../../shared/site.ts";
import { post, upload } from "../../../lib/api.ts";
import { Fine, FormProblem, formError, Honeypot, NamePhone, type FormError } from "../../../site/cards/forms.tsx";
import { useAssistantState } from "../../../site/assistant/context.tsx";
import { Actions, Paras } from "../../../site/cards/view.tsx";
import { Icon } from "../../../site/icons.tsx";
import { Avatar, Btn, Chip, Field, Note, Progress, Tag } from "../../../site/kit.tsx";
import type { ActionHandlers, CardProps, CardRenderers } from "../../../site/registry.ts";

// ---------- Prices ----------

function Price({ card }: CardProps<PriceCard>) {
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>From the price list</span>
      </p>
      <p className="answer-card__title">{card.title}</p>
      <ul className="prices">
        {card.items.map((i) => (
          <li key={i.id}>
            <span className="p-name">
              {i.name}
              <small>{[i.duration_label, i.tax ? i.tax_label : ""].filter(Boolean).join(", ")}</small>
            </span>
            <span className="p-amt">{i.price_label}</span>
          </li>
        ))}
      </ul>
      {card.range && card.items.length > 1 && <p className="answer-card__sub">From {card.range.label}, depending on the option.</p>}
      {card.note && <p className="answer-card__sub">{card.note}</p>}
      <Actions actions={card.actions} />
    </div>
  );
}

// ---------- The estimate slip ----------

/** The total with the options picked (the first of each line until one is chosen). */
function totalWith(card: EstimateCard, picked: Record<string, string>) {
  let total = 0;
  for (const l of card.lines) {
    const alt = l.alternatives.find((a) => a.treatment_id === picked[l.treatment_id]);
    const price = alt ? alt.price : l.price;
    total += price + Math.round((price * l.tax) / 100);
  }
  return total;
}

/** "₹14,500 to ₹19,500" with the "to" set smaller, as on the mock's slip. */
function Range({ low, high }: { low: number; high: number }) {
  return (
    <>
      {money(low)}
      <span className="to">to</span>
      {money(high)}
    </>
  );
}

/**
 * The estimate as a receipt: each line, a choice where there are options
 * (zirconia or metal-ceramic), the total or the range, and the notes.
 */
export function EstimateSlip({ card, foot, className, ranged = false }: { card: EstimateCard; foot?: ReactNode; className?: string; ranged?: boolean }) {
  const [choice, setPicked] = useState<Record<string, string>>({});
  const id = useId();
  const choices = card.lines.filter((l) => l.alternatives.length);
  // Without a range, the API's total is for each line's own option: that one starts ticked.
  const picked: Record<string, string> = card.range || ranged ? choice : { ...Object.fromEntries(choices.map((l) => [l.treatment_id, l.treatment_id])), ...choice };
  const allPicked = choices.every((l) => picked[l.treatment_id]);
  const total = totalWith(card, picked);
  // Cheapest to dearest over the options (the API's range, else worked out from the lines).
  const withTax = (p: number, tax: number) => p + Math.round((p * tax) / 100);
  const low = card.lines.reduce((s, l) => s + withTax(Math.min(l.price, ...l.alternatives.map((o) => o.price)), l.tax), 0);
  const high = card.lines.reduce((s, l) => s + withTax(Math.max(l.price, ...l.alternatives.map((o) => o.price)), l.tax), 0);
  // The API gives no range when an option was picked by name; the estimate screen (ranged) shows one until a crown is chosen.
  const range = card.range ?? (ranged && high > low ? { low, high } : null);
  /** "a crown" for a line with options of crown; else its own name. */
  const named = (l: EstimateCard["lines"][number], first: boolean) => (l.alternatives.length && /crown/i.test(l.name) ? (first ? "A crown" : "a crown") : first ? l.name : l.name.replace(/^\w/, (c) => c.toLowerCase()));
  const title = card.lines.length ? card.lines.map((l, i) => named(l, i === 0)).join(", then ") : card.title;
  return (
    <section className={`slip ${className ?? ""}`} aria-labelledby={`${id}-t`}>
      <p className="slip__k mono">
        <span className="ai-tag">
          <Icon name="spark" />
          Estimate from the price list
        </span>
        {card.tooth && <span>Tooth {card.tooth.number}</span>}
      </p>
      <h3 className="slip__title" id={`${id}-t`}>
        {title}
      </h3>
      <div className="slip__lines">
        {card.lines.map((l, i) =>
          l.alternatives.length ? (
            <fieldset key={l.treatment_id} className="crowns">
              <legend className="slip__then">{i ? `Then ${/crown/i.test(l.name) ? "a crown" : "one of these"}, one of` : "One of"}</legend>
              {[{ treatment_id: l.treatment_id, name: l.name, price: l.price, price_label: l.price_label }, ...l.alternatives]
                .sort((a, b) => b.price - a.price)
                .map((o) => (
                  <label key={o.treatment_id} className="crown">
                    <input type="radio" name={`${id}-${l.treatment_id}`} value={o.treatment_id} checked={picked[l.treatment_id] === o.treatment_id} onChange={() => setPicked({ ...picked, [l.treatment_id]: o.treatment_id })} />
                    <span className="crown__name">{o.name}</span>
                    <span className="crown__amt">{o.price_label}</span>
                  </label>
                ))}
            </fieldset>
          ) : (
            <p key={l.treatment_id} className="slip__line">
              <span>{l.name}</span>
              <span className="slip__amt">{l.price_label}</span>
            </p>
          ),
        )}
      </div>
      {card.lines.length > 0 && (
        <div className="slip__total">
          <p className="slip__about">{["About", card.visits_label ? `over ${card.visits_label.replace(/^About /i, "").toLowerCase()}` : ""].filter(Boolean).join(", ")}</p>
          <p className="slip__range">{range && !allPicked ? <Range low={range.low} high={range.high} /> : money(total)}</p>
          {choices.length > 0 && (
            <p className="slip__pick" aria-live="polite">
              {allPicked ? `With the ${/crown/i.test(choices[0]!.name) ? "crown" : "option"} ticked${card.tax.amount ? ", including GST" : ""}` : `Pick ${/crown/i.test(choices[0]!.name) ? "a crown" : "an option"} to see one total`}
            </p>
          )}
          {!choices.length && card.tax.amount > 0 && <p className="slip__pick">Including {card.tax.label} GST</p>}
        </div>
      )}
      {card.notes.map((n) => (
        <p key={n} className="slip__fine">
          {n}
        </p>
      ))}
      {foot ?? <Actions actions={card.actions} />}
    </section>
  );
}

function Estimate({ card }: CardProps<EstimateCard>) {
  if (!card.lines.length && card.tooth)
    return (
      <div className="answer-card">
        <p className="answer-card__k mono">
          <span>Tooth {card.tooth.number}</span>
        </p>
        <p className="answer-card__title">{card.title}</p>
        <ul className="prices">
          {card.tooth.usual.map((u) => (
            <li key={u.treatment_id}>
              <span className="p-name">{u.name}</span>
              <span className="p-amt">{u.price_label}</span>
            </li>
          ))}
        </ul>
        {card.notes.map((n) => (
          <p key={n} className="answer-card__sub">
            {n}
          </p>
        ))}
        <Actions actions={card.actions} />
      </div>
    );
  return <EstimateSlip card={card} className="slip--answer" />;
}

// ---------- In plain words ----------

/** A treatment explained, its Hindi line a tap away. */
export function ExplainBody({ card }: { card: ExplainCard }) {
  // The answer above already says it in the conversation's language: the card offers the other one.
  const inHindi = useAssistantState().lang === "hi" && !!card.hi;
  const [other, setOther] = useState(false);
  return (
    <>
      <p className="answer-card__k mono">
        <span>In plain words</span>
        <span>{card.category_label}</span>
      </p>
      <p className="answer-card__title">{card.title}</p>
      {inHindi ? (
        other ? (
          <div className="answer-card__sub explain__text" lang="en">
            <Paras text={card.text} />
          </div>
        ) : (
          <div className="msg__acts">
            <Chip icon="globe" lang="en" onClick={() => setOther(true)}>
              Read it in English
            </Chip>
          </div>
        )
      ) : card.hi ? (
        other ? (
          <p className="explain__hi" lang="hi">
            {card.hi}
          </p>
        ) : (
          <div className="msg__acts">
            <Chip icon="globe" onClick={() => setOther(true)}>
              Explain in Hindi
            </Chip>
          </div>
        )
      ) : null}
      {card.treatments.length > 0 && (
        <ul className="prices">
          {card.treatments.map((t) => (
            <li key={t.id}>
              <span className="p-name">{t.name}</span>
              <span className="p-amt">{t.price_label}</span>
            </li>
          ))}
        </ul>
      )}
      <Note>General information, not a diagnosis. The dentist looks first and tells you what, if anything, is needed.</Note>
    </>
  );
}

function Explain({ card }: CardProps<ExplainCard>) {
  return (
    <div className="answer-card">
      <ExplainBody card={card} />
      <Actions actions={card.actions} />
    </div>
  );
}

// ---------- Which dentist ----------

function Dentist({ card }: CardProps<DentistCard>) {
  return (
    <div className="answer-card">
      <div className="dentist-card">
        <Avatar name={card.name} tone="b" size="lg" />
        <div>
          <p className="answer-card__title">{card.name}</p>
          <p className="answer-card__sub">{[card.specialty_label, card.kind === "visiting" && card.days_label ? `visits ${card.days_label.replace(/^\w/, (c) => c.toLowerCase())}` : ""].filter(Boolean).join(", ")}</p>
        </div>
      </div>
      {card.visit && (
        <p className="dentist-card__visit">
          <Icon name="cal" />
          <span>
            {card.visit.name}, {card.visit.duration_label}, {card.visit.price_label}
            {card.next && (
              <>
                . Next free <b>{card.next.label.replace(/^\w/, (c) => c.toLowerCase())}</b>
              </>
            )}
          </span>
        </p>
      )}
      {card.note && <Note icon="stethoscope">{card.note}</Note>}
      <Actions actions={card.actions} />
    </div>
  );
}

// ---------- Urgent ----------

function Urgent({ card }: CardProps<UrgentCard>) {
  return (
    <div className="urgent" role="alert">
      <p className="urgent__title">
        <Icon name="alert" />
        {card.title}
      </p>
      <Paras text={card.text} />
      {card.reasons.length > 0 && (
        <p className="urgent__why">
          {card.reasons.map((r) => (
            <Tag key={r} tone="warn">
              {r}
            </Tag>
          ))}
        </p>
      )}
      {card.contact.call && (
        <Btn href={card.contact.call} variant="alert" block icon="phone">
          Call {card.contact.phone_label}
        </Btn>
      )}
      {card.earliest && (
        <p>
          The earliest free time is <b>{card.earliest.label.replace(/^\w/, (c) => c.toLowerCase())}</b> with {card.earliest.dentist}.
        </p>
      )}
      {card.note && <p className="urgent__note">{card.note}</p>}
      <Actions actions={card.actions.filter((a) => a.kind !== "call")} />
    </div>
  );
}

// ---------- A photo for the dentist ----------

const MB = (b: number) => `${Math.round(b / (1024 * 1024))} MB`;

/** The upload: a photo, their name and mobile, a note; the dentist replies on WhatsApp. Never a diagnosis. */
export function PhotoForm({ card }: { card?: PhotoCard }) {
  const accept = card?.accept ?? [...PHOTO_TYPES];
  const max = card?.max_bytes ?? SITE_LIMITS.photoBytes;
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [hp, setHp] = useState("");
  const [error, setError] = useState<FormError | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<SiteAnswer | null>(null);
  if (done) {
    const sent = done.cards?.find((c): c is PhotoCard => c.type === "photo");
    return <PhotoSent title={sent?.title ?? "Photo sent"} text={sent?.text ?? done.reply} />;
  }
  return (
    <form
      className="answer-card"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!file) return setError({ field: "file", text: "Choose a photo." });
        if (file.size > max) return setError({ field: "file", text: `That photo is larger than ${MB(max)}.` });
        setSending(true);
        setError(null);
        const form = new FormData();
        form.set("file", file);
        form.set("name", name.trim());
        form.set("phone", phone.trim());
        form.set("note", note.trim());
        form.set("website", hp);
        try {
          setDone(await upload<SiteAnswer>("/public/site/photo", form));
        } catch (err) {
          setError(formError(err));
        } finally {
          setSending(false);
        }
      }}
    >
      <p className="answer-card__title">{card?.title ?? "Send a photo to the dentist"}</p>
      <p className="answer-card__sub">{card?.text ?? "A dentist looks and replies on WhatsApp. It isn't a diagnosis: if it needs a closer look, they'll suggest a visit."}</p>
      <Field label="Photo" hint={`A JPEG, PNG or WebP picture, up to ${MB(max)}.`} error={error?.field === "file" ? error.text : null}>
        {(id, d) => <input className="input input--file" id={id} type="file" accept={accept.join(",")} required onChange={(e) => setFile(e.target.files?.[0] ?? null)} aria-describedby={d} aria-invalid={error?.field === "file" || undefined} />}
      </Field>
      <NamePhone name={name} phone={phone} setName={setName} setPhone={setPhone} error={error} />
      <Field label="What's bothering you (optional)">{(id) => <textarea className="input input--area" id={id} rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
      <Honeypot value={hp} onChange={setHp} />
      <FormProblem error={error?.field === "file" ? null : error} />
      <Btn type="submit" variant="primary" block busy={sending} icon="camera">
        {sending ? "Sending" : "Send the photo"}
      </Btn>
      <Fine icon="wa">The dentist replies on WhatsApp. Your photo is seen only by the clinic.</Fine>
    </form>
  );
}

function PhotoSent({ title, text }: { title: string; text: string }) {
  return (
    <div className="answer-card" role="status">
      <p className="answer-card__title">
        <Icon name="check" />
        {title}
      </p>
      <p className="answer-card__sub">{text}</p>
    </div>
  );
}

function Photo({ card }: CardProps<PhotoCard>) {
  const [open, setOpen] = useState(false);
  if (card.state === "sent") return <PhotoSent title={card.title} text={card.text} />;
  if (open) return <PhotoForm card={card} />;
  return (
    <div className="answer-card">
      <p className="answer-card__title">
        <Icon name="camera" />
        {card.title}
      </p>
      <p className="answer-card__sub">{card.text}</p>
      <div className="msg__acts">
        <Chip icon="camera" onClick={() => setOpen(true)}>
          Send a photo to the dentist
        </Chip>
      </div>
    </div>
  );
}

// ---------- Aftercare ----------

export function AftercareNotes({ items }: { items: AftercareCard["items"] }) {
  return (
    <div className="care">
      {items.map((i) => (
        <div key={i.category} className="care__item">
          <p className="care__k">{i.category_label}</p>
          <ul className="notes">
            {i.text
              .split(/(?<=\.)\s+(?=[A-Z])/)
              .filter(Boolean)
              .map((s) => (
                <li key={s} className="note">
                  <Icon name="check" />
                  <span>{s}</span>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function Aftercare({ card }: CardProps<AftercareCard>) {
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>From the clinic's aftercare notes</span>
      </p>
      <AftercareNotes items={card.items} />
      {card.contact_note && (
        <p className="note note--call">
          <Icon name="phone" />
          <span>{card.contact_note}</span>
        </p>
      )}
      <Actions actions={card.actions} />
    </div>
  );
}

// ---------- Treatment plans ----------

/** A plan's steps, done and next, with its progress. */
export function PlanSteps({ plan }: { plan: TreatmentPlan }) {
  const next = plan.items.findIndex((i) => !i.done);
  return (
    <>
      <ol className="plan">
        {plan.items.map((i, n) => (
          <li key={n} className={`plan__step${i.done ? " is-done" : n === next ? " is-next" : ""}`}>
            <span className="plan__mark" aria-hidden="true">
              {i.done ? <Icon name="check" /> : n + 1}
            </span>
            <div>
              <p className="plan__name">{i.desc}</p>
              <p className="plan__sub">{[i.tooth ? `Tooth ${i.tooth}` : "", i.visit ? `visit ${i.visit}` : "", i.price_label].filter(Boolean).join(", ").replace(/^\w/, (c) => c.toUpperCase())}</p>
            </div>
            {i.done ? (
              <Tag tone="ok">Done</Tag>
            ) : n === next ? (
              <Tag tone="accent">Next</Tag>
            ) : (
              <span className="sr-only">To do</span>
            )}
          </li>
        ))}
      </ol>
      <div className="plan__progress">
        <p className="progress-k">
          <span>
            {plan.done} of {plan.total} {plan.total === 1 ? "step" : "steps"} done
          </span>
          <span>{[plan.estimate.label, plan.discount ? `${plan.discount.label} off` : ""].filter(Boolean).join(", ")}</span>
        </p>
        <Progress value={plan.progress} />
      </div>
    </>
  );
}

function Plans({ card }: CardProps<PlansCard>) {
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>Your treatment {card.items.length === 1 ? "plan" : "plans"}</span>
      </p>
      {card.items.length ? (
        card.items.map((p) => (
          <div key={p.id} className="plan-box">
            <p className="answer-card__title">
              {p.title} <Tag>{p.status_label}</Tag>
            </p>
            <PlanSteps plan={p} />
          </div>
        ))
      ) : (
        <p className="answer-card__sub">No treatment plan yet.</p>
      )}
    </div>
  );
}

export const DENTAL_CARDS: CardRenderers = {
  price: Price,
  estimate: Estimate,
  explain: Explain,
  dentist: Dentist,
  urgent: Urgent,
  photo: Photo,
  aftercare: Aftercare,
  plans: Plans,
};

/** POST /api/public/site/estimate: the answer, with its slip. */
export const estimate = (b: { treatment_ids?: string[]; tooth?: string; text?: string }) => post<SiteAnswer>("/public/site/estimate", b);

export const DENTAL_ACTIONS: ActionHandlers = {
  photo: {
    icon: "camera",
    run: (a, x) => x.assistant.say({ you: a.label, body: <PhotoForm /> }),
  },
  estimate: {
    icon: "tag",
    run: (a, x) => x.assistant.run({ you: a.label, src: "From the price list" }, () => estimate({ treatment_ids: a.treatment_ids })),
  },
};
