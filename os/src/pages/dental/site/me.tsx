// A patient's own page on Dental OS (/p/me/<token>), from the approved mock
// (os/mocks/app/dental-me.html): the next visit (add to calendar, change the
// time, cancel), the treatment plan as steps with its progress, bills with
// Pay by UPI, prescriptions, the clinic's aftercare notes for their recent
// treatment, and the reminders that come on WhatsApp. All from their own
// records (GET /api/public/me/<token>: MeDental).

import type { MeDental } from "../../../../shared/products/dental/site.ts";
import { addDays, addMonths, daysBetween, formatDate, formatMonth, formatTime } from "../../../../shared/dates.ts";
import { money } from "../../../../shared/format.ts";
import type { MePage } from "../../../../shared/site.ts";
import { useAssistant } from "../../../site/assistant/context.tsx";
import { BillRow, billsInOrder } from "../../../site/cards/shared.tsx";
import { icsHref } from "../../../site/clinic/booking.tsx";
import { CancelVisit, MePrescriptionsWidget, MoveVisit, VisitRow } from "../../../site/clinic/index.tsx";
import { Icon } from "../../../site/icons.tsx";
import { Btn, PhotoSlot, Progress, Widget } from "../../../site/kit.tsx";
import { MeGrid, MeLinkInfoWidget } from "../../../site/me/widgets.tsx";
import type { MeData, MeParts } from "../../../site/registry.ts";
import { AftercareNotes, PlanSteps } from "./cards.tsx";

const pageOf = (x: MeData) => x.page as MeDental & MePage;
/** "Today at 11 am" reads "today at 11 am" mid-sentence; a weekday keeps its capital. */
const lowerFirst = (s: string) => s.replace(/^(Today|Tomorrow)\b/, (w) => w.toLowerCase());

function NextVisit(x: MeData) {
  const a = useAssistant();
  const page = pageOf(x);
  const upcoming = page.upcoming.filter((v) => v.status !== "cancelled");
  const next = upcoming[0];
  if (!next)
    return (
      <Widget id="next-visit" hue="a" span={6} rows={2} icon="cal" title="Your visits" foot={<Btn variant="primary" size="sm" icon="cal" onClick={() => a.ask("Book a visit")}>Book a visit</Btn>}>
        <p className="w__fine">Nothing booked at the moment. Book a visit here, or message us on WhatsApp.</p>
      </Widget>
    );
  const date = next.start.slice(0, 10);
  const days = daysBetween(x.site.today, date);
  // The tooth, when the visit is a step of their plan.
  const step = page.plans.flatMap((p) => p.items).find((i) => !i.done && i.desc === next.treatment && i.tooth);
  const who = x.site.dental?.dentists.find((d) => d.name === next.dentist);
  return (
    <Widget
      id="next-visit"
      hue="a"
      span={6}
      rows={2}
      icon="cal"
      title="Next visit"
      meta={days <= 0 ? "Today" : days === 1 ? "Tomorrow" : `In ${days} days`}
      foot={
        <>
          <Btn variant="primary" size="sm" icon="calplus" href={icsHref({ title: `${next.treatment || "Visit"}, ${x.site.brand.name}`, start: next.start, end: next.end, location: x.site.contact.address }, x.site.tz)} download="visit.ics">
            Add to calendar
          </Btn>
          {next.can_cancel ? (
            <Btn size="sm" onClick={() => a.say({ you: `Change the time of ${lowerFirst(next.label)}`, body: <MoveVisit visit={next} /> })}>
              Change the time
            </Btn>
          ) : (
            <Btn size="sm" onClick={() => a.ask("Can I change the time of my visit?")}>
              Change the time
            </Btn>
          )}
          {next.can_cancel && (
            <Btn variant="quiet" size="sm" onClick={() => a.say({ you: `Cancel ${lowerFirst(next.label)}`, body: <CancelVisit visit={next} /> })}>
              Cancel it
            </Btn>
          )}
        </>
      }
    >
      <div className="visit-top">
        <div className="visit-when">
          <p className="visit-when__d">{formatDate(date, { weekday: true, noYear: true })}</p>
          <p className="visit-when__t">{formatTime(next.start)}</p>
        </div>
        <PhotoSlot src={x.site.site.photo_urls[0]} alt={x.site.brand.name} art="clinic" tone="a" label="Clinic photo" />
      </div>
      <ul className="visit-what">
        {next.treatment && (
          <li className="visit-row">
            <Icon name="tooth" />
            <span>{step ? `${next.treatment}, tooth ${step.tooth}` : next.treatment}</span>
          </li>
        )}
        {next.dentist && (
          <li className="visit-row">
            <Icon name="user" />
            <span>{who ? `${next.dentist}, ${who.specialty_label.toLowerCase()}` : next.dentist}</span>
          </li>
        )}
        {x.site.contact.address && (
          <li className="visit-row">
            <Icon name="pin" />
            <span>{x.site.contact.address}</span>
          </li>
        )}
        {days > 1 && (
          <li className="visit-row">
            <Icon name="wa" />
            <span>A reminder comes on WhatsApp the day before</span>
          </li>
        )}
      </ul>
      {upcoming.length > 1 && (
        <ul className="bills visits-more" aria-label="Later visits">
          {upcoming.slice(1, 4).map((v) => (
            <VisitRow key={v.id} visit={v} />
          ))}
        </ul>
      )}
    </Widget>
  );
}

function Plan(x: MeData) {
  const a = useAssistant();
  const plans = pageOf(x).plans;
  const plan = plans.find((p) => p.done < p.total) ?? plans[0];
  if (!plan) return null;
  const teeth = [...new Set(plan.items.map((i) => i.tooth).filter(Boolean))];
  return (
    <Widget
      id="plan"
      hue="b"
      span={6}
      rows={2}
      icon="list"
      title="Treatment plan"
      meta={teeth.length ? `${teeth.length === 1 ? "Tooth" : "Teeth"} ${teeth.join(", ")}` : plan.status_label}
      desc={plan.title}
      foot={
        <Btn size="sm" icon="spark" onClick={() => a.ask("What's next in my treatment plan?")}>
          Ask about your plan
        </Btn>
      }
    >
      <PlanSteps plan={plan} />
      {plan.notes && <p className="w__fine plan__notes">{plan.notes}</p>}
    </Widget>
  );
}

function Bills(x: MeData) {
  const page = pageOf(x);
  const items = page.invoices;
  if (!items.length && !page.balance.amount) return null;
  const total = items.reduce((s, i) => s + i.total.amount, 0);
  const paid = items.reduce((s, i) => s + i.paid.amount, 0);
  const due = page.balance.amount;
  const pay = items.find((i) => i.due.amount > 0 && i.link);
  return (
    <Widget
      id="bills"
      hue="d"
      span={6}
      rows={2}
      icon="bill"
      title="Bills"
      meta={total ? `${money(paid)} of ${money(total)} paid` : undefined}
      foot={
        due > 0 ? (
          <>
            {pay?.link ? (
              <Btn variant="primary" size="sm" icon="qr" href={pay.link}>
                Pay {pay.due.label} by UPI
              </Btn>
            ) : null}
            <p className="w__fine">{pay?.link ? "or by card or cash at your visit" : `${page.balance.label} to pay, by UPI, card or cash at your visit`}</p>
          </>
        ) : undefined
      }
    >
      <ul className="bills">
        {billsInOrder(items)
          .slice(0, 3)
          .map((i, n) => (
            <BillRow key={`${i.number}-${n}`} item={i} />
          ))}
      </ul>
      {total > 0 && (
        <div className="plan__progress">
          <p className="progress-k">
            <span>{money(paid)} paid</span>
            <span>{due > 0 ? `${page.balance.label} to pay` : "All paid"}</span>
          </p>
          <Progress value={paid / total} />
        </div>
      )}
    </Widget>
  );
}

function Aftercare(x: MeData) {
  const a = useAssistant();
  const page = pageOf(x);
  const items = page.aftercare.slice(0, 1);
  if (!items.length) return null;
  const last = page.recent.find((v) => v.status === "done" && v.treatment);
  return (
    <Widget
      id="aftercare"
      hue="e"
      span={6}
      rows={2}
      icon="heart"
      title="Aftercare"
      meta={last ? `After your ${lowerFirst(last.treatment)}` : undefined}
      desc={last ? `The clinic's notes for your visit on ${formatDate(last.start.slice(0, 10), { weekday: true, noYear: true })}.` : "The clinic's notes for your recent treatment."}
      foot={
        <Btn size="sm" icon="spark" onClick={() => a.ask("Aftercare for my treatment")}>
          Ask about aftercare
        </Btn>
      }
    >
      <AftercareNotes items={items} />
      {x.site.contact.call && (
        <p className="note note--call">
          <Icon name="phone" />
          <span>
            <b>Worried about anything?</b> Call us on <a href={x.site.contact.call}>{x.site.contact.phone_label}</a>, the same day.
          </span>
        </p>
      )}
    </Widget>
  );
}

/** What comes on WhatsApp: the reminder before the next visit, the check that evening, the recall. */
function Reminders(x: MeData) {
  const page = pageOf(x);
  const next = page.upcoming.find((v) => v.status !== "cancelled");
  const rows: [string, string][] = [];
  if (next) {
    const d = next.start.slice(0, 10);
    if (daysBetween(x.site.today, d) > 1) rows.push([formatDate(addDays(d, -1), { weekday: true, noYear: true }), `A reminder for your ${lowerFirst(next.treatment || "visit")}`]);
    rows.push([`${formatDate(d, { weekday: true, noYear: true })}, evening`, `How's the ${lowerFirst(next.treatment || "visit")} feeling?`]);
  }
  const checkup = [...page.upcoming, ...page.recent].filter((v) => v.status !== "cancelled" && /check-up|cleaning/i.test(v.treatment)).sort((a, b) => b.start.localeCompare(a.start))[0];
  if (checkup) rows.push([formatMonth(addMonths(checkup.start.slice(0, 10), 6).slice(0, 7)), "Your six-month check-up"]);
  if (!rows.length) return null;
  return (
    <Widget
      id="reminders"
      span={6}
      icon="bell"
      title="Reminders on WhatsApp"
      desc="Sent to the number on your records. To change them, message us."
      foot={
        x.site.contact.whatsapp ? (
          <Btn size="sm" icon="wa" href={x.site.contact.whatsapp}>
            Message us
          </Btn>
        ) : undefined
      }
    >
      <ul className="remind">
        {rows.map(([when, what]) => (
          <li key={when + what}>
            <span className="mono">{when}</span>
            <span>{what}</span>
          </li>
        ))}
      </ul>
    </Widget>
  );
}

const meWidgets = [NextVisit, Plan, Bills, Aftercare, MePrescriptionsWidget({ span: 6 }), Reminders, MeLinkInfoWidget({ span: 12 })];

export const dentalMe: MeParts = {
  body: (me: MeData) => <MeGrid x={me} widgets={meWidgets} />,
  about: ["Your next visit, and changing or cancelling it", "Your treatment plan, step by step", "Your bills, paid and due, with UPI", "Your prescriptions and aftercare notes"],
  assistant: () => ({ sub: "Answers from your notes and the clinic's", placeholder: "Ask about your treatment" }),
};
