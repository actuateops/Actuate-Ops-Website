// The module's scheduled job: supplier bills due in the next three days, and
// bills past their due date (money still owed on them), go to "Needs a person" once each (a bill that's
// due soon and then goes overdue is raised once for each).
import { addDays } from "../../../../../shared/dates.ts";
import { money } from "../../../../../shared/format.ts";
import { grams } from "../../../../../shared/products/jewellery/pricing.ts";
import { listAll } from "../../../../db.ts";
import { todayOf } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import { queueItem } from "../../../../messaging.ts";
import type { JobDef } from "../../../../products.ts";
import { day } from "../../core.ts";
import { moduleOn } from "./actions.ts";
import { metalOwedOn, owedOn, purityRows, type Purchase } from "./core.ts";

const raised = async (env: Env, id: string, kind: string) => !!(await env.DB.prepare("SELECT 1 FROM queue WHERE entity = 'purchase' AND entity_id = ? AND kind = ?").bind(id, kind).first());

export async function purchasesDue(env: Env): Promise<number> {
  if (!(await moduleOn(env, "purchases"))) return 0;
  const today = todayOf(env);
  const soon = addDays(today, 3);
  const bills = await listAll<Purchase>(env.DB, "purchase", { status: ["received", "part_paid"], sort: "day" });
  let n = 0;
  for (const p of bills) {
    const d = p.data;
    const owed = owedOn(d);
    // Money only: metal on metal terms is settled when the studio has fine metal to give.
    if (!owed || !d.due || d.due > soon) continue;
    const metal = purityRows(metalOwedOn(d));
    const late = d.due < today;
    const kind = late ? "purchase_overdue" : "purchase_due";
    if (await raised(env, p.id, kind)) continue;
    const what = [owed ? money(owed) : "", ...metal.map((m) => `${grams(m.weight)} of ${m.label}`)].filter(Boolean).join(" and ");
    await queueItem(env.DB, {
      kind,
      title: late ? `${d.supplier_name}'s bill ${d.bill_no || d.number} is overdue: ${what}` : `${d.supplier_name}'s bill ${d.bill_no || d.number} is due ${d.due === today ? "today" : day(d.due, today)}: ${what}`,
      detail: `${d.number}, dated ${day(d.date, today)}, for ${money(d.total)}${d.paid ? `, with ${money(d.paid)} paid so far` : ""}. ${late ? `It was due ${day(d.due, today)}. Pay it, or agree a new date with them.` : "Pay it on time, or tell them when you will."} Record the payment on the purchase's page.`,
      entity: "purchase",
      entity_id: p.id,
      urgent: late,
    });
    n++;
  }
  return n;
}

export const purchasesJobs: JobDef[] = [{ id: "purchases_due", label: "Supplier bills due in three days, and overdue", when: "Every day at 9 am", due: (now) => now.hour === 9, run: purchasesDue }];
