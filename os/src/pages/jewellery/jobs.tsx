// Job work with the craftsmen: issuing metal (and stones) for a job, and
// receiving the finished piece back by weight, with the wastage allowed and
// anything short added to what the craftsman holds. Used on the craftsmen's
// pages and in the workshop (where nothing shows money).

import { useEffect, useId, useState } from "react";
import { addDays } from "../../../shared/dates.ts";
import { money } from "../../../shared/format.ts";
import { grams, stonesWeight } from "../../../shared/products/jewellery/pricing.ts";
import { SPECIALITIES } from "../../../shared/products/jewellery/entities.ts";
import { post } from "../../lib/api.ts";
import { useAction } from "../../lib/data.ts";
import { useBoot } from "../../app/boot.tsx";
import { Dialog } from "../../components/Dialog.tsx";
import { Field, MoneyInput, Select } from "../../components/fields.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Button, Note } from "../../components/ui.tsx";
import { g3, GramsInput, NumInput, StonesEditor, useSoldPurities, type StoneRow } from "./common.tsx";

export interface CraftsmanPick {
  id: string;
  name: string;
  wastage: number | null;
}

export interface JobPreset {
  craftsman_id?: string;
  order_id?: string;
  repair_id?: string;
  purity?: string;
  description?: string;
  work?: string;
}

/** Issues metal (and stones) to a craftsman for a job. */
export function IssueJobDialog({ open, onClose, craftsmen, orders = [], preset, withValue }: { open: boolean; onClose: () => void; craftsmen: CraftsmanPick[]; orders?: { id: string; label: string }[]; preset?: JobPreset; withValue: boolean }) {
  const boot = useBoot();
  const toast = useToast();
  const id = useId();
  const purities = useSoldPurities();
  const blank = () => ({ craftsman_id: preset?.craftsman_id ?? "", work: preset?.work ?? "casting", description: preset?.description ?? "", purity: preset?.purity ?? "k22", metal_issued: null as number | null, order_id: preset?.order_id ?? "", repair_id: preset?.repair_id ?? "", stones: [] as StoneRow[], due: addDays(boot.today, 7), wastage: null as number | null });
  const [v, setV] = useState(blank);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setV(blank());
      setError(null);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const issue = useAction(() => post("/jewellery/jobs", { ...v, wastage: v.wastage ?? undefined, stones: v.stones.map((s) => ({ ...s, value: withValue ? (s.value ?? null) : null })) }));
  const who = craftsmen.find((c) => c.id === v.craftsman_id);
  const set = <K extends keyof ReturnType<typeof blank>>(k: K, x: ReturnType<typeof blank>[K]) => setV((cur) => ({ ...cur, [k]: x }));
  return (
    <Dialog open={open} onClose={onClose} title="Issue metal for a job" description="What goes to the craftsman, by weight and purity. It's added to what they hold until the finished piece comes back." size="large">
      <form
        className="dialog__body"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          if (!v.craftsman_id) return setError("Choose the craftsman.");
          if (!v.metal_issued) return setError("Enter the metal issued, in grams.");
          try {
            await issue.mutateAsync(undefined);
            toast(`${g3(v.metal_issued)} of ${purities.find((p) => p.value === v.purity)?.label ?? ""} issued to ${who?.name ?? "the craftsman"}`);
            onClose();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't issue it.");
          }
        }}
      >
        <div className="form-grid">
          <Field label="Craftsman" id={`${id}-c`} required>
            <Select id={`${id}-c`} value={v.craftsman_id} options={craftsmen.map((c) => ({ value: c.id, label: c.name }))} onChange={(x) => set("craftsman_id", x)} placeholder="Choose who it goes to" />
          </Field>
          <Field label="Work" id={`${id}-w`} required>
            <Select id={`${id}-w`} value={v.work} options={SPECIALITIES} onChange={(x) => set("work", x)} required />
          </Field>
          <Field label="What they're making" id={`${id}-d`} wide>
            <input id={`${id}-d`} value={v.description} maxLength={200} placeholder="Cast the necklace's centre piece" onChange={(e) => set("description", e.target.value)} />
          </Field>
          <Field label="Metal" id={`${id}-p`} required>
            <Select id={`${id}-p`} value={v.purity} options={purities} onChange={(x) => set("purity", x)} required />
          </Field>
          <Field label="Metal issued" id={`${id}-m`} required hint="Weighed now, before it goes.">
            <GramsInput id={`${id}-m`} value={v.metal_issued} onChange={(x) => set("metal_issued", x)} describedBy={`${id}-m-hint`} />
          </Field>
          {orders.length > 0 && (
            <Field label="For a custom order (optional)" id={`${id}-o`}>
              <Select id={`${id}-o`} value={v.order_id} options={orders.map((o) => ({ value: o.id, label: o.label }))} onChange={(x) => set("order_id", x)} placeholder="Not for an order" />
            </Field>
          )}
          <Field label="Due back" id={`${id}-due`}>
            <input id={`${id}-due`} type="date" min={boot.today} value={v.due} onChange={(e) => set("due", e.target.value)} />
          </Field>
          <Field label="Wastage allowed" id={`${id}-wa`} hint={who ? `${who.name} usually gets ${who.wastage ?? 1}%. Leave empty for that.` : "Leave empty for the craftsman's usual."}>
            <NumInput id={`${id}-wa`} value={v.wastage} onChange={(x) => set("wastage", x)} suffix="%" placeholder={who ? String(who.wastage ?? 1) : "1"} describedBy={`${id}-wa-hint`} />
          </Field>
          <div className="field" data-wide>
            <span className="field__label">Stones issued (optional)</span>
            <StonesEditor value={v.stones} onChange={(x) => set("stones", x)} withValue={withValue} label="Stones issued" />
          </div>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={issue.isPending}>
            Issue the metal
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export interface JobToReceive {
  id: string;
  number: string;
  craftsman_name: string;
  description: string;
  purity: string;
  metal_issued: number;
  wastage?: number | null;
  stones?: StoneRow[] | null;
}

/** The finished piece back: its weight, the stones in it and any metal returned, with the wastage allowed. */
export function ReceiveJobDialog({ job, onClose, canMoney, wastage }: { job: JobToReceive | null; onClose: () => void; canMoney: boolean; wastage?: number | null }) {
  const toast = useToast();
  const id = useId();
  const [weight, setWeight] = useState<number | null>(null);
  const [stones, setStones] = useState<number | null>(null);
  const [returned, setReturned] = useState<number | null>(null);
  const [labour, setLabour] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!job) return;
    setWeight(null);
    const sw = stonesWeight((job.stones ?? []).map((s) => ({ type: s.type, count: s.count ?? 0, carat: s.carat, weight: s.weight, value: 0 })));
    setStones(sw || null);
    setReturned(null);
    setLabour(null);
    setError(null);
  }, [job?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const receive = useAction(() => post(`/jewellery/jobs/${job!.id}/receive`, { received_weight: weight, stones_set: stones ?? 0, metal_returned: returned ?? 0, ...(canMoney && labour !== null ? { labour } : {}) }));
  const pct = job?.wastage ?? wastage ?? 0;
  const issued = job?.metal_issued ?? 0;
  const metalBack = weight ? weight - (stones ?? 0) : null;
  const lost = metalBack !== null ? issued - metalBack - (returned ?? 0) : null;
  const allowed = Math.round((issued * pct) / 100);
  const short = lost !== null ? Math.max(0, lost - allowed) : null;
  return (
    <Dialog open={!!job} onClose={onClose} title={job ? `Receive ${job.number} back` : "Receive job work"} description={job ? `${job.description}, from ${job.craftsman_name}. ${g3(job.metal_issued)} was issued.` : undefined} size="medium">
      {job && (
        <form
          className="dialog__body"
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            if (!weight) return setError("Weigh the finished piece and enter its weight.");
            try {
              await receive.mutateAsync(undefined);
              toast(`${job.number} received${short ? `, ${g3(short)} over the wastage allowed` : ", within the wastage allowed"}`);
              onClose();
            } catch (err) {
              setError(err instanceof Error ? err.message : "Couldn't receive it.");
            }
          }}
        >
          <div className="form-grid">
            <Field label="Finished weight" id={`${id}-w`} required hint="The whole piece, with its stones.">
              <GramsInput id={`${id}-w`} value={weight} onChange={setWeight} describedBy={`${id}-w-hint`} />
            </Field>
            <Field label="Stones in it" id={`${id}-s`} hint="Their weight. Filled in from the stones issued.">
              <GramsInput id={`${id}-s`} value={stones} onChange={setStones} describedBy={`${id}-s-hint`} />
            </Field>
            <Field label="Metal returned" id={`${id}-r`} hint="Any unused metal handed back.">
              <GramsInput id={`${id}-r`} value={returned} onChange={setReturned} describedBy={`${id}-r-hint`} />
            </Field>
            {canMoney && (
              <Field label="Labour (optional)" id={`${id}-l`} hint="Leave empty to work it out from their rate card.">
                <MoneyInput id={`${id}-l`} value={labour} onChange={setLabour} describedBy={`${id}-l-hint`} />
              </Field>
            )}
          </div>
          <dl className="jw-sums" aria-live="polite">
            <div>
              <dt>Metal issued</dt>
              <dd className="num">{grams(issued)}</dd>
            </div>
            <div>
              <dt>Metal in the piece</dt>
              <dd className="num">{metalBack !== null ? grams(metalBack) : "–"}</dd>
            </div>
            <div>
              <dt>Wastage allowed ({pct}%)</dt>
              <dd className="num">{grams(allowed)}</dd>
            </div>
            <div className="jw-sums__total" data-tone={short ? "warn" : short === 0 ? "good" : undefined}>
              <dt>{short ? "Short, added to what they hold" : "Short"}</dt>
              <dd className="num">{short === null ? "–" : grams(short)}</dd>
            </div>
          </dl>
          {lost !== null && lost < 0 && <Note tone="warn">That's more metal back than was issued. Check the weights before saving.</Note>}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog__actions">
            <Button onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary" busy={receive.isPending}>
              Receive it back
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

/** Pays a received job's labour. */
export function PayLabourDialog({ job, onClose }: { job: { id: string; number: string; craftsman_name: string; labour: number | null } | null; onClose: () => void }) {
  const toast = useToast();
  const pay = useAction(() => post(`/jewellery/jobs/${job!.id}/pay`));
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setError(null), [job?.id]);
  return (
    <Dialog open={!!job} onClose={onClose} title={job ? `Pay the labour on ${job.number}?` : "Pay labour"} size="small">
      {job && (
        <div className="dialog__body">
          <p>
            {job.labour ? `${money(job.labour)} to ${job.craftsman_name}.` : `There's no labour amount on this job yet.`} This marks the job settled today. Record the payment itself in your books as usual.
          </p>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog__actions">
            <Button onClick={onClose}>Cancel</Button>
            <Button
              variant="primary"
              busy={pay.isPending}
              onClick={async () => {
                try {
                  await pay.mutateAsync(undefined);
                  toast(`Labour on ${job.number} marked paid`);
                  onClose();
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Couldn't mark it paid.");
                }
              }}
            >
              Mark the labour paid
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
