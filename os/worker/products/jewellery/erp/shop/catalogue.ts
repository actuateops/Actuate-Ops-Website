// The online shop's pieces and cart: which pieces are for sale online (on
// the shop, shown on the website, in stock), each priced exactly at today's
// rate by the one calculator (core.ts pricePiece), the filters and the
// plain-words search (shared read.ts, as the website's assistant reads
// words), similar pieces, the stores a buyer can collect from, and the
// quote for a cart: its lines, delivery, GST and total, worked out with the
// same rows the bill will have (money.ts rowsFor), so the total the buyer
// sees is the bill's to the paisa.

import type { Rec } from "../../../../../shared/schema.ts";
import { optionLabel } from "../../../../../shared/schema.ts";
import { money } from "../../../../../shared/format.ts";
import { invoiceTotals, type InvoiceRow } from "../../../../../shared/invoice.ts";
import { CATEGORIES, CATEGORY_PLURAL, OCCASION_TAGS, STONE_TYPES } from "../../../../../shared/products/jewellery/entities.ts";
import { readJewellery } from "../../../../../shared/products/jewellery/read.ts";
import { gramsShort, metalName, PURITIES, purityOf, stonesText, type Breakdown, type PurityKey } from "../../../../../shared/products/jewellery/pricing.ts";
import { cartRows, deliveryChargeFor, returnsText, deliveryLabel, deliversTo, inBand, isPincode, isShopSort, PRICE_BANDS, shopNeedsPan, type DeliveryKind, type ShopLine, type ShopPiece, type ShopPieceDetail, type ShopPieceQuery, type ShopQuote, type ShopSettings, type ShopSort, type ShopStore, type ShopUnavailable } from "../../../../../shared/products/jewellery/shop.ts";
import type { PriceItCard } from "../../../../../shared/products/jewellery/site.ts";
import type { Brand, Business } from "../../../../../shared/api.ts";
import { getRec, listAll } from "../../../../db.ts";
import type { Env } from "../../../../env.ts";
import { bad } from "../../../../http.ts";
import { brandOf, businessOf, modulesOf } from "../../../../settings.ts";
import { todayOf } from "../../../../context.ts";
import { day, hoursSentence, netOf, pricePiece, settingsOf, currentRates, stoneLines, type Current, type JewellerySettings, type Piece } from "../../core.ts";
import { m, priceCard } from "../../views.ts";
import { rowsFor } from "../../money.ts";
import { branchesOn, onTheWay, type OnTheWay } from "../branches/stores.ts";
import { shopSettingsOf } from "./settings.ts";

/** HSN/SAC on the delivery row: courier services, at the jewellery's own GST rate (delivery goes with the piece as one supply). */
export const SAC_DELIVERY = "996812";

/** Is a module on for this install? (Settings → Modules; none chosen yet: all on.) */
export const moduleOn = (enabled: string[] | null, id: string) => !enabled || enabled.includes(id);
export const moduleOnEnv = async (env: Env, id: string) => moduleOn(await modulesOf(env), id);

/** Everything a price needs, read once a request. */
export interface ShopCtx {
  s: JewellerySettings;
  shop: ShopSettings;
  cur: Current;
  today: string;
  brand: Brand;
  business: Business;
}

export async function shopCtx(env: Env): Promise<ShopCtx> {
  const [s, shop, cur, brand, business] = await Promise.all([settingsOf(env), shopSettingsOf(env), currentRates(env), brandOf(env), businessOf(env)]);
  return { s, shop, cur, today: todayOf(env), brand, business };
}

/** On the shop and shown on the website. */
export const forShop = (p: Piece & { on_shop?: boolean }) => p.on_shop === true && p.on_site !== false;

/** Pieces for sale online: on the shop, on the website, in stock (or held, when `held`). */
export async function shopPieces(env: Env, held = false): Promise<Rec<Piece & { on_shop?: boolean }>[]> {
  const all = await listAll<Piece & { on_shop?: boolean }>(env.DB, "piece", { status: held ? ["in_stock", "reserved"] : ["in_stock"], sort: "-updated", limit: 2000 });
  return all.filter((p) => forShop(p.data));
}

/** A piece's price today, or null when today's rates aren't set (prices are never guessed). */
export function priceToday(ctx: ShopCtx, p: Piece): Breakdown | null {
  if (!ctx.cur.today || !(ctx.cur.rates[p.purity] > 0)) return null;
  return pricePiece(ctx.s, p, ctx.cur.rates);
}

/** A piece's price as the bill will have it: its rows' total, to the paisa. */
export const billTotal = (b: Breakdown) => invoiceTotals(rowsFor("s_quote", "piece", b)).total;

const photoUrl = (p: Piece) => (p.photo && p.on_site === true ? `/api/public/site/jewellery/photos/${p.photo}` : null);

export function shopPiece(p: Rec<Piece & { on_shop?: boolean }>, b: Breakdown | null): ShopPiece {
  const stones = stonesText(stoneLines(p.data.stones));
  const net = netOf(p.data);
  const price = b ? billTotal(b) : null;
  return {
    id: p.id,
    tag: p.data.tag,
    name: p.data.name,
    category: p.data.category,
    category_label: optionLabel(CATEGORIES, p.data.category),
    purity: p.data.purity,
    purity_label: purityOf(p.data.purity).label,
    weight: net,
    weight_label: gramsShort(net),
    stones_label: stones,
    detail: [purityOf(p.data.purity).label, gramsShort(net), stones].filter(Boolean).join(", "),
    occasions: p.data.occasions ?? [],
    photo_url: photoUrl(p.data),
    price: price === null ? null : m(price),
    price_label: price === null ? "Price once today's rates are set" : money(price),
    featured: p.data.featured === true,
    available: p.data.status === "in_stock" && forShop(p.data),
  };
}

/** The price line by line, for a ready piece (its weight is known, so the price is exact). */
export function pieceCard(ctx: ShopCtx, p: Piece, b: Breakdown, rateDate = ctx.cur.date): PriceItCard {
  const style = p.style === "polki" ? "polki" : p.style === "plain" ? "plain" : "studio";
  const card = priceCard(b, { title: p.name, s: ctx.s, style, rateDate, today: ctx.today });
  const when = rateDate === ctx.today ? "today's rate" : `the rate of ${day(rateDate, ctx.today)}`;
  return { ...card, total: m(billTotal(b)), note: `The price of this piece at ${when}, with ${ctx.s.gst.jewellery}% GST.`, making_note: "" };
}

// ---------- Filters and search ----------

export interface Filtered {
  items: { p: Rec<Piece & { on_shop?: boolean }>; b: Breakdown | null; price: number | null }[];
  note: string;
  query: { category: string | null; purity: string | null; occasion: string | null; band: string | null; q: string; sort: ShopSort; min: number | null; max: number | null };
}

const textOf = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "");

/** The shop's pieces filtered, searched in plain words and sorted. */
export function filterPieces(ctx: ShopCtx, pieces: Rec<Piece & { on_shop?: boolean }>[], q: ShopPieceQuery): Filtered {
  const text = textOf(q.q, 200);
  const r = text ? readJewellery(text) : null;
  const category = typeof q.category === "string" && CATEGORIES.some((c) => c.value === q.category) ? q.category : (r?.category ?? null);
  const purity = typeof q.purity === "string" && PURITIES.some((p) => p.key === q.purity) ? q.purity : (r?.purity ?? null);
  const occasion = typeof q.occasion === "string" && OCCASION_TAGS.some((o) => o.value === q.occasion) ? q.occasion : (r?.occasion ?? null);
  const band = PRICE_BANDS.find((b) => b.value === q.band) ?? null;
  const min = band?.min ?? r?.budget?.min ?? null;
  const max = band?.max ?? r?.budget?.max ?? null;
  const sort: ShopSort = isShopSort(q.sort) ? q.sort : r?.light ? "weight_asc" : "featured";
  let items = pieces.map((p) => {
    const b = priceToday(ctx, p.data);
    return { p, b, price: b ? billTotal(b) : null };
  });
  if (category) items = items.filter((x) => x.p.data.category === category);
  if (purity) items = items.filter((x) => x.p.data.purity === purity);
  else if (r?.metal) items = items.filter((x) => purityOf(x.p.data.purity).metal === r.metal);
  if (occasion) items = items.filter((x) => (x.p.data.occasions ?? []).includes(occasion));
  if (r?.stones.length) items = items.filter((x) => r.stones.every((st) => (x.p.data.stones ?? []).some((y) => y.type === st)));
  if (band) items = items.filter((x) => x.price !== null && inBand(band, x.price));
  else {
    if (max !== null) items = items.filter((x) => x.price !== null && x.price <= max);
    if (min !== null) items = items.filter((x) => x.price !== null && x.price >= min);
  }
  // Words the reading didn't use ("peacock", "kasu"): matched against the name and description.
  if (text && r && !r.category && !r.purity && !r.metal && !r.stones.length && !r.occasion && !r.budget) {
    const words = text.toLowerCase().split(/\s+/).filter((w) => w.length > 2 && !["the", "and", "for", "with", "gold", "show", "under"].includes(w));
    if (words.length) items = items.filter((x) => words.some((w) => `${x.p.data.name} ${x.p.data.description} ${x.p.data.tag}`.toLowerCase().includes(w)));
  }
  const price = (x: { price: number | null }) => x.price ?? Number.MAX_SAFE_INTEGER;
  const sorted = [...items].sort((a, b) => {
    if (sort === "price_asc") return price(a) - price(b);
    if (sort === "price_desc") return price(b) - price(a);
    if (sort === "weight_asc") return netOf(a.p.data) - netOf(b.p.data);
    if (sort === "new") return b.p.created_at.localeCompare(a.p.created_at);
    return Number(b.p.data.featured === true) - Number(a.p.data.featured === true) || a.p.data.tag.localeCompare(b.p.data.tag);
  });
  const said = [
    category ? (CATEGORY_PLURAL[category] ?? category).toLowerCase() : "",
    purity ? purityOf(purity as PurityKey).label : r?.metal ?? "",
    occasion ? `for ${optionLabel(OCCASION_TAGS, occasion).toLowerCase()}` : "",
    r?.stones.length ? `with ${r.stones.map((st) => optionLabel(STONE_TYPES, st).toLowerCase()).join(" and ")}` : "",
    band ? band.label.toLowerCase() : max !== null ? `under ${money(max)}` : "",
  ].filter(Boolean);
  const note = !sorted.length ? (pieces.length ? "Nothing in the online shop fits that just now. Try fewer filters, or ask us to make it for you." : "There's nothing in the online shop just now.") : text && said.length ? `Showing ${said.join(", ")}.` : "";
  return { items: sorted, note, query: { category, purity, occasion, band: band?.value ?? null, q: text, sort, min, max } };
}

/** Four pieces like this one: the same category, close in weight and price, sharing an occasion. */
export function similarTo(ctx: ShopCtx, p: Rec<Piece & { on_shop?: boolean }>, pieces: Rec<Piece & { on_shop?: boolean }>[]): ShopPiece[] {
  const b = priceToday(ctx, p.data);
  const price = b ? billTotal(b) : null;
  const w = netOf(p.data) || 1;
  const occ = new Set(p.data.occasions ?? []);
  const scored = pieces
    .filter((x) => x.id !== p.id)
    .map((x) => {
      const xb = priceToday(ctx, x.data);
      const xp = xb ? billTotal(xb) : null;
      const sameCat = x.data.category === p.data.category ? 0 : 3;
      const weight = Math.abs(netOf(x.data) - w) / w;
      const money = price && xp ? Math.abs(xp - price) / price : 1;
      const shared = (x.data.occasions ?? []).some((o) => occ.has(o)) ? 0 : 0.5;
      return { x, xb, score: sameCat + Math.min(weight, 2) + Math.min(money, 2) + shared };
    })
    .sort((a, b2) => a.score - b2.score || a.x.data.tag.localeCompare(b2.x.data.tag));
  return scored.slice(0, 4).map(({ x, xb }) => shopPiece(x, xb));
}

// ---------- Stores to collect from ----------

/** Where a buyer can collect: the stores marked for it (stores module on), else the studio itself. */
export async function pickupStores(env: Env, ctx: ShopCtx): Promise<ShopStore[]> {
  if (await moduleOnEnv(env, "branches")) {
    const stores = await listAll<{ name: string; address: string; phone: string; hours: string; pickup: boolean; status: string }>(env.DB, "branch", { sort: "title" });
    const open = stores.filter((b) => b.data.pickup !== false && (b.data.status ?? "open") === "open");
    if (open.length) return open.map((b) => ({ id: b.id, name: b.data.name, address: b.data.address ?? "", phone: b.data.phone ?? "", hours: b.data.hours || hoursSentence(ctx.s.hours) }));
  }
  return [{ id: "studio", name: ctx.brand.name, address: ctx.business.address, phone: ctx.business.phone, hours: hoursSentence(ctx.s.hours) }];
}

/** Why a piece on the way between stores can't be bought online. */
export const ON_THE_WAY = "It's on its way between our stores just now, so it can't be bought online until it arrives. Try again in a day or two.";

/** Pieces in a transfer that's been sent and not received yet (only while the stores module is on). */
export async function piecesOnTheWay(env: Env): Promise<Map<string, OnTheWay>> {
  return (await branchesOn(env)) ? onTheWay(env) : new Map();
}

/** The main store (where online orders are packed), when the stores module is on. */
export async function mainStoreId(env: Env): Promise<string> {
  if (!(await moduleOnEnv(env, "branches"))) return "";
  const stores = await listAll<{ main: boolean; status: string }>(env.DB, "branch", { sort: "title" });
  return (stores.find((b) => b.data.main) ?? stores[0])?.id ?? "";
}

// ---------- The cart ----------

export interface PricedLine {
  piece: Rec<Piece & { on_shop?: boolean }>;
  breakdown: Breakdown;
  rows: (InvoiceRow & { id: string })[];
  price: number;
}

export interface CartQuote {
  quote: ShopQuote;
  lines: PricedLine[];
  /** The delivery row for the bill, when there's a charge. */
  deliveryRow: (InvoiceRow & { id: string }) | null;
  store: ShopStore | null;
  delivery: DeliveryKind;
  pincode: string;
}

export interface CartInput {
  piece_ids: unknown;
  delivery: unknown;
  pincode?: unknown;
  branch_id?: unknown;
}

/** The piece ids a cart asks for: one to ten, no repeats. */
export function cartIds(v: unknown): string[] {
  if (!Array.isArray(v) || !v.length) throw bad("Add a piece to the cart first.", "piece_ids");
  const ids = [...new Set(v.filter((x): x is string => typeof x === "string" && /^[a-z0-9_]{3,64}$/i.test(x)))];
  if (ids.length !== v.length) throw bad("The cart has a piece twice, or one that doesn't exist.", "piece_ids");
  if (ids.length > 10) throw bad("Ten pieces an order at most.", "piece_ids");
  return ids;
}

/** Prices a cart at today's rate with its delivery, and says whether it can be bought as it is. */
export async function quoteCart(env: Env, ctx: ShopCtx, b: CartInput, o: { holder?: string } = {}): Promise<CartQuote> {
  const ids = cartIds(b.piece_ids);
  const delivery: DeliveryKind = b.delivery === "pickup" ? "pickup" : "ship";
  const pincode = typeof b.pincode === "string" ? b.pincode.trim() : "";
  const problems: string[] = [];
  const unavailable: ShopUnavailable[] = [];
  const lines: PricedLine[] = [];
  const way = await piecesOnTheWay(env);
  for (const id of ids) {
    const p = await getRec<Piece & { on_shop?: boolean }>(env.DB, id, "piece");
    if (!p || !forShop(p.data)) {
      unavailable.push({ piece_id: id, name: p?.data.name ?? "A piece", reason: "It isn't sold online any more." });
      continue;
    }
    if (p.data.status === "sold") {
      unavailable.push({ piece_id: id, name: p.data.name, reason: "It has been sold." });
      continue;
    }
    if (way.has(id)) {
      unavailable.push({ piece_id: id, name: p.data.name, reason: ON_THE_WAY });
      continue;
    }
    if (p.data.status !== "in_stock" && !(o.holder && p.data.reserved_for === o.holder)) {
      unavailable.push({ piece_id: id, name: p.data.name, reason: "Someone is buying it just now. Try again in a little while." });
      continue;
    }
    const br = priceToday(ctx, p.data);
    if (!br) continue;
    const rows = rowsFor(`s_${p.id}`, `${p.data.name} (${p.data.tag})`, br);
    lines.push({ piece: p, breakdown: br, rows, price: invoiceTotals(rows).total });
  }
  const priced = ctx.cur.today;
  if (!priced) problems.push("Today's prices aren't up yet: the studio sets the day's rates each morning. Please try again a little later.");
  if (!ctx.shop.selling) problems.push("The studio isn't taking orders online just now. Call or visit to buy.");
  for (const u of unavailable) problems.push(`${u.name}: ${u.reason}`);
  // Delivery or collection.
  let store: ShopStore | null = null;
  let deliveryOk = true;
  let deliveryText = "";
  if (delivery === "pickup") {
    if (!ctx.shop.pickup) {
      deliveryOk = false;
      deliveryText = "Collecting from the store isn't offered for online orders.";
    } else {
      const stores = await pickupStores(env, ctx);
      const want = typeof b.branch_id === "string" && b.branch_id ? b.branch_id : stores[0]!.id;
      store = stores.find((x) => x.id === want) ?? null;
      if (!store) {
        deliveryOk = false;
        deliveryText = "Choose a store to collect from.";
      } else deliveryText = `Collect from ${store.name}, ${store.address}. We'll tell you on WhatsApp when it's ready.`;
    }
  } else if (!pincode) {
    deliveryOk = false;
    deliveryText = "Enter the PIN code it's going to.";
  } else if (!isPincode(pincode)) {
    deliveryOk = false;
    deliveryText = "That PIN code doesn't look right: it's six digits.";
  } else if (!deliversTo(ctx.shop, pincode)) {
    deliveryOk = false;
    deliveryText = `We don't deliver to ${pincode} yet.${ctx.shop.pickup ? " You can collect from the store instead." : ""}`;
  } else deliveryText = `Insured delivery to ${pincode}. ${ctx.shop.insured_note}`.trim();
  if (!deliveryOk) problems.push(deliveryText);
  const pieceRows = lines.flatMap((l) => l.rows);
  const goods = invoiceTotals(pieceRows).total;
  const shipping = lines.length ? deliveryChargeFor(ctx.shop, goods, delivery) : 0;
  const deliveryRow = shipping > 0 ? { id: "r_delivery", desc: "Insured delivery", hsn: SAC_DELIVERY, qty: 1, rate: shipping, tax: ctx.s.gst.jewellery } : null;
  const totals = invoiceTotals([...pieceRows, ...(deliveryRow ? [deliveryRow] : [])]);
  const subtotal = pieceRows.reduce((sum, r) => sum + r.rate * r.qty, 0);
  const total = totals.total;
  const panNeeded = shopNeedsPan(total, ctx.s.pan_limit);
  const purities = [...new Set(lines.map((l) => l.breakdown.purity))];
  const ratesText = priced && purities.length ? `${purities.map((k) => `${purityOf(k).label} at ${money(ctx.cur.rates[k])} a gram`).join(", ")}, today's rates` : priced ? "Today's rates" : "";
  const shopLines: ShopLine[] = lines.map((l) => ({
    piece_id: l.piece.id,
    tag: l.piece.data.tag,
    name: l.piece.data.name,
    category: l.piece.data.category,
    purity: l.piece.data.purity,
    category_label: optionLabel(CATEGORIES, l.piece.data.category),
    purity_label: purityOf(l.piece.data.purity).label,
    weight_label: gramsShort(netOf(l.piece.data)),
    photo_url: photoUrl(l.piece.data),
    price: m(l.price),
    breakdown: pieceCard(ctx, l.piece.data, l.breakdown),
  }));
  if (!lines.length && !unavailable.length && priced) problems.push("Add a piece to the cart first.");
  const quote: ShopQuote = {
    ok: problems.length === 0 && lines.length > 0,
    priced,
    lines: shopLines,
    unavailable,
    delivery: { kind: delivery, kind_label: deliveryLabel(delivery), ok: deliveryOk, text: deliveryText, free: shipping === 0 },
    store,
    pan: { needed: panNeeded, text: panNeeded ? `Orders above ${money(ctx.s.pan_limit)} need your PAN, by law. If you don't have one, call or visit us to buy with Form 60.` : "" },
    rates: { date: ctx.cur.date, text: ratesText },
    problems,
    subtotal: m(subtotal),
    shipping: m(shipping),
    tax: m(totals.tax),
    total: m(total),
    rows: cartRows({ subtotal, shipping, tax: totals.tax, total, pieces: lines.length, kind: delivery }),
  };
  return { quote, lines, deliveryRow, store, delivery, pincode };
}

// ---------- A piece's page ----------

export function pieceDetail(ctx: ShopCtx, p: Rec<Piece & { on_shop?: boolean }>, all: Rec<Piece & { on_shop?: boolean }>[]): ShopPieceDetail {
  const b = priceToday(ctx, p.data);
  const base = shopPiece(p, b);
  const gold = purityOf(p.data.purity).metal === "gold";
  const stoneWeight = p.data.stone_weight ?? 0;
  const reason = !ctx.shop.selling ? "The studio isn't taking orders online just now. Call or visit to buy." : !b ? "Today's price will be up once the studio sets the day's rates." : p.data.status === "reserved" ? "Someone is buying this piece just now. Try again in a little while." : p.data.status === "sold" ? "This piece has been sold." : "";
  return {
    ...base,
    description: p.data.description ?? "",
    gross_label: gramsShort(p.data.gross ?? 0),
    net_label: gramsShort(netOf(p.data)),
    stone_weight_label: stoneWeight ? gramsShort(stoneWeight) : "",
    stones: (p.data.stones ?? []).map((st) => ({ type: st.type, type_label: optionLabel(STONE_TYPES, st.type), count: st.count ?? 0, carat: st.carat, weight_label: st.weight ? gramsShort(st.weight) : "" })),
    hallmark: {
      hallmarked: gold && p.data.hallmarked !== false,
      huid: gold ? p.data.huid ?? "" : "",
      text: gold && p.data.hallmarked !== false ? `BIS hallmarked, ${metalName(p.data.purity)}${p.data.huid ? `, HUID ${p.data.huid}. Check it in the BIS CARE app: choose Verify HUID and type the code.` : "."}` : purityOf(p.data.purity).metal === "silver" ? "Silver, tested and stamped for its purity." : `${purityOf(p.data.purity).label}, stamped for its purity.`,
    },
    certificate: p.data.certificate ?? "",
    breakdown: b ? pieceCard(ctx, p.data, b) : null,
    delivery_line: `${ctx.shop.delivery_charge > 0 ? `Insured delivery, ${money(ctx.shop.delivery_charge)} plus GST${ctx.shop.free_delivery_above ? `, free on orders of ${money(ctx.shop.free_delivery_above)} or more` : ""}.` : "Free insured delivery."}${ctx.shop.pickup ? " Or collect it from the store." : ""} ${ctx.shop.insured_note}`.trim(),
    return_line: returnsText(ctx.shop),
    similar: similarTo(ctx, p, all),
    can_buy: !reason && base.available,
    reason,
  };
}

/** "Prices at today's rates, set by the studio on Tue 1 Dec." */
export function ratesNote(ctx: ShopCtx): string {
  if (ctx.cur.today) return "Prices are at today's rates, set by the studio this morning, with GST.";
  if (ctx.cur.date) return `Today's prices will be up once the studio sets the day's rates (the last were on ${day(ctx.cur.date, ctx.today)}).`;
  return "Prices will be up once the studio sets its rates.";
}
