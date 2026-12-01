// Event OS's website parts, shared by its widgets, cards, screens and the
// customer's page: lakh figures, the latest card of a type in the
// conversation, the facts the assistant has gathered, the month calendar of
// booked days, the budget split, the mood board and the enquiry form
// (POST /api/public/enquiry). A planner checks every proposal before it
// reaches the customer, and the copy says so where it matters.

import { useState } from "react";
import { EVENT_TYPES } from "../../../../shared/products/events/entities.ts";
import type { EnquiryPrefill, PlanCard, SiteTheme } from "../../../../shared/products/events/site.ts";
import type { CardType, LeadCard, SiteAction } from "../../../../shared/site.ts";
import { formatDate } from "../../../../shared/dates.ts";
import { moneyShort } from "../../../../shared/format.ts";
import { post } from "../../../lib/api.ts";
import { useAssistantState } from "../../../site/assistant/context.tsx";
import { Fine, formError, FormProblem, Honeypot, NamePhone, type FormError } from "../../../site/cards/forms.tsx";
import { CardList } from "../../../site/cards/view.tsx";
import { useSiteDataMaybe } from "../../../site/data.tsx";
import { Icon } from "../../../site/icons.tsx";
import { Btn, cx, Field } from "../../../site/kit.tsx";
import type { CardOf } from "../../../site/registry.ts";

/** "₹11.9 lakh" from paise. */
export const lakh = (paise: number) => moneyShort(paise);

/** "Sun 14 Feb". */
export const dayShort = (date: string) => formatDate(date, { weekday: true, noYear: true });
/** "Sunday 14 February". */
export const dayLong = (date: string) => formatDate(date, { weekday: true, noYear: true, long: true });

/** The latest card of a type in the conversation, or null before there is one. */
export function useLatestCard<T extends CardType>(type: T): CardOf<T> | null {
  const { messages } = useAssistantState();
  for (let i = messages.length - 1; i >= 0; i--) {
    const c = messages[i]!.cards?.find((k) => k.type === type);
    if (c) return c as CardOf<T>;
  }
  return null;
}

export const NO_FACTS: EnquiryPrefill = { event_type: null, date: null, city: null, guests: null, budget: null, functions: [], message: "" };

const enquiryOf = (actions: SiteAction[] | undefined) => actions?.find((a): a is SiteAction & { kind: "enquiry" } => a.kind === "enquiry") ?? null;

/** What the assistant has worked out so far (the enquiry actions on its cards, the latest winning), for "Get a proposal" outside the conversation. */
export function useFacts(): EnquiryPrefill {
  const { messages } = useAssistantState();
  const f: EnquiryPrefill = { ...NO_FACTS, functions: [] };
  for (const m of messages)
    for (const c of m.cards ?? []) {
      const a = enquiryOf((c as { actions?: SiteAction[] }).actions);
      if (!a) continue;
      const x = a.facts;
      f.event_type = x.event_type ?? f.event_type;
      f.date = x.date ?? f.date;
      f.city = x.city ?? f.city;
      f.guests = x.guests ?? f.guests;
      f.budget = x.budget ?? f.budget;
      if (x.functions.length) f.functions = x.functions;
      if (x.message) f.message = x.message;
    }
  return f;
}

/** The facts on a card's own "Get a proposal" action, or none. */
export const factsOf = (actions: SiteAction[] | undefined): EnquiryPrefill => enquiryOf(actions)?.facts ?? NO_FACTS;

// ---------- The month calendar ----------

const WD = ["M", "T", "W", "T", "F", "S", "S"];
const WD_LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const pad = (n: number) => String(n).padStart(2, "0");

/** "2027-02" a number of months after "2026-12". */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

export const monthLabel = (month: string) => formatDate(`${month}-01`, { long: true }).replace(/^1 /, "");

/** A month of days from Monday: booked days crossed out, past days quiet, free days to pick. */
export function Month({ month, booked, today, picked, onPick }: { month: string; booked: Set<string>; today: string; picked: string | null; onPick: (date: string) => void }) {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const first = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return (
    <div className="month" role="group" aria-label={monthLabel(month)}>
      {WD.map((d, i) => (
        <span key={`wd${i}`} className="month__wd" aria-hidden="true" title={WD_LONG[i]}>
          {d}
        </span>
      ))}
      {Array.from({ length: first }, (_, i) => (
        <span key={`b${i}`} aria-hidden="true" />
      ))}
      {Array.from({ length: days }, (_, i) => {
        const n = i + 1;
        const date = `${month}-${pad(n)}`;
        const long = dayLong(date);
        // Words for screen readers beside the number (a plain span can't carry a label).
        if (date < today)
          return (
            <span key={date} className="month__d is-past">
              <span aria-hidden="true">{n}</span>
              <span className="sr-only">{long}, past</span>
            </span>
          );
        if (booked.has(date))
          return (
            <span key={date} className="month__d is-booked">
              <span aria-hidden="true">{n}</span>
              <span className="sr-only">{long}, booked</span>
            </span>
          );
        return (
          <button key={date} type="button" className="month__d" aria-pressed={picked === date} aria-label={long} onClick={() => onPick(date)}>
            {n}
          </button>
        );
      })}
    </div>
  );
}

// ---------- The budget split ----------

/** A category's colour: six brand companions, then striped ones (site.css), so no two look the same. */
const barOf = (i: number) => (i < 6 ? `var(--bar-${i + 1})` : `var(--bar-x${((i - 6) % 3) + 1})`);

/** The stacked bar and its legend: each category's share of the plan. */
export function Split({ split, label }: { split: PlanCard["split"]; label: string }) {
  const parts = split.filter((s) => s.amount > 0);
  return (
    <>
      <div className="stack" aria-hidden="true">
        {parts.map((s, i) => (
          <i key={s.category} style={{ flex: s.amount, ["--bar" as string]: barOf(i) }} />
        ))}
      </div>
      <ul className="legend" aria-label={label}>
        {parts.map((s, i) => (
          <li key={s.category}>
            <i style={{ ["--bar" as string]: barOf(i) }} />
            <span>{s.label}</span>
            <b>{lakh(s.amount)}</b>
          </li>
        ))}
      </ul>
    </>
  );
}

// ---------- The mood board ----------

/** A theme's colours and its décor lines. */
export function Mood({ theme }: { theme: Pick<SiteTheme, "name" | "palette" | "lines"> }) {
  return (
    <>
      <div className="palette" role="img" aria-label={`${theme.name}: ${theme.palette.length} colours`}>
        {theme.palette.map((c, i) => (
          <span key={`${c}-${i}`} style={{ ["--sw" as string]: c }} />
        ))}
      </div>
      <ul className="mood__lines">
        {theme.lines.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
    </>
  );
}

// ---------- The enquiry form ----------

const typeLabel = (v: string | null) => EVENT_TYPES.find((t) => t.value === v)?.label ?? v ?? "";

/**
 * "Get a proposal": name and mobile, the event as far as the assistant has
 * it (type, date, city, guests, editable), then POST /api/public/enquiry
 * with the budget and functions it worked out. Replaces itself with the
 * confirmation.
 */
export function EnquiryForm({ facts, title, text, button }: { facts: EnquiryPrefill; title?: string; text?: string; button?: string }) {
  const data = useSiteDataMaybe();
  const today = data?.site.today ?? "";
  const cities = data?.site.events?.cities ?? [];
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [type, setType] = useState(facts.event_type ?? "");
  const [date, setDate] = useState(facts.date && facts.date >= today ? facts.date : "");
  const [city, setCity] = useState(facts.city ?? "");
  const [guests, setGuests] = useState(facts.guests ? String(facts.guests) : "");
  const [note, setNote] = useState("");
  const [hp, setHp] = useState("");
  const [error, setError] = useState<FormError | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<LeadCard | null>(null);
  if (done)
    return (
      <>
        <CardList cards={[done]} />
        <Fine icon="shield">A planner checks every proposal before it reaches you.</Fine>
      </>
    );
  const known = [facts.budget ? `a budget of ${lakh(facts.budget)}` : "", facts.functions.length ? facts.functions.join(", ") : ""].filter(Boolean);
  return (
    <form
      className="answer-card enquiry"
      onSubmit={async (e) => {
        e.preventDefault();
        setSending(true);
        setError(null);
        try {
          const r = await post<{ ok: true; card: LeadCard }>("/public/enquiry", {
            name: name.trim(),
            phone: phone.trim(),
            ...(type ? { event_type: type } : {}),
            ...(date ? { date } : {}),
            city: city.trim(),
            ...(guests ? { guests: Math.round(Number(guests)) } : {}),
            ...(facts.budget ? { budget: facts.budget } : {}),
            functions: facts.functions,
            message: [facts.message, note.trim()].filter(Boolean).join("\n"),
            website: hp,
          });
          setDone(r.card);
        } catch (err) {
          setError(formError(err));
        } finally {
          setSending(false);
        }
      }}
    >
      <p className="answer-card__title">{title ?? "Get a proposal"}</p>
      <p className="answer-card__sub">{text ?? "Leave your name and number. A planner calls you today and puts a proposal together from our own prices."}</p>
      <NamePhone name={name} phone={phone} setName={setName} setPhone={setPhone} error={error} />
      <div className="fields fields--2">
        <Field label="Occasion">
          {(id) => (
            <select className="input" id={id} value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">Not sure yet</option>
              {EVENT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Date" error={error?.field === "date" ? error.text : null}>
          {(id, d) => <input className="input" id={id} type="date" min={today || undefined} value={date} onChange={(e) => setDate(e.target.value)} aria-describedby={d} />}
        </Field>
        <Field label="City">
          {(id) => (
            <>
              <input className="input" id={id} list={`${id}-cities`} autoComplete="off" maxLength={80} value={city} onChange={(e) => setCity(e.target.value)} />
              <datalist id={`${id}-cities`}>
                {cities.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </>
          )}
        </Field>
        <Field label="Guests, roughly" error={error?.field === "guests" ? error.text : null}>
          {(id, d) => <input className="input" id={id} type="number" inputMode="numeric" min={1} max={100000} step={1} value={guests} onChange={(e) => setGuests(e.target.value)} aria-describedby={d} />}
        </Field>
      </div>
      {known.length > 0 && (
        <p className="answer-card__sub enquiry__known">
          <Icon name="list" />
          <span>From your plan: {known.join("; ")}.</span>
        </p>
      )}
      <Field label="Anything else (optional)">
        {(id) => <textarea className="input enquiry__note" id={id} rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />}
      </Field>
      <Honeypot value={hp} onChange={setHp} />
      <FormProblem error={error} />
      <Btn type="submit" variant="primary" block busy={sending} icon="doc">
        {sending ? "Sending" : (button ?? "Ask for a proposal")}
      </Btn>
      <Fine icon="shield">A planner checks every proposal before it reaches you. Only the team sees your number.</Fine>
    </form>
  );
}

/** Opens the enquiry form in the conversation. */
export const enquiryAnswer = (facts: EnquiryPrefill, you = "Get a proposal", title?: string, text?: string) => ({ you, body: <EnquiryForm facts={facts} title={title} text={text} /> });

export { cx, typeLabel };
