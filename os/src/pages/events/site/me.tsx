// A customer's own event page (/p/me/<token>, GET /api/public/me/<token>):
// for each of their events, the countdown, the functions and venues,
// payments paid and due, who's said yes, and the proposal. From their own
// records only.

import type { MeEvents } from "../../../../shared/products/events/site.ts";
import type { MePage } from "../../../../shared/site.ts";
import { daysBetween } from "../../../../shared/dates.ts";
import { BillRow, billsInOrder } from "../../../site/cards/shared.tsx";
import { useAssistant } from "../../../site/assistant/context.tsx";
import { Icon } from "../../../site/icons.tsx";
import { Btn, Progress, Stats, Widget } from "../../../site/kit.tsx";
import { lakh } from "./parts.tsx";
import { MeContactWidget, MeLinkInfoWidget } from "../../../site/me/widgets.tsx";
import type { MeData, MeParts } from "../../../site/registry.ts";

type Ev = MeEvents["events"][number];

const Info = MeLinkInfoWidget({ span: 6 });
const Contact = MeContactWidget({ span: 6 });

/** The countdown, the next function and payment, who's said yes, and the proposal. */
function Countdown({ e, today, many }: { e: Ev; today: string; many: boolean }) {
  const days = daysBetween(today, e.start);
  const on = today >= e.start && today <= (e.end || e.start);
  const next = e.payments.filter((p) => p.due.amount > 0 && p.due_date).sort((a, b) => a.due_date.localeCompare(b.due_date))[0];
  const nextFn = e.functions.find((f) => f.date >= today);
  const items = [
    { value: on ? "Today" : days > 0 ? String(days) : "Done", label: on ? "it's on" : days === 1 ? "day to go" : days > 0 ? "days to go" : "it's over" },
    ...(next ? [{ value: next.due_date_label.replace(/ \d{4}$/, ""), label: "next payment" }] : []),
    ...(e.rsvp.invited > 0 ? [{ value: String(e.rsvp.yes), label: `said yes, of ${e.rsvp.invited}` }] : []),
  ];
  const p = e.proposal;
  return (
    <Widget
      id={`event-${e.id}`}
      look="vivid"
      span={5}
      icon="heart"
      title={many ? e.name : `Your ${e.type_label.toLowerCase() || "event"}`}
      meta={e.status_label}
      desc={[e.dates_label, e.venue || e.city].filter(Boolean).join(", ")}
      foot={
        p?.link ? (
          <Btn href={p.link} variant="light" size="sm" icon="doc">
            {p.status === "accepted" ? `Your proposal, ${p.status_label.toLowerCase()}` : `Open proposal ${p.number}`}
          </Btn>
        ) : undefined
      }
    >
      <dl className="ev-stats">
        {items.map((s) => (
          <div key={s.label}>
            <dt>{s.label}</dt>
            <dd>{s.value}</dd>
          </div>
        ))}
      </dl>
      {nextFn && !on && (
        <p className="ev-next">
          First up: <b>{nextFn.name}</b>, {nextFn.date_label}, {nextFn.time_label}
          {nextFn.venue ? `, ${nextFn.venue}` : ""}
        </p>
      )}
      {p && <p className="ev-next">Proposal {p.number}, {p.status_label.toLowerCase()}. A planner checked it before it reached you.</p>}
    </Widget>
  );
}

function Functions({ e }: { e: Ev }) {
  if (!e.functions.length) return null;
  return (
    <Widget id={`fns-${e.id}`} hue="a" span={7} icon="cal" title="Functions and venues" meta={`${e.functions.length} ${e.functions.length === 1 ? "function" : "functions"}`}>
      <ol className="fn-list">
        {e.functions.map((f, i) => (
          <li key={`${f.name}-${i}`} className="inner">
            <span className="fn-list__when mono">
              {f.date_label}
              <small>{f.time_label}</small>
            </span>
            <span className="fn-list__what">
              <b>{f.name}</b>
              <small>
                <Icon name="pin" />
                {f.venue || e.venue || e.city}
              </small>
            </span>
          </li>
        ))}
      </ol>
    </Widget>
  );
}

function Payments({ e }: { e: Ev }) {
  return (
    <Widget id={`pay-${e.id}`} hue="b" span={6} icon="wallet" title="Payments" meta={e.due.amount > 0 ? `${e.due.label} due` : "Nothing due"}>
      <Stats
        items={[
          { value: lakh(e.paid.amount), label: "Paid" },
          { value: lakh(e.due.amount), label: "Due" },
          { value: lakh(e.upcoming.amount), label: "Coming up" },
        ]}
      />
      {e.payments.length > 0 ? (
        <ul className="bills">
          {billsInOrder(e.payments)
            .slice(0, 5)
            .map((p, i) => (
              <BillRow key={`${p.number}-${i}`} item={p} />
            ))}
        </ul>
      ) : (
        <p className="w__fine">No payments yet. Your planner sends each one with its link.</p>
      )}
    </Widget>
  );
}

function Rsvps({ e }: { e: Ev }) {
  const r = e.rsvp;
  const a = useAssistant();
  if (r.invited === 0)
    return <Widget id={`rsvp-${e.id}`} hue="c" span={6} icon="users" title="RSVPs" desc="Once your guest list is in, you'll see who's said yes here. Your planner sets it up with you." />;
  return (
    <Widget id={`rsvp-${e.id}`} hue="c" span={6} icon="users" title="RSVPs" meta={`${r.invited} invited`}>
      <p className="rsvp-k">
        <b>{r.yes}</b> said yes
      </p>
      <Progress value={r.invited ? r.yes / r.invited : 0} />
      <dl className="rsvp-row">
        {(
          [
            ["Yes", r.yes],
            ["Maybe", r.maybe],
            ["No", r.no],
            ["Waiting", r.waiting],
          ] as const
        ).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </Widget>
  );
}

function EventsMe(me: MeData) {
  const page = me.page as MeEvents & MePage;
  const events = page.events ?? [];
  return (
    <div className="grid grid--flow">
      {events.length === 0 && <Widget id="no-event" hue="a" span={6} icon="heart" title="No event yet" desc="Once you've booked with us, your functions, payments and RSVPs show here." />}
      {events.map((e) => (
        <EventBlock key={e.id} e={e} today={me.site.today} many={events.length > 1} />
      ))}
      <Info {...me} />
      <Contact {...me} />
    </div>
  );
}

function EventBlock({ e, today, many }: { e: Ev; today: string; many: boolean }) {
  return (
    <>
      <Countdown e={e} today={today} many={many} />
      <Functions e={e} />
      <Payments e={e} />
      <Rsvps e={e} />
    </>
  );
}

export const eventsMe: MeParts = {
  body: EventsMe,
  about: ["The countdown to your event", "Your functions, dates and venues", "Your payments, made and due", "Who's said yes", "Your proposal"],
};
