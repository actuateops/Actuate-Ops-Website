// An event company's enquiry form, for its website or Instagram bio. Each
// enquiry lands in Enquiries with a follow-up for today.

import { useState } from "react";
import { EVENT_TYPES } from "../../../shared/entities.ts";
import { post } from "../../lib/api.ts";
import { Button, Note } from "../../components/ui.tsx";
import { Icon } from "../../components/Icons.tsx";
import { PublicShell, PublicState, usePublic, type Face } from "./Shell.tsx";

export function EnquiryForm() {
  const q = usePublic<Face>("/brand");
  const [v, setV] = useState({ name: "", phone: "", email: "", event_type: "", date: "", city: "", guests: "", message: "", website: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  if (!q.data) return <PublicState error={q.error} loading={q.isLoading} />;
  if (q.data.product !== "events") return <PublicState error={new Error("There's no enquiry form here.")} loading={false} />;
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value });
  if (sent)
    return (
      <PublicShell face={q.data} title="Thank you">
        <section className="card booked" data-pad>
          <span className="empty__icon">
            <Icon name="check" />
          </span>
          <h1 tabIndex={-1}>Thank you, {v.name.split(" ")[0]}</h1>
          <p>One of our planners will call you soon to talk it through.</p>
        </section>
      </PublicShell>
    );
  return (
    <PublicShell face={q.data} title="Plan an event with us">
      <form
        className="card"
        data-pad
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            await post("/public/enquiry", { ...v, guests: v.guests ? Number(v.guests) : undefined });
            setSent(true);
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't send it.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <h1 tabIndex={-1}>Tell us about your event</h1>
        <p className="muted">A few details help us come back with ideas. Only your name and number are needed.</p>
        <div className="form-grid" style={{ marginBlockStart: 14 }}>
          <div className="field">
            <label htmlFor="eq-name" className="field__label">
              Your name
            </label>
            <input id="eq-name" required autoComplete="name" value={v.name} onChange={set("name")} />
          </div>
          <div className="field">
            <label htmlFor="eq-phone" className="field__label">
              Mobile number
            </label>
            <input id="eq-phone" required type="tel" autoComplete="tel" value={v.phone} onChange={set("phone")} />
          </div>
          <div className="field">
            <label htmlFor="eq-type" className="field__label">
              What's the occasion?
            </label>
            <select id="eq-type" value={v.event_type} onChange={set("event_type")}>
              <option value="">Choose…</option>
              {EVENT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="eq-date" className="field__label">
              Date (if you know it)
            </label>
            <input id="eq-date" type="date" value={v.date} onChange={set("date")} />
          </div>
          <div className="field">
            <label htmlFor="eq-city" className="field__label">
              City
            </label>
            <input id="eq-city" value={v.city} onChange={set("city")} />
          </div>
          <div className="field">
            <label htmlFor="eq-guests" className="field__label">
              Roughly how many guests?
            </label>
            <input id="eq-guests" inputMode="numeric" value={v.guests} onChange={set("guests")} />
          </div>
          <div className="field">
            <label htmlFor="eq-email" className="field__label">
              Email (optional)
            </label>
            <input id="eq-email" type="email" autoComplete="email" value={v.email} onChange={set("email")} />
          </div>
          <div className="field" data-wide>
            <label htmlFor="eq-msg" className="field__label">
              Anything else? (optional)
            </label>
            <textarea id="eq-msg" rows={3} value={v.message} onChange={set("message")} placeholder="The feel you'd like, the budget you have in mind, venues you're considering" />
          </div>
          <input type="text" name="website" tabIndex={-1} autoComplete="off" className="sr-only" aria-hidden="true" value={v.website} onChange={set("website")} />
        </div>
        {error && (
          <Note tone="bad" icon="alert">
            {error}
          </Note>
        )}
        <div className="form-actions">
          <Button type="submit" variant="primary" busy={busy}>
            Send to {q.data.brand.short || q.data.brand.name}
          </Button>
        </div>
      </form>
    </PublicShell>
  );
}
