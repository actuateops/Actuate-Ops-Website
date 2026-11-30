// One class (a batch on one date): who's coming and the places left, its
// roll call, and changing it: cancelling it, another instructor taking it,
// or a new time or room, with the families told on WhatsApp. A change can
// be told later or undone.

import { useEffect, useId, useState } from "react";
import { formatDate } from "../../../shared/dates.ts";
import { plural } from "../../../shared/format.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { del, post } from "../../lib/api.ts";
import { useAction, useRec } from "../../lib/data.ts";
import { Dialog } from "../../components/Dialog.tsx";
import { Field, Select } from "../../components/fields.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, ButtonLink, KeyValues, Note, Segmented } from "../../components/ui.tsx";
import { autoNoticeWords, classState, Confirm, dayWord, placesWords, rollTo, runs, StateBadge, timeRange, useLocalNow, useLookups, type Session } from "./common.tsx";

interface Change {
  batch_id: string;
  batch_name: string;
  date: string;
  kind: string;
  cover_id: string;
  cover_name: string;
  start: string;
  end: string;
  room: string;
  reason: string;
  notified_at: string;
}

type Mode = "cancel" | "cover" | "moved";

export function ClassDialog({ x, onClose }: { x: Session | null; onClose: () => void }) {
  return x ? <ClassBody x={x} onClose={onClose} /> : null;
}

function ClassBody({ x, onClose }: { x: Session; onClose: () => void }) {
  const { today } = useBoot();
  const can = useCan();
  const now = useLocalNow();
  const state = classState(x, now);
  const change = useRec<Change>("class_change", x.change_id);
  const canChange = can("timetable", "edit") && runs(x) && x.date >= today && !x.change_id && state !== "done";
  const sameYear = x.date.slice(0, 4) === today.slice(0, 4);
  const title = `${x.batch}, ${dayWord(x.date, today) === "Today" ? "today" : formatDate(x.date, { weekday: true, noYear: sameYear })}`;
  return (
    <Dialog open onClose={onClose} title={title} description={`${timeRange(x.start, x.end)} in ${x.room_name}, with ${x.instructor}.`} size="medium">
      <div className="dialog__body">
        <div className="dn-classfacts">
          <StateBadge state={state} />
          {x.note && <span className="muted">{x.note}</span>}
        </div>
        <KeyValues
          items={[
            ["Students", plural(x.enrolled, "student")],
            ["Free trials", x.trials ? plural(x.trials, "free trial") : "None booked"],
            ["Make-ups", x.makeups ? plural(x.makeups, "make-up") : "None booked"],
            ["Places", `${placesWords(x.free)} of ${x.capacity}`],
            ["Instructor", x.instructor_id !== x.batch_instructor_id ? `${x.instructor} (covering)` : x.instructor],
          ]}
        />
        <div className="dn-actions">
          {/* An instructor sees every class on the timetable but takes only their own roll calls. */}
          {can("attendance") && runs(x) && x.mine !== false && (
            <ButtonLink to={rollTo(x.batch_id, x.date)} variant="primary" icon="checklist">
              {x.date > today ? "See who's expected" : can("attendance", "edit") ? "Take the roll call" : "Open the roll call"}
            </ButtonLink>
          )}
          <ButtonLink to={`/timetable/${x.batch_id}`} icon="arrowRight">
            Open the batch
          </ButtonLink>
        </div>
        {x.change_id && change.data && <ChangeBox id={x.change_id} c={change.data.data} auto={autoNoticeWords(x.date, x.start, now)} onDone={onClose} />}
        {canChange && <ChangeForm x={x} auto={autoNoticeWords(x.date, x.start, now)} onDone={onClose} />}
        {x.status === "holiday" && <Note tone="neutral">The studio is closed that day ({x.note}). Holidays are set in Settings, Studio.</Note>}
      </div>
    </Dialog>
  );
}

/** A change already made: tell the families, or undo it. */
function ChangeBox({ id, c, auto, onDone }: { id: string; c: Change; auto: string | null; onDone: () => void }) {
  const can = useCan();
  const toast = useToast();
  const [undo, setUndo] = useState(false);
  const tell = useAction(() => post<{ notified: number }>(`/dance/class-changes/${id}/notify`));
  const remove = useAction(() => del(`/r/class_change/${id}`));
  const edit = can("timetable", "edit");
  const what = c.kind === "cancelled" ? "Cancelled" : c.kind === "cover" ? `${c.cover_name || "Another instructor"} takes the class` : `New ${[c.start && c.end ? `time, ${timeRange(c.start, c.end)}` : "", c.room ? "room" : ""].filter(Boolean).join(" and ")}`;
  return (
    <section className="dn-changebox" aria-label="The change to this class">
      <p className="dn-changebox__what">
        {what}
        {c.reason ? `: ${c.reason}` : ""}
      </p>
      {c.notified_at ? (
        <p className="small">
          <Badge tone="good">Families told</Badge>
        </p>
      ) : edit ? (
        <div className="explained">
          <Button
            icon="send"
            busy={tell.isPending}
            aria-describedby={`${id}-why`}
            onClick={async () => {
              try {
                const r = await tell.mutateAsync(undefined);
                toast(r.notified ? `Told ${plural(r.notified, "family", "families")} on WhatsApp` : "There was nobody to tell");
                onDone();
              } catch (err) {
                toast(err instanceof Error ? err.message : "Couldn't send the messages.", "error");
              }
            }}
          >
            Tell the families now
          </Button>
          <p className="explained__why" id={`${id}-why`}>
            Sends each family in the batch a WhatsApp message about the change. {auto ? `Otherwise it goes on its own ${auto}.` : "The class is too soon for it to go on its own."}
          </p>
        </div>
      ) : (
        <p className="small muted">The families haven't been told yet.{auto ? ` They will be ${auto}.` : ""}</p>
      )}
      {edit && (
        <Button variant="quiet" icon="trash" onClick={() => setUndo(true)}>
          Undo the change
        </Button>
      )}
      <Confirm
        open={undo}
        onClose={() => setUndo(false)}
        title="Undo this change?"
        confirmLabel="Undo the change"
        danger
        busy={remove.isPending}
        onConfirm={async () => {
          try {
            await remove.mutateAsync(undefined);
            toast("The class is back to its usual time, room and instructor");
            setUndo(false);
            onDone();
          } catch (err) {
            toast(err instanceof Error ? err.message : "Couldn't undo it.", "error");
          }
        }}
      >
        <p>The class goes back to its usual time, room and instructor.{c.notified_at ? " The families were told about the change, so let them know it's back on." : ""}</p>
      </Confirm>
    </section>
  );
}

/** Cancel the class, mark a cover, or move it, and tell the families. */
function ChangeForm({ x, auto, onDone }: { x: Session; auto: string | null; onDone: () => void }) {
  const toast = useToast();
  const lookups = useLookups();
  const base = useId();
  const [mode, setMode] = useState<Mode | null>(null);
  const [v, setV] = useState({ reason: "", cover_id: "", start: x.start, end: x.end, room: x.room, notify: true });
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setError(null), [mode]);
  const cancel = useAction(() => post<{ notified: number }>(`/dance/batches/${x.batch_id}/cancel`, { date: x.date, reason: v.reason, notify: v.notify }));
  const make = useAction(async () => {
    const data = mode === "cover" ? { batch_id: x.batch_id, date: x.date, kind: "cover", cover_id: v.cover_id, reason: v.reason } : { batch_id: x.batch_id, date: x.date, kind: "moved", start: v.start !== x.start || v.end !== x.end ? v.start : "", end: v.start !== x.start || v.end !== x.end ? v.end : "", room: v.room !== x.room ? v.room : "", reason: v.reason };
    const rec = await post<{ id: string }>("/r/class_change", data);
    const told = v.notify ? await post<{ notified: number }>(`/dance/class-changes/${rec.id}/notify`) : { notified: 0 };
    return told;
  });
  const others = (lookups.data?.instructors ?? []).filter((i) => i.status !== "left" && i.id !== x.instructor_id);
  const busy = cancel.isPending || make.isPending;
  const id = (k: string) => `${base}-${k}`;

  const submit = async () => {
    setError(null);
    if (mode === "cover" && !v.cover_id) return setError("Choose who takes the class.");
    if (mode === "moved" && v.start === x.start && v.end === x.end && v.room === x.room) return setError("Change the time or the room first.");
    try {
      const r = mode === "cancel" ? await cancel.mutateAsync(undefined) : await make.mutateAsync(undefined);
      const what = mode === "cancel" ? "Class cancelled" : mode === "cover" ? "Cover saved" : "New time or room saved";
      toast(`${what}.${v.notify ? ` ${r.notified ? `${plural(r.notified, "family", "families")} told on WhatsApp.` : "There was nobody to tell."}` : auto ? ` The families will be told ${auto}.` : " The families haven't been told yet."}`);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't change the class.");
    }
  };

  return (
    <section className="dn-changeform" aria-labelledby={id("h")}>
      <h3 id={id("h")} className="dn-label">
        Change this class
      </h3>
      <Segmented<Mode | "">
        label="What changes"
        value={mode ?? ""}
        onChange={(m) => setMode(m || null)}
        options={[
          { value: "cancel", label: "Cancel it" },
          { value: "cover", label: "Another instructor" },
          { value: "moved", label: "New time or room" },
        ]}
      />
      {mode && (
        <form
          className="dn-changeform__body"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className="form-grid">
            {mode === "cover" && (
              <div className="field">
                <label htmlFor={id("cover")} className="field__label">
                  Taken by <span className="field__req">(needed)</span>
                </label>
                <Select id={id("cover")} value={v.cover_id} options={others.map((i) => ({ value: i.id, label: i.name }))} onChange={(c) => setV({ ...v, cover_id: c })} placeholder="Choose an instructor" />
              </div>
            )}
            {mode === "moved" && (
              <>
                <Field label="Starts at" id={id("start")}>
                  <input id={id("start")} type="time" value={v.start} onChange={(e) => setV({ ...v, start: e.target.value })} />
                </Field>
                <Field label="Ends at" id={id("end")}>
                  <input id={id("end")} type="time" value={v.end} onChange={(e) => setV({ ...v, end: e.target.value })} />
                </Field>
                <div className="field">
                  <label htmlFor={id("room")} className="field__label">
                    Room
                  </label>
                  <Select id={id("room")} required value={v.room} options={(lookups.data?.rooms ?? []).map((r) => ({ value: r.id, label: r.name }))} onChange={(r) => setV({ ...v, room: r })} />
                </div>
              </>
            )}
            <Field label="Reason (optional)" id={id("reason")} hint="Families see it in the message." wide={mode !== "moved"}>
              <input id={id("reason")} value={v.reason} maxLength={200} placeholder={mode === "cancel" ? "Tanvi is unwell" : mode === "cover" ? "Arjun is at a workshop" : "The floor is being polished"} onChange={(e) => setV({ ...v, reason: e.target.value })} />
            </Field>
            <div className="field" data-wide>
              <label className="check">
                <input type="checkbox" checked={v.notify} onChange={(e) => setV({ ...v, notify: e.target.checked })} aria-describedby={id("notify-h")} />
                <span>Tell the families on WhatsApp now</span>
              </label>
              <p className="field__hint" id={id("notify-h")}>
                {mode === "cancel" ? "Each family in the batch hears it's cancelled and how to make it up. Free trials booked into it go to Needs a person to rebook." : "Each family in the batch hears what's different."} {auto ? `Leave it off to tell them ${auto}.` : "The class is too soon to leave it for later."}
              </p>
            </div>
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog__actions">
            <Button type="submit" variant={mode === "cancel" ? "danger" : "primary"} busy={busy}>
              {mode === "cancel" ? "Cancel the class" : mode === "cover" ? "Save the cover" : "Save the new time or room"}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
