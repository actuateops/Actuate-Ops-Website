// One appointment: who, when, with whom, and what can happen next. Moving
// lists the free times (the appointment's own time counts as free); a
// cancelled or missed appointment can be booked again the same way.

import { useId, useState } from "react";
import { Link } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { formatDate, formatTime } from "../../../shared/dates.ts";
import { duration as fmtDuration, phone as fmtPhone } from "../../../shared/format.ts";
import { post } from "../../lib/api.ts";
import { useAction, useRec } from "../../lib/data.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { Dialog } from "../../components/Dialog.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Button, KeyValues, Note, Segmented, Status } from "../../components/ui.tsx";
import { Icon } from "../../components/Icons.tsx";
import { SlotFinder } from "./BookDialog.tsx";
import { DentistDot, canNoShow, labelOf, minutesBetween, nextStep, timeRange, useApptStatus, useClinic, useNow, type Appt, type Chair, type Patient, type Provider, type Slot } from "./kit.tsx";
import "./clinic.css";

export function ApptDialog({ appt, providers, chairs, onClose, onMoved }: { appt: Rec<Appt> | null; providers: Rec<Provider>[]; chairs: Rec<Chair>[]; onClose: () => void; onMoved?: (a: Rec<Appt>) => void }) {
  return (
    <Dialog open={!!appt} onClose={onClose} title={appt?.data.patient_name ?? "Appointment"} size="medium">
      {appt && <ApptBody key={appt.id} appt={appt} providers={providers} chairs={chairs} onClose={onClose} onMoved={onMoved} />}
    </Dialog>
  );
}

function ApptBody({ appt, providers, chairs, onClose, onMoved }: { appt: Rec<Appt>; providers: Rec<Provider>[]; chairs: Rec<Chair>[]; onClose: () => void; onMoved?: (a: Rec<Appt>) => void }) {
  const boot = useBoot();
  const can = useCan();
  const now = useNow();
  const toast = useToast();
  const status = useApptStatus();
  const { w, W, statuses } = useClinic();
  const patient = useRec<Patient>("patient", appt.data.patient_id);
  const [mode, setMode] = useState<"view" | "move" | "cancel">("view");
  const a = appt.data;
  const day = a.start.slice(0, 10);
  const mins = minutesBetween(a.start, a.end);
  const dentist = providers.find((p) => p.id === a.provider_id);
  const chair = chairs.find((c) => c.id === a.chair_id);
  const edit = can("calendar", "edit");
  const step = nextStep(a, boot.today, w);
  const noShow = day === boot.today && canNoShow(a, now.at);
  const gone = a.status === "cancelled" || a.status === "no_show";
  const movable = a.status !== "done" && (gone || day >= boot.today || ["booked", "confirmed"].includes(a.status));
  const busy = status.pendingId === appt.id;
  const p = patient.data?.data;

  if (mode === "move")
    return (
      <MovePanel
        appt={appt}
        providers={providers}
        again={gone}
        onBack={() => setMode("view")}
        onMoved={(r) => {
          setMode("view");
          toast(`${gone ? "Booked again" : "Moved"}: ${formatDate(r.data.start.slice(0, 10), { weekday: true, noYear: true })} at ${formatTime(r.data.start)}`);
          onMoved?.(r);
        }}
      />
    );

  if (mode === "cancel")
    return (
      <div className="dialog__body">
        <Note tone="warn">
          Cancel {a.patient_name}'s appointment on {formatDate(day, { weekday: true, noYear: true })} at {formatTime(a.start)}? The time becomes free for other patients.
        </Note>
        <div className="dialog__actions">
          <Button onClick={() => setMode("view")}>Keep appointment</Button>
          <Button
            variant="danger"
            busy={busy}
            onClick={async () => {
              if (await status.set(appt, "cancelled")) onClose();
            }}
          >
            Cancel appointment
          </Button>
        </div>
      </div>
    );

  return (
    <div className="dialog__body">
      <div className="dn-appt-who">
        <div className="dn-appt-who__main">
          <Link to={`/patients/${a.patient_id}`} className="dn-appt-who__name">
            Open patient record
            <Icon name="arrowRight" />
          </Link>
          {p?.phone && (
            <a className="dn-appt-who__phone" href={`tel:${p.phone}`}>
              <Icon name="phone" />
              {fmtPhone(p.phone)}
            </a>
          )}
        </div>
        <Status options={statuses} value={a.status} />
      </div>
      {(p?.alert || !!p?.allergies?.length) && (
        <Note tone="bad" icon="alert">
          {p.alert && (
            <p>
              <strong>Medical alert:</strong> {p.alert}
            </p>
          )}
          {!!p.allergies?.length && (
            <p>
              <strong>Allergies:</strong> {p.allergies.join(", ")}
            </p>
          )}
        </Note>
      )}
      <KeyValues
        items={[
          ["When", `${formatDate(day, { weekday: true, noYear: day.slice(0, 4) === boot.today.slice(0, 4) })}, ${timeRange(a.start, a.end)} (${fmtDuration(mins)})`],
          [W.service, a.treatment_name || "Consultation"],
          [
            W.provider,
            dentist ? (
              <span className="dn-inline">
                <DentistDot colour={dentist.data.colour} />
                {dentist.data.name}
              </span>
            ) : (
              "Not on the list any more"
            ),
          ],
          [W.room, chair?.data.name ?? "None chosen"],
          ["Booked by", labelOf("appointment", "source", a.source)],
          ["Reminder", a.reminded_at ? "Sent on WhatsApp" : null],
          ["Notes", a.notes],
        ]}
      />
      {edit && (
        <div className="dialog__actions dn-appt-actions">
          {!gone && a.status !== "done" && (
            <Button variant="quiet" className="dialog__delete" icon="close" onClick={() => setMode("cancel")}>
              Cancel appointment
            </Button>
          )}
          {movable && (
            <Button icon="calendar" onClick={() => setMode("move")}>
              {gone ? "Book a new time" : "Move"}
            </Button>
          )}
          {noShow && (
            <Button variant="quiet" busy={busy && status.pendingStatus === "no_show"} disabled={busy} onClick={() => void status.set(appt, "no_show")}>
              No-show
            </Button>
          )}
          {step && (
            <Button variant="primary" busy={busy && status.pendingStatus === step.status} disabled={busy} onClick={() => void status.set(appt, step.status)}>
              {step.label}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function MovePanel({ appt, providers, again, onBack, onMoved }: { appt: Rec<Appt>; providers: Rec<Provider>[]; again: boolean; onBack: () => void; onMoved: (a: Rec<Appt>) => void }) {
  const boot = useBoot();
  const base = useId();
  const a = appt.data;
  const [day, setDay] = useState(a.start.slice(0, 10) >= boot.today ? a.start.slice(0, 10) : boot.today);
  const [who, setWho] = useState<"same" | "any">("same");
  const [chosen, setChosen] = useState<Slot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { w, W } = useClinic();
  const move = useAction((s: Slot) => post<Rec<Appt>>(`/clinic/appointments/${appt.id}/move`, { start: s.start, end: s.end, provider_id: s.provider_id, chair_id: s.chair_id ?? "" }));
  const mins = minutesBetween(a.start, a.end);
  const dentistOf = (id: string) => providers.find((p) => p.id === id)?.data.name ?? `the ${w.provider}`;
  const sameName = dentistOf(a.provider_id);

  return (
    <div className="dialog__body">
      <p className="dn-lead">
        Choose a new time for {a.treatment_name || "the appointment"} ({fmtDuration(mins)}). Its current time counts as free.
      </p>
      <div className="dn-move-bar">
        <div className="field">
          <label className="field__label" htmlFor={`${base}-day`}>
            Date
          </label>
          <input
            id={`${base}-day`}
            type="date"
            value={day}
            min={boot.today}
            onChange={(e) => {
              if (!e.target.value) return;
              setDay(e.target.value);
              setChosen(null);
            }}
          />
        </div>
        <div className="field">
          <span className="field__label">{W.provider}</span>
          <Segmented
            label={W.provider}
            value={who}
            onChange={(v) => {
              setWho(v);
              setChosen(null);
            }}
            options={[
              { value: "same", label: sameName },
              { value: "any", label: `Any ${w.provider}` },
            ]}
          />
        </div>
      </div>
      <SlotFinder
        day={day}
        onDay={(d) => {
          setDay(d);
          setChosen(null);
        }}
        today={boot.today}
        treatmentId={a.treatment_id || undefined}
        minutes={mins > 0 ? mins : undefined}
        providerId={who === "same" ? a.provider_id : undefined}
        exclude={appt.id}
        providers={providers}
        selected={chosen}
        onPick={(s) => {
          setChosen(s);
          setError(null);
        }}
      />
      <p className="dn-chosen" aria-live="polite">
        {chosen ? (
          <>
            New time: <strong>{formatDate(chosen.start.slice(0, 10), { weekday: true, noYear: true })} at {formatTime(chosen.start)}</strong> with {dentistOf(chosen.provider_id)}
          </>
        ) : (
          <span className="muted">Pick one of the free times above.</span>
        )}
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog__actions">
        <Button onClick={onBack}>Back</Button>
        <Button
          variant="primary"
          busy={move.isPending}
          disabled={!chosen}
          onClick={async () => {
            if (!chosen) return;
            setError(null);
            try {
              onMoved(await move.mutateAsync(chosen));
            } catch (err) {
              setError(err instanceof Error ? err.message : "Couldn't move the appointment.");
            }
          }}
        >
          {again ? "Book this time" : "Move appointment"}
        </Button>
      </div>
    </div>
  );
}
