// Generic writes (/api/r/stockcheck) to stock checks. A check is started,
// scanned, finished and cancelled with its own steps (api.ts), so the
// expected list and the counts always agree; a generic write only changes
// its note. Checks are kept for the records: cancel one instead.
import type { Rec } from "../../../../../shared/schema.ts";
import type { Hooks } from "../../../../hooks.ts";
import { mustGet, updateRec } from "../../../../db.ts";
import { HttpError } from "../../../../http.ts";
import type { StockCheck } from "./core.ts";

export const stocktakeHooks: Record<string, Hooks> = {
  stockcheck: {
    create: async () => {
      throw new HttpError(409, "Start a stock check on the Stock check page, so the pieces to count are listed first.");
    },
    update: async (env, id, patch, u) => {
      const cur = await mustGet<StockCheck>(env.DB, id, "stockcheck");
      const changed = Object.keys(patch).filter((k) => JSON.stringify(patch[k]) !== JSON.stringify((cur.data as unknown as Record<string, unknown>)[k]));
      if (changed.some((k) => k !== "note")) throw new HttpError(409, "A stock check is counted, finished or cancelled on its own page. Only its note can be changed here.");
      return updateRec(env.DB, "stockcheck", id, Object.fromEntries(changed.map((k) => [k, patch[k]])), { user: u.id }) as Promise<Rec<unknown>>;
    },
    remove: async () => {
      throw new HttpError(409, "Stock checks are kept for your records. Cancel an open one instead.");
    },
  },
};
