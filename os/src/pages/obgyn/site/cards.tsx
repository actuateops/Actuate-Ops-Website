// OB/GYN OS's cards in the assistant's answers (shared/products/obgyn/
// site.ts): her dates and what's next, danger signs (call now, nothing
// else), the law on the baby's sex, which doctor to see, prices, delivery
// packages, a scan or test in plain words (its Hindi line a tap away),
// reports and vaccines. Their actions are the shared ones (ask, call,
// WhatsApp, a call back) and the clinic core's (book, cancel). Every word
// about care comes from the API; nothing here diagnoses.

import { useEffect, useState } from "react";
import type { ObgynDangerCard, ObgynDoctorCard, ObgynDueCard, ObgynExplainCard, ObgynLawCard, ObgynPackagesCard, ObgynPricesCard, ObgynReportsCard, ObgynVaccinesCard } from "../../../../shared/products/obgyn/site.ts";
import { useAssistant, useAssistantState } from "../../../site/assistant/context.tsx";
import { Actions, Paras } from "../../../site/cards/view.tsx";
import { useMeData, useSiteDataMaybe } from "../../../site/data.tsx";
import { Icon } from "../../../site/icons.tsx";
import { Avatar, Btn, Chip, Note, Tag } from "../../../site/kit.tsx";
import type { CardProps, CardRenderers } from "../../../site/registry.ts";
import { WeekLabel } from "./home.tsx";
import { LawLine, lowerFirst, lowerLead, rememberDue, Trimesters } from "./parts.tsx";

// ---------- Her dates ----------

function Due({ card }: CardProps<ObgynDueCard>) {
  const a = useAssistant();
  const data = useSiteDataMaybe();
  const me = useMeData();
  const coming = card.steps.filter((s) => ["now", "later", "due", "overdue", "booked"].includes(s.status) && !/after the birth/i.test(s.weeks_label)).slice(0, 3);
  // A visitor's dates from the conversation fill in the Due date and Pregnancy screens too (never on her own page).
  useEffect(() => {
    if (!me && card.lmp) rememberDue(card);
  }, [me, card]);
  return (
    <div className="answer-card ob-due">
      <p className="answer-card__k mono">
        <span>{card.title}</span>
        <span>{`${card.trimester_label} trimester`}</span>
      </p>
      <div className="preg preg--row">
        <WeekLabel label={card.label} />
        <p className="preg__due">
          Due <b>{card.edd_label}</b>
        </p>
      </div>
      <Trimesters progress={card.progress} trimester={card.trimester} />
      <p className="w__fine tri__fine">{card.counted}</p>
      {coming.length > 0 && (
        <ul className="ob-rows" aria-label="What comes next">
          {coming.map((s) => (
            <li key={s.id}>
              <span className="ob-rows__name">
                {s.name}
                <small>{[s.window_label, s.service?.price_label].filter(Boolean).join(", ")}</small>
              </span>
              {s.service && s.status !== "booked" ? (
                <button type="button" className="btn btn--secondary btn--sm" aria-label={`Book the ${lowerFirst(s.name)}`} onClick={() => a.ask(`Book the ${lowerFirst(s.name)}`)}>
                  Book
                </button>
              ) : (
                <Tag tone={s.status === "booked" ? "ok" : undefined}>{s.status_label}</Tag>
              )}
            </li>
          ))}
        </ul>
      )}
      {card.note && <Note icon="stethoscope">{card.note}</Note>}
      <Actions actions={card.actions} />
      {!me && data && data.product.screens.some((s) => s.path === "pregnancy") && (
        <div className="msg__acts">
          <Btn to={data.href("pregnancy")} size="sm" iconEnd="arrow">
            Your week by week
          </Btn>
        </div>
      )}
    </div>
  );
}

// ---------- Danger signs: call now ----------

function Danger({ card }: CardProps<ObgynDangerCard>) {
  return (
    <div className="urgent ob-danger" role="alert">
      <p className="urgent__title">
        <Icon name="alert" />
        {card.title}
      </p>
      {card.contact.call && (
        <Btn href={card.contact.call} variant="alert" block icon="phone">
          Call {card.contact.phone_label}
        </Btn>
      )}
      <p>
        <b>{card.labour_room}</b>
      </p>
      {card.reasons.length > 0 && (
        <p className="urgent__why">
          {card.reasons.map((r) => (
            <Tag key={r} tone="warn">
              {r}
            </Tag>
          ))}
        </p>
      )}
      <Paras text={card.text} />
      {card.note && <p className="urgent__note">{card.note}</p>}
      <Actions actions={card.actions.filter((x) => x.kind !== "call")} />
    </div>
  );
}

// ---------- The law ----------

function Law({ card }: CardProps<ObgynLawCard>) {
  return (
    <div className="answer-card ob-lawcard">
      <p className="answer-card__k mono">
        <span>
          <Icon name="shield" className="i--xs" /> {card.law}
        </span>
      </p>
      <p className="answer-card__title">{card.title}</p>
      <div className="answer-card__sub">
        <Paras text={card.text} />
      </div>
      <Actions actions={card.actions} />
    </div>
  );
}

// ---------- Which doctor ----------

function Doctor({ card }: CardProps<ObgynDoctorCard>) {
  return (
    <div className="answer-card">
      <div className="ob-doc">
        <Avatar name={card.name} tone="b" size="lg" />
        <div>
          <p className="answer-card__title">{card.name}</p>
          <p className="answer-card__sub">{[card.specialty_label, card.focus ? lowerFirst(card.focus) : ""].filter(Boolean).join(": ")}</p>
          {card.kind === "visiting" && card.days_label && <p className="answer-card__sub">{card.days_label}</p>}
        </div>
      </div>
      {card.reason && (
        <div className="answer-card__sub">
          <Paras text={card.reason} />
        </div>
      )}
      {card.visit && (
        <p className="ob-visit">
          <Icon name="cal" />
          <span>
            {card.visit.name}, {card.visit.duration_label}, {card.visit.price_label}
            {card.next && (
              <>
                . Next free <b>{lowerLead(card.next.label)}</b>
              </>
            )}
          </span>
        </p>
      )}
      {card.note && <Note icon="stethoscope">{card.note}</Note>}
      <Actions actions={card.actions} />
    </div>
  );
}

// ---------- Prices and packages ----------

function Prices({ card }: CardProps<ObgynPricesCard>) {
  const a = useAssistant();
  const scans = card.groups.some((g) => g.category === "scan");
  const data = useSiteDataMaybe();
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>From the price list</span>
      </p>
      <p className="answer-card__title">{card.title}</p>
      {card.groups.map((g) => (
        <div key={g.category} className="ob-group">
          {card.groups.length > 1 && <p className="ob-group__k">{g.label}</p>}
          <ul className="ob-rows">
            {g.items.map((i) => (
              <li key={i.id}>
                <span className="ob-rows__name">
                  {i.name}
                  <small>{[i.weeks_label, i.duration_label].filter(Boolean).join(", ")}</small>
                </span>
                <span className="ob-rows__amt">{i.price_label}</span>
                {i.key && (
                  <button type="button" className="icon-btn ob-rows__ask" aria-label={`What is the ${lowerFirst(i.name)}?`} onClick={() => a.ask(`What is the ${lowerFirst(i.name)}?`)}>
                    <Icon name="info" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {scans && <LawLine text={data?.site.obgyn?.law ?? ""} className="ob-law--fine" />}
      {card.note && <p className="answer-card__sub">{card.note}</p>}
      <Actions actions={card.actions} />
    </div>
  );
}

function Packages({ card }: CardProps<ObgynPackagesCard>) {
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>From the price list</span>
      </p>
      <p className="answer-card__title">{card.title}</p>
      <ul className="ob-rows">
        {card.items.map((p) => (
          <li key={p.id}>
            <span className="ob-rows__name">
              {p.name}
              {p.includes && <small>{p.includes}</small>}
            </span>
            <span className="ob-rows__amt">{p.price_label}</span>
          </li>
        ))}
      </ul>
      {card.insurance && (
        <p className="ob-visit">
          <Icon name="shield" />
          <span>{card.insurance}</span>
        </p>
      )}
      {card.note && <p className="answer-card__sub">{card.note}</p>}
      <Actions actions={card.actions} />
    </div>
  );
}

// ---------- In plain words ----------

function Explain({ card }: CardProps<ObgynExplainCard>) {
  // The answer above already says it in the conversation's language: the card offers the other one.
  const inHindi = useAssistantState().lang === "hi" && !!card.hi;
  const [other, setOther] = useState(false);
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>From the clinic's notes</span>
        <span>{[card.weeks_label, card.price_label].filter(Boolean).join(", ")}</span>
      </p>
      <p className="answer-card__title">{card.title}</p>
      {inHindi ? (
        other ? (
          <div className="answer-card__sub" lang="en">
            <Paras text={card.text} />
          </div>
        ) : (
          <div className="msg__acts">
            <Chip icon="globe" lang="en" onClick={() => setOther(true)}>
              Read it in English
            </Chip>
          </div>
        )
      ) : card.hi ? (
        other ? (
          <p className="ob-hi" lang="hi">
            {card.hi}
          </p>
        ) : (
          <div className="msg__acts">
            <Chip icon="globe" onClick={() => setOther(true)}>
              Explain in Hindi
            </Chip>
          </div>
        )
      ) : null}
      {card.note && <Note icon="stethoscope">{card.note}</Note>}
      <Actions actions={card.actions} />
    </div>
  );
}

// ---------- Her reports and vaccines ----------

function Reports({ card }: CardProps<ObgynReportsCard>) {
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>Your reports</span>
      </p>
      {card.items.length ? <ReportRows items={card.items} /> : <p className="answer-card__sub">No reports yet.</p>}
      {card.note && <p className="answer-card__sub">{card.note}</p>}
    </div>
  );
}

export function ReportRows({ items }: { items: ObgynReportsCard["items"] }) {
  return (
    <ul className="ob-rows">
      {items.map((r) => (
        <li key={r.id}>
          <span className="ob-rows__name">
            {r.name}
            <small>{r.date_label}</small>
          </span>
          <Tag tone={r.status === "ready" ? "ok" : r.status === "doctor" ? "accent" : undefined} icon={r.status === "ready" ? "check" : r.status === "doctor" ? "stethoscope" : "clock"}>
            {r.status_label}
          </Tag>
        </li>
      ))}
    </ul>
  );
}

function Vaccines({ card }: CardProps<ObgynVaccinesCard>) {
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>Your vaccines</span>
      </p>
      {card.items.length ? <VaccineRows items={card.items} /> : <p className="answer-card__sub">No vaccines on your page.</p>}
      {card.note && <p className="answer-card__sub">{card.note}</p>}
    </div>
  );
}

export function VaccineRows({ items }: { items: ObgynVaccinesCard["items"] }) {
  return (
    <ul className="ob-rows">
      {items.map((v, i) => (
        <li key={`${v.name}-${i}`}>
          <span className="ob-rows__name">
            {v.name}
            <small>{[v.dose_label, v.status === "given" ? v.date_label : ""].filter(Boolean).join(", ")}</small>
          </span>
          <Tag tone={v.status === "given" ? "ok" : v.status === "due" ? "accent" : undefined} icon={v.status === "given" ? "check" : undefined}>
            {v.status_label}
          </Tag>
        </li>
      ))}
    </ul>
  );
}

export const OBGYN_CARDS: CardRenderers = {
  obgyn_due: Due,
  obgyn_danger: Danger,
  obgyn_pcpndt: Law,
  obgyn_doctor: Doctor,
  obgyn_prices: Prices,
  obgyn_packages: Packages,
  obgyn_explain: Explain,
  obgyn_reports: Reports,
  obgyn_vaccines: Vaccines,
};
