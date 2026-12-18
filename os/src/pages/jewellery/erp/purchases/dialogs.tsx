// The steps on a purchase or a supplier that take a few details: recording
// a payment (against one bill, or a supplier's oldest bills first), giving
// metal against a bill on metal terms, and cancelling a purchase.
import { useEffect, useId, useState } from "react";
import { money } from "../../../../../shared/format.ts";
import { PAY_MODES } from "../../../../../shared/entities/common.ts";
import { post } from "../../../../lib/api.ts";
import { useAction } from "../../../../lib/data.ts";
import { useBoot } from "../../../../app/boot.tsx";
import { Dialog } from "../../../../components/Dialog.tsx";
import { Field, MoneyInput, Select } from "../../../../components/fields.tsx";
import { useToast } from "../../../../components/Toast.tsx";
import { Button, Note } from "../../../../components/ui.tsx";
import { g3, GramsInput } from "../../common.tsx";
import type { MetalAmount } from "./types.ts";

/** Cash above this to one supplier in a day usually can't be claimed as a business expense (Income Tax Act, section 40A(3)). */
export const CASH_EXPENSE_LIMIT = 1_000_000;
const MODES = ["bank", "upi", "cheque", "cash", "card"].map((v) => PAY_MODES.find((m) => m.value === v)!);

export interface PayTarget {
  /** A bill, or a supplier (their oldest bills first). */
  kind: "purchase" | "supplier";
  id: string;
  name: string;
  owed: number;
}

export function PayDialog({ target, onClose }: { target: PayTarget | null; onClose: () => void }) {
  const boot = useBoot();
  const toast = useToast();
  const id = useId();
  const [amount, setAmount] = useState<number | null>(null);
  const [mode, setMode] = useState("bank");
  const [reference, setReference] = useState("");
  const [date, setDate] = useState(boot.today);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  useEffect(() => {
    if (!target) return;
    setAmount(target.owed);
    setMode("bank");
    setReference("");
    setDate(boot.today);
    setError(null);
    setWarning(null);
  }, [target]); // eslint-disable-line react-hooks/exhaustive-deps
  const pay = useAction(() => post<{ warning: string | null; purchases?: { number: string }[] }>(target!.kind === "purchase" ? `/jewellery/purchases/${target!.id}/payments` : `/jewellery/purchases/suppliers/${target!.id}/payments`, { amount, mode, reference, date }));
  const bigCash = mode === "cash" && (amount ?? 0) > CASH_EXPENSE_LIMIT;
  return (
    <Dialog open={!!target} onClose={onClose} title="Record a payment" description={target ? `To ${target.name}. ${money(target.owed)} is owed${target.kind === "supplier" ? ", and the payment goes against their oldest bills first" : " on this bill"}.` : undefined}>
      {warning ? (
        <div className="dialog__body">
          <Note tone="warn" icon="alert">
            {warning}
          </Note>
          <p className="muted small">The payment is recorded.</p>
          <div className="dialog__actions">
            <Button variant="primary" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      ) : (
        <form
          className="dialog__body"
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            if (!amount) return setError("Enter the amount paid.");
            if (target && amount > target.owed) return setError(`That's more than is owed: ${money(target.owed)}.`);
            try {
              const r = await pay.mutateAsync(undefined);
              if (r.warning) setWarning(r.warning);
              else {
                toast(`${money(amount)} paid to ${target!.name}${r.purchases && r.purchases.length > 1 ? `, across ${r.purchases.length} bills` : ""}`);
                onClose();
              }
            } catch (err) {
              setError(err instanceof Error ? err.message : "Couldn't record the payment.");
            }
          }}
        >
          <div className="form-grid">
            <Field label="Amount" id={`${id}-a`} required hint={target ? `Up to ${money(target.owed)}.` : undefined}>
              <MoneyInput id={`${id}-a`} value={amount} onChange={setAmount} describedBy={`${id}-a-hint`} />
            </Field>
            <Field label="Paid by" id={`${id}-m`} required>
              <Select id={`${id}-m`} value={mode} options={MODES} onChange={setMode} required />
            </Field>
            <Field label="Reference" id={`${id}-r`} hint="The UTR, UPI or cheque number, so it can be matched with the bank.">
              <input id={`${id}-r`} value={reference} maxLength={60} aria-describedby={`${id}-r-hint`} placeholder="NEFT N3382600451" onChange={(e) => setReference(e.target.value)} />
            </Field>
            <Field label="Paid on" id={`${id}-d`} required>
              <input id={`${id}-d`} type="date" max={boot.today} value={date} required onChange={(e) => setDate(e.target.value)} />
            </Field>
          </div>
          {bigCash && (
            <Note tone="warn" icon="alert">
              Cash above {money(CASH_EXPENSE_LIMIT)} to one supplier in a day usually can't be claimed as a business expense. You can still record it.
            </Note>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog__actions">
            <Button onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary" busy={pay.isPending}>
              Record the payment
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

/** Fine metal given to the supplier against a bill on metal terms. */
export function MetalDialog({ purchase, onClose }: { purchase: { id: string; name: string; owed: MetalAmount[] } | null; onClose: () => void }) {
  const boot = useBoot();
  const toast = useToast();
  const id = useId();
  const [purity, setPurity] = useState("");
  const [weight, setWeight] = useState<number | null>(null);
  const [date, setDate] = useState(boot.today);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!purchase) return;
    setPurity(purchase.owed[0]?.purity ?? "");
    setWeight(purchase.owed[0]?.weight ?? null);
    setDate(boot.today);
    setNote("");
    setError(null);
  }, [purchase]); // eslint-disable-line react-hooks/exhaustive-deps
  const give = useAction(() => post(`/jewellery/purchases/${purchase!.id}/metal`, { purity, weight, date, note }));
  const owed = purchase?.owed.find((o) => o.purity === purity);
  return (
    <Dialog open={!!purchase} onClose={onClose} title="Give metal against this bill" description={purchase ? `Metal weighed out to ${purchase.name}, settling what this bill owes in metal. It comes off the metal in hand.` : undefined} size="small">
      <form
        className="dialog__body"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          if (!purity) return setError("Choose the metal.");
          if (!weight) return setError("Enter the weight given.");
          if (owed && weight > owed.weight) return setError(`That's more than the bill owes: ${owed.weight_label}.`);
          try {
            await give.mutateAsync(undefined);
            toast(`${g3(weight)} of ${owed?.label ?? ""} given to ${purchase!.name}`);
            onClose();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't record it.");
          }
        }}
      >
        <div className="form-grid">
          <Field label="Metal" id={`${id}-p`} required>
            <Select id={`${id}-p`} value={purity} options={(purchase?.owed ?? []).map((o) => ({ value: o.purity, label: `${o.label}, ${o.weight_label} owed` }))} onChange={setPurity} required />
          </Field>
          <Field label="Weight given" id={`${id}-w`} required hint="Weighed now.">
            <GramsInput id={`${id}-w`} value={weight} onChange={setWeight} describedBy={`${id}-w-hint`} />
          </Field>
          <Field label="Given on" id={`${id}-d`} required>
            <input id={`${id}-d`} type="date" max={boot.today} value={date} required onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Note" id={`${id}-n`}>
            <input id={`${id}-n`} value={note} maxLength={200} placeholder="Fine gold from refined old gold" onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={give.isPending}>
            Record the metal given
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Cancels a purchase: a received one only while its pieces are as they came in, and they're taken out of stock. */
export function CancelDialog({ purchase, onClose, onDone }: { purchase: { id: string; number: string; draft: boolean; pieces: number } | null; onClose: () => void; onDone?: () => void }) {
  const toast = useToast();
  const id = useId();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setReason("");
    setError(null);
  }, [purchase]);
  const cancel = useAction(() => post<{ removed: number }>(`/jewellery/purchases/${purchase!.id}/cancel`, { reason }));
  return (
    <Dialog open={!!purchase} onClose={onClose} title={purchase?.draft ? "Cancel this draft" : "Cancel this purchase"} size="small">
      <form
        className="dialog__body"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          try {
            const r = await cancel.mutateAsync(undefined);
            toast(`${purchase!.number} cancelled${r.removed ? `, and its ${r.removed === 1 ? "piece" : `${r.removed} pieces`} taken out of stock` : ""}`);
            onClose();
            onDone?.();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't cancel it.");
          }
        }}
      >
        <p>{purchase?.draft ? "It's kept, marked as cancelled, and nothing else changes." : purchase?.pieces ? `Its ${purchase.pieces === 1 ? "piece and its cost price are" : `${purchase.pieces} pieces and their cost prices are`} taken out of the catalogue, and what's owed to the supplier goes down.` : "What's owed to the supplier goes down, and any metal it brought in comes off the metal in hand."}</p>
        <Field label="Why (optional)" id={`${id}-r`}>
          <input id={`${id}-r`} value={reason} maxLength={300} placeholder="Entered twice" onChange={(e) => setReason(e.target.value)} />
        </Field>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Keep it</Button>
          <Button type="submit" variant="danger" busy={cancel.isPending}>
            {purchase?.draft ? "Cancel the draft" : "Cancel the purchase"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
