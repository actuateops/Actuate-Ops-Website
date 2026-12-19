// Adjusting a customer's loyalty points by hand (owner and accounts): the
// points to add, or take away with a minus sign, and why. Used on the
// Loyalty tab and on a customer's page.
import { useId, useState } from "react";
import { post } from "../../../../lib/api.ts";
import { useAction } from "../../../../lib/data.ts";
import { Dialog } from "../../../../components/Dialog.tsx";
import { Field, RefPicker } from "../../../../components/fields.tsx";
import { useToast } from "../../../../components/Toast.tsx";
import { Button } from "../../../../components/ui.tsx";
import { NumInput } from "../../common.tsx";

/** Adds or takes away points by hand, with the reason. */
export function AdjustDialog({ who, onClose }: { who: { id: string; name: string } | null; onClose: () => void }) {
  const id = useId();
  const toast = useToast();
  const [customer, setCustomer] = useState("");
  const [points, setPoints] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const open = who !== null;
  const [last, setLast] = useState<typeof who>(null);
  if (who !== last) {
    setLast(who);
    if (who) {
      setCustomer(who.id);
      setPoints(null);
      setNote("");
      setError(null);
    }
  }
  const save = useAction(() => post<{ balance: number }>(`/jewellery/marketing/customers/${customer}/points`, { points, note }));
  return (
    <Dialog open={open} onClose={onClose} title={who?.name ? `Adjust ${who.name}'s points` : "Adjust points"} description="Add points, or take some away with a minus sign. The note is kept with the change, for the record; the customer's own page shows only that the studio adjusted it." size="small">
      <form
        className="dialog__body"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          if (!customer) return setError("Choose the customer.");
          if (!points) return setError("Enter the points: a whole number, not 0.");
          try {
            const r = await save.mutateAsync(undefined);
            toast(`Points changed. The balance is now ${r.balance.toLocaleString("en-IN")}.`);
            onClose();
          } catch (x) {
            setError(x instanceof Error ? x.message : "Couldn't change them.");
          }
        }}
      >
        <div className="form-grid">
          {!who?.id && (
            <Field label="Customer" id={`${id}-c`} required wide>
              <RefPicker id={`${id}-c`} entity="customer" value={customer} onChange={setCustomer} placeholder="Search by name or mobile" />
            </Field>
          )}
          <Field label="Points" id={`${id}-p`} required hint="For example 250, or -100 to take some away.">
            <NumInput id={`${id}-p`} value={points} onChange={(v) => setPoints(v === null ? null : Math.trunc(v))} placeholder="250" />
          </Field>
          <Field label="Why" id={`${id}-n`} required wide>
            <input id={`${id}-n`} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="Goodwill for a delayed order" />
          </Field>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={save.isPending}>
            Change the points
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
