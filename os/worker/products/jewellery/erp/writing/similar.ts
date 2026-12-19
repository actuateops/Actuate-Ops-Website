// Similar pieces for the piece page, by plain rules: the same category
// first, then the same work, an occasion in common, the same purity, a net
// weight within 25% and the same price band (at today's rate, or the last
// rates set). Sold pieces never show. Each one says in a few words why it's
// similar.

import { optionLabel } from "../../../../../shared/schema.ts";
import { CATEGORIES, OCCASION_TAGS, STYLES } from "../../../../../shared/products/jewellery/entities.ts";
import { gramsShort, purityOf } from "../../../../../shared/products/jewellery/pricing.ts";
import { inBand, PRICE_BANDS } from "../../../../../shared/products/jewellery/shop.ts";
import { money } from "../../../../../shared/format.ts";
import { listAll, mustGet } from "../../../../db.ts";
import type { Env } from "../../../../env.ts";
import { currentRates, netOf, pricePiece, settingsOf, type Piece } from "../../core.ts";

export interface SimilarItem {
  id: string;
  tag: string;
  name: string;
  category: string;
  purity: string;
  purity_label: string;
  net_label: string;
  photo: string;
  stone: string | null;
  status: string;
  price_label: string;
  /** "Also a ring, 22K gold, close in weight". */
  reason: string;
}

export interface SimilarList {
  items: SimilarItem[];
  /** What "similar" means here, for the page. */
  how: string;
}

const MAX = 6;
const bandOf = (price: number) => PRICE_BANDS.findIndex((b) => inBand(b, price));
const metalLabel = (k: string) => (purityOf(k as Piece["purity"]).metal === "gold" ? `${purityOf(k as Piece["purity"]).label} gold` : purityOf(k as Piece["purity"]).label.toLowerCase());

export async function similarTo(env: Env, id: string): Promise<SimilarList> {
  const me = await mustGet<Piece>(env.DB, id, "piece");
  const [all, s, cur] = await Promise.all([listAll<Piece>(env.DB, "piece", { status: ["in_stock", "reserved"], limit: 2000 }), settingsOf(env), currentRates(env)]);
  const d = me.data;
  const net = netOf(d);
  const priced = cur.date !== "";
  const myBand = priced ? bandOf(pricePiece(s, d, cur.rates).total) : -1;
  const scored = all
    .filter((p) => p.id !== me.id && p.data.status !== "sold")
    .map((p) => {
      const o = p.data;
      const pn = netOf(o);
      const same = {
        category: o.category === d.category,
        style: !!o.style && o.style === d.style,
        occasion: (o.occasions ?? []).find((x) => (d.occasions ?? []).includes(x)) ?? null,
        purity: o.purity === d.purity,
        weight: net > 0 && Math.abs(pn - net) <= net * 0.25,
        price: myBand >= 0 && bandOf(pricePiece(s, o, cur.rates).total) === myBand,
      };
      const score = (same.style ? 3 : 0) + (same.occasion ? 2 : 0) + (same.purity ? 2 : 0) + (same.weight ? 2 : 0) + (same.price ? 1 : 0);
      return { p, same, score, gap: Math.abs(pn - net) };
    })
    .filter((x) => x.same.category || x.score >= 5)
    .sort((a, b) => Number(b.same.category) - Number(a.same.category) || b.score - a.score || a.gap - b.gap || a.p.data.name.localeCompare(b.p.data.name));
  const items = scored.slice(0, MAX).map(({ p, same }): SimilarItem => {
    const o = p.data;
    const kind = optionLabel(CATEGORIES, o.category).toLowerCase();
    const parts = [
      same.category ? (o.category === "earrings" ? "Also earrings" : `Also ${/^[aeiou]/.test(kind) ? "an" : "a"} ${kind}`) : "",
      same.purity ? metalLabel(o.purity) : "",
      same.style ? optionLabel(STYLES, o.style).toLowerCase() : "",
      same.occasion ? `good for ${optionLabel(OCCASION_TAGS, same.occasion).toLowerCase()}` : "",
      same.weight ? "close in weight" : "",
      same.price ? "a similar price" : "",
    ].filter(Boolean);
    const reason = parts.slice(0, 4).join(", ");
    const b = priced ? pricePiece(s, o, cur.rates) : null;
    return {
      id: p.id,
      tag: o.tag,
      name: o.name,
      category: o.category,
      purity: o.purity,
      purity_label: purityOf(o.purity).label,
      net_label: gramsShort(netOf(o)),
      photo: o.photo ?? "",
      stone: o.stones?.[0]?.type ?? null,
      status: o.status,
      price_label: b ? money(Math.round(b.total / 10_000) * 10_000) : "",
      reason: reason ? reason[0]!.toUpperCase() + reason.slice(1) : "",
    };
  });
  return { items, how: "Pieces for sale of the same kind first, then the same work, an occasion in common, the same metal, a net weight within 25% and the same price band. Sold pieces aren't shown." };
}

