// The clinic's own booking page (the clinic core's, for every clinic
// product): pick a treatment, a day and a free time, leave a name and
// number, and the appointment is in the calendar with a WhatsApp
// confirmation on its way. Words are the product's (dentist or doctor).

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { addDays, formatDate } from "../../../shared/dates.ts";
import { money, phone as phoneText } from "../../../shared/format.ts";
import { DENTAL_WORDS } from "../../../shared/clinic/words.ts";
import { productOf } from "../../../shared/products.ts";
import { api, post } from "../../lib/api.ts";
import { Button, Loading, Note } from "../../components/ui.tsx";
import { Icon } from "../../components/Icons.tsx";
import { PublicShell, PublicState, usePublic, type Face } from "./Shell.tsx";

interface BookingData extends Face {
  treatments: { id: string; name: string; duration: number; price: number }[];
  dentists: { id: string; name: string; specialty: string }[];
  today: string;
}

export function BookingPage() {
  const q = usePublic<BookingData>("/booking");
  const [treatment, setTreatment] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [slot, setSlot] = useState<{ start: string; provider_id: string; label: string } | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ when: string; dentist: string; treatment: string; address: string } | null>(null);
  const days = useMemo(() => (q.data ? Array.from({ length: 14 }, (_, i) => addDays(q.data!.today, i)) : []), [q.data]);
  const slots = useQuery({
    queryKey: ["public", "slots", treatment, day],
    queryFn: () => api<{ closed: boolean; dayName: string; slots: { start: string; provider_id: string; label: string }[] }>(`/public/booking/slots?treatment_id=${treatment}&day=${day}`),
    enabled: !!treatment && !!day,
  });
  if (!q.data) return <PublicState error={q.error} loading={q.isLoading} />;
  const d = q.data;
  const def = productOf(d.product);
  const w = def.clinic ?? DENTAL_WORDS;
  const t = d.treatments.find((x) => x.id === treatment);
  // A clinic that hasn't listed treatments or dentists yet: say how to book instead.
  if (!d.treatments.length || !d.dentists.length)
    return (
      <PublicShell face={d} title="Book an appointment">
        <section className="card" data-pad>
          <h1 tabIndex={-1}>Book an appointment</h1>
          <p>Online booking isn't open yet.{d.business.phone ? ` Call or WhatsApp ${d.brand.name} on ${phoneText(d.business.phone)} to book a time.` : ` Please contact ${d.brand.name} to book a time.`}</p>
          {d.business.phone && (
            <p>
              <a className="btn" data-variant="primary" href={`tel:${d.business.phone}`}>
                <span className="btn__label">
                  <Icon name="phone" />
                  Call {phoneText(d.business.phone)}
                </span>
              </a>
            </p>
          )}
        </section>
      </PublicShell>
    );
  if (done)
    return (
      <PublicShell face={d} title="Booked">
        <section className="card booked" data-pad>
          <span className="empty__icon">
            <Icon name="check" />
          </span>
          <h1 tabIndex={-1}>You're booked</h1>
          <p>
            <strong>{done.treatment}</strong> with {done.dentist}, {done.when}.
          </p>
          {done.address && <p className="muted">{done.address}</p>}
          <p className="muted small">We've sent the details on WhatsApp. Reply there if you need to change the time.</p>
        </section>
      </PublicShell>
    );
  return (
    <PublicShell face={d} title="Book an appointment">
      <section className="card" data-pad>
        <h1 tabIndex={-1}>Book an appointment</h1>
        <p className="muted">Choose what it's for, then a day and a time that suits you.</p>
      </section>
      <section className="card" data-pad aria-labelledby="bk-what">
        <h2 id="bk-what" className="card__title">
          1. What's it for?
        </h2>
        <div className="choice-grid">
          {d.treatments.map((x) => (
            <button key={x.id} type="button" className="choice" aria-pressed={treatment === x.id} onClick={() => (setTreatment(x.id), setSlot(null))}>
              <strong>{x.name}</strong>
              <span className="muted small">
                About {x.duration} minutes{x.price ? ` · ${money(x.price)}` : ""}
              </span>
            </button>
          ))}
        </div>
      </section>
      {treatment && (
        <section className="card" data-pad aria-labelledby="bk-when">
          <h2 id="bk-when" className="card__title">
            2. When?
          </h2>
          <div className="day-strip" role="group" aria-label="Day">
            {days.map((x) => (
              <button key={x} type="button" className="day-chip" aria-pressed={day === x} onClick={() => (setDay(x), setSlot(null))}>
                <span className="small">{x === d.today ? "Today" : formatDate(x, { weekday: true, noYear: true }).split(" ")[0]}</span>
                <strong>{Number(x.slice(8, 10))}</strong>
                <span className="small muted">{formatDate(x, { noYear: true }).split(" ")[1]}</span>
              </button>
            ))}
          </div>
          {day &&
            (slots.isLoading ? (
              <Loading label="Finding free times" />
            ) : !slots.data?.slots.length ? (
              <p className="muted">{slots.data?.closed ? `The ${def.business.noun} is closed on ${slots.data.dayName}s. Try another day.` : "Nothing free that day. Try another day."}</p>
            ) : (
              <div className="slot-grid" role="group" aria-label="Time">
                {slots.data.slots.map((s) => (
                  <button key={s.start + s.provider_id} type="button" className="slot" aria-pressed={slot?.start === s.start} onClick={() => setSlot(s)}>
                    {s.label}
                  </button>
                ))}
              </div>
            ))}
        </section>
      )}
      {slot && t && (
        <form
          className="card"
          data-pad
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError(null);
            try {
              // The hidden "website" box is left empty by people; bots fill it in.
              const website = String(new FormData(e.currentTarget).get("website") ?? "");
              setDone(await post("/public/booking", { name, phone, note, treatment_id: t.id, start: slot.start, provider_id: slot.provider_id, website }));
            } catch (err) {
              setError(err instanceof Error ? err.message : "Couldn't book it.");
              void slots.refetch();
            } finally {
              setBusy(false);
            }
          }}
        >
          <h2 className="card__title">3. Your details</h2>
          <p className="muted">
            {t.name}, {formatDate(day!, { weekday: true, noYear: true })} at {slot.label} with {d.dentists.find((x) => x.id === slot.provider_id)?.name ?? `the ${w.provider}`}.
          </p>
          <div className="form-grid" style={{ marginBlockStart: 12 }}>
            <div className="field">
              <label htmlFor="bk-name" className="field__label">
                Your name
              </label>
              <input id="bk-name" required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="bk-phone" className="field__label">
                Mobile number
              </label>
              <input id="bk-phone" required type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
              <p className="field__hint">We'll confirm on WhatsApp.</p>
            </div>
            <div className="field" data-wide>
              <label htmlFor="bk-note" className="field__label">
                Anything we should know? (optional)
              </label>
              <textarea id="bk-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
            <input type="text" name="website" tabIndex={-1} autoComplete="off" className="sr-only" aria-hidden="true" />
          </div>
          {error && (
            <Note tone="bad" icon="alert">
              {error}
            </Note>
          )}
          <div className="form-actions">
            <Button type="submit" variant="primary" busy={busy}>
              Book {slot.label}
            </Button>
          </div>
        </form>
      )}
    </PublicShell>
  );
}
