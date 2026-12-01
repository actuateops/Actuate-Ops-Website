// Booking a clinic visit from the website: the free times (from a slots
// card, the board or a dentist's next time), then the visitor's name and
// mobile, then POST /api/public/booking. The confirmation shows where to go,
// adds the visit to a calendar, and is sent on WhatsApp by the Worker.
// Used by every product on the clinic core.

import { useEffect, useRef, useState } from "react";
import type { BookedCard, SlotOption, SlotsCard } from "../../../shared/site.ts";
import { formatTime, relativeDay } from "../../../shared/dates.ts";
import { ApiError } from "../api.ts";
import { Fine, FormProblem, formError, Honeypot, NamePhone, type FormError } from "../cards/forms.tsx";
import { useSiteDataMaybe } from "../data.tsx";
import { Icon } from "../icons.tsx";
import { Btn, Chip, reducedMotion } from "../kit.tsx";
import { bookSlot, slotsOn, useBookingInfo, type BookResponse } from "./api.ts";

/** What a booking needs to know about the time chosen. */
export interface PickedSlot {
  start: string;
  end?: string;
  treatment_id: string;
  provider_id: string;
  /** "Tomorrow at 12 pm". */
  label?: string;
  /** The dentist's or doctor's name, when known. */
  dentist?: string;
  /** What's being booked: "NT scan". */
  treatment?: string;
}

const today = (d: ReturnType<typeof useSiteDataMaybe>) => d?.site.today ?? new Date().toISOString().slice(0, 10);

/** "Tomorrow at 12 pm", from a start time. */
const whenOf = (start: string, todayIs: string) => `${relativeDay(start.slice(0, 10), todayIs)} at ${formatTime(start)}`;

/** The booking form for one time: name and mobile, then the confirmation. */
export function BookingForm({ slot, onTaken }: { slot: PickedSlot; onTaken?: () => void }) {
  const data = useSiteDataMaybe();
  const info = useBookingInfo(!slot.dentist || !slot.treatment);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [hp, setHp] = useState("");
  const [error, setError] = useState<FormError | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<BookResponse | null>(null);
  if (done)
    return done.card ? (
      <Booked card={done.card} />
    ) : (
      <div className="answer-card" role="status">
        <p className="answer-card__title">
          <Icon name="check" />
          Booked: {done.when}
        </p>
        <p className="answer-card__sub">{[done.dentist && `With ${done.dentist}`, done.treatment].filter(Boolean).join(", ")}. The details are on their way on WhatsApp.</p>
      </div>
    );
  const dentist = slot.dentist || info.data?.dentists.find((d) => d.id === slot.provider_id)?.name || "";
  const treatment = slot.treatment || info.data?.treatments.find((t) => t.id === slot.treatment_id)?.name || "";
  const when = slot.label || whenOf(slot.start, today(data));
  return (
    <form
      className="answer-card"
      onSubmit={async (e) => {
        e.preventDefault();
        setSending(true);
        setError(null);
        try {
          setDone(await bookSlot({ name: name.trim(), phone: phone.trim(), treatment_id: slot.treatment_id, start: slot.start, provider_id: slot.provider_id, website: hp }));
        } catch (err) {
          setError(formError(err));
          if (err instanceof ApiError && err.status === 409) onTaken?.();
        } finally {
          setSending(false);
        }
      }}
    >
      <p className="answer-card__title">
        {when}
        {dentist ? ` with ${dentist}` : ""}
      </p>
      {treatment && <p className="answer-card__sub">{treatment}</p>}
      <NamePhone name={name} phone={phone} setName={setName} setPhone={setPhone} error={error} />
      <Honeypot value={hp} onChange={setHp} />
      <FormProblem error={error?.field === "start" ? { field: null, text: error.text } : error} />
      <Btn type="submit" variant="primary" block busy={sending}>
        {sending ? "Booking" : `Confirm ${formatTime(slot.start)}`}
      </Btn>
      <Fine icon="wa">We'll confirm on WhatsApp.</Fine>
    </form>
  );
}

/** An .ics file for the visit, so it goes into the visitor's own calendar. */
export function icsHref(c: BookedCard["calendar"], tz: string): string {
  const stamp = (local: string) => {
    const [d = "", t = "00:00"] = local.split("T");
    const [y, m, day] = d.split("-").map(Number) as [number, number, number];
    const [hh, mm] = t.split(":").map(Number) as [number, number];
    const guess = Date.UTC(y, m - 1, day, hh, mm);
    const offset = (ts: number) => {
      try {
        const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(ts));
        const g = (k: string) => Number(p.find((x) => x.type === k)?.value ?? 0);
        return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute")) - ts;
      } catch {
        return 330 * 60_000;
      }
    };
    let ts = guess - offset(guess);
    ts = guess - offset(ts);
    return new Date(ts).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  };
  const esc = (s: string) => s.replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");
  const body = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//website//visit//EN",
    "BEGIN:VEVENT",
    `UID:${stamp(c.start)}-${Math.random().toString(36).slice(2)}@website`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")}`,
    `DTSTART:${stamp(c.start)}`,
    `DTEND:${stamp(c.end)}`,
    `SUMMARY:${esc(c.title)}`,
    `LOCATION:${esc(c.location)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(body)}`;
}

/** A booking that went through: when, with whom, where, add to a calendar, directions. */
export function Booked({ card }: { card: BookedCard }) {
  const data = useSiteDataMaybe();
  return (
    <div className="answer-card answer-card--done" role="status">
      <p className="answer-card__k mono">
        <span className="ai-tag">
          <Icon name="check" />
          Booked
        </span>
      </p>
      <p className="answer-card__title">{card.when}</p>
      <p className="answer-card__sub">{card.text}</p>
      <dl className="kv">
        {card.dentist && (
          <div className="kv__row">
            <dt>With</dt>
            <dd>{card.dentist}</dd>
          </div>
        )}
        {card.treatment && (
          <div className="kv__row">
            <dt>For</dt>
            <dd>{card.treatment}</dd>
          </div>
        )}
        {card.address && (
          <div className="kv__row">
            <dt>Where</dt>
            <dd>{card.address}</dd>
          </div>
        )}
      </dl>
      <div className="msg__acts">
        <a className="chip" href={icsHref(card.calendar, data?.site.tz ?? "Asia/Kolkata")} download="visit.ics">
          <Icon name="calplus" />
          Add to my calendar
        </a>
        {card.maps && (
          <a className="chip" href={card.maps} target="_blank" rel="noopener">
            <Icon name="route" />
            Directions
          </a>
        )}
      </div>
    </div>
  );
}

/**
 * The slots card: free times to tap (then the booking form under them), and
 * the next days with space to switch to.
 */
export function SlotsView({ card }: { card: SlotsCard }) {
  const data = useSiteDataMaybe();
  const todayIs = today(data);
  const info = useBookingInfo(false);
  const [slots, setSlots] = useState<SlotOption[]>(card.slots);
  const [day, setDay] = useState<string | null>(card.slots[0]?.date ?? null);
  const [picked, setPicked] = useState<SlotOption | null>(null);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState(card.note);
  const form = useRef<HTMLDivElement>(null);
  // A time picked: bring its form into view in the conversation.
  useEffect(() => {
    if (picked) form.current?.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
  }, [picked]);
  const load = async (d: string) => {
    setLoading(true);
    setPicked(null);
    try {
      const [r, names] = await Promise.all([slotsOn(card.treatment.id, d, card.dentist?.id), info.data ? Promise.resolve(info.data) : info.refetch().then((x) => x.data)]);
      const nameOf = (id: string) => names?.dentists.find((x) => x.id === id)?.name ?? "";
      setSlots(
        r.slots.slice(0, 8).map((s) => ({
          start: s.start,
          end: s.start,
          date: s.start.slice(0, 10),
          time: s.start.slice(11, 16),
          label: whenOf(s.start, todayIs),
          day_label: relativeDay(s.start.slice(0, 10), todayIs),
          time_label: s.label,
          provider_id: s.provider_id,
          dentist: nameOf(s.provider_id),
          treatment_id: card.treatment.id,
        })),
      );
      setDay(d);
      setNote(r.closed ? `Closed on ${r.dayName}.` : r.slots.length ? "" : `Nothing free on ${r.dayName}.`);
    } catch {
      setNote("Couldn't load that day. Try another, or ask on WhatsApp.");
    } finally {
      setLoading(false);
    }
  };
  const shown = slots.slice(0, 6);
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>{card.treatment.name}</span>
        <span>{[card.treatment.duration_label, card.treatment.price_label].filter(Boolean).join(", ")}</span>
      </p>
      {note && <p className="answer-card__sub">{note}</p>}
      {shown.length > 0 && (
        <div className="choices" role="group" aria-label="Free times" aria-busy={loading || undefined}>
          {shown.map((s) => (
            <button key={`${s.start}-${s.provider_id}`} type="button" className="choice" aria-pressed={picked?.start === s.start && picked.provider_id === s.provider_id} onClick={() => setPicked(s)}>
              <span className="choice__time">{s.time_label}</span>
              <span className="choice__who">{[s.day_label, s.dentist].filter(Boolean).join(", ")}</span>
              <span className="choice__tick" aria-hidden="true">
                <Icon name="check" />
              </span>
            </button>
          ))}
        </div>
      )}
      {card.days.length > 0 && (
        <div className="slot-days">
          <p className="slot-days__k">Other days with free times</p>
          <div className="chips">
            {card.days.slice(0, 6).map((d) => (
              <Chip key={d.date} pressed={day === d.date} onClick={() => void load(d.date)}>
                {d.label}
                <span className="chip__n">{d.free} free</span>
              </Chip>
            ))}
          </div>
        </div>
      )}
      {picked && (
        <div ref={form} className="slot-form">
          <BookingForm key={`${picked.start}-${picked.provider_id}`} slot={{ ...picked, treatment: card.treatment.name }} onTaken={() => day && void load(day)} />
        </div>
      )}
    </div>
  );
}
