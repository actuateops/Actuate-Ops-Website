// The clinic core's part of the website (shared/clinic/site.ts), for every
// product that lists it in `cores` (Dental OS, OB/GYN OS): its cards (free
// times, opening hours, a booking that went through, a patient's visits and
// prescriptions) and actions (book a time, cancel a visit), plus the
// widgets the products share (the next free times, a patient's visits).
// Words like "dentist" come from the API's own labels, so the same parts
// read right for a doctor.

import type { HoursCard, HoursDay, PrescriptionsCard, VisitItem, VisitsCard } from "../../../shared/site.ts";
import { Actions } from "../cards/view.tsx";
import { useSiteDataMaybe } from "../data.tsx";
import { sessionHours, weekdayOf } from "../hours.ts";
import type { CardProps, HoursView, SiteCore } from "../registry.ts";
import { Booked, BookingForm, SlotsView } from "./booking.tsx";
import { CancelVisit, PrescriptionRows, VisitRow, WeekHours } from "./visits.tsx";

export { Booked, BookingForm, SlotsView, type PickedSlot } from "./booking.tsx";
export { bookSlot, cancelVisit, slotsOn, useBookingInfo, type BookingInfo, type BookRequest, type BookResponse, type DaySlots } from "./api.ts";
export { CancelVisit, MoveVisit, PrescriptionRows, VisitRow, WeekHours } from "./visits.tsx";
export { boardDay, boardTime, MePrescriptionsWidget, MeVisitsWidget, NextFreeWidget, type NextFreeOptions } from "./widgets.tsx";

/** The clinic core's hours (HoursDay[] with sessions) as the shell's HoursView. */
export const clinicHours = (days: HoursDay[], open: { open_now: boolean; label: string }, text: string, today: string): HoursView => sessionHours(days, open, text, today);

function Hours({ card }: CardProps<HoursCard>) {
  const data = useSiteDataMaybe();
  return (
    <div className="answer-card">
      <p className="answer-card__title">
        <i className={card.open_now ? "dot dot--open" : "dot"} aria-hidden="true" />
        {card.label}
      </p>
      <WeekHours days={card.days.map((d) => ({ day: d.day, name: d.name, label: d.sessions.map((s) => s.label).join(", "), closed: d.closed }))} today={data ? weekdayOf(data.site.today) : ""} />
      {card.text && <p className="answer-card__sub">{card.text}</p>}
      <Actions actions={card.actions} />
    </div>
  );
}

function Visits({ card }: CardProps<VisitsCard>) {
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>{card.title}</span>
      </p>
      {card.items.length ? (
        <ul className="bills">
          {card.items.map((v) => (
            <VisitRow key={v.id} visit={v} />
          ))}
        </ul>
      ) : (
        <p className="answer-card__sub">Nothing booked.</p>
      )}
      <Actions actions={card.actions} />
    </div>
  );
}

function Prescriptions({ card }: CardProps<PrescriptionsCard>) {
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>Prescriptions</span>
      </p>
      {card.items.length ? <PrescriptionRows items={card.items} /> : <p className="answer-card__sub">No prescriptions yet.</p>}
      {card.note && <p className="answer-card__sub">{card.note}</p>}
    </div>
  );
}

export const clinicSite: SiteCore = {
  id: "clinic",
  cards: {
    slots: ({ card }) => <SlotsView card={card} />,
    hours: Hours,
    booked: ({ card }) => <Booked card={card} />,
    visits: Visits,
    prescriptions: Prescriptions,
  },
  actions: {
    book: {
      icon: "cal",
      run: (a, x) => x.assistant.say({ you: a.label, body: <BookingForm slot={{ start: a.start, treatment_id: a.treatment_id, provider_id: a.provider_id }} /> }),
    },
    cancel: {
      icon: "close",
      run: (a, x) => {
        const page = x.me?.page as { upcoming?: VisitItem[] } | undefined;
        const visit = page?.upcoming?.find((v) => v.id === a.appointment_id);
        if (visit) x.assistant.say({ you: a.label, body: <CancelVisit visit={visit} /> });
        else x.assistant.say({ you: a.label, reply: "That visit isn't on your page any more. Call the clinic to change it." });
      },
    },
  },
};
