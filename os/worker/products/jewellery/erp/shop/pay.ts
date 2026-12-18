// Payments for the online shop, through one of two gateways:
//
// - "razorpay", when RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are set: an
//   order is made through Razorpay's REST API (POST /v1/orders, amount in
//   paise, receipt = our order number), the website opens Razorpay Checkout
//   with it, and the payment is confirmed two ways, whichever comes first:
//   the checkout's signature (HMAC-SHA256 of "order_id|payment_id" with the
//   key secret) and the webhook (HMAC-SHA256 of the raw body with
//   RAZORPAY_WEBHOOK_SECRET, in X-Razorpay-Signature).
// - "test", when there are no keys: the website shows a test payment step,
//   clearly labelled as one, that succeeds or fails on request. It works
//   only on an install without Razorpay keys.
//
// No card or bank details ever reach this server: only the gateway's
// references and the payment's state are kept, in the order's `payment`.

import type { Env } from "../../../../env.ts";
import { hmac, HttpError, sameText } from "../../../../http.ts";
import type { ShopGateway } from "../../../../../shared/products/jewellery/shop.ts";

const API = "https://api.razorpay.com/v1";

export const razorpayOn = (env: Env) => !!(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
export const gatewayOf = (env: Env): ShopGateway => (razorpayOn(env) ? "razorpay" : "test");

const auth = (env: Env) => `Basic ${btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`)}`;

async function call<T>(env: Env, method: "GET" | "POST", path: string, json?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, { method, headers: { authorization: auth(env), ...(json ? { "content-type": "application/json" } : {}) }, body: json ? JSON.stringify(json) : undefined, signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new HttpError(502, "We couldn't reach the payment gateway. Please try again in a moment.");
  }
  const out = (await res.json().catch(() => ({}))) as T & { error?: { description?: string } };
  if (!res.ok) {
    console.error("razorpay", path, res.status, out.error?.description ?? "");
    throw new HttpError(502, "The payment gateway didn't accept that. Please try again in a moment.");
  }
  return out;
}

export interface RazorpayOrder {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
}

export interface RazorpayPayment {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  /** created, authorized, captured, refunded, failed */
  status: string;
  /** card, upi, netbanking, wallet, emi... */
  method: string;
}

/** A Razorpay order for the amount (paise), with our order number as the receipt (40 characters at most). */
export function razorpayOrder(env: Env, o: { amount: number; receipt: string; notes: Record<string, string> }): Promise<RazorpayOrder> {
  return call<RazorpayOrder>(env, "POST", "/orders", { amount: o.amount, currency: "INR", receipt: o.receipt.slice(0, 40), notes: o.notes });
}

export const razorpayPayment = (env: Env, id: string) => call<RazorpayPayment>(env, "GET", `/payments/${encodeURIComponent(id)}`);

/** Captures an authorised payment (when the account doesn't capture on its own). */
export const razorpayCapture = (env: Env, id: string, amount: number) => call<RazorpayPayment>(env, "POST", `/payments/${encodeURIComponent(id)}/capture`, { amount, currency: "INR" });

/** Razorpay Checkout's signature: HMAC-SHA256 of "order_id|payment_id" with the key secret, hex. */
export async function checkoutSignatureOk(secret: string, orderId: string, paymentId: string, signature: string): Promise<boolean> {
  if (!secret || !orderId || !paymentId || !/^[0-9a-f]{64}$/i.test(signature)) return false;
  return sameText(await hmac(secret, `${orderId}|${paymentId}`), signature.toLowerCase());
}

/** A webhook's signature: HMAC-SHA256 of the raw body with the webhook secret, hex, in X-Razorpay-Signature. */
export async function webhookSignatureOk(secret: string | undefined, raw: string, header: string | null): Promise<boolean> {
  if (!secret || !header || !/^[0-9a-f]{64}$/i.test(header)) return false;
  return sameText(await hmac(secret, raw), header.toLowerCase());
}

/** The bill's way of paying, from the gateway's method (the actual method is kept on the order). */
export const payMode = (method: string) => (method === "upi" || method === "test" ? "upi" : method === "netbanking" ? "bank" : "card");

/** "UPI", "card", "net banking", for people to read. */
export const methodWords = (method: string) => ({ upi: "UPI", card: "card", netbanking: "net banking", wallet: "a wallet", emi: "EMI", paylater: "pay later", test: "a test payment" })[method] ?? (method || "online");
