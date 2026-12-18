// Generic writes (/api/r/supplier, /api/r/purchase, and imports) to the
// module's records. Suppliers are added and changed like any record, with
// the GSTIN's check digit and the PAN checked. Purchases are made, received,
// paid and cancelled only through /api/jewellery/purchases/, so their
// totals, stock and payments stay right: a generic write can change the
// notes, and remove a draft.
import type { Hooks } from "../../../../hooks.ts";
import { createRec, deleteRec, listAll, mustGet, updateRec } from "../../../../db.ts";
import { todayOf } from "../../../../context.ts";
import { HttpError } from "../../../../http.ts";
import { cleanSupplierIds } from "./actions.ts";
import type { Purchase } from "./core.ts";

const FREE = ["notes"];

export const purchasesHooks: Record<string, Hooks> = {
  supplier: {
    create: async (env, data, u) => createRec(env.DB, "supplier", cleanSupplierIds(data), { user: u.id, today: todayOf(env) }),
    update: async (env, id, patch, u) => {
      const cur = await mustGet(env.DB, id, "supplier");
      const out = await updateRec(env.DB, "supplier", id, cleanSupplierIds(patch), { user: u.id });
      // The name is kept on their bills, so lists never need a join.
      if (typeof patch.name === "string" && patch.name !== cur.data.name) for (const p of await listAll(env.DB, "purchase", { ref: id })) await updateRec(env.DB, "purchase", p.id, { supplier_name: out.data.name }, { user: u.id, quiet: true });
      return out;
    },
    remove: async (env, id, u) => {
      const bills = await listAll(env.DB, "purchase", { ref: id, limit: 1 });
      if (bills.length) throw new HttpError(409, "This supplier has purchases, so they're kept for your records.");
      await deleteRec(env.DB, "supplier", id, { user: u.id });
    },
  },
  purchase: {
    create: async () => {
      throw new HttpError(403, "Enter purchases on the Purchases page, so their totals are worked out and stock is added when they're received.");
    },
    update: async (env, id, patch, u) => {
      const cur = await mustGet<Purchase>(env.DB, id, "purchase");
      const changed = Object.keys(patch).filter((k) => JSON.stringify(patch[k]) !== JSON.stringify((cur.data as unknown as Record<string, unknown>)[k]));
      if (changed.some((k) => !FREE.includes(k))) throw new HttpError(409, "Change a purchase on its page in Purchases, so its totals, stock and payments stay right. Only its notes can be changed here.");
      return updateRec(env.DB, "purchase", id, Object.fromEntries(changed.map((k) => [k, patch[k]])), { user: u.id });
    },
    remove: async (env, id, u) => {
      const cur = await mustGet<Purchase>(env.DB, id, "purchase");
      if (cur.data.status !== "draft") throw new HttpError(409, "Received purchases are kept for your records. Cancel it on its page instead.");
      await deleteRec(env.DB, "purchase", id, { user: u.id });
    },
  },
};
