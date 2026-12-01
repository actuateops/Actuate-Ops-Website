// Pieces Dance OS's widgets, cards and screens share: the studio's live
// block, a batch as a row, each style's colour, the time as split-flap
// tiles, and the two forms that open in the conversation: the free trial
// (POST /api/public/site/trial) and the choreography enquiry
// (POST /api/public/site/choreo). Every figure comes from the API.

import { useState } from "react";
import type { DanceBatchSummary, DanceChoreoFacts, DanceSessionItem, DanceTrialPick, SiteDance } from "../../../../shared/products/dance/site.ts";
import type { CardType, SiteAnswer } from "../../../../shared/site.ts";
import { formatTime } from "../../../../shared/dates.ts";
import { post } from "../../../lib/api.ts";
import { useAssistantState } from "../../../site/assistant/context.tsx";
import { Fine, FormProblem, formError, Honeypot, NamePhone, type FormError } from "../../../site/cards/forms.tsx";
import { CardList } from "../../../site/cards/view.tsx";
import { useSiteDataMaybe } from "../../../site/data.tsx";
import { Icon } from "../../../site/icons.tsx";
import { Btn, Field, Tag } from "../../../site/kit.tsx";
import type { CardOf, SiteData } from "../../../site/registry.ts";

/** The studio's live block (GET /api/public/site), or null before it's set up. */
export const danceOf = (x: SiteData): SiteDance | null => x.site.dance ?? null;

const HUES = ["a", "b", "c", "d", "e", "f"] as const;

/** A style's colour, the same everywhere on the site: its place in the studio's list of styles. */
export function styleHue(d: SiteDance | null, style: string): string {
  const i = d ? d.styles.findIndex((s) => s.id === style) : -1;
  return `var(--hue-${HUES[(i < 0 ? 0 : i) % HUES.length]})`;
}

/** "17:00" → "5:00 pm", for the split-flap tiles. */
export const flapTime = (t: string) => {
  const h = Number(t.slice(0, 2));
  return `${h % 12 || 12}:${t.slice(3, 5)} ${h < 12 ? "am" : "pm"}`;
};

/** A class's day for the tiles: "Today", "Sun 6". */
export const flapDay = (s: DanceSessionItem, today: string) => (s.date === today ? "Today" : s.label.split(",")[0]!.replace(/ [A-Z][a-z]{2}$/, ""));

/** "Free trial" places: "3 places left" warns from three down. */
export const FreeTag = ({ b }: { b: Pick<DanceBatchSummary, "free" | "free_label"> }) => <Tag tone={b.free <= 3 ? "warn" : undefined}>{b.free_label}</Tag>;

/** The latest card of a type in the conversation. */
export function useLatestCard<T extends CardType>(type: T): CardOf<T> | null {
  const { messages } = useAssistantState();
  for (let i = messages.length - 1; i >= 0; i--) {
    const c = messages[i]!.cards?.find((k) => k.type === type);
    if (c) return c as CardOf<T>;
  }
  return null;
}

/** A session as what a trial form books. */
export const pickOf = (s: DanceSessionItem): DanceTrialPick => ({ batch_id: s.batch_id, date: s.date, start: s.start, label: s.label });

// ---------- The free trial form ----------

/**
 * Name and mobile (and, for a child, the child's name and age), then
 * POST /api/public/site/trial. Several dates of one class: the visitor
 * picks one. Several classes (a trial for each child): it books them all,
 * with each child's name. It replaces itself with the booking and what
 * happens next.
 */
export function TrialForm({ sessions, forChild, ages, title, names }: { sessions: DanceTrialPick[]; forChild: boolean; ages: number[]; title?: string; names?: string[] }) {
  const data = useSiteDataMaybe();
  const all = new Set(sessions.map((s) => s.batch_id)).size > 1;
  const n = all ? Math.min(sessions.length, 3) : 1;
  const [pick, setPick] = useState(0);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [kids, setKids] = useState(() => Array.from({ length: n }, (_, i) => ({ child: "", age: ages[i] ? String(ages[i]) : "" })));
  const [hp, setHp] = useState("");
  const [error, setError] = useState<FormError | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<SiteAnswer | null>(null);
  if (done) return <CardList cards={done.cards} />;
  if (!sessions.length)
    return (
      <div className="answer-card">
        <p className="answer-card__sub">There's no free place in that class for now. Ask the studio, and they'll tell you when one opens.</p>
      </div>
    );
  const s = sessions[Math.min(pick, sessions.length - 1)]!;
  const booking = all ? sessions.slice(0, 3) : [s];
  const studio = data?.site.brand.short || data?.site.brand.name || "the studio";
  const setKid = (i: number, k: Partial<{ child: string; age: string }>) => setKids(kids.map((x, j) => (j === i ? { ...x, ...k } : x)));
  return (
    <form
      className="answer-card trial-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setSending(true);
        setError(null);
        try {
          const trials = booking.map((b, i) => {
            const k = kids[i] ?? kids[0]!;
            const age = Number(k.age);
            return { batch_id: b.batch_id, date: b.date, ...(forChild ? { child_name: k.child.trim(), ...(Number.isInteger(age) && age > 0 ? { age } : {}) } : {}) };
          });
          setDone(await post<SiteAnswer>("/public/site/trial", { name: name.trim(), phone: phone.trim(), website: hp, trials }));
        } catch (err) {
          setError(formError(err));
        } finally {
          setSending(false);
        }
      }}
    >
      <p className="answer-card__title">{title ?? (all ? "Book the free trials" : "Book the free trial")}</p>
      {all ? null : sessions.length > 1 ? (
        <fieldset className="trial-picks">
          <legend className="field__label">Choose the class</legend>
          {sessions.map((x, i) => (
            <label key={`${x.batch_id}-${x.date}`} className="trial-pick">
              <input type="radio" name="trial-pick" checked={pick === i} onChange={() => setPick(i)} />
              <span>{x.label}</span>
            </label>
          ))}
        </fieldset>
      ) : title?.includes(s.label) ? null : (
        <p className="trial-when">
          <Icon name="cal" />
          <b>{s.label}</b>
        </p>
      )}
      <NamePhone name={name} phone={phone} setName={setName} setPhone={setPhone} error={error} nameLabel={forChild ? "Parent's name" : "Your name"} />
      {(forChild || all) &&
        booking.map((b, i) => (
          <div key={`${b.batch_id}-${b.date}`} className="trial-kid">
            {all && (
              <p className="trial-when">
                <Icon name="cal" />
                <b>{[names?.[i], b.label].filter(Boolean).join(", ")}</b>
              </p>
            )}
            {forChild && (
              <div className="fields fields--2">
                <Field label={all ? `Child's name, for ${names?.[i] ?? b.label}` : "Child's name"} error={error?.field === "child_name" && (i === 0 || !kids[i]?.child.trim()) ? error.text : null}>
                  {(id, d) => <input className="input" id={id} required minLength={2} maxLength={80} value={kids[i]?.child ?? ""} onChange={(e) => setKid(i, { child: e.target.value })} aria-invalid={error?.field === "child_name" || undefined} aria-describedby={d} />}
                </Field>
                <Field label="Child's age" error={error?.field === "age" && i === 0 ? error.text : null}>
                  {(id, d) => <input className="input" id={id} type="number" inputMode="numeric" min={2} max={17} value={kids[i]?.age ?? ""} onChange={(e) => setKid(i, { age: e.target.value })} aria-invalid={(error?.field === "age" && i === 0) || undefined} aria-describedby={d} />}
                </Field>
              </div>
            )}
          </div>
        ))}
      <Honeypot value={hp} onChange={setHp} />
      {!(forChild && ["child_name", "age"].includes(error?.field ?? "")) && <FormProblem error={error} />}
      <Btn type="submit" variant="primary" block busy={sending} icon="check">
        {all ? "Confirm the free trials" : "Confirm the free trial"}
      </Btn>
      <Fine icon="wa">We'll confirm on WhatsApp, with what to bring. Only {studio} sees your number.</Fine>
    </form>
  );
}

// ---------- The choreography enquiry ----------

/** Name and mobile, then POST /api/public/site/choreo with the estimate's facts: the studio calls back. */
export function ChoreoForm({ facts, title }: { facts: DanceChoreoFacts; title?: string }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [hp, setHp] = useState("");
  const [error, setError] = useState<FormError | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<SiteAnswer | null>(null);
  if (done) return <CardList cards={done.cards} />;
  return (
    <form
      className="answer-card"
      onSubmit={async (e) => {
        e.preventDefault();
        setSending(true);
        setError(null);
        try {
          setDone(await post<SiteAnswer>("/public/site/choreo", { name: name.trim(), phone: phone.trim(), facts, website: hp }));
        } catch (err) {
          setError(formError(err));
        } finally {
          setSending(false);
        }
      }}
    >
      <p className="answer-card__title">{title ?? "Ask the studio to plan it"}</p>
      <p className="answer-card__sub">Leave your name and number. The studio calls you to talk through the songs, the dates and where you'd like to practise.</p>
      <NamePhone name={name} phone={phone} setName={setName} setPhone={setPhone} error={error} />
      <Honeypot value={hp} onChange={setHp} />
      <FormProblem error={error} />
      <Btn type="submit" variant="primary" block busy={sending} icon="phone">
        Ask for a call back
      </Btn>
      <Fine>Only the studio sees your number, to call you back.</Fine>
    </form>
  );
}

/** "Mon, Wed 4:30 pm, Tanvi". */
export const batchWhen = (b: DanceBatchSummary) => `${b.short_label}, ${b.instructor.first}`;

export { formatTime };
