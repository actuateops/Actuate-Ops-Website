// The shop website's small pure helpers (no React, no browser globals
// unless passed in), tested in test/site-jewellery-shop.test.ts: the bag as
// it's kept in localStorage, the shop's address query, a hold's countdown,
// the PAN check before checkout and the try-on's placement maths. Prices
// are never worked out here: every figure comes from the Worker.

import { isPanFormat, PRICE_BANDS, SHOP_SORTS, type DeliveryKind, type ShopPieceQuery, type ShopSort } from "../../../../../shared/products/jewellery/shop.ts";

// ---------- The bag ----------

/** At most ten pieces an order (the server's own limit). */
export const BAG_MAX = 10;
const ID = /^[a-z0-9_]{3,64}$/i;

/** What's kept per site: the pieces (ids only, never prices) and how it's to arrive. */
export interface Bag {
  ids: string[];
  delivery: DeliveryKind;
  pincode: string;
  /** A store from ShopInfo.pickup.stores, for collection; "" is the first. */
  branch: string;
}

export const EMPTY_BAG: Bag = { ids: [], delivery: "ship", pincode: "", branch: "" };

/** The localStorage key for a site's bag: one bag per website (its host, or the brand on a preview). */
export const bagKey = (site: string) => `shop-bag:${site.trim().toLowerCase() || "site"}`;

/** A bag read back from storage, whatever was there: bad ids dropped, no repeats, ten at most. */
export function readBag(raw: string | null | undefined): Bag {
  if (!raw) return { ...EMPTY_BAG };
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return { ...EMPTY_BAG };
  }
  if (!v || typeof v !== "object") return { ...EMPTY_BAG };
  const o = v as Partial<Record<keyof Bag, unknown>>;
  const ids = Array.isArray(o.ids) ? [...new Set(o.ids.filter((x): x is string => typeof x === "string" && ID.test(x)))].slice(0, BAG_MAX) : [];
  const pincode = typeof o.pincode === "string" ? o.pincode.replace(/\D/g, "").slice(0, 6) : "";
  const branch = typeof o.branch === "string" && /^[a-z0-9_]{1,64}$/i.test(o.branch) ? o.branch : "";
  return { ids, delivery: o.delivery === "pickup" ? "pickup" : "ship", pincode, branch };
}

/** Adds a piece (once). `full` when the bag already holds ten. */
export function addToBag(bag: Bag, id: string): { bag: Bag; full: boolean } {
  if (!ID.test(id) || bag.ids.includes(id)) return { bag, full: false };
  if (bag.ids.length >= BAG_MAX) return { bag, full: true };
  return { bag: { ...bag, ids: [...bag.ids, id] }, full: false };
}

export const removeFromBag = (bag: Bag, id: string): Bag => ({ ...bag, ids: bag.ids.filter((x) => x !== id) });

/** What the quote and checkout send for the bag's delivery. */
export function quoteBody(bag: Bag): { piece_ids: string[]; delivery: DeliveryKind; pincode?: string; branch_id?: string } {
  return { piece_ids: bag.ids, delivery: bag.delivery, ...(bag.delivery === "ship" ? { pincode: bag.pincode } : { branch_id: bag.branch || undefined }) };
}

// ---------- The shop's address ----------

/** The filters as the address keeps them (shop?category=ring&q=…), read back safely. */
export function queryFrom(search: URLSearchParams): Required<Pick<ShopPieceQuery, "q">> & ShopPieceQuery {
  const word = (k: string) => {
    const v = search.get(k);
    return v && /^[a-z0-9_]{1,40}$/i.test(v) ? v : undefined;
  };
  const sort = search.get("sort");
  const page = Number(search.get("page"));
  return {
    q: (search.get("q") ?? "").slice(0, 200),
    category: word("category"),
    purity: word("purity"),
    occasion: word("occasion"),
    band: PRICE_BANDS.some((b) => b.value === search.get("band")) ? (search.get("band") as string) : undefined,
    sort: SHOP_SORTS.some((s) => s.value === sort) ? (sort as ShopSort) : undefined,
    page: Number.isInteger(page) && page > 1 && page < 1000 ? page : undefined,
  };
}

/** The API's query string for the filters (empty ones left out). */
export function piecesQuery(q: ShopPieceQuery): string {
  const p = new URLSearchParams();
  for (const k of ["category", "purity", "occasion", "band", "sort"] as const) if (q[k]) p.set(k, String(q[k]));
  if (q.q?.trim()) p.set("q", q.q.trim());
  if (q.page && q.page > 1) p.set("page", String(q.page));
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** A link to a screen with more in its address, after whatever the preview keeps (?clean, ?theme=). */
export function withParams(href: string, params: Record<string, string | undefined>): string {
  const [path, query = ""] = href.split("?") as [string, string?];
  const q = new URLSearchParams(query);
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  const s = q.toString().replace(/=(?=&|$)/g, "");
  return s ? `${path}?${s}` : path;
}

// ---------- Checkout ----------

/** What the PAN field says, or null when it's fine (or not needed). */
export function panProblem(pan: string, needed: boolean): string | null {
  if (!needed) return null;
  const v = pan.trim().toUpperCase();
  if (!v) return "Enter your PAN: it's needed by law on orders above ₹2 lakh.";
  if (!isPanFormat(v)) return "A PAN is five letters, four digits and a letter, like ABCDE1234F.";
  return null;
}

/** An Indian mobile as typed (+91, spaces, a leading 0 all fine): ten digits starting 6 to 9. */
export const isMobile = (v: string) => /^[6-9]\d{9}$/.test(v.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, ""));

/** "14 min 05 s" left of a hold, from the milliseconds left; null once it's over. */
export function holdLeft(msLeft: number): { text: string; minutes: number } | null {
  if (!(msLeft > 0)) return null;
  const s = Math.floor(msLeft / 1000);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return { text: m > 0 ? `${m} min ${String(r).padStart(2, "0")} s` : `${r} s`, minutes: m };
}

// ---------- Try it on ----------

/** Where the piece sits on the photo: its centre (0 to 1 of the photo's width and height), its width (of the photo's width) and its turn in degrees. */
export interface Placement {
  x: number;
  y: number;
  size: number;
  angle: number;
}

export const START_PLACEMENT: Placement = { x: 0.5, y: 0.45, size: 0.3, angle: 0 };
export const SIZE_MIN = 0.05;
export const SIZE_MAX = 1.5;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** Angles kept between -180 and 180. */
const turn = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;

/** A placement kept sensible: the centre on the photo, the size within bounds, the angle within a turn. */
export const tidy = (p: Placement): Placement => ({ x: clamp(p.x, 0, 1), y: clamp(p.y, 0, 1), size: clamp(p.size, SIZE_MIN, SIZE_MAX), angle: Math.round(turn(p.angle) * 10) / 10 });

/** What a key does on the try-on: arrows move (Shift: further), + and - resize, [ and ] turn. Null for keys it doesn't use. */
export function placementKey(p: Placement, key: string, shift = false): Placement | null {
  const step = shift ? 0.05 : 0.01;
  switch (key) {
    case "ArrowLeft":
      return tidy({ ...p, x: p.x - step });
    case "ArrowRight":
      return tidy({ ...p, x: p.x + step });
    case "ArrowUp":
      return tidy({ ...p, y: p.y - step });
    case "ArrowDown":
      return tidy({ ...p, y: p.y + step });
    case "+":
    case "=":
      return tidy({ ...p, size: p.size * 1.06 });
    case "-":
    case "_":
      return tidy({ ...p, size: p.size / 1.06 });
    case "]":
      return tidy({ ...p, angle: p.angle + (shift ? 15 : 3) });
    case "[":
      return tidy({ ...p, angle: p.angle - (shift ? 15 : 3) });
    default:
      return null;
  }
}

/** Two fingers moved: the new size and angle from how far apart they are and the line between them, before and after. */
export function pinch(p: Placement, a0: { x: number; y: number }, b0: { x: number; y: number }, a1: { x: number; y: number }, b1: { x: number; y: number }): Placement {
  const d0 = Math.hypot(b0.x - a0.x, b0.y - a0.y);
  const d1 = Math.hypot(b1.x - a1.x, b1.y - a1.y);
  if (d0 < 1) return p;
  const r0 = Math.atan2(b0.y - a0.y, b0.x - a0.x);
  const r1 = Math.atan2(b1.y - a1.y, b1.x - a1.x);
  return tidy({ ...p, size: p.size * (d1 / d0), angle: p.angle + ((r1 - r0) * 180) / Math.PI });
}

/** The photo fitted inside a box (contain), centred: where to draw it. */
export function fitInside(w: number, h: number, boxW: number, boxH: number): { x: number; y: number; w: number; h: number } {
  if (!(w > 0 && h > 0 && boxW > 0 && boxH > 0)) return { x: 0, y: 0, w: 0, h: 0 };
  const k = Math.min(boxW / w, boxH / h);
  return { x: (boxW - w * k) / 2, y: (boxH - h * k) / 2, w: w * k, h: h * k };
}
