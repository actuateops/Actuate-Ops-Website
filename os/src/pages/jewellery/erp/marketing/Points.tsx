// Loyalty points where they show outside Campaigns: the card on a
// customer's page (their balance, what expires next, their history, the
// offers switch and adjusting points) and the card on a bill (what it
// earned or will earn, what was used on it, and Use points). Customers.tsx
// and Bills.tsx show these only when the API sends the points block, which
// it does only while the module is on.
import { useId, useState } from "react";
import { Link } from "react-router";
import { money, plural } from "../../../../../shared/format.ts";
import { POINT_KINDS } from "../../../../../shared/products/jewellery/erp.ts";
import { useBoot, useCan } from "../../../../app/boot.tsx";
import { patch, post } from "../../../../lib/api.ts";
import { useAction } from "../../../../lib/data.ts";
import { Dialog } from "../../../../components/Dialog.tsx";
import { Field } from "../../../../components/fields.tsx";
import { useToast } from "../../../../components/Toast.tsx";
import { Badge, Button, Card, Explained, More } from "../../../../components/ui.tsx";
import { dayLabel, NumInput } from "../../common.tsx";
import { AdjustDialog } from "./AdjustDialog.tsx";
import { pts, signed, type BillPoints, type CustomerPoints } from "./types.ts";
import "./marketing.css";

const longDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function History({ items }: { items: CustomerPoints["history"] }) {
  const boot = useBoot();
  const row = (h: CustomerPoints["history"][number]) => (
    <li key={h.id}>
      <div className="list__main">
        <span className="list__title">
          <Badge tone={POINT_KINDS.find((k) => k.value === h.kind)?.tone ?? "neutral"}>{POINT_KINDS.find((k) => k.value === h.kind)?.label ?? h.kind}</Badge>
        </span>
        <span className="list__sub">
          {dayLabel(h.date, boot.today)}
          {h.invoice_id && h.invoice_number ? (
            <>
              {" · "}
              <Link to={`/bills/${h.invoice_id}`}>{h.invoice_number}</Link>
            </>
          ) : null}
          {h.note && !h.invoice_number ? ` · ${h.note}` : ""}
        </span>
      </div>
      <span className="num jw-amt" data-neg={h.points < 0 || undefined}>
        {signed(h.points)}
      </span>
    </li>
  );
  if (!items.length) return <p className="muted">No points yet. They're earned when a bill is paid in full.</p>;
  return (
    <>
      <ul className="list jw-list">{items.slice(0, 5).map(row)}</ul>
      {items.length > 5 && (
        <More label={`All ${items.length} changes`}>
          <ul className="list jw-list">{items.slice(5).map(row)}</ul>
        </More>
      )}
    </>
  );
}

/** The customer page's loyalty card: offers, balance, expiry and history. */
export function CustomerPointsCard({ customerId, name, p }: { customerId: string; name: string; p: CustomerPoints }) {
  const can = useCan();
  const toast = useToast();
  const id = useId();
  const [adjusting, setAdjusting] = useState(false);
  const offers = useAction((v: boolean) => patch(`/r/customer/${customerId}`, { offers_ok: v }));
  const edit = can("marketing", "edit");
  const first = name.split(/\s+/)[0] ?? name;
  return (
    <Card title="Offers and loyalty points" sub={p.balance ? `${pts(p.balance)}, worth ${money(p.value)} on a bill.` : "No points to use yet."} actions={edit && <Button size="small" icon="edit" onClick={() => setAdjusting(true)}>Adjust points</Button>}>
      <div className="field mk-offers">
        <label className="check" htmlFor={`${id}-o`}>
          <input id={`${id}-o`} type="checkbox" checked={p.offers_ok} disabled={!edit || offers.isPending} aria-describedby={`${id}-o-h`} onChange={(e) => void offers.mutateAsync(e.target.checked).then(() => toast(e.target.checked ? `${first} gets campaigns on WhatsApp` : `${first} won't get campaigns`), (x: unknown) => toast(x instanceof Error ? x.message : "Couldn't change it.", "error"))} />
          <span>Happy to get offers on WhatsApp</span>
        </label>
        <p className="field__hint" id={`${id}-o-h`}>
          {p.stopped ? `They replied STOP on ${longDay(p.stopped)}, so campaigns don't go to them until they write START.` : edit ? "Tick it only when they've said yes. Campaigns go only to customers who did." : "Campaigns go only to customers who said yes. The owner or accounts can change it."}
        </p>
      </div>
      {p.expiring && (
        <p className="mk-expiring small">
          {pts(p.expiring.points)} expire on {longDay(p.expiring.on)} if they're not used.
        </p>
      )}
      {!p.on && <p className="muted small">Points are switched off, so none are earned or used now.</p>}
      <History items={p.history} />
      <AdjustDialog who={adjusting ? { id: customerId, name } : null} onClose={() => setAdjusting(false)} />
    </Card>
  );
}

/** The bill page's loyalty card: earned, used, the customer's balance and Use points. */
export function BillPointsCard({ invoiceId, name, status, p }: { invoiceId: string; name: string; status: string; p: BillPoints }) {
  const can = useCan();
  const [using, setUsing] = useState(false);
  const first = name.split(/\s+/)[0] ?? name;
  const open = !["paid", "cancelled"].includes(status);
  const canUse = can("billing", "edit") && open && p.check.usable > 0;
  return (
    <Card title="Loyalty points">
      <dl className="jw-sums">
        <div>
          <dt>{p.earned > 0 ? "Earned on this bill" : "Earns when paid in full"}</dt>
          <dd className="num">{pts(p.earned > 0 ? p.earned : p.will_earn)}</dd>
        </div>
        {p.used > 0 && (
          <div>
            <dt>Used on this bill</dt>
            <dd className="num">{pts(p.used)}</dd>
          </div>
        )}
        <div>
          <dt>{first}'s balance</dt>
          <dd className="num">{pts(p.check.balance)}</dd>
        </div>
      </dl>
      <p className="muted small jw-gap-top">{p.basis === "making" ? "Earned on the making and stones, before GST." : "Earned on the bill's value before GST."}</p>
      {open && (
        <div className="jw-gap-top">
          {canUse ? (
            <Explained why={`Pays part of the bill with ${first}'s points: up to ${pts(p.check.usable)} (${money(p.check.usable * p.check.point_value)}) on this bill.`}>
              {(db) => (
                <Button icon="star" aria-describedby={db} onClick={() => setUsing(true)}>
                  Use points
                </Button>
              )}
            </Explained>
          ) : p.check.reason ? (
            <p className="muted small">{p.check.reason}</p>
          ) : null}
        </div>
      )}
      <UsePointsDialog open={using} onClose={() => setUsing(false)} invoiceId={invoiceId} name={name} p={p} />
    </Card>
  );
}

function UsePointsDialog({ open, onClose, invoiceId, name, p }: { open: boolean; onClose: () => void; invoiceId: string; name: string; p: BillPoints }) {
  const id = useId();
  const toast = useToast();
  const [n, setN] = useState<number | null>(p.check.usable);
  const [error, setError] = useState<string | null>(null);
  const [was, setWas] = useState(open);
  if (open !== was) {
    setWas(open);
    if (open) {
      setN(p.check.usable);
      setError(null);
    }
  }
  const use = useAction(() => post(`/jewellery/marketing/bills/${invoiceId}/points`, { points: n }));
  const value = (n ?? 0) * p.check.point_value;
  return (
    <Dialog open={open} onClose={onClose} title="Use loyalty points" description={`${name} has ${pts(p.check.balance)}. Up to ${pts(p.check.usable)} can go on this bill; points pay at most ${money(p.check.cap)} of it.`} size="small">
      <form
        className="dialog__body"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          if (!n || n <= 0) return setError("Enter the points to use.");
          try {
            await use.mutateAsync(undefined);
            toast(`${plural(n, "point")} used: ${money(value)} paid, with a receipt number`);
            onClose();
          } catch (x) {
            setError(x instanceof Error ? x.message : "Couldn't use them.");
          }
        }}
      >
        <Field label="Points to use" id={`${id}-n`} required hint={`Worth ${money(value)}, at ${money(p.check.point_value)} a point.`}>
          <NumInput id={`${id}-n`} value={n} onChange={(v) => setN(v === null ? null : Math.trunc(v))} suffix="points" />
        </Field>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={use.isPending}>
            {n ? `Use ${plural(n, "point")}` : "Use points"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
