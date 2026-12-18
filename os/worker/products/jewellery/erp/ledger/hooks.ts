// Generic writes (/api/r/dayclose, and imports) to the day's closes. A day
// is closed only on the Accounts page, so its cash is worked out from the
// records and the one-close-a-day rule holds: a generic write can change
// the note, and the owner can remove a close so the day can be counted
// again.
import type { Hooks } from "../../../../hooks.ts";
import { deleteRec, mustGet, updateRec } from "../../../../db.ts";
import { HttpError } from "../../../../http.ts";

const FREE = ["note"];

export const ledgerHooks: Record<string, Hooks> = {
  dayclose: {
    create: async () => {
      throw new HttpError(403, "Close the day on the Accounts page, Cash close, so the cash expected is worked out from the day's records.");
    },
    update: async (env, id, patch, u) => {
      const cur = await mustGet(env.DB, id, "dayclose");
      const changed = Object.keys(patch).filter((k) => JSON.stringify(patch[k]) !== JSON.stringify(cur.data[k]));
      if (changed.some((k) => !FREE.includes(k))) throw new HttpError(409, "A day's close keeps the figures it was closed with. Only its note can be changed.");
      return updateRec(env.DB, "dayclose", id, Object.fromEntries(changed.map((k) => [k, patch[k]])), { user: u.id });
    },
    remove: async (env, id, u) => {
      if (u.role !== "owner") throw new HttpError(403, "Only the owner can remove a day's close, so the day can be counted again.");
      await mustGet(env.DB, id, "dayclose");
      await deleteRec(env.DB, "dayclose", id, { user: u.id });
    },
  },
};
