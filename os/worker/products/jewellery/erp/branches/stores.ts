// Stores, as the rest of Jewellery OS sees them: the list, the main store,
// which store a piece or a sale belongs to (one without a store is the main
// store's), the pieces on the way between stores, and whether a page should
// show stores at all (the module on, and at least two stores). Kept free of
// money.ts and api.ts so both can use it.
import type { Rec } from "../../../../../shared/schema.ts";
import { listAll } from "../../../../db.ts";
import { can, type Ctx } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import { modulesOf } from "../../../../settings.ts";

export interface Branch {
  name: string;
  code: string;
  main: boolean;
  address: string;
  phone: string;
  gstin: string;
  manager: string;
  hours: string;
  pickup: boolean;
  status: string;
}

export interface TransferPiece {
  piece_id: string;
  tag: string;
  name: string;
  category: string;
  purity: string;
  net: number;
  photo?: string;
  /** Set when the transfer is received: true if it arrived, false if it went back to the store it came from. */
  received?: boolean | null;
}

export interface Transfer {
  number: string;
  date: string;
  from_branch: string;
  to_branch: string;
  pieces: TransferPiece[];
  count: number;
  net: number;
  carried_by: string;
  sent_by: string;
  received_by: string;
  received_at: string;
  note: string;
  status: "sent" | "received" | "cancelled";
}

export interface StoreLite {
  id: string;
  name: string;
  code: string;
  main: boolean;
  status: string;
}

export interface Stores {
  list: Rec<Branch>[];
  main: Rec<Branch> | null;
  byId: Map<string, Rec<Branch>>;
  /** The store a piece, sale, order or repair is at: its own, else the main one. */
  of: (branchId: string | null | undefined) => string;
  lite: (id: string | null | undefined) => StoreLite | null;
}

/** Is the stores module on for this install (Settings → Modules; none chosen yet means all on)? */
export async function branchesOn(env: Env): Promise<boolean> {
  const on = await modulesOf(env);
  return !on || on.includes("branches");
}

export async function storesOf(env: Env): Promise<Stores> {
  const list = await listAll<Branch>(env.DB, "branch", { sort: "title" });
  const main = list.find((b) => b.data.main) ?? list[0] ?? null;
  const byId = new Map(list.map((b) => [b.id, b]));
  const of = (id: string | null | undefined) => (id && byId.has(id) ? id : (main?.id ?? ""));
  const lite = (id: string | null | undefined): StoreLite | null => {
    const b = byId.get(of(id));
    return b ? { id: b.id, name: b.data.name, code: b.data.code, main: b.id === main?.id, status: b.data.status } : null;
  };
  return { list, main, byId, of, lite };
}

/** The stores, when this person's pages should show them: the module on for their role, and at least two stores. */
export async function storesFor(c: Ctx): Promise<Stores | null> {
  if (!can(c, "branches")) return null;
  const s = await storesOf(c.env);
  return s.list.length >= 2 ? s : null;
}

export interface OnTheWay {
  transfer_id: string;
  number: string;
  from_branch: string;
  to_branch: string;
}

/** Pieces in a transfer that's been sent and not received yet, by piece id. */
export async function onTheWay(env: Env): Promise<Map<string, OnTheWay>> {
  const out = new Map<string, OnTheWay>();
  const sent = await listAll<Transfer>(env.DB, "transfer", { status: ["sent"] });
  for (const t of sent) for (const p of t.data.pieces ?? []) out.set(p.piece_id, { transfer_id: t.id, number: t.data.number, from_branch: t.data.from_branch, to_branch: t.data.to_branch });
  return out;
}

/** Why a piece can't be billed, held or moved right now because it's between stores (null when it can). Only while the module is on. */
export async function transitBlock(env: Env, piece: { id: string; data: { name: string; tag: string } }, doing: string): Promise<string | null> {
  if (!(await branchesOn(env))) return null;
  const way = (await onTheWay(env)).get(piece.id);
  if (!way) return null;
  const stores = await storesOf(env);
  const to = stores.byId.get(way.to_branch)?.data.name ?? "the other store";
  return `${piece.data.name} (${piece.data.tag}) is on the way to ${to} on transfer ${way.number}, so it can't be ${doing} until it's received there.`;
}

/** Drops the store from a piece's or bill's data, for pages that don't show stores. */
export function withoutStore<T extends { data: unknown }>(rec: T): T {
  if (!rec.data || typeof rec.data !== "object" || !("branch_id" in (rec.data as object))) return rec;
  const { branch_id: _b, ...data } = rec.data as Record<string, unknown>;
  return { ...rec, data } as T;
}
