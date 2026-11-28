// A proposal as the customer sees it: what's included and the price, never
// the company's costs. They accept it here by typing their name.

import { useMemo, useState } from "react";
import { useParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { entity } from "../../../shared/entities.ts";
import { optionLabel } from "../../../shared/schema.ts";
import { formatDate } from "../../../shared/dates.ts";
import { money } from "../../../shared/format.ts";
import { post } from "../../lib/api.ts";
import { Button, Note } from "../../components/ui.tsx";
import { Icon } from "../../components/Icons.tsx";
import { PublicShell, PublicState, usePublic, type Face } from "./Shell.tsx";

interface ProposalData extends Face {
  proposal: {
    number: string;
    title: string;
    customer_name: string;
    event_type: string;
    date: string;
    guests: number | null;
    items: { section: string; desc: string; qty: number; unit: string; price: number; amount: number }[];
    terms: string;
    valid_until: string;
    status: string;
    accepted_name: string;
    accepted_at: string;
    tax: number | null;
  };
  totals: { subtotal: number; discount: number; taxable: number; tax: number; total: number };
  expired: boolean;
}

export function ProposalView() {
  const { token = "" } = useParams();
  const q = usePublic<ProposalData>(`/proposal/${token}`);
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const groups = useMemo(() => {
    const out = new Map<string, ProposalData["proposal"]["items"]>();
    for (const i of q.data?.proposal.items ?? []) out.set(i.section || "Included", [...(out.get(i.section || "Included") ?? []), i]);
    return [...out.entries()];
  }, [q.data]);
  if (!q.data) return <PublicState error={q.error} loading={q.isLoading} />;
  const { proposal: p, totals: t } = q.data;
  const types = entity("proposal")!.fields.find((f) => f.key === "event_type")!.options;
  const accepted = p.status === "accepted";
  return (
    <PublicShell face={q.data} title={p.title} wide>
      <section className="proposal-hero">
        <p className="paper__label">
          Proposal {p.number} for {p.customer_name}
        </p>
        <h1 tabIndex={-1}>{p.title}</h1>
        <p className="proposal-hero__facts">
          {p.event_type && <span>{optionLabel(types, p.event_type)}</span>}
          {p.date && (
            <span>
              <Icon name="calendar" />
              {formatDate(p.date, { weekday: true, long: true })}
            </span>
          )}
          {p.guests && (
            <span>
              <Icon name="users" />
              {p.guests} guests
            </span>
          )}
        </p>
      </section>
      <article className="paper">
        {groups.map(([section, items]) => (
          <section key={section}>
            <p className="paper__label">{section}</p>
            <table>
              <tbody>
                {items.map((i, k) => (
                  <tr key={k}>
                    <td>{i.desc}</td>
                    <td data-align="end" className="num muted">
                      {i.qty !== 1 && `${i.qty}${i.unit ? ` ${i.unit}` : ""} × ${money(i.price)}`}
                    </td>
                    <td data-align="end" className="num">
                      {money(i.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
        <div className="totals">
          <div>
            <span>Subtotal</span>
            <span>{money(t.subtotal)}</span>
          </div>
          {t.discount > 0 && (
            <div>
              <span>Discount</span>
              <span>−{money(t.discount)}</span>
            </div>
          )}
          {t.tax > 0 && (
            <div>
              <span>GST ({p.tax}%)</span>
              <span>{money(t.tax)}</span>
            </div>
          )}
          <div className="totals__grand">
            <span>Total</span>
            <span>{money(t.total)}</span>
          </div>
        </div>
        {p.terms && (
          <section>
            <p className="paper__label">Terms</p>
            <p className="small" style={{ whiteSpace: "pre-wrap" }}>
              {p.terms}
            </p>
          </section>
        )}
      </article>
      {accepted ? (
        <Note tone="good" icon="check">
          Accepted by {p.accepted_name}
          {p.accepted_at ? ` on ${formatDate(p.accepted_at.slice(0, 10))}` : ""}. Thank you. {q.data.brand.name} will be in touch about the next steps.
        </Note>
      ) : q.data.expired ? (
        <Note tone="warn">This proposal was valid until {formatDate(p.valid_until)}. Ask {q.data.brand.name} for an updated one.</Note>
      ) : p.status === "declined" ? (
        <Note tone="neutral">This proposal was declined.</Note>
      ) : (
        <form
          className="card accept"
          data-pad
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError(null);
            try {
              await post(`/public/proposal/${token}/accept`, { name, agree });
              await qc.invalidateQueries({ queryKey: ["public"] });
            } catch (err) {
              setError(err instanceof Error ? err.message : "Couldn't accept it.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <h2>Happy with it?</h2>
          <p className="muted">Accept here and {q.data.brand.name} will confirm your booking and send the first invoice.{p.valid_until ? ` Valid until ${formatDate(p.valid_until)}.` : ""}</p>
          <div className="field">
            <label htmlFor="acc-name" className="field__label">
              Your full name
            </label>
            <input id="acc-name" required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          </div>
          <label className="check">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span>I accept this proposal and its terms.</span>
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <Button type="submit" variant="primary" busy={busy} disabled={!agree || name.trim().length < 2}>
            Accept the proposal
          </Button>
        </form>
      )}
    </PublicShell>
  );
}
