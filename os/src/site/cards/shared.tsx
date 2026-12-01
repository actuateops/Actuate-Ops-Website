// The cards and actions every product shares (shared/site.ts): a hand-over
// to a person, answers from the FAQs, the call-back form, bills; and the
// actions call, WhatsApp, ask, a call back, a link and "get my page".

import type { FaqCard, HandoffCard, InvoiceItem, LeadCard, MoneyCard } from "../../../shared/site.ts";
import { Icon } from "../icons.tsx";
import { Tag } from "../kit.tsx";
import type { ActionHandlers, CardProps, CardRenderers } from "../registry.ts";
import { LeadForm, MeLinkForm } from "./forms.tsx";
import { Actions } from "./view.tsx";

function Handoff({ card }: CardProps<HandoffCard>) {
  return (
    <div className="answer-card">
      <p className="answer-card__title">{card.title}</p>
      <p className="answer-card__sub">{card.text}</p>
      <Actions actions={card.actions} />
    </div>
  );
}

function Faq({ card }: CardProps<FaqCard>) {
  if (!card.items.length) return null;
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>From our questions and answers</span>
      </p>
      <div className="qa-list">
        {card.items.map((f, i) => (
          <div key={i} className="qa-list__item">
            <p className="qa-list__q">{f.q}</p>
            <p className="qa-list__a">{f.a}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function Lead({ card }: CardProps<LeadCard>) {
  if (card.state === "sent")
    return (
      <div className="answer-card" role="status">
        <p className="answer-card__title">
          <Icon name="check" />
          {card.title}
        </p>
        <p className="answer-card__sub">{card.text}</p>
      </div>
    );
  // The form itself (Event OS's enquiry has its own renderer in that product).
  if (card.lead === "enquiry") return null;
  return <LeadForm action={{ kind: "lead", label: card.title, lead: card.lead, message: card.text, details: {} }} title={card.title} text={card.text} />;
}

/** One bill or payment: what it's for, when, where it stands and the amount; the whole row opens its page (with UPI) when it has one. */
export function BillRow({ item }: { item: InvoiceItem }) {
  const due = item.due.amount > 0;
  const dueLine = due && item.due_date_label ? `${item.due.label} due ${item.due_date_label}` : "";
  // A payment that's only scheduled is dated by when it falls due: say that date once.
  const dated = dueLine && item.date_label === item.due_date_label ? "" : item.date_label;
  const inner = (
    <>
      <span className="bill__what">
        <span className="bill__name">{item.label || item.number}</span>
        <span className="bill__sub">{[item.number && item.label ? item.number : "", dated, dueLine].filter(Boolean).join(", ")}</span>
      </span>
      <span className="bill__end">
        <span className="bill__amt">{item.total.label}</span>
        <Tag tone={due ? "warn" : "ok"} icon={due ? undefined : "check"}>
          {item.status_label}
        </Tag>
      </span>
      {item.link && <Icon name="chev" className="bill__go" />}
    </>
  );
  return (
    <li>
      {item.link ? (
        <a className="bill inner bill--link" href={item.link} target="_blank" rel="noopener">
          {inner}
        </a>
      ) : (
        <div className="bill inner">{inner}</div>
      )}
    </li>
  );
}

/** Bills with anything still due first, then the newest. */
export const billsInOrder = (items: InvoiceItem[]) => [...items].sort((a, b) => Number(b.due.amount > 0) - Number(a.due.amount > 0) || b.date.localeCompare(a.date));

function Money({ card }: CardProps<MoneyCard>) {
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>{card.title}</span>
        <span>{card.balance.amount > 0 ? `${card.balance.label} to pay` : "Nothing to pay"}</span>
      </p>
      {card.items.length > 0 && (
        <ul className="bills">
          {billsInOrder(card.items).map((x, i) => (
            <BillRow key={`${x.number}-${i}`} item={x} />
          ))}
        </ul>
      )}
      <Actions actions={card.actions} />
    </div>
  );
}

export const SHARED_CARDS: CardRenderers = {
  handoff: Handoff,
  faq: Faq,
  lead: Lead,
  money: Money,
};

export const SHARED_ACTIONS: ActionHandlers = {
  call: { icon: "phone", href: (a) => a.href },
  whatsapp: { icon: "wa", href: (a) => a.href },
  link: { icon: "ext", href: (a) => a.href },
  ask: { icon: "spark", run: (a, x) => x.assistant.ask(a.message, { shown: a.label }) },
  lead: { icon: "phone", run: (a, x) => x.assistant.say({ you: a.label, body: <LeadForm action={a} /> }) },
  me: { icon: "user", run: (a, x) => x.assistant.say({ you: a.label, body: <MeLinkForm /> }) },
};
