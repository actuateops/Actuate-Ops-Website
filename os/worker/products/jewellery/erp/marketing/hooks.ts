// Generic writes (/api/r/...) to campaigns and loyalty points go through
// the same rules as the module's own routes: a campaign is checked like a
// draft and never edited once sent; points change only by an adjustment
// with a note (rows are kept as they are). A payment removed from a bill
// also puts the bill's points right (earned points taken back, used points
// given back), after the shared billing removes it.
import { HttpError } from "../../../../http.ts";
import { mustGet, deleteRec } from "../../../../db.ts";
import { billingHooks, type Pay } from "../../../../billing.ts";
import type { Hooks } from "../../../../hooks.ts";
import { createDraft, editDraft, type Campaign } from "./campaigns.ts";
import { adjustPoints, syncBillPoints } from "./points.ts";

const pay = billingHooks.payment!;

export const marketingHooks: Record<string, Hooks> = {
  campaign: {
    create: (env, data, u) => createDraft(env, data, u.id),
    update: (env, id, patch, u) => {
      if ("status" in patch || "send_on" in patch) throw new HttpError(409, "Schedule, send or cancel a campaign from its page in Campaigns.");
      return editDraft(env, id, patch, u.id);
    },
    remove: async (env, id, u) => {
      const c = await mustGet<Campaign>(env.DB, id, "campaign");
      if (c.data.status === "sent") throw new HttpError(409, "Sent campaigns are kept for your records.");
      await deleteRec(env.DB, "campaign", id, { user: u.id });
    },
  },
  points: {
    create: async (env, data, u) => (await adjustPoints(env, String(data.customer_id ?? ""), Number(data.points), String(data.note ?? ""), u.id)).row,
    update: async () => {
      throw new HttpError(409, "Points are kept as they were recorded. Adjust the customer's points instead, with a note.");
    },
    remove: async () => {
      throw new HttpError(409, "Points are kept as they were recorded. Adjust the customer's points instead, with a note.");
    },
  },
  payment: {
    ...pay,
    remove: async (env, id, u) => {
      const p = await mustGet<Pay>(env.DB, id, "payment");
      await pay.remove!(env, id, u);
      await syncBillPoints(env, p.data.invoice_id, u.id);
    },
  },
};
