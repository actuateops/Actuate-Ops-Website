// Moving an enquiry between stages. Won turns it into a customer and an
// event (and offers to open it); lost asks why, for the reports. The other
// stages are a plain change.

import { useEffect, useId, useRef, useState } from "react";
import { useNavigate } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { ENQUIRY_STATUSES } from "../../../shared/entities.ts";
import { optionLabel } from "../../../shared/schema.ts";
import { post } from "../../lib/api.ts";
import { useAction, useSaveRec } from "../../lib/data.ts";
import { Dialog } from "../../components/Dialog.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Button } from "../../components/ui.tsx";
import { typeLabel, type Enq } from "./common.tsx";

const REASONS = ["Went with another planner", "Over their budget", "Dates changed", "Stopped replying", "Event called off"];

type Pending = { enq: Rec<Enq>; revert?: () => void } | null;

export function useStageChange() {
  const toast = useToast();
  const save = useSaveRec<Enq>("enquiry");
  const [won, setWon] = useState<Pending>(null);
  const [lost, setLost] = useState<Pending>(null);

  /** Moves an enquiry to a stage; `revert` puts a select back if it doesn't happen. */
  const pick = async (enq: Rec<Enq>, status: string, revert?: () => void) => {
    if (status === enq.data.status) return;
    if (status === "won") return setWon({ enq, revert });
    if (status === "lost") return setLost({ enq, revert });
    try {
      await save.mutateAsync({ id: enq.id, data: { status } });
      toast(`${enq.data.name} moved to ${optionLabel(ENQUIRY_STATUSES, status)}`);
    } catch (err) {
      revert?.();
      toast(err instanceof Error ? err.message : "Couldn't move it. Try again.", "error");
    }
  };

  const dialogs = (
    <>
      <WonDialog
        pending={won}
        onClose={(done) => {
          if (!done) won?.revert?.();
          setWon(null);
        }}
      />
      <LostDialog
        pending={lost}
        onClose={(done) => {
          if (!done) lost?.revert?.();
          setLost(null);
        }}
      />
    </>
  );

  return { pick, dialogs, markWon: (enq: Rec<Enq>) => setWon({ enq }), markLost: (enq: Rec<Enq>) => setLost({ enq }) };
}

function WonDialog({ pending, onClose }: { pending: Pending; onClose: (done: boolean) => void }) {
  const nav = useNavigate();
  const [eventId, setEventId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const won = useAction((id: string) => post<{ event_id: string }>(`/events/enquiries/${id}/won`));
  const enq = pending?.enq;
  useEffect(() => {
    if (pending) {
      setEventId(null);
      setError(null);
    }
  }, [pending]);
  const name = enq?.data.name ?? "";
  const what = enq ? typeLabel(enq.data.event_type).toLowerCase() || "event" : "event";
  return (
    <Dialog open={!!pending} onClose={() => onClose(!!eventId)} title={eventId ? `${name} is won` : `Mark ${name} as won?`} size="small">
      <div className="dialog__body">
        {eventId ? (
          <p>Their {what} is now in Events, in planning, with the date, guests and budget from the enquiry. Add the functions, vendors and guests there.</p>
        ) : (
          <p>This adds {name} as a customer and starts their {what} in Events, with the date, guests and budget from the enquiry.</p>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          {eventId ? (
            <>
              <Button onClick={() => onClose(true)}>Stay here</Button>
              <Button
                variant="primary"
                icon="arrowRight"
                onClick={() => {
                  onClose(true);
                  nav(`/events/${eventId}`);
                }}
              >
                Open the event
              </Button>
            </>
          ) : (
            <>
              <Button onClick={() => onClose(false)}>Cancel</Button>
              <Button
                variant="primary"
                busy={won.isPending}
                onClick={async () => {
                  if (!enq) return;
                  setError(null);
                  try {
                    const r = await won.mutateAsync(enq.id);
                    setEventId(r.event_id);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Couldn't mark it as won.");
                  }
                }}
              >
                Mark as won
              </Button>
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
}

function LostDialog({ pending, onClose }: { pending: Pending; onClose: (done: boolean) => void }) {
  const toast = useToast();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const lost = useAction((v: { id: string; reason: string }) => post(`/events/enquiries/${v.id}/lost`, { reason: v.reason }));
  const enq = pending?.enq;
  useEffect(() => {
    if (pending) {
      setReason(pending.enq.data.lost_reason ?? "");
      setError(null);
    }
  }, [pending]);
  const submit = async () => {
    if (!enq) return;
    setError(null);
    try {
      await lost.mutateAsync({ id: enq.id, reason: reason.trim() });
      toast(`${enq.data.name} marked as lost`);
      onClose(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that.");
    }
  };
  return (
    <Dialog open={!!pending} onClose={() => onClose(false)} title={`Why did ${enq?.data.name ?? "they"} go elsewhere?`} description="Reports show the reasons, so you can see what to change." size="small">
      <form
        className="dialog__body"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="field">
          <label htmlFor={id} className="field__label">
            Reason
          </label>
          <input ref={input} id={id} value={reason} maxLength={200} placeholder="In a few words" onChange={(e) => setReason(e.target.value)} aria-describedby={`${id}-quick`} />
          <div className="chips" id={`${id}-quick`} role="group" aria-label="Common reasons">
            {REASONS.map((r) => (
              <button
                key={r}
                type="button"
                className="chip"
                aria-pressed={reason === r}
                onClick={() => {
                  setReason(r);
                  input.current?.focus();
                }}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={() => onClose(false)}>Cancel</Button>
          <Button type="submit" variant="primary" busy={lost.isPending}>
            Mark as lost
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** The stage of an enquiry as a select on its card. Arrowing through the
    options on a keyboard doesn't fire a change for each one: it waits a
    moment for the choice to settle. */
export function StageSelect({ enq, onPick }: { enq: Rec<Enq>; onPick: (enq: Rec<Enq>, status: string, revert: () => void) => void }) {
  const [value, setValue] = useState(enq.data.status);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => setValue(enq.data.status), [enq.data.status]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <label className="ev-stage">
      <span className="sr-only">Stage for {enq.data.name}</span>
      <select
        value={value}
        onChange={(e) => {
          const v = e.target.value;
          setValue(v);
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => onPick(enq, v, () => setValue(enq.data.status)), 450);
        }}
      >
        {ENQUIRY_STATUSES.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>
    </label>
  );
}
