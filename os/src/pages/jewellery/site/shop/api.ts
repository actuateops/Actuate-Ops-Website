// The shop website's calls (shared/products/jewellery/shop.ts has every
// shape) and the bag, kept in localStorage per website (ids only: the
// prices always come from POST quote). Checkout reads its own 409 body
// (the new quote when the price changed or a piece went), so it calls
// fetch itself; everything else goes through src/lib/api.ts.

import { useQuery } from "@tanstack/react-query";
import { useCallback, useSyncExternalStore } from "react";
import type { ShopCheckoutProblem, ShopCheckoutRequest, ShopCheckoutResponse, ShopInfo, ShopMeOrders, ShopOrderStatus, ShopPayAgainResponse, ShopPieceDetail, ShopPieceList, ShopPieceQuery, ShopQuote, ShopRazorpayVerifyRequest, ShopReturnResponse } from "../../../../../shared/products/jewellery/shop.ts";
import { api, ApiError, get, post, upload } from "../../../../lib/api.ts";
import { useSiteDataMaybe } from "../../../../site/data.tsx";
import type { SiteData } from "../../../../site/registry.ts";
import { addToBag, bagKey, EMPTY_BAG, piecesQuery, quoteBody, readBag, removeFromBag, type Bag } from "./logic.ts";

const BASE = "/public/site/jewellery/shop";
const final = (e: unknown) => e instanceof ApiError && [400, 403, 404, 409, 410, 429].includes(e.status);

// ---------- Reading the shop ----------

export const SHOP_INFO_KEY = ["shop", "info"] as const;

/** GET …/shop: on or off, selling, the filters, delivery, collection, returns, the seller. A switched-off module answers { on: false }. */
export function useShopInfo() {
  return useQuery({ queryKey: SHOP_INFO_KEY, queryFn: () => get<ShopInfo>(BASE), staleTime: 60_000, retry: (n, e) => n < 2 && !final(e) });
}

/** The shop when it's open and has its details: null while loading or off. */
export const openShop = (info: ShopInfo | undefined) => (info?.on ? info : null);

export function useShopPieces(q: ShopPieceQuery, enabled = true) {
  const qs = piecesQuery(q);
  return useQuery({ queryKey: ["shop", "pieces", qs], queryFn: () => get<ShopPieceList>(`${BASE}/pieces${qs}`), enabled, staleTime: 30_000, placeholderData: (prev) => prev, retry: (n, e) => n < 1 && !final(e) });
}

export function useShopPiece(id: string | null) {
  return useQuery({ queryKey: ["shop", "piece", id], queryFn: () => get<ShopPieceDetail>(`${BASE}/pieces/${encodeURIComponent(id!)}`), enabled: !!id, staleTime: 30_000, retry: (n, e) => n < 1 && !final(e) });
}

/** The bag priced by the Worker (POST quote), again whenever the bag or its delivery changes. */
export function useQuote(bag: Bag) {
  const body = quoteBody(bag);
  return useQuery({
    queryKey: ["shop", "quote", body],
    queryFn: () => post<ShopQuote>(`${BASE}/quote`, body),
    enabled: bag.ids.length > 0,
    staleTime: 15_000,
    placeholderData: (prev) => prev,
    retry: (n, e) => n < 1 && !final(e),
  });
}

// ---------- Checkout and payment ----------

export type CheckoutOutcome = { ok: true; res: ShopCheckoutResponse } | { ok: false; problem: ShopCheckoutProblem };

/** Places the order. A 409 (the price changed, or a piece went) comes back with the new quote; any other error throws an ApiError. */
export async function placeOrder(b: ShopCheckoutRequest): Promise<CheckoutOutcome> {
  let res: Response;
  try {
    res = await fetch(`/api${BASE}/checkout`, { method: "POST", credentials: "same-origin", headers: { accept: "application/json", "content-type": "application/json" }, body: JSON.stringify(b) });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check the connection and try again.");
  }
  const body = (await res.json().catch(() => ({}))) as Partial<ShopCheckoutResponse & ShopCheckoutProblem & { field: string | null }>;
  if (res.ok) return { ok: true, res: body as ShopCheckoutResponse };
  if (res.status === 409 && body.quote && (body.code === "price_changed" || body.code === "unavailable")) return { ok: false, problem: body as ShopCheckoutProblem };
  throw new ApiError(res.status, body.error || `Something went wrong (${res.status}).`, body.field ?? null);
}

const orderPath = (token: string) => `${BASE}/orders/${encodeURIComponent(token)}`;
export const orderKey = (token: string) => ["shop", "order", token] as const;

export function useShopOrder(token: string) {
  return useQuery({ queryKey: orderKey(token), queryFn: () => get<ShopOrderStatus>(orderPath(token)), staleTime: 15_000, refetchInterval: 60_000, retry: (n, e) => n < 1 && !final(e) });
}

export const payAgain = (token: string) => post<ShopPayAgainResponse>(`${orderPath(token)}/pay`, {});
export const testPay = (token: string, outcome: "paid" | "failed") => post<ShopOrderStatus>(`${orderPath(token)}/test-pay`, { outcome });
export const verifyRazorpay = (token: string, b: ShopRazorpayVerifyRequest) => post<ShopOrderStatus>(`${orderPath(token)}/razorpay`, b);

// ---------- The customer's own page ----------

export const meOrdersKey = (token: string) => ["shop", "me", token] as const;

export function useMeShopOrders(token: string) {
  return useQuery({ queryKey: meOrdersKey(token), queryFn: () => get<ShopMeOrders>(`/public/me/${encodeURIComponent(token)}/jewellery/shop/orders`), staleTime: 60_000, retry: (n, e) => n < 1 && !final(e) });
}

/** Asks to return or exchange pieces, with up to three photos (multipart) or none (JSON). */
export function askReturn(token: string, b: { order_id: string; kind: "return" | "exchange"; reason: string; note: string; piece_ids: string[] }, photos: File[]): Promise<ShopReturnResponse> {
  const path = `/public/me/${encodeURIComponent(token)}/jewellery/shop/returns`;
  if (!photos.length) return post<ShopReturnResponse>(path, b);
  const fd = new FormData();
  fd.set("order_id", b.order_id);
  fd.set("kind", b.kind);
  fd.set("reason", b.reason);
  fd.set("note", b.note);
  fd.set("piece_ids", JSON.stringify(b.piece_ids));
  for (const f of photos) fd.append("photo", f);
  return upload<ShopReturnResponse>(path, fd);
}

export { api };

// ---------- The bag ----------

const listeners = new Set<() => void>();
const cache = new Map<string, { raw: string | null; bag: Bag }>();
/** Where the bag lives when the browser blocks storage (private modes): this page only. */
const memory = new Map<string, string>();

function read(key: string): Bag {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    // storage blocked: the bag lives for this page only
    raw = memory.get(key) ?? null;
  }
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.bag;
  const bag = readBag(raw);
  cache.set(key, { raw, bag });
  return bag;
}

function write(key: string, bag: Bag) {
  const raw = JSON.stringify(bag);
  try {
    localStorage.setItem(key, raw);
  } catch {
    memory.set(key, raw);
  }
  for (const l of listeners) l();
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (!e.key || e.key.startsWith("shop-bag:")) l();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

/** The bag's key for this website: its own address, else its brand (previews). */
export const siteBagKey = (x: SiteData | null) => bagKey(x?.site.site.host || x?.site.brand.name || (typeof location === "object" ? location.host : ""));

export interface BagApi {
  bag: Bag;
  count: number;
  has: (id: string) => boolean;
  /** False when the bag already has ten pieces. */
  add: (id: string) => boolean;
  remove: (id: string) => void;
  set: (patch: Partial<Bag>) => void;
  clear: () => void;
}

/** The visitor's bag on this website, the same on every screen and tab. */
export function useBag(): BagApi {
  const x = useSiteDataMaybe();
  const key = siteBagKey(x);
  const bag = useSyncExternalStore(subscribe, () => read(key), () => EMPTY_BAG);
  const add = useCallback(
    (id: string) => {
      const out = addToBag(read(key), id);
      if (!out.full) write(key, out.bag);
      return !out.full;
    },
    [key],
  );
  const remove = useCallback((id: string) => write(key, removeFromBag(read(key), id)), [key]);
  const set = useCallback((patch: Partial<Bag>) => write(key, { ...read(key), ...patch }), [key]);
  const clear = useCallback(() => write(key, { ...read(key), ids: [] }), [key]);
  return { bag, count: bag.ids.length, has: (id) => bag.ids.includes(id), add, remove, set, clear };
}
