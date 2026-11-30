// A pregnancy's timeline: the clinic's schedule (Settings, Clinic) laid over
// her dates, each step done, booked, due now, overdue or later, with today
// and her due date marked between them. Any step that isn't done or booked
// can be booked from here; a booked one opens in the calendar.

import { Link } from "react-router";
import { formatDate } from "../../../shared/dates.ts";
import { Button } from "../../components/ui.tsx";
import { Icon } from "../../components/Icons.tsx";
import { OgIcon } from "./icons.tsx";
import { bookLabel } from "./PregnancyDialogs.tsx";
import { StepStatusBadge, bookedText, kindNote, type Dates, type StepView } from "./kit.tsx";

function Mark({ s }: { s: StepView }) {
  return (
    <span className="og-step__mark" aria-hidden="true">
      {s.status === "done" ? <Icon name="check" /> : s.status === "booked" ? <Icon name="calendar" /> : s.status === "overdue" ? <Icon name="alert" /> : s.status === "missed" || s.status === "skipped" ? <Icon name="minus" /> : <OgIcon name={s.kind} />}
    </span>
  );
}

/** What a step's line says under its name: when it's due, what's done and booked, and its price. */
function subOf(s: StepView): string {
  // Booked: the booking says when, so its weeks aren't repeated ("3 done · Booked for Sat 26 Dec at 11 am with Dr Meera Kulkarni").
  if (s.status === "booked" && s.booked) return [s.count?.done ? `${s.count.done} done` : "", bookedText(s.booked)].filter(Boolean).join(" · ");
  const note = s.note && s.note !== "0 done" ? s.note : "";
  let when = s.status === "done" && !s.count ? "" : s.status === "missed" ? `Its weeks ended ${s.window_to_label}` : s.status === "skipped" ? "" : s.window_label;
  // "About 6 weeks after the birth" only repeats the weeks beside it.
  if (when && s.weeks_label && when.toLowerCase().includes(s.weeks_label.toLowerCase())) when = "";
  const price = s.service && (s.status === "due" || s.status === "overdue" || s.status === "later") ? s.service.price_label : "";
  return [when, note, price].filter(Boolean).join(" · ");
}

export function Timeline({
  steps,
  today,
  dates,
  status,
  outcomeOn,
  canBook,
  onBook,
  patientName,
}: {
  steps: StepView[];
  today: string;
  dates: Dates | null;
  status: string;
  outcomeOn: string;
  canBook: boolean;
  onBook: (s: StepView) => void;
  patientName: string;
}) {
  if (!steps.length) return <p className="muted">The clinic's schedule has no steps yet. The owner adds them in Settings, Clinic.</p>;
  const ongoing = status === "ongoing";
  const dueAt = steps.findIndex((s) => s.after_birth);
  const opened = steps.findIndex((s) => !s.after_birth && s.window.from > today);
  // Today sits before the first step still to open (or before the due date, late in a pregnancy).
  const todayAt = !ongoing ? -1 : opened !== -1 ? opened : dueAt !== -1 ? dueAt : steps.length;
  const today_ = dates ? (
    <p className="og-steps__mark og-steps__mark--today">
      <span>Today: {dates.label}</span>
    </p>
  ) : null;
  const born = !ongoing && outcomeOn ? `${status === "delivered" ? "Born" : "Ended"} ${formatDate(outcomeOn, { weekday: true })}` : "";
  return (
    <ol className="og-steps" aria-label={`${patientName}'s schedule`}>
      {steps.map((s, i) => {
        const bookable = canBook && (s.status === "due" || s.status === "overdue" || s.status === "later") && !(s.after_birth && ongoing);
        return (
          <li key={s.id} className="og-steps__item">
            {i === todayAt && today_}
            {i === dueAt && (dates || born) && (
              <p className="og-steps__mark og-steps__mark--due">
                <span>{ongoing && dates ? `Due date: ${formatDate(dates.edd, { weekday: true })}` : born}</span>
              </p>
            )}
            <div className="og-step" data-status={s.status}>
              <Mark s={s} />
              <span className="og-step__weeks">{s.weeks_label}</span>
              <div className="og-step__main">
                <p className="og-step__name">
                  {s.name}
                  {kindNote(s.name, s.kind) && <span className="og-step__kind">{kindNote(s.name, s.kind)}</span>}
                </p>
                {subOf(s) && <p className="og-step__sub">{subOf(s)}</p>}
              </div>
              <span className="og-step__status">
                <StepStatusBadge status={s.status} label={s.status === "later" && s.after_birth && ongoing ? "After the birth" : s.status_label} />
              </span>
              <span className="og-step__act">
                {bookable ? (
                  <Button size="small" variant={s.status === "later" ? "secondary" : "primary"} aria-label={`${bookLabel(s)} for ${patientName}`} onClick={() => onBook(s)}>
                    Book
                  </Button>
                ) : s.booked ? (
                  <Link className="og-steplink" to={`/calendar?day=${s.booked.start.slice(0, 10)}&appt=${s.booked.appointment_id}`} aria-label={`${s.name}: open the booking in the calendar`}>
                    In the calendar
                  </Link>
                ) : null}
              </span>
            </div>
          </li>
        );
      })}
      {todayAt === steps.length && today_ && <li className="og-steps__item">{today_}</li>}
    </ol>
  );
}
