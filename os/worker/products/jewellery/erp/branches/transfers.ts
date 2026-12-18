// Stock transfers between stores. Sending one checks every piece (in stock
// at the store it leaves, not reserved or sold, not with a craftsman or a
// customer, not already on the way), keeps the pieces in the transfer while
// they travel (a piece on the way can't be billed, held or sent again) and
// tells the receiving store's manager on WhatsApp. Receiving it moves the
// pieces ticked as checked to the new store; any not ticked stay at the
// store they came from, with a note. A transfer can be cancelled only while
// it's on the way.
import type { Rec } from "../../../../../shared/schema.ts";
import { grams, purityOf, isPurity } from "../../../../../shared/products/jewellery/pricing.ts";
import { plural } from "../../../../../shared/format.ts";
import { TRANSFER_STATUSES } from "../../../../../shared/products/jewellery/erp.ts";
import { optionLabel, optionTone } from "../../../../../shared/schema.ts";
import { createRec, getRec, listAll, mustGet, updateRec } from "../../../../db.ts";
import { nowOf, todayOf } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import { bad, HttpError } from "../../../../http.ts";
import { conversationFor, say, sendNow } from "../../../../messaging.ts";
import { brandOf, firstName } from "../../../../settings.ts";
import { at, day, netOf, usersOf, userName, type Piece, type UserLite } from "../../core.ts";
import { onTheWay, storesOf, type Branch, type Stores, type Transfer, type TransferPiece } from "./stores.ts";

const MAX_PIECES = 200;

/** "TAG-0012" from "tag-0012", "TAG 12" or just "12". */
export function normaliseTag(raw: string): string {
  const s = raw.trim().toUpperCase().replace(/\s+/g, "-");
  if (/^\d{1,4}$/.test(s)) return `TAG-${s.padStart(4, "0")}`;
  const m = /^TAG-?(\d{1,4})$/.exec(s);
  return m ? `TAG-${m[1]!.padStart(4, "0")}` : s;
}

/** Finds a piece by its id or its tag. */
export async function findPiece(env: Env, key: string): Promise<Rec<Piece & { branch_id?: string }> | null> {
  const k = key.trim();
  if (!k || k.length > 64) return null;
  const byId = await getRec<Piece & { branch_id?: string }>(env.DB, k, "piece");
  if (byId) return byId;
  const tag = normaliseTag(k);
  return (await listAll<Piece & { branch_id?: string }>(env.DB, "piece", { match: { tag }, limit: 1 }))[0] ?? null;
}

/** Why a piece can't be sent from a store (null when it can). */
export function cantSend(p: Rec<Piece & { branch_id?: string }>, from: string, stores: Stores, way: Map<string, { number: string }>): string | null {
  const d = p.data;
  const name = `${d.name} (${d.tag})`;
  if (d.status === "sold") return `${name} is sold.`;
  if (d.status === "reserved") return `${name} is held for ${d.reserved_name || "a customer"}. Put it back in stock first.`;
  if (d.status !== "in_stock") return `${name} isn't in stock.`;
  const w = way.get(p.id);
  if (w) return `${name} is already on the way, on transfer ${w.number}.`;
  if (stores.of(d.branch_id) !== from) return `${name} is at ${stores.lite(d.branch_id)?.name ?? "another store"}, not ${stores.byId.get(from)?.data.name ?? "this store"}.`;
  if (d.location === "craftsman") return `${name} is with a craftsman.`;
  if (d.location === "approval") return `${name} is with a customer on approval.`;
  return null;
}

const pieceLine = (p: Rec<Piece>): TransferPiece => ({ piece_id: p.id, tag: p.data.tag, name: p.data.name, category: p.data.category, purity: p.data.purity, net: netOf(p.data), photo: p.data.photo || "" });

function openStore(stores: Stores, id: unknown, what: string, field: string): Rec<Branch> {
  const b = typeof id === "string" ? stores.byId.get(id) : undefined;
  if (!b) throw bad(`Choose the store the pieces go ${what}.`, field);
  if (b.data.status === "closed") throw bad(`${b.data.name} is closed.`, field);
  return b;
}

export interface SendInput {
  from_branch?: unknown;
  to_branch?: unknown;
  pieces?: unknown;
  carried_by?: unknown;
  note?: unknown;
}

/** Sends pieces from one store to another; returns the transfer and whether the manager was told. */
export async function sendTransfer(env: Env, b: SendInput, by: string): Promise<{ transfer: Rec<Transfer>; told: boolean }> {
  const stores = await storesOf(env);
  const from = openStore(stores, b.from_branch, "from", "from_branch");
  const to = openStore(stores, b.to_branch, "to", "to_branch");
  if (from.id === to.id) throw bad("Choose a different store to send them to.", "to_branch");
  if (!Array.isArray(b.pieces) || !b.pieces.length) throw bad("Add the pieces to send: scan or type their tags, or search for them.", "pieces");
  if (b.pieces.length > MAX_PIECES) throw bad(`Send ${MAX_PIECES} pieces or fewer at a time.`, "pieces");
  const way = await onTheWay(env);
  const lines: TransferPiece[] = [];
  for (const raw of b.pieces) {
    if (typeof raw !== "string") throw bad("Each piece is its tag or its id.", "pieces");
    const p = await findPiece(env, raw);
    if (!p) throw bad(`There's no piece with the tag ${normaliseTag(raw)}.`, "pieces");
    if (lines.some((l) => l.piece_id === p.id)) throw bad(`${p.data.name} (${p.data.tag}) is on the list twice.`, "pieces");
    const why = cantSend(p, from.id, stores, way);
    if (why) throw new HttpError(409, why, "pieces");
    lines.push(pieceLine(p));
  }
  const carried = typeof b.carried_by === "string" ? b.carried_by.trim().slice(0, 80) : "";
  const note = typeof b.note === "string" ? b.note.trim().slice(0, 2000) : "";
  const today = todayOf(env);
  const transfer = await createRec<Transfer>(env.DB, "transfer", { date: today, from_branch: from.id, to_branch: to.id, pieces: lines, count: lines.length, net: lines.reduce((s, l) => s + l.net, 0), carried_by: carried, sent_by: by, note, status: "sent" }, { user: by, today });
  const told = await tellManager(env, transfer, from, to).catch(() => false);
  return { transfer, told };
}

/** WhatsApp to the receiving store's manager (or the store's own phone), so someone's ready to check the pieces in. */
async function tellManager(env: Env, t: Rec<Transfer>, from: Rec<Branch>, to: Rec<Branch>): Promise<boolean> {
  const users = await usersOf(env);
  const manager = users.find((u) => u.id === to.data.manager);
  const phone = manager?.phone || to.data.phone;
  if (!phone) return false;
  const brand = await brandOf(env);
  const vars = { name: firstName(manager?.name || to.data.name), number: t.data.number, pieces: plural(t.data.count, "piece"), net: grams(t.data.net), from: from.data.name, to: to.data.name, carried: t.data.carried_by ? `Carried by ${t.data.carried_by}. ` : "", studio: brand.name };
  const conv = await conversationFor(env.DB, phone, manager?.name || `${to.data.name} store`);
  await sendNow(env, conv, await say(env, "jewellery", "transfer_sent", "en", vars), { meta: { transfer_id: t.id }, template: { key: "transfer_sent", lang: "en", vars } });
  return true;
}

/** Receives a transfer at its store: the pieces in `received` (all when it's left out) move there; the rest go back. */
export async function receiveTransfer(env: Env, id: string, b: { received?: unknown; note?: unknown }, by: string): Promise<Rec<Transfer>> {
  const t = await mustGet<Transfer>(env.DB, id, "transfer");
  if (t.data.status !== "sent") throw new HttpError(409, t.data.status === "received" ? "This transfer has already been received." : "This transfer was cancelled.");
  const ids = t.data.pieces.map((p) => p.piece_id);
  let got: string[];
  if (b.received === undefined) got = ids;
  else {
    if (!Array.isArray(b.received) || b.received.some((x) => typeof x !== "string")) throw bad("Tick the pieces that arrived.", "received");
    const unknown = (b.received as string[]).filter((x) => !ids.includes(x));
    if (unknown.length) throw bad("Only pieces on this transfer can be received.", "received");
    got = [...new Set(b.received as string[])];
  }
  if (!got.length) throw bad("Tick at least one piece that arrived. If none did, ask the owner or accounts to cancel the transfer.", "received");
  const stores = await storesOf(env);
  const fromName = stores.byId.get(t.data.from_branch)?.data.name ?? "the store they came from";
  for (const pid of got) {
    const p = await getRec<Piece>(env.DB, pid, "piece");
    if (p) await updateRec(env.DB, "piece", pid, { branch_id: t.data.to_branch }, { user: by });
  }
  const missing = t.data.pieces.filter((p) => !got.includes(p.piece_id));
  const extra = typeof b.note === "string" ? b.note.trim().slice(0, 1000) : "";
  const back = missing.length ? `Not received: ${missing.map((p) => `${p.name} (${p.tag})`).join(", ")}. ${missing.length === 1 ? "It stays" : "They stay"} at ${fromName}.` : "";
  const note = [t.data.note, back, extra].filter(Boolean).join("\n");
  const now = nowOf(env);
  return updateRec<Transfer>(env.DB, "transfer", t.id, { pieces: t.data.pieces.map((p) => ({ ...p, received: got.includes(p.piece_id) })), received_by: by, received_at: now.at, note, status: "received" }, { user: by });
}

/** Cancels a transfer still on the way: its pieces stay at the store they left. */
export async function cancelTransfer(env: Env, id: string, b: { reason?: unknown }, by: string): Promise<Rec<Transfer>> {
  const t = await mustGet<Transfer>(env.DB, id, "transfer");
  if (t.data.status !== "sent") throw new HttpError(409, t.data.status === "received" ? "This transfer has been received, so it can't be cancelled. Send the pieces back on a new transfer." : "This transfer is already cancelled.");
  const reason = typeof b.reason === "string" ? b.reason.trim().slice(0, 500) : "";
  return updateRec<Transfer>(env.DB, "transfer", t.id, { status: "cancelled", note: [t.data.note, reason ? `Cancelled: ${reason}` : "Cancelled."].filter(Boolean).join("\n") }, { user: by });
}

// ---------- Views ----------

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
}

const storeRef = (stores: Stores, id: string) => {
  const b = stores.byId.get(id);
  return b ? { id: b.id, name: b.data.name, code: b.data.code } : null;
};

export function transferRow(t: Rec<Transfer>, stores: Stores, users: UserLite[], today: string): TransferRow {
  const d = t.data;
  const got = d.status === "received" ? d.pieces.filter((p) => p.received !== false).length : null;
  const first = d.pieces[0]?.name ?? "";
  return {
    id: t.id,
    number: d.number,
    date: d.date,
    date_label: day(d.date, today),
    from: storeRef(stores, d.from_branch),
    to: storeRef(stores, d.to_branch),
    count: d.count,
    received_count: got,
    net: d.net,
    net_label: grams(d.net),
    carried_by: d.carried_by,
    sent_by: userName(users, d.sent_by),
    received_by: userName(users, d.received_by),
    received_at: d.received_at,
    received_label: d.received_at ? at(d.received_at, today) : "",
    status: d.status,
    status_label: optionLabel(TRANSFER_STATUSES, d.status),
    tone: optionTone(TRANSFER_STATUSES, d.status),
    first: d.pieces.length > 1 ? `${first} and ${d.pieces.length - 1} more` : first,
  };
}

export async function transferDetail(env: Env, t: Rec<Transfer>, o: { canReceive: boolean; canCancel: boolean }) {
  const [stores, users] = await Promise.all([storesOf(env), usersOf(env)]);
  const today = todayOf(env);
  const row = transferRow(t, stores, users, today);
  const live = await listAll<Piece>(env.DB, "piece", { ids: t.data.pieces.map((p) => p.piece_id) });
  const pieces = t.data.pieces.map((p) => {
    const now = live.find((x) => x.id === p.piece_id);
    return { ...p, net_label: grams(p.net), purity_label: isPurity(p.purity) ? purityOf(p.purity).label : p.purity, photo: now?.data.photo || p.photo || "", status: now?.data.status ?? "gone" };
  });
  const sent = t.data.status === "sent";
  return { transfer: row, pieces, note: t.data.note, can_receive: sent && o.canReceive, can_cancel: sent && o.canCancel };
}
