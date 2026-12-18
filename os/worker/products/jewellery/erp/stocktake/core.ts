// A stock check from start to finish. Starting one snapshots the tags that
// should be on the shelves (in stock or reserved, at the store being
// counted, not on the way between stores, not with a craftsman or out on
// approval unless the check includes them, and in the category when it
// counts one). Each scan of a tag or HUID ticks one expected piece; a scan
// of anything else is kept as "not expected" with the reason (sold, at
// another store, on the way, not in this check, recorded as out, added
// after the start, or no such tag). Scans are idempotent, and the last one
// can be undone. Finishing lists what's missing with where it was last
// recorded and who last changed it (from the audit log), and puts one item
// in "Needs a person" when anything is missing. One open check per store.
import type { Rec } from "../../../../../shared/schema.ts";
import { optionLabel } from "../../../../../shared/schema.ts";
import { CATEGORIES, CATEGORY_PLURAL, LOCATIONS } from "../../../../../shared/products/jewellery/entities.ts";
import { grams, purityLabel } from "../../../../../shared/products/jewellery/pricing.ts";
import { plural } from "../../../../../shared/format.ts";
import { localNow } from "../../../../../shared/dates.ts";
import { createRec, listAll, mustGet, updateRec } from "../../../../db.ts";
import { nowOf, todayOf, tzOf } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import { bad, HttpError } from "../../../../http.ts";
import { queueItem } from "../../../../messaging.ts";
import { at, day, netOf, usersOf, userName, type Piece, type UserLite } from "../../core.ts";
import { branchesOn, onTheWay, storesOf, type Stores } from "../branches/stores.ts";

// ---------- Shapes ----------

export type StorePiece = Piece & { branch_id?: string };

/** A piece the check expects to find, as it was when the check started. */
export interface ExpectedPiece {
  piece_id: string;
  tag: string;
  huid: string;
  name: string;
  category: string;
  purity: string;
  gross: number;
  net: number;
  status: string;
  location: string;
  location_note: string;
}

/** A scan that ticked an expected piece. `n` orders every scan of the check (for undo). */
export interface SeenScan {
  piece_id: string;
  tag: string;
  n: number;
  at: string;
  by: string;
}

export type ExtraWhy = "sold" | "other_store" | "on_the_way" | "out_of_scope" | "recorded_out" | "added_later" | "not_found";

/** A scan of something the check didn't expect, and why. */
export interface ExtraScan {
  code: string;
  piece_id: string;
  tag: string;
  name: string;
  category: string;
  purity: string;
  net: number;
  why: ExtraWhy;
  why_text: string;
  n: number;
  at: string;
  by: string;
}

/** A piece that wasn't found when the check finished, with what's known of it. */
export interface MissingPiece {
  piece_id: string;
  tag: string;
  name: string;
  category: string;
  purity: string;
  net: number;
  /** Where it was last recorded: "Showcase 2", "Locker", with the store when there are stores. */
  last_place: string;
  /** Who last changed the piece, and when, from the audit log ("" when nothing is recorded). */
  last_by: string;
  last_at: string;
  last_what: string;
}

export interface CategoryCount {
  category: string;
  label: string;
  expected: number;
  seen: number;
}

export interface Counts {
  expected: number;
  seen: number;
  missing: number;
  extra: number;
  /** The last scan's number (each scan takes the next). */
  seq: number;
  /** Pieces with a craftsman or out on approval are expected too. */
  include_out: boolean;
  by_category: CategoryCount[];
  /** Set when the check finishes. */
  missing_list?: MissingPiece[];
  finished_by?: string;
}

export interface StockCheck {
  number: string;
  date: string;
  branch_id: string;
  scope: string;
  expected: ExpectedPiece[];
  seen: SeenScan[];
  extra: ExtraScan[];
  counts: Counts;
  started_by: string;
  closed_at: string;
  note: string;
  status: "open" | "closed" | "cancelled";
}

export const MAX_EXPECTED = 3000;
const MAX_SCANS = 6000;

// ---------- Small helpers ----------

export const categoryLabel = (k: string) => optionLabel(CATEGORIES, k) || k;
/** "rings", "nose pins", "silver": a category in a sentence. */
const categoryMany = (k: string) => (CATEGORY_PLURAL[k] ?? categoryLabel(k)).toLowerCase();
export const scopeLabel = (scope: string) => (scope === "all" || !scope ? "All stock" : `${CATEGORIES.some((c) => c.value === scope) ? categoryLabel(scope) : scope} only`);
const pieceName = (p: { name: string; tag: string }) => `${p.name} (${p.tag})`;
/** "Banjara Hills' stock", "Kanak's stock". */
export const owns = (name: string) => (/s$/i.test(name) ? `${name}'` : `${name}'s`);

/**
 * A scanned or typed code as the check reads it: capitals, no spaces at the
 * ends; "42", "tag 42" and "TAG42" are all TAG-0042. Anything else (a HUID)
 * stays as it is.
 */
export function readCode(raw: unknown): string {
  if (typeof raw !== "string") throw bad("Scan or type a tag.", "code");
  const s = raw.trim().toUpperCase();
  if (!s) throw bad("Scan or type a tag.", "code");
  if (s.length > 64) throw bad("That's too long for a tag or a HUID.", "code");
  const t = s.replace(/\s+/g, "-");
  if (/^\d{1,4}$/.test(t)) return `TAG-${t.padStart(4, "0")}`;
  const m = /^TAG-?(\d{1,4})$/.exec(t);
  return m ? `TAG-${m[1]!.padStart(4, "0")}` : s;
}

/** Is the stores module on, with at least two stores? Then each check counts one store. */
export async function storesInUse(env: Env): Promise<Stores | null> {
  if (!(await branchesOn(env))) return null;
  const s = await storesOf(env);
  return s.list.length >= 2 ? s : null;
}

/** A piece is out of the shop when it's with a craftsman or with a customer on approval. */
const isOut = (location: string) => location === "craftsman" || location === "approval";

const expectedOf = (p: Rec<StorePiece>): ExpectedPiece => ({
  piece_id: p.id,
  tag: p.data.tag,
  huid: (p.data.huid ?? "").toUpperCase(),
  name: p.data.name,
  category: p.data.category,
  purity: p.data.purity,
  gross: p.data.gross,
  net: netOf(p.data),
  status: p.data.status,
  location: p.data.location,
  location_note: p.data.location_note ?? "",
});

/** The pieces a check of this store and scope expects, by tag. */
export async function expectedFor(env: Env, o: { branch: string; scope: string; includeOut: boolean }, stores: Stores | null): Promise<ExpectedPiece[]> {
  const [pieces, way] = await Promise.all([listAll<StorePiece>(env.DB, "piece", { status: ["in_stock", "reserved"], limit: 2000 }), stores ? onTheWay(env) : Promise.resolve(new Map())]);
  return pieces
    .filter((p) => !stores || stores.of(p.data.branch_id) === o.branch)
    .filter((p) => !way.has(p.id))
    .filter((p) => o.includeOut || !isOut(p.data.location))
    .filter((p) => o.scope === "all" || p.data.category === o.scope)
    .map(expectedOf)
    .sort((a, b) => a.tag.localeCompare(b.tag));
}

function byCategory(expected: ExpectedPiece[], seen: Set<string>): CategoryCount[] {
  const m = new Map<string, CategoryCount>();
  for (const e of expected) {
    const c = m.get(e.category) ?? { category: e.category, label: categoryLabel(e.category), expected: 0, seen: 0 };
    c.expected++;
    if (seen.has(e.piece_id)) c.seen++;
    m.set(e.category, c);
  }
  const order = CATEGORIES.map((c) => c.value);
  return [...m.values()].sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
}

/** The counts from what's been scanned so far. */
export function countsOf(d: Pick<StockCheck, "expected" | "seen" | "extra"> & { counts?: Partial<Counts> }): Counts {
  const seen = new Set(d.seen.map((s) => s.piece_id));
  const found = d.expected.filter((e) => seen.has(e.piece_id)).length;
  return {
    ...(d.counts ?? {}),
    expected: d.expected.length,
    seen: found,
    missing: d.expected.length - found,
    extra: d.extra.length,
    seq: Math.max(0, ...d.seen.map((s) => s.n), ...d.extra.map((x) => x.n)),
    include_out: d.counts?.include_out ?? false,
    by_category: byCategory(d.expected, seen),
  };
}

// ---------- Starting ----------

export interface StartInput {
  branch_id?: unknown;
  scope?: unknown;
  include_out?: unknown;
  note?: unknown;
}

/** The open check at a store ("" without stores), if there is one. */
export async function openCheckAt(env: Env, branch: string, stores: Stores | null): Promise<Rec<StockCheck> | null> {
  const open = await listAll<StockCheck>(env.DB, "stockcheck", { status: ["open"] });
  return open.find((c) => (stores ? stores.of(c.data.branch_id) : "") === branch) ?? null;
}

export async function startCheck(env: Env, b: StartInput, by: string): Promise<Rec<StockCheck>> {
  const stores = await storesInUse(env);
  let branch = "";
  if (stores) {
    const id = typeof b.branch_id === "string" ? b.branch_id : "";
    const store = stores.byId.get(id);
    if (!store) throw bad("Choose the store you're counting.", "branch_id");
    if (store.data.status === "closed") throw bad(`${store.data.name} is closed.`, "branch_id");
    branch = store.id;
  }
  const scope = b.scope === undefined || b.scope === null || b.scope === "" ? "all" : String(b.scope);
  if (scope !== "all" && !CATEGORIES.some((c) => c.value === scope)) throw bad("Choose all stock or one category.", "scope");
  const includeOut = b.include_out === true;
  const note = typeof b.note === "string" ? b.note.trim().slice(0, 1000) : "";
  const open = await openCheckAt(env, branch, stores);
  if (open) {
    const where = stores ? ` at ${stores.byId.get(branch)?.data.name ?? "this store"}` : "";
    throw new HttpError(409, `${open.data.number} is still counting${where}. Carry on with it, or finish or cancel it before starting another.`);
  }
  const expected = await expectedFor(env, { branch, scope, includeOut }, stores);
  if (!expected.length) throw bad(scope === "all" ? "There are no pieces in stock here to count." : `There are no ${categoryMany(scope)} in stock here to count.`, "scope");
  if (expected.length > MAX_EXPECTED) throw bad(`That's more than ${MAX_EXPECTED} pieces. Count one category at a time.`, "scope");
  const today = todayOf(env);
  const counts = countsOf({ expected, seen: [], extra: [], counts: { include_out: includeOut } });
  return createRec<StockCheck>(env.DB, "stockcheck", { date: today, branch_id: branch, scope, expected, seen: [], extra: [], counts, started_by: by, closed_at: "", note, status: "open" }, { user: by, today });
}

// ---------- Scanning ----------

export interface ScanPiece {
  id: string;
  tag: string;
  name: string;
  category: string;
  category_label: string;
  purity: string;
  purity_label: string;
  net: number;
  net_label: string;
  huid: string;
}

export interface ScanResult {
  result: "found" | "already" | "extra";
  expected: boolean;
  code: string;
  piece: ScanPiece | null;
  why: ExtraWhy | null;
  message: string;
}

const scanPiece = (p: { piece_id?: string; id?: string; tag: string; name: string; category: string; purity: string; net: number; huid?: string }): ScanPiece => ({
  id: p.piece_id ?? p.id ?? "",
  tag: p.tag,
  name: p.name,
  category: p.category,
  category_label: categoryLabel(p.category),
  purity: p.purity,
  purity_label: purityLabel(p.purity),
  net: p.net,
  net_label: grams(p.net),
  huid: p.huid ?? "",
});

function mustBeOpen(c: Rec<StockCheck>): void {
  if (c.data.status !== "open") throw new HttpError(409, `${c.data.number} is ${c.data.status === "closed" ? "finished" : "cancelled"}, so nothing more can be scanned into it.`);
}

/** Finds a piece by its tag, else its HUID. */
async function pieceByCode(env: Env, code: string): Promise<Rec<StorePiece> | null> {
  const byTag = (await listAll<StorePiece>(env.DB, "piece", { match: { tag: code }, limit: 1 }))[0];
  if (byTag) return byTag;
  if (!/^[A-Z0-9]{6}$/.test(code)) return null;
  return (await listAll<StorePiece>(env.DB, "piece", { match: { huid: code }, limit: 1 }))[0] ?? null;
}

/** Why a piece that the check didn't expect turned up. */
async function whyExtra(env: Env, c: Rec<StockCheck>, p: Rec<StorePiece>, stores: Stores | null): Promise<{ why: ExtraWhy; text: string }> {
  const d = p.data;
  const name = pieceName(d);
  const today = todayOf(env);
  if (d.status === "sold") return { why: "sold", text: `${name} was sold${d.sold_on ? ` on ${day(d.sold_on, today)}` : ""}. Put it aside and check its bill.` };
  if (stores) {
    const way = (await onTheWay(env)).get(p.id);
    if (way) return { why: "on_the_way", text: `${name} is on transfer ${way.number}, on the way to ${stores.byId.get(way.to_branch)?.data.name ?? "another store"}. Receive the transfer first.` };
    const here = stores.of(c.data.branch_id);
    if (stores.of(d.branch_id) !== here) return { why: "other_store", text: `${name} belongs to ${owns(stores.byId.get(stores.of(d.branch_id))?.data.name ?? "another store")} stock. Put it aside to go back, or send it here on a transfer.` };
  }
  if (c.data.scope !== "all" && d.category !== c.data.scope) return { why: "out_of_scope", text: `${name} is in ${categoryMany(d.category)}, and this check counts ${categoryMany(c.data.scope)} only. It isn't counted.` };
  if (!c.data.counts.include_out && isOut(d.location)) return { why: "recorded_out", text: `${name} is recorded as ${optionLabel(LOCATIONS, d.location).toLowerCase()}${d.location_note ? ` (${d.location_note})` : ""}. Update where it is on its page.` };
  return { why: "added_later", text: `${name} was added or put back in stock after this check started, so it wasn't on the list. It's noted as not expected.` };
}

/** Saves the check's scans and counts (the caller reads it back to make sure its scan is in it: two phones may scan at once). */
async function saveScans(env: Env, id: string, seen: SeenScan[], extra: ExtraScan[], counts: Counts, by: string): Promise<Rec<StockCheck>> {
  return updateRec<StockCheck>(env.DB, "stockcheck", id, { seen, extra, counts }, { user: by, quiet: true });
}

/** One scan: a tag or a HUID. Scanning the same piece again changes nothing. */
export async function scanCode(env: Env, id: string, raw: unknown, by: string): Promise<{ check: Rec<StockCheck>; scan: ScanResult }> {
  const code = readCode(raw);
  // Two people may scan into the same check at once: if this scan isn't in the saved check, try again.
  for (let attempt = 0; attempt < 3; attempt++) {
    const c = await mustGet<StockCheck>(env.DB, id, "stockcheck");
    mustBeOpen(c);
    const d = c.data;
    if (d.seen.length + d.extra.length >= MAX_SCANS) throw bad("This check has had too many scans. Finish it and start another.");
    const now = nowOf(env).at;
    const e = d.expected.find((x) => x.tag.toUpperCase() === code) ?? (/^[A-Z0-9]{6}$/.test(code) ? d.expected.find((x) => x.huid === code) : undefined);
    if (e) {
      const piece = scanPiece(e);
      if (d.seen.some((s) => s.piece_id === e.piece_id)) return { check: c, scan: { result: "already", expected: true, code, piece, why: null, message: `${pieceName(e)} is already counted.` } };
      const seen = [...d.seen, { piece_id: e.piece_id, tag: e.tag, n: d.counts.seq + 1, at: now, by }];
      const counts = countsOf({ ...d, seen });
      await saveScans(env, id, seen, d.extra, counts, by);
      const fresh = await mustGet<StockCheck>(env.DB, id, "stockcheck");
      if (!fresh.data.seen.some((s) => s.piece_id === e.piece_id)) continue;
      return { check: fresh, scan: { result: "found", expected: true, code, piece, why: null, message: `${pieceName(e)}: counted. ${plural(counts.missing, "piece")} still to find.` } };
    }
    const p = await pieceByCode(env, code);
    const key = p ? p.data.tag : code;
    const before = d.extra.find((x) => x.code === key || (p && x.piece_id === p.id));
    if (before) return { check: c, scan: { result: "already", expected: false, code, piece: before.piece_id ? scanPiece(before) : null, why: before.why, message: before.why_text } };
    const stores = await storesInUse(env);
    const w = p ? await whyExtra(env, c, p, stores) : { why: "not_found" as const, text: `No piece has the tag or HUID ${code}. Check the tag, and put the piece aside for the owner.` };
    const x: ExtraScan = {
      code: key,
      piece_id: p?.id ?? "",
      tag: p?.data.tag ?? "",
      name: p?.data.name ?? "",
      category: p?.data.category ?? "",
      purity: p?.data.purity ?? "",
      net: p ? netOf(p.data) : 0,
      why: w.why,
      why_text: w.text,
      n: d.counts.seq + 1,
      at: now,
      by,
    };
    const extra = [...d.extra, x];
    const counts = countsOf({ ...d, extra });
    await saveScans(env, id, d.seen, extra, counts, by);
    const fresh = await mustGet<StockCheck>(env.DB, id, "stockcheck");
    if (!fresh.data.extra.some((y) => y.code === key)) continue;
    return { check: fresh, scan: { result: "extra", expected: false, code, piece: p ? scanPiece({ ...p.data, id: p.id, net: netOf(p.data) }) : null, why: w.why, message: w.text } };
  }
  throw new HttpError(409, "Someone else scanned at the same moment. Scan that tag again.");
}

/** Takes back the last scan of the check (counted or not expected). */
export async function undoLast(env: Env, id: string, by: string): Promise<{ check: Rec<StockCheck>; undone: { tag: string; name: string; expected: boolean } }> {
  const c = await mustGet<StockCheck>(env.DB, id, "stockcheck");
  mustBeOpen(c);
  const d = c.data;
  const lastSeen = d.seen.reduce<SeenScan | null>((m, s) => (!m || s.n > m.n ? s : m), null);
  const lastExtra = d.extra.reduce<ExtraScan | null>((m, x) => (!m || x.n > m.n ? x : m), null);
  if (!lastSeen && !lastExtra) throw bad("There's nothing to undo yet.");
  const fromSeen = !!lastSeen && (!lastExtra || lastSeen.n > lastExtra.n);
  const seen = fromSeen ? d.seen.filter((s) => s !== lastSeen) : d.seen;
  const extra = fromSeen ? d.extra : d.extra.filter((x) => x !== lastExtra);
  // The sequence keeps counting up, so a scan after an undo is still the newest.
  const counts = { ...countsOf({ ...d, seen, extra }), seq: d.counts.seq };
  const saved = await updateRec<StockCheck>(env.DB, "stockcheck", id, { seen, extra, counts }, { user: by, quiet: true });
  const e = fromSeen ? d.expected.find((x) => x.piece_id === lastSeen!.piece_id) : null;
  return { check: saved, undone: fromSeen ? { tag: lastSeen!.tag, name: e?.name ?? "", expected: true } : { tag: lastExtra!.tag || lastExtra!.code, name: lastExtra!.name, expected: false } };
}

// ---------- Finishing and cancelling ----------

/** Where each piece was last recorded, and who last changed it (the audit log), for the missing list. */
export async function missingDetail(env: Env, c: Rec<StockCheck>, stores: Stores | null, users: UserLite[], until?: string): Promise<MissingPiece[]> {
  const seen = new Set(c.data.seen.map((s) => s.piece_id));
  const missing = c.data.expected.filter((e) => !seen.has(e.piece_id));
  if (!missing.length) return [];
  const ids = missing.map((m) => m.piece_id);
  const [pieces, rows] = await Promise.all([
    listAll<StorePiece>(env.DB, "piece", { ids }),
    env.DB.prepare("SELECT entity_id, at, user_id, action, summary FROM audit WHERE entity = 'piece' AND entity_id IN (SELECT value FROM json_each(?)) ORDER BY at DESC")
      .bind(JSON.stringify(ids))
      .all<{ entity_id: string; at: string; user_id: string | null; action: string; summary: string }>(),
  ]);
  const byId = new Map(pieces.map((p) => [p.id, p]));
  const lastTouch = new Map<string, (typeof rows.results)[number]>();
  // `until` (an ISO time) leaves out changes made after the check, for checks recorded afterwards.
  for (const r of rows.results) if (!lastTouch.has(r.entity_id) && (!until || r.at <= until)) lastTouch.set(r.entity_id, r);
  const tz = tzOf(env);
  return missing.map((m) => {
    const p = byId.get(m.piece_id);
    const loc = p?.data.location ?? m.location;
    const note = p?.data.location_note ?? m.location_note;
    const place = [note || optionLabel(LOCATIONS, loc) || "", stores && p ? stores.byId.get(stores.of(p.data.branch_id))?.data.name : ""].filter(Boolean).join(", ");
    const t = lastTouch.get(m.piece_id);
    const what = t ? (t.action === "create" ? "added it" : t.action === "delete" ? "deleted it" : `changed ${t.summary.split(": ").slice(1).join(": ").toLowerCase() || "it"}`) : "";
    return {
      piece_id: m.piece_id,
      tag: m.tag,
      name: m.name,
      category: m.category,
      purity: m.purity,
      net: m.net,
      last_place: place,
      last_by: t ? userName(users, t.user_id) || "Someone" : "",
      last_at: t ? localNow(tz, new Date(t.at)).at : "",
      last_what: what,
    };
  });
}

/** "Last changed by Sameera on Mon 7 Dec (where it is)", or that nothing is recorded. */
export function touchedWords(m: MissingPiece, today: string): string {
  if (!m.last_at) return "No changes recorded since it was added.";
  return `${m.last_by} ${m.last_what}, ${at(m.last_at, today)}.`;
}

export async function finishCheck(env: Env, id: string, b: { note?: unknown }, by: string): Promise<Rec<StockCheck>> {
  const c = await mustGet<StockCheck>(env.DB, id, "stockcheck");
  mustBeOpen(c);
  const [stores, users] = await Promise.all([storesInUse(env), usersOf(env)]);
  const missingList = await missingDetail(env, c, stores, users);
  const extraNote = typeof b.note === "string" ? b.note.trim().slice(0, 1000) : "";
  const note = [c.data.note, extraNote].filter(Boolean).join("\n");
  const counts: Counts = { ...countsOf(c.data), missing_list: missingList, finished_by: by };
  const saved = await updateRec<StockCheck>(env.DB, "stockcheck", id, { counts, note, closed_at: nowOf(env).at, status: "closed" }, { user: by });
  if (missingList.length) {
    const today = todayOf(env);
    const where = stores ? ` at ${stores.byId.get(stores.of(c.data.branch_id))?.data.name ?? "the store"}` : "";
    const lines = missingList.slice(0, 12).map((m) => `${m.tag} ${m.name}${m.last_place ? `, last recorded at ${m.last_place}` : ""}`);
    const more = missingList.length > 12 ? `\nand ${plural(missingList.length - 12, "more piece")}.` : "";
    const extra = counts.extra ? `\n${plural(counts.extra, "scan")} ${counts.extra === 1 ? "wasn't" : "weren't"} expected; see the check.` : "";
    await queueItem(env.DB, {
      kind: "stockcheck_missing",
      title: `${plural(missingList.length, "piece")} missing after stock check ${c.data.number}${where}`,
      detail: `Counted ${day(c.data.date, today)}: ${counts.seen} of ${counts.expected} found.\n${lines.join("\n")}${more}${extra}\nLook for ${missingList.length === 1 ? "it" : "them"}, then update each piece: where it is, or mark it sold if it was billed. Write what you found in the check's note.`,
      entity: "stockcheck",
      entity_id: id,
      payload: { module: "stocktake" },
    });
  }
  return saved;
}

export async function cancelCheck(env: Env, id: string, b: { reason?: unknown }, by: string): Promise<Rec<StockCheck>> {
  const c = await mustGet<StockCheck>(env.DB, id, "stockcheck");
  mustBeOpen(c);
  const reason = typeof b.reason === "string" ? b.reason.trim().slice(0, 500) : "";
  const note = [c.data.note, reason ? `Cancelled: ${reason}` : ""].filter(Boolean).join("\n");
  return updateRec<StockCheck>(env.DB, "stockcheck", id, { note, closed_at: nowOf(env).at, status: "cancelled" }, { user: by });
}
