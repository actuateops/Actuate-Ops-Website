// Returns and exchanges of online orders (Online orders, Returns tab):
// the requests customers make on their own page, with their status and age,
// and one request in a dialog (?open=<id>): the reason, their note and
// photos, the order, and the team's steps (approve or decline with a note
// to the customer, mark as received, record the refund or the exchange).
import { useId, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { daysBetween } from "../../../../../shared/dates.ts";
import { plural } from "../../../../../shared/format.ts";
import type { Tone } from "../../../../../shared/schema.ts";
import type { ShopReturnActionKey, ShopReturnActionResult, ShopReturnDetail, ShopReturnList, ShopReturnRow } from "../../../../../shared/products/jewellery/shop.ts";
import { useBoot, useCan } from "../../../../app/boot.tsx";
import { post, qs } from "../../../../lib/api.ts";
import { useAction, useApi } from "../../../../lib/data.ts";
import { Dialog } from "../../../../components/Dialog.tsx";
import { Field, MoneyInput } from "../../../../components/fields.tsx";
import { useToast } from "../../../../components/Toast.tsx";
import { Badge, Button, Card, Empty, ErrorNote, KeyValues, Loading, Note, Table, type Column } from "../../../../components/ui.tsx";

/** "Today", "Yesterday", "3 days ago". */
export const daysAgo = (date: string, today: string) => {
  if (!date) return "";
  const n = Math.max(0, daysBetween(date, today));
  return n === 0 ? "Today" : n === 1 ? "Yesterday" : `${n} days ago`;
};

/** What a return's button says: named for what it does, and for a return or an exchange. */
export function returnActionLabel(key: ShopReturnActionKey, kind: string, fallback: string): string {
  if (key === "approve") return kind === "exchange" ? "Approve the exchange" : "Approve the return";
  return fallback;
}

export function ReturnsTab() {
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState("");
  const openId = params.get("open");
  const boot = useBoot();
  const q = useApi<ShopReturnList>(`/jewellery/shop/returns${qs({ status })}`, { placeholderData: (prev) => prev });
  const open = (id: string | null) => setParams(id ? { tab: "returns", open: id } : { tab: "returns" }, { replace: true });
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorNote error={q.error} retry={() => void q.refetch()} />;
  const d = q.data;
  const all = d.counts.reduce((s, c) => s + c.count, 0);
  const columns: Column<ShopReturnRow>[] = [
    {
      key: "what",
      label: "Request",
      render: (r) => (
        <span className="sh-two">
          <span>
            {r.kind_label} on {r.order_number}
          </span>
          <span className="muted small">{r.pieces.map((p) => p.name).join(", ")}</span>
        </span>
      ),
    },
    { key: "who", label: "Customer", render: (r) => r.name },
    { key: "reason", label: "Reason", wide: true, render: (r) => r.reason_label },
    {
      key: "asked",
      label: "Asked",
      render: (r) => (
        <span className="sh-two">
          <span className="nowrap">{daysAgo(r.asked_on, boot.today)}</span>
          <span className="muted small nowrap">{r.asked_label}</span>
        </span>
      ),
    },
    { key: "refund", label: "Refunded", align: "end", wide: true, render: (r) => (r.refund ? <span className="num">{r.refund.label}</span> : <span className="muted">–</span>) },
    { key: "status", label: "Status", render: (r) => <Badge tone={r.tone as Tone}>{r.status_label}</Badge> },
  ];
  const chip = (value: string, label: string, count: number) => (
    <button key={value || "all"} type="button" className="chip" aria-pressed={status === value} onClick={() => setStatus(value)}>
      {label} <span className="sh-count">{count}</span>
    </button>
  );
  return (
    <div className="jw-stack">
      <p className="muted small">Customers ask for these on their own page, within the return or exchange window. Open one to see their reason and photos, then approve or decline it: they're told on WhatsApp with your note.</p>
      <div className="chips sh-chips" role="group" aria-label="Show requests that are">
        {chip("", "All", all)}
        {d.counts.filter((c) => c.count > 0 || status === c.status).map((c) => chip(c.status, c.label, c.count))}
      </div>
      <Card pad={false} className="jw-tablecard">
        <Table
          rows={d.items}
          columns={columns}
          onOpen={(r) => open(r.id)}
          caption="Returns and exchanges"
          empty={
            <Empty icon="refresh" title={status ? "No requests match" : "No returns or exchanges yet"}>
              <p>{status ? "Try another status, or show them all." : "When a customer asks to return or exchange a piece from their page, the request shows here to approve or decline."}</p>
            </Empty>
          }
        />
      </Card>
      {openId && <ReturnDialog id={openId} onClose={() => open(null)} />}
    </div>
  );
}

export function ReturnDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const q = useApi<ShopReturnDetail>(`/jewellery/shop/returns/${id}`);
  const r = q.data;
  return (
    <Dialog open onClose={onClose} title={r ? `${r.kind_label} on ${r.order_number}` : "Return or exchange"} description={r ? `Asked for by ${r.name} on their page, ${r.asked_label}.` : undefined} size="large">
      {q.isLoading ? <Loading /> : q.error || !r ? <ErrorNote error={q.error} retry={() => void q.refetch()} /> : <ReturnBody r={r} onClose={onClose} />}
    </Dialog>
  );
}

function ReturnBody({ r, onClose }: { r: ShopReturnDetail; onClose: () => void }) {
  const can = useCan();
  const toast = useToast();
  const id = useId();
  const edit = can("shop", "edit");
  const [doing, setDoing] = useState<ShopReturnActionKey | null>(null);
  const [note, setNote] = useState("");
  const [amount, setAmount] = useState<number | null>(r.refundable.amount);
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const run = useAction((key: ShopReturnActionKey) => post<ShopReturnActionResult>(`/jewellery/shop/returns/${r.id}/${key}`, key === "refund" ? { amount, reference } : key === "received" ? {} : { note }));
  const action = r.actions.find((a) => a.key === doing) ?? null;
  const facts: [ReactNode, ReactNode][] = [
    ["Order", <Link to={`/shop/${r.order.id}`}>{`${r.order.number}, ${r.order.status_label.toLowerCase()}, ${r.order.total.label}`}</Link>],
    ["Customer", <Link to={`/customers/${r.customer_id}`}>{r.name}</Link>],
    ["Why", r.reason_label],
    ["Their note", r.note ? <span style={{ whiteSpace: "pre-line" }}>"{r.note}"</span> : <span className="muted">None</span>],
  ];
  if (r.team_note) facts.push(["Our note to them", <span style={{ whiteSpace: "pre-line" }}>"{r.team_note}"</span>]);
  if (r.order.bill_number) facts.push(["Bill", r.order.bill_number]);
  if (r.refund) facts.push(["Refunded", `${r.refund.label}${r.refund_ref ? `, reference ${r.refund_ref}` : ""}`]);
  if (r.kind === "return" && r.status !== "refunded" && r.status !== "rejected") facts.push(["Left to refund on the order", r.refundable.label]);
  const go = async () => {
    if (!action) return;
    setError(null);
    try {
      const res = await run.mutateAsync(action.key);
      const label = returnActionLabel(action.key, r.kind, action.label);
      toast(`${label.replace(/^Mark as /, "Marked as ").replace(/^Approve /, "Approved ").replace(/^Decline /, "Declined ").replace(/^Record /, "Recorded ")}${res.told ? ". The customer was told on WhatsApp" : ""}`);
      setDone(res.note || null);
      setDoing(null);
      setNote("");
      setReference("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't do that.");
    }
  };
  return (
    <div className="dialog__body">
      <p className="jw-headsub">
        <Badge tone={r.tone as Tone}>{r.status_label}</Badge>
        <span>
          {r.reason_label} · {plural(r.pieces.length, "piece")}
        </span>
      </p>
      {done && (
        <Note tone="info" icon="check">
          {done}
        </Note>
      )}
      <KeyValues items={facts} />
      <h3 className="jw-label jw-gap-top">Pieces</h3>
      <ul className="sh-pieces">
        {r.pieces.map((p) => (
          <li key={p.piece_id} style={{ gridTemplateColumns: "minmax(0, 1fr)" }}>
            <span className="sh-pieces__text">
              <Link to={`/catalogue/${p.piece_id}`}>{p.name}</Link>
              <span className="muted small">{p.tag}</span>
            </span>
          </li>
        ))}
      </ul>
      <h3 className="jw-label jw-gap-top">Their photos</h3>
      {r.photos.length ? (
        <ul className="sh-photos">
          {r.photos.map((ph, i) => (
            <li key={ph.id}>
              <a href={ph.url} target="_blank" rel="noopener">
                <img src={ph.url} alt={`Photo ${i + 1} from ${r.name}`} loading="lazy" />
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">No photos sent with this request.</p>
      )}
      {edit && action && (
        <section className="jw-gap-top" aria-label={returnActionLabel(action.key, r.kind, action.label)}>
          <p>{action.hint}</p>
          {action.form === "note" && (
            <Field label={action.key === "decline" ? "Why, for the customer" : "Note to the customer (optional)"} id={`${id}-note`} hint={action.key === "decline" ? "Sent to them on WhatsApp. Be kind and specific." : action.key === "approve" ? "How to send it back, or when you'll collect it. Sent with the approval." : "Anything about the new piece. Sent with the update."} required={action.key === "decline"}>
              <textarea id={`${id}-note`} rows={3} maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} aria-describedby={`${id}-note-hint`} />
            </Field>
          )}
          {action.form === "refund" && (
            <div className="form-grid">
              <Field label="Amount refunded" id={`${id}-amt`} hint={`At most ${r.refundable.label}, what's left to refund on the order.`} required>
                <MoneyInput id={`${id}-amt`} value={amount} onChange={setAmount} describedBy={`${id}-amt-hint`} />
              </Field>
              <Field label="Refund reference" id={`${id}-ref`} hint="The gateway's refund id or the bank's reference." required>
                <input id={`${id}-ref`} value={reference} maxLength={60} onChange={(e) => setReference(e.target.value)} aria-describedby={`${id}-ref-hint`} autoComplete="off" />
              </Field>
            </div>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
        </section>
      )}
      <div className="dialog__actions">
        <Button onClick={doing ? () => (setDoing(null), setError(null)) : onClose}>{doing ? "Back" : "Close"}</Button>
        {edit &&
          (action ? (
            <Button variant={action.key === "decline" ? "danger" : "primary"} busy={run.isPending} onClick={() => void go()}>
              {returnActionLabel(action.key, r.kind, action.label)}
            </Button>
          ) : (
            r.actions.map((a, i) => (
              <Button key={a.key} variant={a.key === "decline" ? "secondary" : i === 0 ? "primary" : "secondary"} onClick={() => (setDoing(a.key), setError(null), a.key === "refund" && setAmount(r.refundable.amount))}>
                {returnActionLabel(a.key, r.kind, a.label)}
              </Button>
            ))
          ))}
      </div>
      {!edit && r.actions.length > 0 && <p className="muted small">The owner or sales team approve, decline and refund requests.</p>}
    </div>
  );
}
