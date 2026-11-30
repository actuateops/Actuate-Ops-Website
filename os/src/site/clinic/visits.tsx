// A patient's visits and prescriptions, as rows (in cards and on their own
// page), and cancelling one of their own visits from their page.

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { PrescriptionsCard, VisitItem } from "../../../shared/site.ts";
import { meKey, problem } from "../api.ts";
import { useAssistant } from "../assistant/context.tsx";
import { Fine, FormProblem } from "../cards/forms.tsx";
import { Paras } from "../cards/view.tsx";
import { useMeData } from "../data.tsx";
import { Icon } from "../icons.tsx";
import { Btn, Field, Tag } from "../kit.tsx";
import { cancelVisit } from "./api.ts";

/** The week's hours as rows, today marked. */
export function WeekHours({ days, today }: { days: { day: string; name: string; label: string; closed: boolean }[]; today: string }) {
  return (
    <ul className="week-hours">
      {days.map((d) => (
        <li key={d.day} className={d.day === today ? "is-today" : undefined} aria-current={d.day === today ? "date" : undefined}>
          <span className="week-hours__d">{d.name}</span>
          <span className="week-hours__t">{d.closed ? "Closed" : d.label}</span>
        </li>
      ))}
    </ul>
  );
}

/** Cancel one of your own visits: a reason if you like, then the clinic is told. */
export function CancelVisit({ visit }: { visit: VisitItem }) {
  const me = useMeData();
  const qc = useQueryClient();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  if (!me) return null;
  if (done)
    return (
      <div className="answer-card" role="status">
        <p className="answer-card__title">
          <Icon name="check" />
          Cancelled
        </p>
        <Paras text={done} />
      </div>
    );
  return (
    <form
      className="answer-card"
      onSubmit={async (e) => {
        e.preventDefault();
        setSending(true);
        setError(null);
        try {
          // A product with its own cancel refreshes its own page; otherwise the page is fetched again.
          const own = me.product.me.cancel;
          const r = own ? await own(me, visit.id, reason.trim()) : await cancelVisit(me.token, visit.id, reason.trim());
          setDone(r.reply);
          if (!own) void qc.invalidateQueries({ queryKey: meKey(me.token) });
        } catch (err) {
          setError(problem(err));
        } finally {
          setSending(false);
        }
      }}
    >
      <p className="answer-card__title">Cancel {visit.label.replace(/^\w/, (c) => c.toLowerCase())}?</p>
      <p className="answer-card__sub">{[visit.treatment, visit.dentist].filter(Boolean).join(" with ")}. The time goes back to others, and the clinic is told.</p>
      <Field label="Why, if you'd like to say (optional)">{(id) => <input className="input" id={id} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
      <FormProblem error={error ? { field: null, text: error } : null} />
      <Btn type="submit" variant="primary" block busy={sending}>
        {sending ? "Cancelling" : "Cancel the visit"}
      </Btn>
      <Fine icon="wa">You'll get a message on WhatsApp too.</Fine>
    </form>
  );
}

/** A visit as a row: when, what, with whom, where it stands; a Cancel button on their own page. */
export function VisitRow({ visit }: { visit: VisitItem }) {
  const assistant = useAssistant();
  const me = useMeData();
  return (
    <li className="bill inner">
      <div className="bill__what">
        <p className="bill__name">{visit.label}</p>
        <p className="bill__sub">{[visit.treatment, visit.dentist].filter(Boolean).join(", ")}</p>
      </div>
      <Tag tone={visit.status === "cancelled" ? "warn" : visit.status === "completed" ? "ok" : "accent"}>{visit.status_label}</Tag>
      {me && visit.can_cancel && (
        <button type="button" className="btn btn--secondary btn--sm" onClick={() => assistant.say({ you: `Cancel ${visit.label.replace(/^\w/, (c) => c.toLowerCase())}`, body: <CancelVisit visit={visit} /> })}>
          Cancel
        </button>
      )}
    </li>
  );
}

/** Prescriptions as rows with their pages. */
export function PrescriptionRows({ items }: { items: PrescriptionsCard["items"] }) {
  return (
    <ul className="bills">
      {items.map((p, i) => {
        const inner = (
          <>
            <span className="rx__icon" aria-hidden="true">
              <Icon name="doc" />
            </span>
            <span className="rx__what">
              <span className="bill__name">Prescription, {p.date_label}</span>
              <span className="bill__sub">{[p.dentist, p.medicines ? `${p.medicines} ${p.medicines === 1 ? "medicine" : "medicines"}` : ""].filter(Boolean).join(", ")}</span>
            </span>
            {p.link && <Icon name="chev" className="bill__go" />}
          </>
        );
        return (
          <li key={`${p.date}-${i}`}>
            {p.link ? (
              <a className="rx inner rx--link" href={p.link} target="_blank" rel="noopener">
                {inner}
              </a>
            ) : (
              <div className="rx inner">{inner}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
