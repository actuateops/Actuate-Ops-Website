// Adding or changing a batch: its style, level and room from the studio's
// own lists (Settings, Studio), its instructor, the days and times it meets
// every week, its places and fee plan. The rest folds under More details.

import { useEffect, useId, useState } from "react";
import type { Rec } from "../../../shared/schema.ts";
import { entity } from "../../../shared/entities.ts";
import { BATCH_STATUSES } from "../../../shared/products/dance/entities.ts";
import { money } from "../../../shared/format.ts";
import { ApiError, patch, post } from "../../lib/api.ts";
import { useAction, useRec } from "../../lib/data.ts";
import { Dialog } from "../../components/Dialog.tsx";
import { Field, ItemsEditor, Select } from "../../components/fields.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Button, Loading, More } from "../../components/ui.tsx";
import { NumberInput, useLookups, type Slot } from "./common.tsx";

interface BatchData {
  name: string;
  style: string;
  level: string;
  age_min: number | null;
  age_max: number | null;
  instructor_id: string;
  room: string;
  slots: Slot[];
  capacity: number | null;
  plan_id: string;
  about: string;
  online_trials: boolean;
  starts_on: string;
  ends_on: string;
  status: string;
}

const BLANK: BatchData = { name: "", style: "", level: "", age_min: null, age_max: null, instructor_id: "", room: "", slots: [], capacity: 20, plan_id: "", about: "", online_trials: true, starts_on: "", ends_on: "", status: "open" };

export function BatchDialog({ id, open, onClose, onSaved }: { id?: string | null; open: boolean; onClose: () => void; onSaved?: (r: Rec<BatchData>) => void }) {
  return open ? <BatchForm id={id ?? null} onClose={onClose} onSaved={onSaved} /> : null;
}

function BatchForm({ id, onClose, onSaved }: { id: string | null; onClose: () => void; onSaved?: (r: Rec<BatchData>) => void }) {
  const toast = useToast();
  const lookups = useLookups();
  const existing = useRec<BatchData>("batch", id);
  const base = useId();
  const [v, setV] = useState<BatchData>(BLANK);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const save = useAction((d: BatchData) => (id ? patch<Rec<BatchData>>(`/r/batch/${id}`, d) : post<Rec<BatchData>>("/r/batch", d)));
  useEffect(() => {
    if (existing.data) setV({ ...BLANK, ...existing.data.data, slots: existing.data.data.slots ?? [] });
  }, [existing.data]);
  useEffect(() => {
    // A new batch starts in the first room, with the first style.
    if (!id && lookups.data && !v.room && !v.style) setV((x) => ({ ...x, room: lookups.data!.rooms[0]?.id ?? "", style: lookups.data!.styles[0]?.id ?? "" }));
  }, [lookups.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const slotsField = entity("batch")?.fields.find((f) => f.key === "slots");
  const l = lookups.data;
  const f = (k: string) => `${base}-${k}`;
  const set = (p: Partial<BatchData>) => setV((x) => ({ ...x, ...p }));

  const submit = async () => {
    setErrors({});
    setFormError(null);
    try {
      const r = await save.mutateAsync(v);
      toast(id ? "Batch saved" : `${r.data.name} added to the timetable`);
      onSaved?.(r);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.field && err.field in BLANK) setErrors({ [err.field]: err.message });
      else setFormError(err instanceof Error ? err.message : "Couldn't save the batch.");
    }
  };

  return (
    <Dialog open onClose={onClose} title={id ? `Change ${existing.data?.data.name ?? "the batch"}` : "Add a batch"} description="A batch meets on the same days and times every week. Holidays and one-off changes are kept apart, so this stays as it usually is." size="large">
      {(id && existing.isLoading) || !l ? (
        <Loading />
      ) : (
        <form
          className="dialog__body"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className="form-grid">
            <Field label="Batch" id={f("name")} required error={errors.name} wide>
              <input id={f("name")} value={v.name} placeholder="Bollywood kids" onChange={(e) => set({ name: e.target.value })} aria-invalid={!!errors.name || undefined} />
            </Field>
            <Field label="Style" id={f("style")} required error={errors.style} hint="Styles are in Settings, Studio.">
              <Select id={f("style")} required value={v.style} options={l.styles.map((s) => ({ value: s.id, label: s.label }))} onChange={(x) => set({ style: x })} />
            </Field>
            <Field label="Level" id={f("level")} error={errors.level}>
              <Select id={f("level")} value={v.level} placeholder="No level" options={l.levels.map((s) => ({ value: s.id, label: s.label }))} onChange={(x) => set({ level: x })} />
            </Field>
            <Field label="From age" id={f("min")} error={errors.age_min}>
              <NumberInput id={f("min")} value={v.age_min} min={2} max={100} onChange={(n) => set({ age_min: n })} />
            </Field>
            <Field label="Up to age" id={f("max")} error={errors.age_max} hint="Empty for no upper limit.">
              <NumberInput id={f("max")} value={v.age_max} min={2} max={120} onChange={(n) => set({ age_max: n })} />
            </Field>
            <Field label="Instructor" id={f("ins")} required error={errors.instructor_id}>
              <Select id={f("ins")} value={v.instructor_id} placeholder="Choose an instructor" options={l.instructors.filter((i) => i.status !== "left" || i.id === v.instructor_id).map((i) => ({ value: i.id, label: i.name }))} onChange={(x) => set({ instructor_id: x })} />
            </Field>
            <Field label="Room" id={f("room")} required error={errors.room}>
              <Select id={f("room")} required value={v.room} options={l.rooms.map((r) => ({ value: r.id, label: r.name }))} onChange={(x) => set({ room: x })} />
            </Field>
            {slotsField && (
              <Field label="Days and times" id={f("slots")} error={errors.slots} hint="One row for each class in the week, like Monday 16:30 to 17:30." wide>
                <ItemsEditor f={{ ...slotsField, label: "Days and times" }} value={v.slots as unknown as Record<string, unknown>[]} onChange={(rows) => set({ slots: rows as unknown as Slot[] })} error={errors.slots} />
              </Field>
            )}
            <Field label="Places" id={f("cap")} required error={errors.capacity} hint="Students, free trials and make-ups all take a place.">
              <NumberInput id={f("cap")} value={v.capacity} min={1} max={500} onChange={(n) => set({ capacity: n })} />
            </Field>
            <Field label="Fee plan" id={f("plan")} error={errors.plan_id} hint="Offered first when someone joins this batch.">
              <Select id={f("plan")} value={v.plan_id} placeholder="No plan yet" options={l.plans.filter((p) => p.status !== "archived" && p.data.kind !== "trial").map((p) => ({ value: p.id, label: `${p.data.name}${p.data.price !== undefined ? `, ${money(p.data.price)}` : ""}` }))} onChange={(x) => set({ plan_id: x })} />
            </Field>
            <div className="field" data-wide>
              <More label="More details (about, online trials, dates, status)" open={!!(errors.about || errors.starts_on || errors.ends_on || errors.status)}>
                <div className="form-grid">
                  <Field label="About, for the website" id={f("about")} wide>
                    <textarea id={f("about")} rows={3} value={v.about} onChange={(e) => set({ about: e.target.value })} />
                  </Field>
                  <div className="field" data-wide>
                    <label className="check">
                      <input type="checkbox" checked={v.online_trials} onChange={(e) => set({ online_trials: e.target.checked })} />
                      <span>Free trials can be booked on the website and WhatsApp</span>
                    </label>
                  </div>
                  <Field label="Started on" id={f("starts")} error={errors.starts_on}>
                    <input id={f("starts")} type="date" value={v.starts_on} onChange={(e) => set({ starts_on: e.target.value })} />
                  </Field>
                  <Field label="Ends on" id={f("ends")} error={errors.ends_on} hint="For a batch that runs for a term.">
                    <input id={f("ends")} type="date" value={v.ends_on} onChange={(e) => set({ ends_on: e.target.value })} />
                  </Field>
                  <Field label="Status" id={f("status")} error={errors.status} hint="A paused or closed batch has no classes.">
                    <Select id={f("status")} required value={v.status} options={BATCH_STATUSES} onChange={(x) => set({ status: x })} />
                  </Field>
                </div>
              </More>
            </div>
          </div>
          {formError && (
            <p className="form-error" role="alert">
              {formError}
            </p>
          )}
          <div className="dialog__actions">
            <Button onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary" busy={save.isPending}>
              {id ? "Save the batch" : "Add the batch"}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
