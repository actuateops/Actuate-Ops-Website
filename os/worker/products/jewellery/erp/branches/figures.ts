// Each store's live figures: pieces in stock (in stock or reserved, not on
// the way), their net weight by purity, their value at today's rate (for
// roles that see prices) and at cost (roles with "costs"), and what was
// sold there today and this month on issued bills (roles with "billing").
import type { Rec } from "../../../../../shared/schema.ts";
import { grams, PURITIES } from "../../../../../shared/products/jewellery/pricing.ts";
import { listAll } from "../../../../db.ts";
import type { Env } from "../../../../env.ts";
import type { Inv } from "../../../../billing.ts";
import { currentRates, netOf, pricePiece, settingsOf, type Current, type JewellerySettings, type Piece, type Sale } from "../../core.ts";
import { onTheWay, type OnTheWay, type Stores } from "./stores.ts";

export interface FigureRights {
  /** Selling price and metal value at today's rate: roles with billing or costs. */
  value: boolean;
  /** Cost prices: roles with costs. */
  cost: boolean;
  /** Sales: roles with billing. */
  sales: boolean;
}

export interface StoreFigures {
  pieces: number;
  on_the_way_out: number;
  on_the_way_in: number;
  net: number;
  net_label: string;
  by_purity: { purity: string; label: string; pieces: number; net: number; net_label: string }[];
  value?: { metal: number; price: number; cost?: number };
  sales?: { today: { count: number; value: number }; month: { count: number; value: number } };
}

export interface FigureInputs {
  pieces: Rec<Piece & { branch_id?: string }>[];
  way: Map<string, OnTheWay>;
  s: JewellerySettings;
  cur: Current;
  costs: Map<string, number> | null;
  sales: Rec<Sale & { branch_id?: string }>[];
  today: string;
}

/** Sales on issued bills (and still on them), as the reports count them. */
export async function liveSales(env: Env, from: string, to: string): Promise<Rec<Sale & { branch_id?: string }>[]> {
  const sales = await listAll<Sale & { branch_id?: string }>(env.DB, "sale", { from, to });
  const ids = [...new Set(sales.map((x) => x.data.invoice_id))];
  const invs = ids.length ? await listAll<Inv>(env.DB, "invoice", { ids }) : [];
  const byId = new Map(invs.map((i) => [i.id, i]));
  return sales.filter((x) => {
    const inv = byId.get(x.data.invoice_id);
    return !!inv && ["issued", "part_paid", "paid"].includes(inv.data.status) && inv.data.items.some((r) => r.id === x.id);
  });
}

export async function figureInputs(env: Env, rights: FigureRights, today: string): Promise<FigureInputs> {
  const [s, cur, pieces, way] = await Promise.all([settingsOf(env), currentRates(env), listAll<Piece & { branch_id?: string }>(env.DB, "piece", { status: ["in_stock", "reserved"] }), onTheWay(env)]);
  let costs: Map<string, number> | null = null;
  if (rights.cost) {
    costs = new Map();
    const list = pieces.length ? await listAll<{ piece_id: string; amount: number }>(env.DB, "cost", { parents: pieces.map((p) => p.id) }) : [];
    for (const x of list) costs.set(x.data.piece_id, x.data.amount);
  }
  const sales = rights.sales ? await liveSales(env, `${today.slice(0, 7)}-01`, today) : [];
  return { pieces, way, s, cur, costs, sales, today };
}

export function figuresFor(storeId: string, stores: Stores, x: FigureInputs, rights: FigureRights): StoreFigures {
  const here = x.pieces.filter((p) => stores.of(p.data.branch_id) === storeId);
  const stock = here.filter((p) => !x.way.has(p.id));
  const ways = [...x.way.values()];
  const net = stock.reduce((sum, p) => sum + netOf(p.data), 0);
  const byPurity = PURITIES.map((pu) => {
    const mine = stock.filter((p) => p.data.purity === pu.key);
    const n = mine.reduce((sum, p) => sum + netOf(p.data), 0);
    return { purity: pu.key, label: pu.label, pieces: mine.length, net: n, net_label: grams(n) };
  }).filter((r) => r.pieces > 0);
  const out: StoreFigures = {
    pieces: stock.length,
    on_the_way_out: here.filter((p) => x.way.get(p.id)?.from_branch === storeId).length,
    on_the_way_in: ways.filter((w) => w.to_branch === storeId).length,
    net,
    net_label: grams(net),
    by_purity: byPurity,
  };
  if (rights.value) {
    const metal = stock.reduce((sum, p) => sum + Math.round((netOf(p.data) * (x.cur.rates[p.data.purity] ?? 0)) / 1000), 0);
    const price = stock.reduce((sum, p) => sum + pricePiece(x.s, p.data, x.cur.rates).total, 0);
    out.value = { metal, price, ...(x.costs ? { cost: stock.reduce((sum, p) => sum + (x.costs!.get(p.id) ?? 0), 0) } : {}) };
  }
  if (rights.sales) {
    const mine = x.sales.filter((sl) => stores.of(sl.data.branch_id) === storeId);
    const sum = (list: typeof mine) => ({ count: list.length, value: list.reduce((t, sl) => t + (sl.data.value ?? 0), 0) });
    out.sales = { today: sum(mine.filter((sl) => sl.data.date === x.today)), month: sum(mine) };
  }
  return out;
}
