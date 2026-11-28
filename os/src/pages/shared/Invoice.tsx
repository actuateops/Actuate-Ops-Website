// One invoice. A draft is edited here and issued (which numbers it); an
// issued invoice takes payments, goes out on WhatsApp with its UPI link,
// prints or saves as a PDF, and can be cancelled but never changed.

import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { entity } from "../../../shared/entities.ts";
import { invoiceTotals } from "../../../shared/invoice.ts";
import { money } from "../../../shared/format.ts";
import { ApiError, del, patch, post } from "../../lib/api.ts";
import { useAction, useApi } from "../../lib/data.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { linkTo } from "../../app/links.ts";
import { Button, CopyButton, ErrorNote, Explained, Loading, Note, PageHead } from "../../components/ui.tsx";
import { ConfirmDialog, Dialog } from "../../components/Dialog.tsx";
import { EntityForm } from "../../components/EntityForm.tsx";
import { MoneyInput, Select } from "../../components/fields.tsx";
import { useToast } from "../../components/Toast.tsx";
import { InvoicePaper, type InvoiceData, type InvoiceViewData } from "./InvoicePaper.tsx";

type View = InvoiceViewData & { link: string | null };

export function InvoicePage() {
  const { id } = useParams();
  const v = useApi<View>(`/billing/invoices/${id}`);
  if (v.isLoading) return <Loading />;
  if (v.error || !v.data) return <ErrorNote error={v.error} retry={() => void v.refetch()} />;
  return v.data.invoice.data.status === "draft" ? <DraftEditor v={v.data} /> : <Issued v={v.data} />;
}

const EDITABLE = ["party_name", "party_phone", "party_gstin", "party_address", "date", "due_date", "items", "discount", "inter_state", "notes"];

function DraftEditor({ v }: { v: View }) {
  const def = entity("invoice")!;
  const can = useCan();
  const nav = useNavigate();
  const toast = useToast();
  const [value, setValue] = useState<Record<string, unknown>>(v.invoice.data as unknown as Record<string, unknown>);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState<"issue" | "delete" | null>(null);
  const dirty = JSON.stringify(value) !== JSON.stringify(v.invoice.data);
  useEffect(() => setValue(v.invoice.data as unknown as Record<string, unknown>), [v.invoice.updated_at]); // a fresh copy after saving
  const save = useAction(() => patch<Rec>(`/r/invoice/${v.invoice.id}`, Object.fromEntries(EDITABLE.map((k) => [k, value[k]]))));
  const issue = useAction(async () => {
    if (dirty) await save.mutateAsync(undefined);
    return post(`/billing/invoices/${v.invoice.id}/issue`);
  });
  const remove = useAction(() => del(`/r/invoice/${v.invoice.id}`));
  const totals = useMemo(() => invoiceTotals((value.items as InvoiceData["items"]) ?? [], Number(value.discount) || 0, value.inter_state !== true), [value.items, value.discount, value.inter_state]);
  const fail = (err: unknown) => {
    if (err instanceof ApiError && err.field) setErrors({ [err.field]: err.message });
    toast(err instanceof Error ? err.message : "That didn't work.", "error");
  };
  const edit = can("billing", "edit");
  return (
    <>
      <PageHead
        back={{ to: "/billing", label: "Billing" }}
        title={`Draft invoice for ${v.invoice.data.party_name}`}
        sub="Add what you're billing for. Issuing gives it the next invoice number; after that it can't be changed, only cancelled."
        actions={
          edit && (
            <>
              <Button variant="quiet" icon="trash" onClick={() => setConfirm("delete")}>
                Delete draft
              </Button>
              <Button disabled={!dirty} busy={save.isPending} onClick={() => void save.mutateAsync(undefined).then(() => (setErrors({}), toast("Draft saved")), fail)}>
                Save draft
              </Button>
              <Button variant="primary" icon="check" busy={issue.isPending} onClick={() => setConfirm("issue")}>
                Issue invoice
              </Button>
            </>
          )
        }
      />
      <div className="grid-3">
        <section className="card" data-pad>
          <EntityForm def={def} value={value} onChange={setValue} errors={errors} only={EDITABLE} />
        </section>
        <aside className="card" data-pad aria-label="Totals">
          <h2 className="card__title">Totals</h2>
          <div className="totals" style={{ justifySelf: "stretch", inlineSize: "100%", marginBlockStart: 10 }}>
            <div>
              <span>Subtotal</span>
              <span>{money(totals.subtotal)}</span>
            </div>
            {totals.discount > 0 && (
              <div>
                <span>Discount</span>
                <span>−{money(totals.discount)}</span>
              </div>
            )}
            {totals.tax > 0 && (
              <div>
                <span>GST</span>
                <span>{money(totals.tax)}</span>
              </div>
            )}
            <div className="totals__grand">
              <span>Total</span>
              <span>{money(totals.total)}</span>
            </div>
          </div>
          {dirty && <p className="muted small" style={{ marginBlockStart: 10 }}>You have changes that aren't saved yet.</p>}
        </aside>
      </div>
      <ConfirmDialog
        open={confirm === "issue"}
        onClose={() => setConfirm(null)}
        title="Issue this invoice?"
        body={<p>It gets the next invoice number and can't be changed after this, only cancelled. The total is {money(totals.total)}.</p>}
        confirmLabel="Issue invoice"
        busy={issue.isPending}
        onConfirm={() => void issue.mutateAsync(undefined).then(() => (setConfirm(null), toast("Invoice issued")), (e: unknown) => (setConfirm(null), fail(e)))}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        onClose={() => setConfirm(null)}
        title="Delete this draft?"
        body={<p>It was never issued, so no invoice number is lost.</p>}
        confirmLabel="Delete draft"
        cancelLabel="Keep it"
        danger
        busy={remove.isPending}
        onConfirm={() => void remove.mutateAsync(undefined).then(() => (toast("Draft deleted"), nav("/billing")), fail)}
      />
    </>
  );
}

function Issued({ v }: { v: View }) {
  const boot = useBoot();
  const can = useCan();
  const toast = useToast();
  const d = v.invoice.data;
  const [paying, setPaying] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const send = useAction(() => post<{ ok: boolean }>(`/billing/invoices/${v.invoice.id}/send`));
  const cancel = useAction(() => post(`/billing/invoices/${v.invoice.id}/cancel`, { reason }));
  const edit = can("billing", "edit");
  const open = d.status === "issued" || d.status === "part_paid";
  const party = v.invoice.parent_id ? linkTo((v.invoice.data as unknown as { party_entity: string }).party_entity, v.invoice.parent_id) : null;
  return (
    <>
      <PageHead
        back={{ to: "/billing", label: "Billing" }}
        title={`${d.number} for ${d.party_name}`}
        sub={d.status === "cancelled" ? "This invoice is cancelled. Its number stays used, as GST rules need." : open ? `${money(v.due)} still to pay.` : "Paid in full."}
        actions={
          <>
            {edit && open && (
              <Button variant="primary" icon="rupee" onClick={() => setPaying(true)}>
                Record a payment
              </Button>
            )}
            {edit && d.status !== "cancelled" && (
              <Button icon="send" disabled={!d.party_phone} title={d.party_phone ? undefined : "No mobile number on this invoice"} busy={send.isPending} onClick={() => void send.mutateAsync(undefined).then(() => toast(boot.whatsapp.connected ? "Sent on WhatsApp" : "Sent (WhatsApp is simulated)"), (e: unknown) => toast(e instanceof Error ? e.message : "Couldn't send it.", "error"))}>
                Send on WhatsApp
              </Button>
            )}
            <Button icon="print" onClick={() => window.print()}>
              Print or save as PDF
            </Button>
          </>
        }
      />
      {v.link && (
        <Explained why={`Anyone with this link can see the invoice and pay it by UPI${v.business.upi ? "" : " (add your UPI ID in Settings first)"}. It needs no sign-in.`}>
          {(db) => (
            <p className="link-line" aria-describedby={db}>
              <a href={v.link!} target="_blank" rel="noopener">
                Customer's view of this invoice
              </a>
              <CopyButton value={v.link!} label="Copy the customer's link" />
            </p>
          )}
        </Explained>
      )}
      {party && (
        <p className="small no-print">
          <Link to={party}>Open {d.party_name}'s record</Link>
        </p>
      )}
      {!v.business.upi && open && <Note tone="warn">There's no UPI ID in Settings, so this invoice has no payment link or QR code.</Note>}
      <InvoicePaper v={v} logo={v.brand.logo ? "/api/brand/logo" : null} />
      {edit && d.status !== "cancelled" && (d.paid ?? 0) === 0 && (
        <Explained why="Cancel only if it was issued by mistake. The number stays used; make a new invoice if something needs billing again.">
          {(db) => (
            <Button variant="quiet" aria-describedby={db} onClick={() => setCancelling(true)} className="no-print">
              Cancel this invoice
            </Button>
          )}
        </Explained>
      )}
      {paying && <PaymentDialog v={v} onClose={() => setPaying(false)} />}
      <Dialog open={cancelling} onClose={() => setCancelling(false)} title="Cancel this invoice?" size="small">
        <div className="dialog__body">
          <div className="field">
            <label htmlFor="cancel-why" className="field__label">
              Why (kept in the invoice's notes)
            </label>
            <textarea id="cancel-why" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <div className="dialog__actions">
            <Button onClick={() => setCancelling(false)}>Keep it</Button>
            <Button variant="danger" busy={cancel.isPending} onClick={() => void cancel.mutateAsync(undefined).then(() => (setCancelling(false), toast("Invoice cancelled")), (e: unknown) => toast(e instanceof Error ? e.message : "Couldn't cancel it.", "error"))}>
              Cancel invoice
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}

function PaymentDialog({ v, onClose }: { v: View; onClose: () => void }) {
  const boot = useBoot();
  const toast = useToast();
  const modes = entity("payment")!.fields.find((f) => f.key === "mode")!.options!;
  const [amount, setAmount] = useState<number | null>(v.due);
  const [mode, setMode] = useState("upi");
  const [reference, setReference] = useState("");
  const [date, setDate] = useState(boot.today);
  const [error, setError] = useState<string | null>(null);
  const pay = useAction(() => post(`/billing/invoices/${v.invoice.id}/payments`, { amount, mode, reference, date }));
  return (
    <Dialog open onClose={onClose} title="Record a payment" description={`${money(v.due)} is still to pay on ${v.invoice.data.number}.`} size="small">
      <form
        className="dialog__body"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await pay.mutateAsync(undefined);
            toast("Payment recorded, with a receipt number");
            onClose();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't record it.");
          }
        }}
      >
        <div className="form-grid">
          <div className="field">
            <label htmlFor="pay-amount" className="field__label">
              Amount received
            </label>
            <MoneyInput id="pay-amount" value={amount} onChange={setAmount} />
          </div>
          <div className="field">
            <label htmlFor="pay-mode" className="field__label">
              Paid by
            </label>
            <Select id="pay-mode" value={mode} options={modes} onChange={setMode} required />
          </div>
          <div className="field">
            <label htmlFor="pay-ref" className="field__label">
              Reference (optional)
            </label>
            <input id="pay-ref" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="UPI or cheque number" />
          </div>
          <div className="field">
            <label htmlFor="pay-date" className="field__label">
              Date
            </label>
            <input id="pay-date" type="date" value={date} max={boot.today} onChange={(e) => setDate(e.target.value)} />
          </div>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={pay.isPending}>
            Record payment
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
