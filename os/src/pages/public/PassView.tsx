// A guest's pass: the QR code they show at the entrance, the functions
// they're invited to, and their RSVP.

import { useState } from "react";
import { useParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { formatDate, formatTime } from "../../../shared/dates.ts";
import { post } from "../../lib/api.ts";
import { Qr } from "../../lib/qr.tsx";
import { Badge, Button, Note } from "../../components/ui.tsx";
import { Icon } from "../../components/Icons.tsx";
import { PublicShell, PublicState, usePublic, type Face } from "./Shell.tsx";

interface PassData extends Face {
  guest: { name: string; pax: number; status: string; room: string; checked_in: boolean };
  event: { name: string; start: string; end: string; venue: string; city: string; functions: { name: string; date: string; start: string; end: string; venue: string }[] };
  token: string;
}

const STATUS: Record<string, string> = { yes: "Coming", no: "Not coming", maybe: "Maybe", invited: "Not replied yet" };

export function PassView() {
  const { token = "" } = useParams();
  const q = usePublic<PassData>(`/pass/${token}`);
  const qc = useQueryClient();
  const [pax, setPax] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!q.data) return <PublicState error={q.error} loading={q.isLoading} />;
  const { guest: g, event: e } = q.data;
  const people = pax ?? g.pax;
  const answer = async (a: string) => {
    setBusy(a);
    setError(null);
    try {
      await post(`/public/pass/${token}/rsvp`, { answer: a, pax: people });
      await qc.invalidateQueries({ queryKey: ["public"] });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save your reply.");
    } finally {
      setBusy(null);
    }
  };
  const range = e.end && e.end !== e.start ? `${formatDate(e.start, { noYear: true })} to ${formatDate(e.end)}` : formatDate(e.start, { weekday: true, long: true });
  return (
    <PublicShell face={q.data} title={`${g.name}'s pass`}>
      <section className="pass">
        <p className="paper__label">You're invited to</p>
        <h1 tabIndex={-1}>{e.name}</h1>
        <p className="muted">
          {range}
          {e.venue ? ` · ${e.venue}` : ""}
          {e.city ? `, ${e.city}` : ""}
        </p>
        <div className="pass__qr">
          <Qr value={location.href} size={210} label={`Entry pass for ${g.name}`} />
        </div>
        <p className="pass__name">{g.name}</p>
        <p className="muted">
          {g.pax} {g.pax === 1 ? "person" : "people"} · <Badge tone={g.status === "yes" ? "good" : g.status === "no" ? "bad" : g.status === "maybe" ? "warn" : "neutral"}>{STATUS[g.status] ?? g.status}</Badge>
          {g.checked_in && <Badge tone="good">Checked in</Badge>}
        </p>
        <p className="small muted">Show this code at the entrance. It's yours alone, so please don't share it.</p>
        {g.room && (
          <Note icon="home">
            Your room: <strong>{g.room}</strong>
          </Note>
        )}
      </section>

      {e.functions.length > 0 && (
        <section className="card" data-pad>
          <h2 className="card__title">The functions</h2>
          <ul className="list">
            {e.functions.map((f, i) => (
              <li key={i}>
                <span className="time">{f.start ? formatTime(f.start) : ""}</span>
                <span className="list__main">
                  <span className="list__title">{f.name}</span>
                  <span className="list__sub">
                    {f.date ? formatDate(f.date, { weekday: true, noYear: true }) : ""}
                    {f.venue ? ` · ${f.venue}` : ""}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card rsvp" data-pad aria-labelledby="rsvp-h">
        <h2 id="rsvp-h" className="card__title">
          {g.status === "invited" ? "Will you come?" : "Change your reply"}
        </h2>
        <div className="rsvp__pax">
          <span>How many of you?</span>
          <Button size="small" icon="minus" aria-label="One fewer" disabled={people <= 1} onClick={() => setPax(Math.max(1, people - 1))}>
            {""}
          </Button>
          <strong className="num" aria-live="polite">
            {people}
          </strong>
          <Button size="small" icon="plus" aria-label="One more" disabled={people >= 20} onClick={() => setPax(Math.min(20, people + 1))}>
            {""}
          </Button>
        </div>
        <div className="rsvp__answers">
          <Button variant={g.status === "yes" ? "primary" : "secondary"} icon="check" busy={busy === "yes"} onClick={() => void answer("yes")}>
            Yes, we'll come
          </Button>
          <Button variant={g.status === "maybe" ? "primary" : "secondary"} busy={busy === "maybe"} onClick={() => void answer("maybe")}>
            Maybe
          </Button>
          <Button variant={g.status === "no" ? "primary" : "secondary"} busy={busy === "no"} onClick={() => void answer("no")}>
            Sorry, we can't
          </Button>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <p className="small muted">
          <Icon name="chat" /> You can also just reply to the invitation on WhatsApp.
        </p>
      </section>
    </PublicShell>
  );
}
