// The customer's design approval page, in the studio's brand: the design's
// views and the designer's note, where the order has got to, and what it
// comes to (never the studio's costs). They approve it with their name, or
// ask for changes with a note; nothing is cast until they approve.

import { useState } from "react";
import { useParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { post } from "../../lib/api.ts";
import { Dialog } from "../../components/Dialog.tsx";
import { Avatar, Button, Note, Segmented } from "../../components/ui.tsx";
import { Icon } from "../../components/Icons.tsx";
import { PublicShell, PublicState, usePublic, type Face } from "../public/Shell.tsx";
import { StageTracker, type StageStep } from "./common.tsx";
import "./jewellery.css";

interface Money {
  amount: number;
  label: string;
}

interface ApprovalData extends Face {
  first_name: string;
  state: string;
  can_decide: boolean;
  order: {
    number: string;
    title: string;
    about: string;
    purity_label: string;
    weight_label: string;
    due_label: string;
    stage_label: string;
    stages: StageStep[];
    next_step: string;
    design: {
      version: number;
      note: string;
      by: string;
      date_label: string;
      parts: { label: string; weight_label: string }[];
      files: { id: string; name: string; type: string; url: string }[];
      approval: string;
      approved_label: string;
      change_note: string;
    } | null;
    money: {
      estimate: Money;
      rate: { purity_label: string; per_gram: Money; locked: boolean; date_label: string; text: string };
      advance: { asked: Money; paid: Money; date_label: string; mode_label: string };
      balance: Money;
      note: string;
      rules_note: string;
    };
    team: { name: string; title: string; initials: string; about: string }[];
  };
}

export function ApprovalView() {
  const { token = "" } = useParams();
  const q = usePublic<ApprovalData>(`/jewellery/approval/${token}`);
  const qc = useQueryClient();
  const [decision, setDecision] = useState<"approve" | "changes">("approve");
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState<string | null>(null);
  const [big, setBig] = useState<number | null>(null);
  if (!q.data) return <PublicState error={q.error} loading={q.isLoading} />;
  const d = q.data;
  const o = d.order;
  const des = o.design;
  const m = o.money;
  const files = des?.files ?? [];
  return (
    <PublicShell face={d} title={`Your design: ${o.title}`} wide>
      <section className="proposal-hero jw-approval-hero">
        <p className="paper__label">
          {d.state === "waiting" ? `Your design to approve, ${d.first_name}` : `Your design, ${d.first_name}`}
        </p>
        <h1 tabIndex={-1}>{o.title}</h1>
        <p className="proposal-hero__facts">
          <span>Order {o.number}</span>
          {o.purity_label && <span>{o.purity_label}</span>}
          {o.weight_label && <span>{o.weight_label}</span>}
          {o.due_label && (
            <span>
              <Icon name="calendar" />
              Ready by {o.due_label}
            </span>
          )}
        </p>
      </section>
      <section className="card" data-pad aria-labelledby="ap-stages">
        <h2 id="ap-stages" className="card__title">
          Where your order is
        </h2>
        {o.next_step && <p className="muted jw-gap-bottom">{o.next_step}</p>}
        <StageTracker steps={o.stages} label="Your order's stages" />
      </section>
      {des ? (
        <section className="card" data-pad aria-labelledby="ap-design">
          <div className="jw-ap-head">
            <h2 id="ap-design" className="card__title">
              Version {des.version} of the design
            </h2>
            <p className="muted small">{[des.by ? `By ${des.by}` : "", des.date_label ? `sent ${des.date_label}` : ""].filter(Boolean).join(", ")}</p>
          </div>
          {des.note && <p className="jw-design__note">{des.note}</p>}
          {files.length > 0 && (
            <div className="jw-ap-views">
              {files.map((f, i) => (
                <button key={f.id} type="button" className="jw-ap-view" onClick={() => setBig(i)} aria-label={`Open view ${i + 1} of ${files.length} full size`}>
                  {/^image\//.test(f.type) ? <img src={f.url} alt={`Design view ${i + 1} of ${files.length}`} /> : <span className="jw-thumb__file">PDF</span>}
                </button>
              ))}
            </div>
          )}
          {des.parts.length > 0 && (
            <ul className="jw-parts" aria-label="What's in it">
              {des.parts.map((p, i) => (
                <li key={i}>
                  <span>{p.label}</span>
                  <span className="num">{p.weight_label}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <Note tone="neutral">The design isn't ready to show yet.</Note>
      )}
      <section className="card" data-pad aria-labelledby="ap-money">
        <h2 id="ap-money" className="card__title">
          What it comes to
        </h2>
        <dl className="jw-sums jw-gap-top">
          <div>
            <dt>Estimate</dt>
            <dd className="num">About {m.estimate.label}</dd>
          </div>
          {m.advance.paid.amount > 0 && (
            <div>
              <dt>Advance paid{m.advance.date_label ? ` on ${m.advance.date_label}` : ""}</dt>
              <dd className="num">{m.advance.paid.label}</dd>
            </div>
          )}
          {m.advance.paid.amount > 0 && (
            <div className="jw-sums__total">
              <dt>Balance, on collection</dt>
              <dd className="num">About {m.balance.label}</dd>
            </div>
          )}
        </dl>
        <p className="muted small jw-gap-top">{m.rate.text}</p>
        <p className="muted small">{m.note}</p>
        {m.rules_note && <p className="muted small">{m.rules_note}</p>}
      </section>
      {reply ? (
        <Note tone="good" icon="check">
          {reply}
        </Note>
      ) : d.state === "approved" ? (
        <Note tone="good" icon="check">
          {des?.approved_label || "You've approved this design"}. Thank you. {d.brand.name} will keep you posted on WhatsApp as it's made.
        </Note>
      ) : d.state === "changes" ? (
        <Note tone="neutral" icon="edit">
          You asked for changes{des?.change_note ? `: "${des.change_note}"` : ""}. The designer will send you a new version here and on WhatsApp before anything is made.
        </Note>
      ) : d.can_decide && des ? (
        <form
          className="card accept jw-ap-form"
          data-pad
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            if (decision === "approve" && name.trim().length < 2) return setError("Type your name to approve the design.");
            if (decision === "approve" && !agree) return setError(`Tick "I approve version ${des.version} of this design" to approve it.`);
            if (decision === "changes" && note.trim().length < 3) return setError("Tell us what you'd like changed.");
            setBusy(true);
            try {
              const r = await post<{ reply: string }>(`/public/jewellery/approval/${token}`, decision === "approve" ? { decision, version: des.version, name: name.trim() } : { decision, version: des.version, note: note.trim() });
              setReply(r.reply);
              await qc.invalidateQueries({ queryKey: ["public"] });
            } catch (err) {
              setError(err instanceof Error ? err.message : "That didn't go through. Try again.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <h2>Happy with the design?</h2>
          <p className="muted">Approve it and the workshop starts on it. Or tell the designer what to change and you'll get a new version first. Nothing is made until you approve.</p>
          <Segmented
            label="Your decision"
            value={decision}
            onChange={(v) => (setDecision(v), setError(null))}
            options={[
              { value: "approve", label: "Approve it" },
              { value: "changes", label: "Ask for changes" },
            ]}
          />
          {decision === "approve" ? (
            <>
              <div className="field">
                <label htmlFor="ap-name" className="field__label">
                  Your full name
                </label>
                <input id="ap-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={120} />
              </div>
              <label className="check">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                <span>I approve version {des.version} of this design</span>
              </label>
            </>
          ) : (
            <div className="field jw-ap-note">
              <label htmlFor="ap-note" className="field__label">
                What would you like changed?
              </label>
              <textarea id="ap-note" rows={4} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder="Could the pendant be a little smaller?" />
            </div>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <Button type="submit" variant="primary" busy={busy}>
            {decision === "approve" ? "Approve the design" : "Send my changes"}
          </Button>
        </form>
      ) : null}
      {o.team.length > 0 && (
        <section className="card" data-pad aria-labelledby="ap-team">
          <h2 id="ap-team" className="card__title">
            Who's making it
          </h2>
          <ul className="jw-team-cards">
            {o.team.map((t) => (
              <li key={t.name}>
                <Avatar name={t.name} letters={t.initials} colour="var(--brand)" size={40} />
                <span>
                  <strong>{t.name}</strong>
                  <span className="muted small">{[t.title, t.about].filter(Boolean).join(" · ")}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="muted small jw-gap-top">Questions? Reply on WhatsApp, or call the studio{d.business.phone ? ` on ${d.business.phone.replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2")}` : ""}.</p>
        </section>
      )}
      <Dialog open={big !== null && !!files[big]} onClose={() => setBig(null)} title={big !== null ? `View ${big + 1} of ${files.length}` : "The design"} size="full">
        {big !== null && files[big] && (
          <div className="dialog__body jw-viewer">
            <img src={files[big]!.url} alt={`Design view ${big + 1} of ${files.length}`} />
            {files.length > 1 && (
              <div className="jw-viewer__bar">
                <Button size="small" icon="chevronLeft" onClick={() => setBig((big + files.length - 1) % files.length)}>
                  Previous view
                </Button>
                <Button size="small" onClick={() => setBig((big + 1) % files.length)}>
                  Next view
                  <Icon name="chevronRight" />
                </Button>
              </div>
            )}
          </div>
        )}
      </Dialog>
    </PublicShell>
  );
}
