// Generic writes (/api/r/branch, /api/r/transfer) to the stores module's
// records. A store's short code is two to four letters, unique, kept in
// capitals; exactly one store is the main one (making a store main unsets
// the other, and the first store is main on its own); a store with stock,
// or with pieces on the way to or from it, can't be closed until they're
// moved, and the main store can't be closed. Transfers are sent, received
// and cancelled with their own steps, so a generic write only changes who
// carried them and the note.
import type { Me } from "../../../../../shared/api.ts";
import type { Rec } from "../../../../../shared/schema.ts";
import type { Hooks } from "../../../../hooks.ts";
import { createRec, deleteRec, listAll, mustGet, updateRec } from "../../../../db.ts";
import { todayOf } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import { bad, HttpError } from "../../../../http.ts";
import type { Piece } from "../../core.ts";
import { storesOf, type Branch, type Transfer } from "./stores.ts";

function cleanCode(v: unknown): string {
  const code = typeof v === "string" ? v.trim().toUpperCase() : "";
  if (!/^[A-Z]{2,4}$/.test(code)) throw bad("The short code is two to four letters, like BH.", "code");
  return code;
}

async function checkCode(env: Env, code: string, self: string | null): Promise<void> {
  const stores = await listAll<Branch>(env.DB, "branch");
  const clash = stores.find((b) => b.id !== self && (b.data.code ?? "").toUpperCase() === code);
  if (clash) throw bad(`${clash.data.name} already uses the code ${code}. Choose another.`, "code");
}

/** Makes `id` the only main store. */
async function onlyMain(env: Env, id: string, u: Me): Promise<void> {
  const stores = await listAll<Branch>(env.DB, "branch");
  for (const b of stores) if (b.id !== id && b.data.main) await updateRec(env.DB, "branch", b.id, { main: false }, { user: u.id });
}

/** What's still at a store (pieces in stock or reserved, and transfers on the way to or from it). */
async function stockAt(env: Env, id: string): Promise<{ pieces: number; ways: number }> {
  const stores = await storesOf(env);
  const pieces = await listAll<Piece & { branch_id?: string }>(env.DB, "piece", { status: ["in_stock", "reserved"] });
  const sent = await listAll<Transfer>(env.DB, "transfer", { status: ["sent"] });
  return { pieces: pieces.filter((p) => stores.of(p.data.branch_id) === id).length, ways: sent.filter((t) => t.data.from_branch === id || t.data.to_branch === id).length };
}

export const branchesHooks: Record<string, Hooks> = {
  branch: {
    create: async (env, data, u) => {
      const code = cleanCode(data.code);
      await checkCode(env, code, null);
      const existing = await listAll<Branch>(env.DB, "branch");
      const main = data.main === true || !existing.length;
      if (data.status === "closed") throw bad("A new store starts open.", "status");
      const rec = await createRec<Branch>(env.DB, "branch", { ...data, code, main }, { user: u.id, today: todayOf(env) });
      if (main) await onlyMain(env, rec.id, u);
      return rec;
    },
    update: async (env, id, patch, u) => {
      const cur = await mustGet<Branch>(env.DB, id, "branch");
      const next: Record<string, unknown> = { ...patch };
      if ("code" in patch) {
        next.code = cleanCode(patch.code);
        await checkCode(env, next.code as string, id);
      }
      if ("main" in patch && patch.main !== true && cur.data.main) throw bad("There's always one main store. Make another store the main one instead.", "main");
      const closing = patch.status === "closed" && cur.data.status !== "closed";
      if (closing) {
        if (cur.data.main || patch.main === true) throw bad("The main store can't be closed. Make another store the main one first.", "status");
        const left = await stockAt(env, id);
        if (left.pieces) throw new HttpError(409, `${cur.data.name} still has ${left.pieces === 1 ? "a piece" : `${left.pieces} pieces`} in stock. Send ${left.pieces === 1 ? "it" : "them"} to another store first, then close it.`, "status");
        if (left.ways) throw new HttpError(409, `${cur.data.name} has pieces on the way to or from it. Receive or cancel the transfer first.`, "status");
      }
      if (patch.main === true && (patch.status ?? cur.data.status) === "closed") throw bad("A closed store can't be the main one. Open it first.", "main");
      const rec = await updateRec<Branch>(env.DB, "branch", id, next, { user: u.id });
      if (patch.main === true && !cur.data.main) await onlyMain(env, id, u);
      return rec;
    },
    remove: async (env, id, u) => {
      const cur = await mustGet<Branch>(env.DB, id, "branch");
      if (cur.data.main) throw new HttpError(409, "The main store can't be deleted.");
      const left = await stockAt(env, id);
      if (left.pieces || left.ways) throw new HttpError(409, `${cur.data.name} has stock or pieces on the way. Move them first.`);
      const used = await env.DB.prepare("SELECT COUNT(*) AS n FROM records WHERE deleted_at IS NULL AND entity IN ('piece', 'sale', 'order', 'repair', 'transfer') AND (json_extract(data, '$.branch_id') = ?1 OR json_extract(data, '$.from_branch') = ?1 OR json_extract(data, '$.to_branch') = ?1)").bind(id).first<{ n: number }>();
      if ((used?.n ?? 0) > 0) throw new HttpError(409, `${cur.data.name} has sales, pieces or transfers on record, so it's kept. Close it instead.`);
      await deleteRec(env.DB, "branch", id, { user: u.id });
    },
  },
  transfer: {
    create: async () => {
      throw new HttpError(409, "Send pieces from Stores, Transfers, with Send pieces to another store, so each piece is checked.");
    },
    update: async (env, id, patch, u) => {
      const cur = await mustGet<Transfer>(env.DB, id, "transfer");
      const free = ["carried_by", "note"];
      const changed = Object.keys(patch).filter((k) => JSON.stringify(patch[k]) !== JSON.stringify((cur.data as unknown as Record<string, unknown>)[k]));
      if (changed.some((k) => !free.includes(k))) throw new HttpError(409, "A transfer is received or cancelled with the buttons on it. Only who carried it and the note can be changed here.");
      return updateRec(env.DB, "transfer", id, Object.fromEntries(changed.map((k) => [k, patch[k]])), { user: u.id }) as Promise<Rec<unknown>>;
    },
    remove: async () => {
      throw new HttpError(409, "Transfers are kept for your records. Cancel it instead, while it's on the way.");
    },
  },
};
