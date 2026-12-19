// One piece: its photos, tag and HUID, weights and stones, where it is, its
// price at today's rate line by line, and (for the owner and accounts) its
// cost and margin. Bill it, hold it for a customer, or move it from here.

import { useId, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { formatDate } from "../../../shared/dates.ts";
import { money, moneyShort } from "../../../shared/format.ts";
import { CATEGORIES, LOCATIONS, OCCASION_TAGS, PIECE_STATUSES, STYLES } from "../../../shared/products/jewellery/entities.ts";
import type { Breakdown } from "../../../shared/products/jewellery/pricing.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { del, patch, post } from "../../lib/api.ts";
import { useAction, useApi, useRefresh } from "../../lib/data.ts";
import { ConfirmDialog, Dialog } from "../../components/Dialog.tsx";
import { Field, MoneyInput, RefPicker, Select } from "../../components/fields.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, Card, Empty, ErrorNote, KeyValues, Loading, Note, PageHead, Status } from "../../components/ui.tsx";
import { PieceImage } from "./art.tsx";
import { BreakdownView, Code, dayLabel, g3, isImage, labelOf, pLabel, stoneLabel, uploadTo, useJwSettings, type Piece as PieceData } from "./common.tsx";
import { StoreCode, type StoreLite } from "./erp/branches/storeKit.tsx";
import { SimilarPieces, WritePanel } from "./erp/writing/parts.tsx";
import "./jewellery.css";

interface View {
  piece: Rec<PieceData>;
  breakdown: Breakdown;
  rates: { date: string; today: boolean };
  files: { id: string; name: string; type: string; size: number; created_at: string }[];
  cost?: Rec<{ amount: number; supplier: string; date: string; notes: string }> | null;
  margin?: number;
  bill: { id: string; number: string; status: string } | null;
  /** Stores module, two stores or more: where the piece is, and the transfer it's on while it's between stores. */
  store?: StoreLite | null;
  on_the_way?: { transfer_id: string; number: string; to: StoreLite | null } | null;
  other_stores?: number;
  can_send?: boolean;
}

export function PiecePage() {
  const { id = "" } = useParams();
  const q = useApi<View>(`/jewellery/pieces/${id}`);
  const back = { to: "/catalogue", label: "Catalogue" };
  if (q.isLoading)
    return (
      <>
        <PageHead title="Piece" back={back} />
        <Loading />
      </>
    );
  if (q.error || !q.data)
    return (
      <>
        <PageHead title="Piece" back={back} />
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );
  return <PieceView v={q.data} />;
}

function PieceView({ v }: { v: View }) {
  const boot = useBoot();
  const can = useCan();
  const nav = useNavigate();
  const toast = useToast();
  const p = v.piece;
  const d = p.data;
  const [dialog, setDialog] = useState<"edit" | "reserve" | "move" | "cost" | "unreserve" | null>(null);
  const sold = d.status === "sold";
  const editable = can("catalogue", "edit");
  // Between stores, it can't be billed, held or moved until it's received.
  const away = !!v.on_the_way;
  const canSend = !!v.can_send && !!v.store && (v.other_stores ?? 0) > 0 && d.status === "in_stock" && !away && ["showcase", "locker"].includes(d.location);
  const unreserve = useAction(() => post(`/jewellery/pieces/${p.id}/reserve`, { customer_id: null }));
  const stone = d.stones?.[0]?.type ?? null;
  const s = useJwSettings().data?.settings;
  return (
    <>
      <PageHead
        back={{ to: "/catalogue", label: "Catalogue" }}
        title={d.name}
        sub={
          <span className="jw-headsub">
            <Status options={PIECE_STATUSES} value={d.status} />
            <Code value={d.tag} what="tag" />
            <StoreCode store={v.store} />
            <span>
              {labelOf(CATEGORIES, d.category)} · {pLabel(d.purity)} · {v.breakdown.net_label} net
            </span>
          </span>
        }
        actions={
          <>
            {can("billing", "edit") && !sold && !away && (
              <Button variant="primary" icon="receipt" onClick={() => nav("/bills/new", { state: { pieceId: p.id, customerId: d.status === "reserved" ? d.reserved_for : undefined } })}>
                Make a bill
              </Button>
            )}
            {editable && d.status === "in_stock" && !away && (
              <Button icon="user" onClick={() => setDialog("reserve")}>
                Hold for a customer
              </Button>
            )}
            {editable && d.status === "reserved" && (
              <Button icon="refresh" onClick={() => setDialog("unreserve")}>
                Put back in stock
              </Button>
            )}
            {canSend && (
              <Button icon="send" onClick={() => nav(`/stores?tab=transfers&send=1&piece=${p.id}&from=${v.store!.id}`)}>
                Send to another store
              </Button>
            )}
            {editable && !sold && !away && (
              <Button icon="map" onClick={() => setDialog("move")}>
                Move it
              </Button>
            )}
            {editable && (
              <Button variant="quiet" icon="edit" onClick={() => setDialog("edit")}>
                Change details
              </Button>
            )}
          </>
        }
      />
      {sold && (
        <Note tone="neutral" icon="receipt">
          Sold{d.sold_on ? ` on ${dayLabel(d.sold_on, boot.today)}` : ""}
          {d.reserved_name ? ` to ${d.reserved_name}` : ""}
          {v.bill ? (
            <>
              {" "}
              on bill <Link to={`/bills/${v.bill.id}`}>{v.bill.number || "a draft"}</Link>.
            </>
          ) : (
            "."
          )}
        </Note>
      )}
      {v.on_the_way && (
        <Note tone="warn" icon="send">
          On the way to {v.on_the_way.to?.name ?? "another store"} on transfer <Link to={`/stores?tab=transfers&open=${v.on_the_way.transfer_id}`}>{v.on_the_way.number}</Link>. It can't be billed, held or moved until it's received there.
        </Note>
      )}
      {d.status === "reserved" && (
        <Note tone="warn" icon="user">
          Held for{" "}
          {d.reserved_for ? <Link to={`/customers/${d.reserved_for}`}>{d.reserved_name || "a customer"}</Link> : d.reserved_name || "a customer"}. It can only go on their bill until it's put back in stock.
        </Note>
      )}
      <div className="grid-3 jw-piecepage">
        <div className="jw-stack">
          <Photos v={v} editable={editable} stone={stone} />
          <Card title="Details">
            <KeyValues
              items={[
                ["Tag", <Code key="t" value={d.tag} what="tag" />],
                ["HUID", d.huid ? <Code key="h" value={d.huid} what="HUID" /> : d.hallmarked ? <span className="muted">Not recorded yet</span> : "Not hallmarked"],
                ["Metal", pLabel(d.purity)],
                ["Work", labelOf(STYLES, d.style)],
                ["Gross weight", <span key="g" className="num">{g3(d.gross)}</span>],
                ["Stones weigh", d.stone_weight ? <span className="num">{g3(d.stone_weight)}</span> : ""],
                ["Net weight", <span key="n" className="num">{g3(d.net ?? null)}</span>],
                ["Making", v.breakdown.making_label + (d.making_kind === "default" || !d.making_kind ? " (the usual for its kind)" : "")],
                ["Wastage", d.wastage ? `${d.wastage}%` : ""],
                ["Certificate", d.certificate],
                ["Good for", (d.occasions ?? []).map((o) => labelOf(OCCASION_TAGS, o)).join(", ")],
                ...(v.store ? [["Store", v.on_the_way ? `${v.store.name}, on the way to ${v.on_the_way.to?.name ?? "another store"}` : v.store.name] as [string, string]] : []),
                ["Where it is", placeOf(labelOf(LOCATIONS, d.location), d.location_note)],
                ["On the website", d.on_site ? (d.featured ? "Yes, highlighted" : "Yes") : "No"],
              ]}
            />
            {d.description && <p className="jw-gap-top">{d.description}</p>}
          </Card>
          {editable && <WritePanel pieceId={p.id} name={d.name} hasDescription={!!d.description?.trim()} />}
          {(d.stones ?? []).length > 0 && (
            <Card title="Stones" pad={false} className="jw-tablecard">
              <div className="table-wrap">
                <table className="table">
                  <caption className="sr-only">Stones in {d.name}</caption>
                  <thead>
                    <tr>
                      <th scope="col">Stone</th>
                      <th scope="col" data-align="end">
                        Count
                      </th>
                      <th scope="col" data-align="end">
                        Weight
                      </th>
                      <th scope="col" data-align="end">
                        Price
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {(d.stones ?? []).map((s, i) => (
                      <tr key={s.id ?? i}>
                        <td data-label="Stone">
                          <span className="table__cell">
                            {stoneLabel(s.type)}
                            {s.note ? <span className="muted small"> · {s.note}</span> : null}
                          </span>
                        </td>
                        <td data-align="end" data-label="Count">
                          <span className="table__cell num">{s.count ?? "–"}</span>
                        </td>
                        <td data-align="end" data-label="Weight">
                          <span className="table__cell num">{s.carat ? `${s.carat} ct` : s.weight ? g3(s.weight) : "–"}</span>
                        </td>
                        <td data-align="end" data-label="Price">
                          <span className="table__cell num">{s.value ? money(s.value) : "–"}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
        <aside className="jw-stack" aria-label="Price">
          <Card title={sold ? "Its price now" : "Price at today's rate"} sub={sold ? "What it would sell for at today's rate; its bill has what it sold for." : "Worked out from the weight, making, stones and hallmarking, with GST. The tag shows it to the nearest ₹100."}>
            {!v.rates.today && <Note tone="warn">Today's rates aren't set, so this uses the rates of {dayLabel(v.rates.date, boot.today)}.</Note>}
            <BreakdownView
              b={v.breakdown}
              caption={`Price of ${d.name}`}
              rateLine={
                <>
                  {v.breakdown.purity_label} at <strong>{v.breakdown.rate_label}</strong>, {v.rates.today ? "today's rate" : `the rate of ${dayLabel(v.rates.date, boot.today)}`}
                </>
              }
              panNote={v.breakdown.total > (s?.pan_limit ?? 20_000_000) ? <Note tone="warn" icon="shield">Above {moneyShort(s?.pan_limit ?? 20_000_000)}, its bill needs the customer's PAN or Form 60, and cash of {moneyShort(s?.cash_limit ?? 20_000_000)} or more can't be taken on one bill.</Note> : null}
            />
          </Card>
          {v.cost !== undefined && <CostCard v={v} onEdit={can("costs", "edit") ? () => setDialog("cost") : undefined} />}
        </aside>
      </div>
      <SimilarPieces pieceId={p.id} />
      <RecordDialog entity="piece" id={p.id} open={dialog === "edit"} onClose={() => setDialog(null)} exclude={["status", "photo"]} title={`Change ${d.name}`} />
      <ReserveDialog open={dialog === "reserve"} onClose={() => setDialog(null)} pieceId={p.id} name={d.name} />
      <MoveDialog open={dialog === "move"} onClose={() => setDialog(null)} p={p} />
      <CostDialog open={dialog === "cost"} onClose={() => setDialog(null)} v={v} />
      <ConfirmDialog
        open={dialog === "unreserve"}
        onClose={() => setDialog(null)}
        title={`Put ${d.name} back in stock?`}
        body={<p>It's no longer held for {d.reserved_name || "the customer"}, and can go on anyone's bill.</p>}
        confirmLabel="Put it back in stock"
        busy={unreserve.isPending}
        onConfirm={() => void unreserve.mutateAsync(undefined).then(() => (toast(`${d.name} is back in stock`), setDialog(null)), (e: unknown) => toast(e instanceof Error ? e.message : "Couldn't change it.", "error"))}
      />
    </>
  );
}

function Photos({ v, editable, stone }: { v: View; editable: boolean; stone: string | null }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const p = v.piece;
  const d = p.data;
  const photos = v.files.filter((f) => isImage(f.type));
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const refresh = useRefresh();
  const setMain = useAction((fileId: string) => patch(`/r/piece/${p.id}`, { photo: fileId }));
  const remove = useAction(async (fileId: string) => {
    await del(`/files/${fileId}`);
    if (d.photo === fileId) await patch(`/r/piece/${p.id}`, { photo: photos.find((x) => x.id !== fileId)?.id ?? "" });
  });
  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    const list = [...files].slice(0, 6);
    setBusy(true);
    try {
      let firstId: string | null = null;
      for (const f of list) {
        const r = await uploadTo("piece", p.id, f);
        firstId ??= r.id;
      }
      // The first photo a piece gets becomes its main photo.
      if (!d.photo && firstId) await setMain.mutateAsync(firstId);
      else await refresh();
      toast(list.length === 1 ? "Photo added" : `${list.length} photos added`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't add the photo.", "error");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  return (
    <Card
      title="Photos"
      sub={photos.length ? "The main photo shows in the catalogue and on the website." : undefined}
      actions={
        editable && (
          <>
            <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => void add(e.target.files)} aria-label="Choose photos to add" />
            <Button size="small" icon="camera" busy={busy} onClick={() => input.current?.click()}>
              Add photos
            </Button>
          </>
        )
      }
    >
      <div className="jw-photos">
        <PieceImage photo={d.photo || photos[0]?.id} category={d.category} purity={d.purity} stone={stone} name={d.name} big />
        {photos.length > 1 && (
          <ul className="jw-photos__list" aria-label="All photos">
            {photos.map((f) => (
              <li key={f.id} data-main={f.id === d.photo || undefined}>
                <img src={`/api/files/${f.id}`} alt={f.name} loading="lazy" />
                {editable && (
                  <span className="jw-photos__acts">
                    {f.id !== d.photo ? (
                      <Button size="small" variant="quiet" onClick={() => void setMain.mutateAsync(f.id).then(() => toast("Main photo changed"))}>
                        Make it the main photo
                      </Button>
                    ) : (
                      <Badge tone="brand">Main photo</Badge>
                    )}
                    <button type="button" className="icon-btn" aria-label={`Delete ${f.name}`} onClick={() => setRemoving(f.id)}>
                      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                        <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13" />
                      </svg>
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        {/^illustration-/.test(photos.find((f) => f.id === (d.photo || photos[0]?.id))?.name ?? "") && <p className="muted small">The main picture is an illustration of its kind, made for the demo, not a photo of this piece. Add a photo to show the real piece.</p>}
        {!photos.length && (
          <p className="muted small">
            No photo yet, so a drawing of {labelOf(CATEGORIES, d.category).toLowerCase() === "other" ? "the piece" : `a ${labelOf(CATEGORIES, d.category).toLowerCase()}`} stands in. {editable ? "Add a photo so the team and the website show the real piece." : ""}
          </p>
        )}
        {photos.length === 1 && editable && photos[0]!.id !== d.photo && (
          <Button size="small" variant="quiet" onClick={() => void setMain.mutateAsync(photos[0]!.id)}>
            Make it the main photo
          </Button>
        )}
      </div>
      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        title="Delete this photo?"
        body={<p>It's removed from the piece, the catalogue and the website.</p>}
        confirmLabel="Delete the photo"
        danger
        busy={remove.isPending}
        onConfirm={() => void remove.mutateAsync(removing!).then(() => (toast("Photo deleted"), setRemoving(null)), (e: unknown) => toast(e instanceof Error ? e.message : "Couldn't delete it.", "error"))}
      />
    </Card>
  );
}

/** "Locker 2" rather than "Locker: Locker 2" when the note already says where. */
function placeOf(label: string, note: string | null | undefined): string {
  const n = (note ?? "").trim();
  if (!n) return label;
  return n.toLowerCase().includes(label.toLowerCase()) ? n : `${label}: ${n}`;
}

function CostCard({ v, onEdit }: { v: View; onEdit?: () => void }) {
  const c = v.cost;
  const value = v.breakdown.value;
  const pct = c && value ? Math.round(((v.margin ?? 0) / value) * 1000) / 10 : null;
  return (
    <Card title="Cost and margin" sub="Seen only by the owner and accounts." actions={onEdit && <Button size="small" icon="edit" onClick={onEdit}>{c ? "Change the cost price" : "Set the cost price"}</Button>}>
      {c ? (
        <>
          <dl className="jw-sums">
            <div>
              <dt>Price before GST</dt>
              <dd className="num">{money(value)}</dd>
            </div>
            <div>
              <dt>Cost price</dt>
              <dd className="num">{money(c.data.amount)}</dd>
            </div>
            <div className="jw-sums__total" data-tone={(v.margin ?? 0) < 0 ? "bad" : "good"}>
              <dt>Margin at today's rate</dt>
              <dd className="num">
                {money(v.margin ?? 0)}
                {pct !== null && <span className="muted small"> ({pct}%)</span>}
              </dd>
            </div>
          </dl>
          <p className="muted small jw-gap-top">{[c.data.supplier ? `Made by or bought from: ${c.data.supplier}` : "", formatDate(c.data.date), c.data.notes].filter(Boolean).join(" · ")}</p>
        </>
      ) : (
        <Empty icon="rupee" title="No cost price yet">
          <p>Add what the piece cost to make or buy, and its margin at today's rate shows here.</p>
        </Empty>
      )}
    </Card>
  );
}

function CostDialog({ open, onClose, v }: { open: boolean; onClose: () => void; v: View }) {
  const toast = useToast();
  const id = useId();
  const [amount, setAmount] = useState<number | null>(v.cost?.data.amount ?? null);
  const [supplier, setSupplier] = useState(v.cost?.data.supplier ?? "");
  const [error, setError] = useState<string | null>(null);
  const save = useAction(() => post(`/jewellery/pieces/${v.piece.id}/cost`, { amount, supplier }));
  return (
    <Dialog open={open} onClose={onClose} title={`Cost price of ${v.piece.data.name}`} description="Kept apart from the piece, so only the owner and accounts see it." size="small">
      <form
        className="dialog__body"
        onSubmit={async (e) => {
          e.preventDefault();
          if (amount === null) return setError("Enter the cost price.");
          try {
            await save.mutateAsync(undefined);
            toast("Cost price saved");
            onClose();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't save it.");
          }
        }}
      >
        <Field label="Cost price" id={`${id}-a`} required>
          <MoneyInput id={`${id}-a`} value={amount} onChange={setAmount} />
        </Field>
        <Field label="Made by or bought from" id={`${id}-s`}>
          <input id={`${id}-s`} value={supplier} maxLength={120} onChange={(e) => setSupplier(e.target.value)} placeholder="Our workshop" />
        </Field>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={save.isPending}>
            Save the cost price
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function ReserveDialog({ open, onClose, pieceId, name }: { open: boolean; onClose: () => void; pieceId: string; name: string }) {
  const toast = useToast();
  const id = useId();
  const [who, setWho] = useState("");
  const [whoName, setWhoName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const hold = useAction(() => post(`/jewellery/pieces/${pieceId}/reserve`, { customer_id: who }));
  return (
    <Dialog open={open} onClose={onClose} title={`Hold ${name} for a customer`} description="While it's held, it can only go on their bill. Put it back in stock any time." size="small">
      <form
        className="dialog__body"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!who) return setError("Choose the customer.");
          try {
            await hold.mutateAsync(undefined);
            toast(`${name} is held for ${whoName}`);
            onClose();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't hold it.");
          }
        }}
      >
        <Field label="Customer" id={`${id}-c`} required>
          <RefPicker id={`${id}-c`} entity="customer" value={who} onChange={(x, t) => (setWho(x), setWhoName(t))} autoFocus />
        </Field>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={hold.isPending}>
            Hold it for them
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function MoveDialog({ open, onClose, p }: { open: boolean; onClose: () => void; p: Rec<PieceData> }) {
  const toast = useToast();
  const id = useId();
  const [location, setLocation] = useState(p.data.location || "showcase");
  const [note, setNote] = useState(p.data.location_note ?? "");
  const [error, setError] = useState<string | null>(null);
  const move = useAction(() => post(`/jewellery/pieces/${p.id}/move`, { location, note }));
  return (
    <Dialog open={open} onClose={onClose} title={`Where is ${p.data.name} now?`} description="So anyone can find it: the showcase, the locker, with a craftsman, or with a customer on approval." size="small">
      <form
        className="dialog__body"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await move.mutateAsync(undefined);
            toast(`${p.data.name}: ${labelOf(LOCATIONS, location).toLowerCase()}`);
            onClose();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't move it.");
          }
        }}
      >
        <Field label="Where it is" id={`${id}-l`} required>
          <Select id={`${id}-l`} value={location} options={LOCATIONS} onChange={setLocation} required />
        </Field>
        <Field label="Where exactly" id={`${id}-n`} hint="Showcase 2, the locker's top tray, or who has it.">
          <input id={`${id}-n`} value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} aria-describedby={`${id}-n-hint`} />
        </Field>
        <p className="muted small">Now: {p.data.location ? `${labelOf(LOCATIONS, p.data.location)}${p.data.location_note ? `, ${p.data.location_note}` : ""}` : "not recorded"}.</p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={move.isPending}>
            Save where it is
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
