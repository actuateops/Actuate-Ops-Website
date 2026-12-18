// The stores' demo data, made first among the ERP modules (the others put
// records in stores): Banjara Hills, the main store at the studio's own
// address, and Jubilee Hills on Road No. 36, run by Sameera (the sales
// login). About a third of the catalogue is at Jubilee Hills, the rest at
// Banjara Hills, decided by tag so every reset gives the same split. Bills'
// lines go to the store their piece was at (custom orders and repairs to
// the store that took them), and four transfers cover the last month:
// three received (one with a piece that went back) and one on the way
// today with three pieces. Existing records only gain a store: their other
// values, and the order lists sort by, don't change.
import { addDays } from "../../../../../shared/dates.ts";
import { createRec, getSetting, listAll } from "../../../../db.ts";
import { todayOf } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import type { Business } from "../../../../../shared/api.ts";
import { DEFAULT_BUSINESS } from "../../../../settings.ts";
import { netOf, type Piece, type Sale } from "../../core.ts";
import type { Branch, TransferPiece } from "./stores.ts";

const U = { owner: "u_demo_owner", sales: "u_demo_sales", accounts: "u_demo_accounts" };

interface TransferSpec {
  days: number;
  from: "bh" | "jh";
  pieces: string[];
  /** Pieces that didn't arrive and went back. */
  back?: string[];
  status: "sent" | "received";
  carried: string;
  note?: string;
}

const TRANSFERS: TransferSpec[] = [
  { days: -26, from: "bh", pieces: ["Black bead mangalsutra", "Men's chain bracelet"], status: "received", carried: "Ravi Kumar", note: "Stock for the weekend at Jubilee Hills." },
  { days: -17, from: "jh", pieces: ["Antique kada"], status: "received", carried: "Ravi Kumar", note: "A customer at Banjara Hills asked to see it." },
  { days: -8, from: "bh", pieces: ["Ruby heart pendant", "Mini halo", "Nallapusalu with a gold vati"], back: ["Mini halo"], status: "received", carried: "Imran Shaikh", note: "Mini halo was kept back for a customer viewing it at Banjara Hills." },
  { days: 0, from: "bh", pieces: ["Diamond cluster ring", "Platinum couple band", "Heavy curb chain"], status: "sent", carried: "Ravi Kumar", note: "For Saturday's engagement-ring evening at Jubilee Hills." },
];

/** Adds a store to a record's data in place, without touching its other values or when it was last changed. */
const setStore = (env: Env, id: string, branch: string) => env.DB.prepare("UPDATE records SET data = json_set(data, '$.branch_id', ?) WHERE id = ?").bind(branch, id);

export async function seedBranches(env: Env): Promise<void> {
  const today = todayOf(env);
  const d = (n: number) => addDays(today, n);
  const business = await getSetting<Business>(env.DB, "business", DEFAULT_BUSINESS);
  const bh = await createRec<Branch>(env.DB, "branch", { name: "Banjara Hills", code: "BH", main: true, address: business.address || "Plot 18, Road No. 2, Banjara Hills, Hyderabad 500034", phone: business.phone || "+919000000600", gstin: business.gstin, manager: U.owner, hours: "11 am to 8.30 pm, closed Mondays", pickup: true, status: "open" }, { quiet: true, today });
  const jh = await createRec<Branch>(env.DB, "branch", { name: "Jubilee Hills", code: "JH", main: false, address: "Plot 1247, Road No. 36, Jubilee Hills, Hyderabad 500033", phone: "+919000000610", gstin: "", manager: U.sales, hours: "11 am to 9 pm, closed Tuesdays", pickup: true, status: "open" }, { quiet: true, today });
  const store = { bh: bh.id, jh: jh.id };

  // The catalogue: every third piece by tag at Jubilee Hills, then the transfers' pieces where their transfers leave them.
  const pieces = (await listAll<Piece>(env.DB, "piece", { limit: 2000 })).sort((a, b) => a.data.tag.localeCompare(b.data.tag));
  const at = new Map<string, string>(pieces.map((p, i) => [p.id, i % 3 === 1 ? store.jh : store.bh]));
  const byName = new Map(pieces.map((p) => [p.data.name, p]));
  for (const t of TRANSFERS) {
    const to = t.from === "bh" ? store.jh : store.bh;
    for (const name of t.pieces) {
      const p = byName.get(name);
      if (!p) continue;
      at.set(p.id, t.status === "received" && !t.back?.includes(name) ? to : store[t.from]);
    }
  }
  const stmts = pieces.map((p) => setStore(env, p.id, at.get(p.id)!));

  // Custom orders and repairs: most at Banjara Hills, where the workshop is; some taken at Jubilee Hills.
  const orders = (await listAll<{ number: string }>(env.DB, "order", { limit: 2000 })).sort((a, b) => a.data.number.localeCompare(b.data.number));
  const orderAt = new Map(orders.map((o, i) => [o.id, i % 4 === 2 ? store.jh : store.bh]));
  for (const o of orders) stmts.push(setStore(env, o.id, orderAt.get(o.id)!));
  const repairs = (await listAll<{ number: string }>(env.DB, "repair", { limit: 2000 })).sort((a, b) => a.data.number.localeCompare(b.data.number));
  const repairAt = new Map(repairs.map((r, i) => [r.id, i % 3 === 1 ? store.jh : store.bh]));
  for (const r of repairs) stmts.push(setStore(env, r.id, repairAt.get(r.id)!));

  // Bills' lines: where the piece was sold from, or the store that took the order or repair.
  const sales = await listAll<Sale>(env.DB, "sale", { limit: 2000 });
  for (const sl of sales) {
    const where = (sl.data.piece_id && at.get(sl.data.piece_id)) || (sl.data.order_id && orderAt.get(sl.data.order_id)) || (sl.data.repair_id && repairAt.get(sl.data.repair_id)) || store.bh;
    stmts.push(setStore(env, sl.id, where));
  }
  // Each bill is the store of its first line.
  const invStore = new Map<string, string>();
  for (const sl of sales) if (!invStore.has(sl.data.invoice_id)) invStore.set(sl.data.invoice_id, (sl.data.piece_id && at.get(sl.data.piece_id)) || (sl.data.order_id && orderAt.get(sl.data.order_id)) || store.bh);
  for (const [inv, b] of invStore) stmts.push(setStore(env, inv, b));
  for (let i = 0; i < stmts.length; i += 60) await env.DB.batch(stmts.slice(i, i + 60));

  // Transfers over the last month.
  for (const t of TRANSFERS) {
    const date = d(t.days);
    const from = store[t.from];
    const to = t.from === "bh" ? store.jh : store.bh;
    const lines: TransferPiece[] = [];
    for (const name of t.pieces) {
      const p = byName.get(name);
      if (!p) continue;
      lines.push({ piece_id: p.id, tag: p.data.tag, name: p.data.name, category: p.data.category, purity: p.data.purity, net: netOf(p.data), photo: p.data.photo || "", ...(t.status === "received" ? { received: !t.back?.includes(name) } : {}) });
    }
    if (!lines.length) continue;
    const back = (t.back ?? []).map((n) => byName.get(n)).filter(Boolean) as typeof pieces;
    const note = [t.note ?? "", back.length ? `Not received: ${back.map((p) => `${p.data.name} (${p.data.tag})`).join(", ")}. ${back.length === 1 ? "It stays" : "They stay"} at ${t.from === "bh" ? "Banjara Hills" : "Jubilee Hills"}.` : ""].filter(Boolean).join("\n");
    await createRec(
      env.DB,
      "transfer",
      {
        date,
        from_branch: from,
        to_branch: to,
        pieces: lines,
        count: lines.length,
        net: lines.reduce((s, l) => s + l.net, 0),
        carried_by: t.carried,
        sent_by: t.from === "bh" ? U.accounts : U.sales,
        received_by: t.status === "received" ? (to === store.jh ? U.sales : U.owner) : "",
        received_at: t.status === "received" ? `${date}T${t.from === "bh" ? "16:40" : "13:15"}` : "",
        note,
        status: t.status,
      },
      { quiet: true, today },
    );
  }
}
