// Jewellery OS's cards in the conversation (shared/products/jewellery/
// site.ts): today's rates, a price worked out line by line, catalogue
// pieces, a design brief, consultation times and a booked one, old gold,
// ring sizes, care, the rules on large bills, the hallmark, someone's
// order, a note on the design, repairs and savings plans; and the actions
// that book a consultation, send a brief and approve a design.

import { Link } from "react-router";
import type { BillRulesCard, BriefCard, CareCard, CatalogueCard, ConsultBookedCard, ConsultCard, CustomOrderCard, DesignNoteCard, HallmarkCard, OldGoldCard, PriceItCard, RatesCard, RepairsCard, RingSizeCard, RingSizeRow, SavingsPlanCard } from "../../../../shared/products/jewellery/site.ts";
import { Actions } from "../../../site/cards/view.tsx";
import { useSiteDataMaybe } from "../../../site/data.tsx";
import { Icon } from "../../../site/icons.tsx";
import { cx, KV, Note, Progress, Tag } from "../../../site/kit.tsx";
import type { ActionHandlers, CardProps, CardRenderers } from "../../../site/registry.ts";
import { ApproveForm, PlanList, RepairList } from "./me.tsx";
import { BriefForm, ConsultBooked, ConsultForm, CopyCode, OldGoldSlip, Slip } from "./parts.tsx";
import { ShopPickRow } from "./shop/cards.tsx";

function Rates({ card }: CardProps<RatesCard>) {
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>Rates, a gram</span>
        <span>{card.set_label || card.date_label}</span>
      </p>
      <KV
        items={card.items.map((r) => [
          <span key="k">
            {r.label}
            <small className="kv__sub">{r.about}</small>
          </span>,
          <span key="v">
            {r.per_gram.label}
            {r.change_label && <small className="kv__sub">{r.change_label}</small>}
          </span>,
        ])}
      />
      <Note icon="info">{card.note}. Every price here is worked out from them.</Note>
    </div>
  );
}

function Price({ card }: CardProps<PriceItCard>) {
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>{card.title}</span>
        <span>{card.locked ? "Locked rate" : "Today's rate"}</span>
      </p>
      <p className="answer-card__sub">{card.rate_label}</p>
      <Slip lines={card.lines} gst={card.gst} total={card.about.label} basis />
      <Note icon="scale">{[card.making_note, card.note].filter(Boolean).join(" ")}</Note>
      {card.rule_note && <Note icon="shield">{card.rule_note}</Note>}
      <Actions actions={card.actions} look="btn" />
    </div>
  );
}

/** A link to the catalogue screen with the same words in its search. */
export function catalogueHref(href: (p: string) => string, text: string) {
  const h = href("catalogue");
  return text ? `${h}${h.includes("?") ? "&" : "?"}q=${encodeURIComponent(text)}` : h;
}

function Catalogue({ card }: CardProps<CatalogueCard>) {
  const x = useSiteDataMaybe();
  const shown = card.items.slice(0, 4);
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>{card.title}</span>
        {card.count > shown.length && <span>{shown.length} shown</span>}
      </p>
      {shown.length > 0 && (
        <ul className="picks">
          {shown.map((p, i) => (
            // With "Buy online" when the piece is on the online shop (shop/cards.tsx).
            <ShopPickRow key={p.id} p={p} i={i} />
          ))}
        </ul>
      )}
      {x && card.count > shown.length && (
        <p className="answer-card__sub">
          <Link to={catalogueHref(x.href, card.query.text)}>See all {card.count} in the catalogue</Link>
        </p>
      )}
      <Actions actions={card.actions} look="btn" />
      {card.note && <Note>{card.note}</Note>}
    </div>
  );
}

function Brief({ card }: CardProps<BriefCard>) {
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span className="ai-tag">
          <Icon name="spark" />
          {card.state === "sent" ? "With the designer" : card.from === "photo" ? "A brief from your photo" : "Your brief"}
        </span>
      </p>
      {card.brief && <p className="brief__text">{card.brief}</p>}
      {card.estimate && <KV items={[["At today's rate", card.estimate.label]]} />}
      {card.missing.length > 0 && <p className="answer-card__sub">A designer will still ask about: {card.missing.join(", ")}.</p>}
      {card.text && <p className="answer-card__sub">{card.text}</p>}
      <Actions actions={card.actions} look="btn" />
    </div>
  );
}

function Consult({ card }: CardProps<ConsultCard>) {
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>{card.title}</span>
        <span>{card.minutes} minutes</span>
      </p>
      {!card.note.includes(card.host) && <p className="answer-card__sub">With {card.host}.</p>}
      {card.actions.some((a) => a.kind === "design_consult") ? <Actions actions={card.actions} /> : <p className="answer-card__sub">No free times in the next week. Message us and we'll find one.</p>}
      {card.note && <Note icon="cal">{card.note}</Note>}
    </div>
  );
}

const Booked = ({ card }: CardProps<ConsultBookedCard>) => <ConsultBooked card={card} />;

function OldGoldC({ card }: CardProps<OldGoldCard>) {
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>Old gold{card.weight ? `, ${card.weight_label} at ${card.purity_label}` : ""}</span>
        <span>Estimate</span>
      </p>
      <OldGoldSlip card={card} />
      {!card.weight && card.per_gram.length > 0 && (
        <>
          <p className="answer-card__sub">After the {card.deduction_pct}% for melting, a gram:</p>
          <KV items={card.per_gram.map((p) => [p.label, p.amount.label])} />
        </>
      )}
      {card.steps.length > 0 && (
        <ol className="steps-list">
          {card.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      )}
      {card.note && <Note>{card.note}</Note>}
      <Actions actions={card.actions} look="btn" />
    </div>
  );
}

/** The ring size chart: Indian sizes with the inside diameter and circumference. */
export function RingChart({ rows, match, compact, label = "Indian ring sizes" }: { rows: RingSizeRow[]; match?: number | null; compact?: boolean; label?: string }) {
  return (
    <div className="ring-chart" tabIndex={0} role="region" aria-label={label}>
      <table>
        <thead>
          <tr>
            <th scope="col">Size</th>
            <th scope="col">{compact ? <abbr title="Inside diameter">Across</abbr> : "Inside diameter"}</th>
            <th scope="col">{compact ? <abbr title="Inside circumference">Round</abbr> : "Inside circumference"}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.size} className={cx(match === r.size && "is-match")} aria-current={match === r.size || undefined}>
              <th scope="row">{r.size}</th>
              <td>{r.diameter} mm</td>
              <td>{r.circumference} mm</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Ring({ card }: CardProps<RingSizeCard>) {
  return (
    <div className="answer-card">
      {card.match && <p className="answer-card__title">{card.match.label}</p>}
      {card.ways.length > 0 && (
        <ol className="steps-list">
          {card.ways.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ol>
      )}
      <RingChart rows={card.chart} match={card.match?.size} compact />
      {card.note && <Note icon="ruler">{card.note}</Note>}
    </div>
  );
}

function Care({ card }: CardProps<CareCard>) {
  return (
    <div className="answer-card">
      <ul className="care-list">
        {card.items.map((t) => (
          <li key={t.title}>
            <p className="care-list__t">{t.title}</p>
            <p className="answer-card__sub">{t.text}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function BillRules({ card }: CardProps<BillRulesCard>) {
  return (
    <div className="answer-card">
      <ul className="care-list">
        {card.items.map((t) => (
          <li key={t.title}>
            <p className="care-list__t">
              <Icon name="shield" />
              {t.title}
            </p>
            <p className="answer-card__sub">{t.text}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Hallmark({ card }: CardProps<HallmarkCard>) {
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>
          <Icon name="shield" /> HUID hallmark
        </span>
      </p>
      <p className="answer-card__sub">{card.text}</p>
      {card.steps.length > 0 && (
        <ol className="steps-list">
          {card.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      )}
    </div>
  );
}

function CustomOrder({ card }: CardProps<CustomOrderCard>) {
  const o = card.order;
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <CopyCode code={o.number} what="order number" />
        <Tag tone="accent">{o.stage_label}</Tag>
      </p>
      <p className="answer-card__title">{o.title}</p>
      <p className="answer-card__sub">{o.about}</p>
      <p className="progress-k">
        <span>
          {o.done} of {o.total} stages done
        </span>
        <span>Ready by {o.due_label}</span>
      </p>
      <Progress value={o.total ? o.done / o.total : 0} />
      {o.next_step && <p className="answer-card__sub">{o.next_step}</p>}
      {o.design && o.design.approval === "waiting" && <Actions actions={o.design.actions} look="btn" />}
    </div>
  );
}

function DesignNote({ card }: CardProps<DesignNoteCard>) {
  return (
    <div className="answer-card">
      <p className="answer-card__sub">{card.note}</p>
      <KV items={[[`A gram less, at ${card.rate_label.charAt(0).toLowerCase()}${card.rate_label.slice(1)}`, card.per_gram.label], ...(card.example ? ([[card.example.label, card.example.amount.label]] as [string, string][]) : [])]} />
      <Actions actions={card.actions} look="btn" />
    </div>
  );
}

const Repairs = ({ card }: CardProps<RepairsCard>) => (
  <div className="answer-card">
    <RepairList items={card.items} />
  </div>
);

const Plans = ({ card }: CardProps<SavingsPlanCard>) => (
  <div className="answer-card">
    <PlanList plans={card.plans} />
    {card.note && <Note>{card.note}</Note>}
  </div>
);

export const JEWELLERY_CARDS: CardRenderers = {
  metal_rates: Rates,
  gold_price: Price,
  catalogue: Catalogue,
  design_brief: Brief,
  design_consult: Consult,
  consult_booked: Booked,
  old_gold: OldGoldC,
  ring_size: Ring,
  jewellery_care: Care,
  bill_rules: BillRules,
  hallmark: Hallmark,
  custom_order: CustomOrder,
  design_note: DesignNote,
  jewellery_repairs: Repairs,
  savings_plan: Plans,
};

export const JEWELLERY_ACTIONS: ActionHandlers = {
  design_consult: { icon: "cal", run: (a, x) => x.assistant.say({ you: a.label, body: <ConsultForm start={a.start} label={a.label} mode={a.mode} topic={a.topic} /> }) },
  design_brief: { icon: "doc", run: (a, x) => x.assistant.say({ you: a.label, body: <BriefForm brief={a.brief} /> }) },
  design_approve: {
    icon: "check",
    run: (a, x) =>
      x.assistant.say({
        you: a.decision === "approve" ? "Approve the design" : "Ask for changes",
        body: (
          <div className="answer-card">
            <ApproveForm token={a.token} version={a.version} decision={a.decision} />
          </div>
        ),
      }),
  },
};
