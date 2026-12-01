// Event OS's cards in the conversation (shared/products/events/site.ts): a
// plan from one line, a date check, a budget, a look, the price list, past
// events, someone's event and its RSVPs; and the enquiry action and the
// lead card asking for one, both opening the enquiry form.

import type { AvailabilityCard, BudgetCard, EventCard, EventSummary, IdeasCard, PackagesCard, PlanCard, PortfolioCard, RsvpCard } from "../../../../shared/products/events/site.ts";
import type { LeadCard } from "../../../../shared/site.ts";
import { SHARED_CARDS } from "../../../site/cards/shared.tsx";
import { Actions } from "../../../site/cards/view.tsx";
import { useAssistant } from "../../../site/assistant/context.tsx";
import { Icon } from "../../../site/icons.tsx";
import { Chip, KV, Note, Tag } from "../../../site/kit.tsx";
import type { ActionHandlers, CardProps, CardRenderers } from "../../../site/registry.ts";
import { EnquiryForm, factsOf, lakh, Mood, Split } from "./parts.tsx";

function Plan({ card }: CardProps<PlanCard>) {
  const facts = [card.event_label, card.city, card.guests ? `${card.guests.toLocaleString("en-IN")} guests` : "", card.date_label].filter(Boolean).join(", ");
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>{card.title}</span>
        {card.budget && <span>of {card.budget.label}</span>}
      </p>
      {facts && <p className="answer-card__sub">{facts}</p>}
      <ul className="fns" aria-label="Functions">
        {card.functions.map((f) => (
          <li key={f.name} className="fn" title={f.about}>
            {f.name}
          </li>
        ))}
      </ul>
      <Split split={card.split} label={card.budget ? `How ${card.budget.label} splits` : "How a typical budget splits"} />
      <p className="split__total">
        <span>Usually</span>
        <b>{card.estimate.label}</b>
      </p>
      {card.budget_note && <p className="answer-card__sub">{card.budget_note}</p>}
      {card.availability && (
        <p className={`date-status${card.availability.free ? "" : " is-booked"}`}>
          <span className="badge" aria-hidden="true">
            <Icon name={card.availability.free ? "check" : "close"} />
          </span>
          {card.availability.label}
        </p>
      )}
      <Actions actions={card.actions} look="btn" />
      <Note icon="shield">A planner checks every proposal before it reaches you.</Note>
    </div>
  );
}

function Availability({ card }: CardProps<AvailabilityCard>) {
  const a = useAssistant();
  return (
    <div className="answer-card">
      <p className={`date-status${card.free ? "" : " is-booked"}`}>
        <span className="badge" aria-hidden="true">
          <Icon name={card.free ? "check" : "close"} />
        </span>
        {card.date_label}: {card.free ? "free" : "booked"}
      </p>
      <p className="answer-card__sub">{card.label}.</p>
      {card.nearby.length > 0 && (
        <>
          <p className="answer-card__k mono">
            <span>{card.free ? "Also free nearby" : "Free nearby"}</span>
          </p>
          <div className="chips">
            {card.nearby.map((d) => (
              <Chip key={d.date} icon="cal" onClick={() => a.ask(`Are you free on ${d.label}?`)}>
                {d.label}
              </Chip>
            ))}
          </div>
        </>
      )}
      <Actions actions={card.actions} look="btn" />
    </div>
  );
}

function Budget({ card }: CardProps<BudgetCard>) {
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>
          {card.guests.toLocaleString("en-IN")} guests, {card.decor} décor
        </span>
        <span>{card.per_guest_label}</span>
      </p>
      <p className="answer-card__title">{card.range_label}</p>
      <KV items={card.lines.map((l) => [<span key="k">{l.label}<small className="kv__sub">{l.basis}</small></span>, l.low === l.high ? l.low_label : `${l.low_label} to ${l.high_label}`])} />
      <Note icon="shield">{card.note}</Note>
      <Actions actions={card.actions} look="btn" />
    </div>
  );
}

function Ideas({ card }: CardProps<IdeasCard>) {
  const a = useAssistant();
  return (
    <div className="answer-card mood">
      <p className="answer-card__k mono">
        <span>{card.fallback ? "One of our favourite looks" : "A look that fits"}</span>
      </p>
      <p className="answer-card__title">{card.name}</p>
      <Mood theme={card} />
      <Actions actions={card.actions} look="btn" />
      {card.others.length > 0 && (
        <div className="chips" role="group" aria-label="Other looks">
          {card.others.slice(0, 4).map((o) => (
            <Chip key={o} icon="palette" onClick={() => a.ask(`Show me ${o}`)}>
              {o}
            </Chip>
          ))}
        </div>
      )}
    </div>
  );
}

function Packages({ card }: CardProps<PackagesCard>) {
  return (
    <div className="answer-card">
      {card.groups.map((g) => (
        <div key={g.section} className="price-group">
          <p className="answer-card__k mono">
            <span>{g.label}</span>
          </p>
          <KV items={g.items.map((i) => [i.name, i.price_label])} />
        </div>
      ))}
      {card.note && <Note>{card.note}</Note>}
      <Actions actions={card.actions} look="btn" />
    </div>
  );
}

function Portfolio({ card }: CardProps<PortfolioCard>) {
  return (
    <div className="answer-card">
      <ul className="folio-list">
        {card.items.map((p, i) => (
          <li key={`${p.title}-${i}`}>
            <p className="answer-card__title">{p.title}</p>
            <p className="folio-list__k mono">
              {p.type_label}, {p.city}, {p.month_label}
              {p.guests ? `, ${p.guests.toLocaleString("en-IN")} guests` : ""}
            </p>
            <p className="answer-card__sub">{p.about}</p>
          </li>
        ))}
      </ul>
      <Actions actions={card.actions} />
    </div>
  );
}

/** Someone's event: when and where, its functions, RSVPs and the proposal. */
export function EventSummaryView({ e }: { e: EventSummary }) {
  return (
    <>
      <p className="answer-card__k mono">
        <span>{e.type_label}</span>
        <Tag tone="accent">{e.status_label}</Tag>
      </p>
      <p className="answer-card__title">{e.name}</p>
      <p className="answer-card__sub">{[e.dates_label, e.venue || e.city].filter(Boolean).join(", ")}</p>
      {e.functions.length > 0 && <KV items={e.functions.map((f) => [f.name, [f.date_label, f.time_label, f.venue].filter(Boolean).join(", ")])} />}
      {e.rsvp.invited > 0 && (
        <p className="answer-card__sub">
          {e.rsvp.yes} of {e.rsvp.invited} said yes, {e.rsvp.maybe} maybe, {e.rsvp.no} no, {e.rsvp.waiting} still to answer.
        </p>
      )}
      {e.proposal?.link && (
        <div className="msg__acts">
          <a className="btn btn--secondary btn--sm" href={e.proposal.link} target="_blank" rel="noopener">
            <Icon name="doc" />
            Proposal {e.proposal.number}, {e.proposal.status_label.toLowerCase()}
          </a>
        </div>
      )}
    </>
  );
}

function Event({ card }: CardProps<EventCard>) {
  return (
    <div className="answer-card">
      <EventSummaryView e={card.event} />
    </div>
  );
}

function Rsvp({ card }: CardProps<RsvpCard>) {
  const c = card.counts;
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>RSVPs, {card.event}</span>
        <span>{c.invited} invited</span>
      </p>
      <dl className="rsvp-row">
        {(
          [
            ["Yes", c.yes],
            ["Maybe", c.maybe],
            ["No", c.no],
            ["Waiting", c.waiting],
          ] as const
        ).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {card.text && <p className="answer-card__sub">{card.text}</p>}
    </div>
  );
}

/** The lead card: Event OS's "enquiry" opens its own form; any other lead is the shared one. */
function Lead(p: CardProps<LeadCard>) {
  const { card } = p;
  if (card.lead === "enquiry" && card.state !== "sent") return <EnquiryForm facts={factsOf(card.actions)} title={card.title} text={card.text} />;
  const Shared = SHARED_CARDS.lead!;
  return <Shared {...p} />;
}

export const EVENTS_CARDS: CardRenderers = {
  plan: Plan,
  availability: Availability,
  budget: Budget,
  ideas: Ideas,
  packages: Packages,
  portfolio: Portfolio,
  event: Event,
  rsvp: Rsvp,
  lead: Lead,
};

export const EVENTS_ACTIONS: ActionHandlers = {
  enquiry: { icon: "doc", run: (a, x) => x.assistant.say({ you: a.label, body: <EnquiryForm facts={a.facts} title={a.label} /> }) },
};

export { lakh };
