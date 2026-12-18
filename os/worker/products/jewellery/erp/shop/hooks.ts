// Generic writes (/api/r/shoporder, /api/r/returnreq) to the shop's own
// records: orders come only from the website and move only by their steps,
// so a generic write can change the team's notes and the courier details,
// never the status, the money or the pieces. Returns come only from the
// customer's page.

import type { Hooks } from "../../../../hooks.ts";
import { mustGet, updateRec } from "../../../../db.ts";
import { HttpError } from "../../../../http.ts";

const ORDER_FREE = ["notes", "courier", "awb", "tracking_url", "email"];
const RETURN_FREE = ["team_note"];

function only(patch: Record<string, unknown>, cur: Record<string, unknown>, free: string[], what: string): Record<string, unknown> {
  const changed = Object.keys(patch).filter((k) => JSON.stringify(patch[k]) !== JSON.stringify(cur[k]));
  const blocked = changed.filter((k) => !free.includes(k));
  if (blocked.length) throw new HttpError(409, `${what} move on with the buttons on the order (or the request), so their status and details stay right. Only the notes can be changed here.`);
  return Object.fromEntries(changed.map((k) => [k, patch[k]]));
}

export const shopHooks: Record<string, Hooks> = {
  shoporder: {
    create: async () => {
      throw new HttpError(403, "Online orders are placed by customers on the website.");
    },
    update: async (env, id, patch, u) => {
      const cur = await mustGet(env.DB, id, "shoporder");
      return updateRec(env.DB, "shoporder", id, only(patch, cur.data, ORDER_FREE, "Online orders"), { user: u.id });
    },
    remove: async () => {
      throw new HttpError(403, "Online orders are kept for your records. Cancel it instead.");
    },
  },
  returnreq: {
    create: async () => {
      throw new HttpError(403, "Customers ask for returns and exchanges on their own page.");
    },
    update: async (env, id, patch, u) => {
      const cur = await mustGet(env.DB, id, "returnreq");
      return updateRec(env.DB, "returnreq", id, only(patch, cur.data, RETURN_FREE, "Returns and exchanges"), { user: u.id });
    },
    remove: async () => {
      throw new HttpError(403, "Returns and exchanges are kept for your records. Decline it instead.");
    },
  },
};
