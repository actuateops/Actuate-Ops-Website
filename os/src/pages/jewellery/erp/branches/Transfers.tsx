// Transfers between stores: the list with each one's status, the form that
// sends pieces (scan or type their tags, or search), and a transfer's page
// in a dialog, where the receiving store ticks each piece as it's checked
// and receives them. The owner and accounts send and cancel; anyone who
// sees stores can receive.
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { grams } from "../../../../../shared/products/jewellery/pricing.ts";
import { TRANSFER_STATUSES } from "../../../../../shared/products/jewellery/erp.ts";
import { num, plural } from "../../../../../shared/format.ts";
import { api, post, qs } from "../../../../lib/api.ts";
import { useAction, useApi } from "../../../../lib/data.ts";
import { ConfirmDialog, Dialog } from "../../../../components/Dialog.tsx";
import { Field, Select } from "../../../../components/fields.tsx";
import { useToast } from "../../../../components/Toast.tsx";
import { Badge, Button, Empty, ErrorNote, Loading, More, Note, Segmented, Status, Table, Toolbar, type Column } from "../../../../components/ui.tsx";
import { PieceImage } from "../../art.tsx";
import { pLabel } from "../../common.tsx";
import { StoreFilter, useStorePick, useStores, type StoreLite, type StoresInfo } from "./storeKit.tsx";

export interface TransferRow {
  id: string;
  number: string;
  date: string;
  date_label: string;
  from: { id: string; name: string; code: string } | null;
  to: { id: string; name: string; code: string } | null;
  count: number;
  received_count: number | null;
  net: number;
  net_label: string;
  carried_by: string;
  sent_by: string;
  received_by: string;
  received_at: string;
  received_label: string;
  status: string;
  status_label: string;
  tone: string;
  first: string;
  direction?: "in" | "out";
}

interface TransferPiece {
  piece_id: string;
  tag: string;
  name: string;
  category: string;
  purity: string;
  net: number;
  net_label: string;
  purity_label: string;
  photo: string;
  status: string;
  received?: boolean | null;
}

interface TransferDetail {
  transfer: TransferRow;
  pieces: TransferPiece[];
  note: string;
  can_receive: boolean;
  can_cancel: boolean;
  message?: string;
}

interface Found {
  id: string;
  tag: string;
  name: string;
  category: string;
  purity: string;
  net: number;
  net_label: string;
  photo: string;
  store: StoreLite | null;
  ok: boolean;
  why: string;
}

const route = (r: TransferRow) => `${r.from?.name ?? "?"} to ${r.to?.name ?? "?"}`;

/** "2 of 3 received" for a part receipt. */
const receivedWords = (r: TransferRow) => (r.received_count !== null && r.received_count < r.count ? `${num(r.received_count)} of ${num(r.count)} received` : "");

export function TransferColumns(o: { direction?: boolean } = {}): Column<TransferRow>[] {
  return [
    { key: "number", label: "Transfer", render: (r) => <span className="nowrap">{r.number}</span> },
    { key: "date", label: "Sent", render: (r) => r.date_label },
    ...(o.direction ? [{ key: "dir", label: "Way", render: (r: TransferRow) => (r.direction === "in" ? <Badge tone="info">In, from {r.from?.name}</Badge> : <Badge>Out, to {r.to?.name}</Badge>) }] : [{ key: "route", label: "From and to", render: (r: TransferRow) => route(r) }]),
    { key: "pieces", label: "Pieces", align: "end", render: (r) => num(r.count) },
    { key: "net", label: "Net weight", align: "end", wide: true, render: (r) => <span className="num nowrap">{r.net_label}</span> },
    {
      key: "status",
      label: "Status",
      render: (r) => (
        <span className="jw-headsub">
          <Status options={TRANSFER_STATUSES} value={r.status} />
          {receivedWords(r) && <span className="muted small">{receivedWords(r)}</span>}
        </span>
      ),
    },
  ];
}

// ---------- The list ----------

export function TransfersTab({ openId, onOpen, sending, onSend, canSend, start }: { openId: string | null; onOpen: (id: string | null) => void; sending: boolean; onSend: (v: boolean) => void; canSend: boolean; start?: { pieceId?: string; from?: string } }) {
  const info = useStores();
  const [store, setStore] = useStorePick(info);
  const [status, setStatus] = useState("");
  const q = useApi<{ items: TransferRow[]; counts: { status: string; count: number }[]; can_send: boolean }>(`/jewellery/branches/transfers${qs({ status, store })}`, { placeholderData: (prev) => prev });
  const count = (s: string) => q.data?.counts.find((c) => c.status === s)?.count ?? 0;
  return (
    <div className="jw-stack">
      <Toolbar>
        <Segmented
          label="Show"
          value={status}
          onChange={setStatus}
          options={[
            { value: "", label: "All" },
            { value: "sent", label: "On the way", count: count("sent") },
            { value: "received", label: "Received", count: count("received") },
            { value: "cancelled", label: "Cancelled", count: count("cancelled") },
          ]}
        />
        <StoreFilter info={info} value={store} onChange={setStore} />
        {info.on && <p className="muted small">The store filter is remembered on this device.</p>}
      </Toolbar>
      {q.isLoading ? (
        <Loading />
      ) : q.error || !q.data ? (
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      ) : (
        <section className="card jw-tablecard" aria-label="Transfers">
          <Table
            rows={q.data.items}
            columns={TransferColumns()}
            onOpen={(r) => onOpen(r.id)}
            caption="Stock transfers"
            empty={
              <Empty icon="send" title={status || store ? "No transfers match" : "No transfers yet"}>
                <p>{status || store ? "Try another status or store." : canSend ? "Send pieces to another store with the button above. The other store ticks each one in as it arrives." : "When the owner or accounts send pieces to a store, they show here to receive."}</p>
              </Empty>
            }
          />
        </section>
      )}
      {openId && <TransferDialog id={openId} onClose={() => onOpen(null)} />}
      {canSend && <SendDialog open={sending} onClose={() => onSend(false)} info={info} onSent={(id) => onOpen(id)} start={start} />}
    </div>
  );
}

// ---------- One transfer, and receiving it ----------

export function TransferDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const q = useApi<TransferDetail>(`/jewellery/branches/transfers/${id}`);
  const t = q.data?.transfer;
  return (
    <Dialog open onClose={onClose} title={t ? `Transfer ${t.number}` : "Transfer"} description={t ? `${route(t)}, sent ${t.date_label}${t.sent_by ? ` by ${t.sent_by}` : ""}.` : undefined} size="large">
      {q.isLoading ? <Loading /> : q.error || !q.data ? <ErrorNote error={q.error} retry={() => void q.refetch()} /> : <TransferBody d={q.data} onClose={onClose} />}
    </Dialog>
  );
}

function TransferBody({ d, onClose }: { d: TransferDetail; onClose: () => void }) {
  const toast = useToast();
  const id = useId();
  const t = d.transfer;
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [scan, setScan] = useState("");
  const [scanNote, setScanNote] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"cancel" | "part" | null>(null);
  const receive = useAction(() => post<TransferDetail>(`/jewellery/branches/transfers/${t.id}/receive`, { received: [...ticked], note }));
  const cancel = useAction(() => post<TransferDetail>(`/jewellery/branches/transfers/${t.id}/cancel`, { reason: note }));
  const toggle = (pid: string) => setTicked((s) => (s.has(pid) ? (s.delete(pid), new Set(s)) : new Set(s).add(pid)));
  const n = ticked.size;
  const missing = d.pieces.length - n;
  const onScan = (e: FormEvent) => {
    e.preventDefault();
    const v = scan.trim().toUpperCase();
    if (!v) return;
    const tag = /^\d{1,4}$/.test(v) ? `TAG-${v.padStart(4, "0")}` : v.replace(/^TAG\s*-?\s*(\d+)$/, (_m, x: string) => `TAG-${x.padStart(4, "0")}`);
    const p = d.pieces.find((x) => x.tag.toUpperCase() === tag);
    if (!p) setScanNote(`${tag} isn't on this transfer. Put it aside and tell the store that sent it.`);
    else {
      setTicked((s) => new Set(s).add(p.piece_id));
      setScanNote(`${p.name} (${p.tag}) ticked.`);
    }
    setScan("");
  };
  const doReceive = async () => {
    setError(null);
    try {
      const r = await receive.mutateAsync(undefined);
      toast(r.message ?? "Received");
      setConfirm(null);
    } catch (err) {
      setConfirm(null);
      setError(err instanceof Error ? err.message : "Couldn't receive them.");
    }
  };
  return (
    <div className="dialog__body">
      <p className="jw-headsub">
        <Status options={TRANSFER_STATUSES} value={t.status} />
        <span>
          {plural(t.count, "piece")}, {t.net_label} net
          {t.carried_by ? ` · carried by ${t.carried_by}` : ""}
        </span>
      </p>
      {t.status === "received" && (
        <Note tone={receivedWords(t) ? "warn" : "good"} icon="check">
          {receivedWords(t) ? `${receivedWords(t)}` : "Every piece was received"} at {t.to?.name}
          {t.received_by ? ` by ${t.received_by}` : ""}
          {t.received_label ? `, ${t.received_label}` : ""}.
        </Note>
      )}
      {t.status === "cancelled" && <Note tone="neutral">Cancelled. The pieces stayed at {t.from?.name}.</Note>}
      {d.can_receive ? (
        <>
          {d.note && (
            <Note tone="info" icon="chat">
              <span style={{ whiteSpace: "pre-line" }}>From {t.from?.name}: {d.note}</span>
            </Note>
          )}
          <p>
            Check each piece against its tag as it comes out of the box, and tick it. Scan the tag or type it here to tick it, or tap the piece. Pieces you don't tick go back to {t.from?.name}.
          </p>
          <form className="jw-scan" onSubmit={onScan} aria-label="Tick a piece by its tag">
            <label className="sr-only" htmlFor={`${id}-scan`}>
              Tag
            </label>
            <input id={`${id}-scan`} value={scan} onChange={(e) => setScan(e.target.value)} placeholder="Scan or type a tag" autoComplete="off" autoFocus inputMode="text" />
            <Button type="submit" icon="check">
              Tick it
            </Button>
          </form>
          <p className="muted small" role="status">
            {scanNote ?? `${num(n)} of ${plural(d.pieces.length, "piece")} ticked.`}
          </p>
          <ul className="jw-ticklist" aria-label="Pieces to check">
            {d.pieces.map((p) => (
              <li key={p.piece_id} data-checked={ticked.has(p.piece_id) || undefined} onClick={() => toggle(p.piece_id)}>
                <input type="checkbox" checked={ticked.has(p.piece_id)} onChange={() => toggle(p.piece_id)} onClick={(e) => e.stopPropagation()} aria-label={`${p.name}, ${p.tag}: arrived`} />
                <span className="jw-thumb44">
                  <PieceImage photo={p.photo} category={p.category} purity={p.purity} name={p.name} />
                </span>
                <span className="jw-ticklist__text">
                  <strong>{p.name}</strong>
                  <span className="muted small">
                    {p.tag} · {p.purity_label}
                  </span>
                </span>
                <span className="num nowrap">{p.net_label}</span>
              </li>
            ))}
          </ul>
          <Field label="Note (optional)" id={`${id}-note`} hint="Anything to remember about this delivery, or why a piece didn't come.">
            <textarea id={`${id}-note`} rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} aria-describedby={`${id}-note-hint`} />
          </Field>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog__actions">
            {d.can_cancel && (
              <Button variant="quiet" onClick={() => setConfirm("cancel")}>
                Cancel the transfer
              </Button>
            )}
            <Button onClick={onClose}>Close</Button>
            <Button variant="primary" icon="check" disabled={!n} busy={receive.isPending} onClick={() => (missing > 0 ? setConfirm("part") : void doReceive())}>
              {`Receive ${plural(n, "piece")}`}
            </Button>
          </div>
        </>
      ) : (
        <>
          <ul className="jw-sendlist" aria-label="Pieces">
            {d.pieces.map((p) => (
              <li key={p.piece_id}>
                <span className="jw-thumb44">
                  <PieceImage photo={p.photo} category={p.category} purity={p.purity} name={p.name} />
                </span>
                <span className="jw-sendlist__text">
                  <Link to={`/catalogue/${p.piece_id}`}>{p.name}</Link>
                  <span className="muted small">
                    {p.tag} · {p.purity_label} · <span className="num">{p.net_label}</span>
                  </span>
                </span>
                {p.received === false ? <Badge tone="warn">Went back</Badge> : p.received ? <Badge tone="good">Received</Badge> : t.status === "cancelled" ? <Badge>Stayed</Badge> : <Badge tone="warn">On the way</Badge>}
              </li>
            ))}
          </ul>
          {d.note && <p className="jw-gap-top" style={{ whiteSpace: "pre-line" }}>{d.note}</p>}
          <div className="dialog__actions">
            {d.can_cancel && (
              <Button variant="quiet" onClick={() => setConfirm("cancel")}>
                Cancel the transfer
              </Button>
            )}
            <Button onClick={onClose}>Close</Button>
          </div>
        </>
      )}
      <ConfirmDialog
        open={confirm === "part"}
        onClose={() => setConfirm(null)}
        title={`Receive ${plural(n, "piece")} of ${num(d.pieces.length)}?`}
        body={<p>{plural(missing, "piece")} {missing === 1 ? "isn't" : "aren't"} ticked. {missing === 1 ? "It goes" : "They go"} back to {t.from?.name}'s stock, with a note on the transfer. Tick {missing === 1 ? "it" : "them"} first if {missing === 1 ? "it" : "they"} did arrive.</p>}
        confirmLabel={`Receive ${plural(n, "piece")}`}
        busy={receive.isPending}
        onConfirm={() => void doReceive()}
      />
      <ConfirmDialog
        open={confirm === "cancel"}
        onClose={() => setConfirm(null)}
        title={`Cancel ${t.number}?`}
        body={<p>The pieces stay at {t.from?.name} and can be billed or sent again. Use this if they never left. The note above is kept as the reason.</p>}
        confirmLabel="Cancel the transfer"
        cancelLabel="Keep it"
        danger
        busy={cancel.isPending}
        onConfirm={() =>
          void cancel.mutateAsync(undefined).then(
            (r) => (toast(r.message ?? "Cancelled"), setConfirm(null)),
            (e: unknown) => (setConfirm(null), toast(e instanceof Error ? e.message : "Couldn't cancel it.", "error")),
          )
        }
      />
    </div>
  );
}

// ---------- Sending pieces ----------

export function SendDialog({ open, onClose, info, onSent, start }: { open: boolean; onClose: () => void; info: StoresInfo; onSent: (id: string) => void; start?: { pieceId?: string; from?: string } }) {
  return (
    <Dialog open={open} onClose={onClose} title="Send pieces to another store" description="Pick the pieces by scanning or typing their tags, or search by name. They stay in this store's stock until the other store receives them, and can't be billed while they're on the way." size="large">
      {open && <SendForm info={info} onClose={onClose} onSent={onSent} start={start} />}
    </Dialog>
  );
}

function SendForm({ info, onClose, onSent, start }: { info: StoresInfo; onClose: () => void; onSent: (id: string) => void; start?: { pieceId?: string; from?: string } }) {
  const toast = useToast();
  const id = useId();
  const [picked] = useStorePick(info);
  const openStores = info.open;
  const firstFrom = start?.from || picked || info.main?.id || openStores[0]?.id || "";
  const [from, setFrom] = useState(firstFrom);
  const [to, setTo] = useState(() => openStores.find((s) => s.id !== firstFrom)?.id ?? "");
  const [pieces, setPieces] = useState<Found[]>([]);
  const [text, setText] = useState("");
  const [carried, setCarried] = useState("");
  const [note, setNote] = useState("");
  const [line, setLine] = useState<{ tone: "good" | "warn"; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const words = text.trim();
  const search = useApi<{ items: Found[]; exact: boolean }>(words.length >= 2 && from ? `/jewellery/branches/find${qs({ from, q: words })}` : null, { placeholderData: (prev) => prev });
  const send = useAction(() => post<TransferDetail & { told: boolean; message: string }>("/jewellery/branches/transfers", { from_branch: from, to_branch: to, pieces: pieces.map((p) => p.id), carried_by: carried, note }));
  // From a piece's page: start with that piece, from its store.
  const seeded = useRef(false);
  useEffect(() => {
    if (seeded.current || !start?.pieceId) return;
    seeded.current = true;
    void api<{ items: Found[] }>(`/jewellery/branches/find${qs({ from, q: start.pieceId })}`).then(
      (r) => {
        const p = r.items[0];
        if (!p) return;
        if (p.ok) setPieces([p]);
        else setLine({ tone: "warn", text: p.why });
      },
      () => setLine({ tone: "warn", text: "Couldn't find that piece. Scan or type its tag." }),
    );
  }, [start?.pieceId]); // eslint-disable-line react-hooks/exhaustive-deps
  const add = (p: Found) => {
    if (pieces.some((x) => x.id === p.id)) return setLine({ tone: "warn", text: `${p.name} (${p.tag}) is already on the list.` });
    if (!p.ok) return setLine({ tone: "warn", text: p.why });
    setPieces((xs) => [...xs, p]);
    setLine({ tone: "good", text: `${p.name} (${p.tag}) added.` });
    setText("");
    input.current?.focus();
  };
  const onEnter = async (e: FormEvent) => {
    e.preventDefault();
    if (!words || !from) return;
    // A scan or a typed tag: add it straight away when it's an exact match.
    const r = await api<{ items: Found[]; exact: boolean }>(`/jewellery/branches/find${qs({ from, q: words })}`).catch(() => null);
    if (r?.exact && r.items[0]) add(r.items[0]);
    else if (!r?.items.length) setLine({ tone: "warn", text: `No piece matches "${words}".` });
    else setLine({ tone: "warn", text: "More than one piece matches. Choose it from the list." });
  };
  const changeFrom = (v: string) => {
    setFrom(v);
    if (v === to) setTo(openStores.find((s) => s.id !== v)?.id ?? "");
    if (pieces.length) setLine({ tone: "warn", text: "The list was cleared: pieces leave from one store at a time." });
    setPieces([]);
  };
  const net = pieces.reduce((s, p) => s + p.net, 0);
  const results = (search.data?.items ?? []).filter((p) => !pieces.some((x) => x.id === p.id));
  const storeOpts = useMemo(() => openStores.map((s) => ({ value: s.id, label: s.name })), [openStores]);
  const fromName = info.byId(from)?.name ?? "the store";
  const toName = info.byId(to)?.name ?? "the other store";
  return (
    <div className="dialog__body">
      <div className="jw-two">
        <Field label="From" id={`${id}-from`} required>
          <Select id={`${id}-from`} value={from} options={storeOpts} onChange={changeFrom} required />
        </Field>
        <Field label="To" id={`${id}-to`} required>
          <Select id={`${id}-to`} value={to} options={storeOpts.filter((o) => o.value !== from)} onChange={setTo} required />
        </Field>
      </div>
      <form className="jw-scan" onSubmit={(e) => void onEnter(e)} aria-label="Add a piece by its tag">
        <label className="sr-only" htmlFor={`${id}-q`}>
          Tag, name or HUID
        </label>
        <input ref={input} id={`${id}-q`} value={text} onChange={(e) => setText(e.target.value)} placeholder="Scan or type a tag, or search by name" autoComplete="off" autoFocus />
        <Button type="submit" icon="plus">
          Add it
        </Button>
      </form>
      <p className="muted small" role="status">
        {line ? line.text : `A scanner types the tag and presses Enter, so each scan adds the piece. Only pieces in stock at ${fromName} can go.`}
      </p>
      {words.length >= 2 && results.length > 0 && (
        <ul className="jw-found" aria-label="Pieces that match">
          {results.slice(0, 8).map((p) => (
            <li key={p.id}>
              <button type="button" disabled={!p.ok} onClick={() => add(p)} aria-describedby={p.ok ? undefined : `${id}-why-${p.id}`}>
                <span>
                  <strong>{p.name}</strong>{" "}
                  <span className="muted small">
                    {p.tag} · {pLabel(p.purity)} · {p.store?.name ?? ""}
                  </span>
                  {!p.ok && (
                    <span id={`${id}-why-${p.id}`} className="muted small" style={{ display: "block" }}>
                      {p.why}
                    </span>
                  )}
                </span>
                <span className="num nowrap">{p.net_label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="jw-sendsum" aria-live="polite">
        <strong>{plural(pieces.length, "piece")}</strong>
        <span className="num">{grams(net)} net</span>
        <span className="muted small">
          {fromName} to {toName}
        </span>
      </div>
      {pieces.length > 0 ? (
        <ul className="jw-sendlist" aria-label="Pieces to send">
          {pieces.map((p) => (
            <li key={p.id}>
              <span className="jw-thumb44">
                <PieceImage photo={p.photo} category={p.category} purity={p.purity} name={p.name} />
              </span>
              <span className="jw-sendlist__text">
                <strong>{p.name}</strong>
                <span className="muted small">
                  {p.tag} · {pLabel(p.purity)} · {p.net_label}
                </span>
              </span>
              <Button size="small" variant="quiet" icon="close" onClick={() => setPieces((xs) => xs.filter((x) => x.id !== p.id))} aria-label={`Take ${p.name} off the list`}>
                Take off
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">No pieces yet. Scan the first tag.</p>
      )}
      <Field label="Carried by (optional)" id={`${id}-who`}>
        <input id={`${id}-who`} value={carried} maxLength={80} onChange={(e) => setCarried(e.target.value)} placeholder="Who is taking them" />
      </Field>
      <More>
        <Field label="Note for the other store" id={`${id}-note`}>
          <textarea id={`${id}-note`} rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </More>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog__actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="primary"
          icon="send"
          busy={send.isPending}
          disabled={!pieces.length || !from || !to}
          onClick={async () => {
            setError(null);
            try {
              const r = await send.mutateAsync(undefined);
              toast(`${r.message}${r.told ? ` ${toName}'s manager was told on WhatsApp.` : ""}`);
              onSent(r.transfer.id);
            } catch (err) {
              setError(err instanceof Error ? err.message : "Couldn't send them.");
            }
          }}
        >
          Send these pieces
        </Button>
      </div>
      <p className="muted small">The manager at {toName} gets a WhatsApp message that they're on the way.</p>
    </div>
  );
}
