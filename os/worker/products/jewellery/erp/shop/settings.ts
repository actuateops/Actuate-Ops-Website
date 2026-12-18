// The online shop's settings (Settings → Online shop, key "jewellery_shop"):
// selling on or off, delivery and its charge, where it delivers, collection
// from the store, how long pieces are held while a buyer pays, the return
// and exchange windows, the policies and the grievance officer. The seller's
// own details (name, address, GSTIN) come from the business settings.

import { normalisePhone } from "../../../../../shared/schema.ts";
import type { ShopSettings } from "../../../../../shared/products/jewellery/shop.ts";
import { getSetting } from "../../../../db.ts";
import type { Env } from "../../../../env.ts";
import { bad, settingText } from "../../../../http.ts";

export const SHOP_KEY = "jewellery_shop";

export const RETURN_POLICY =
  "You can return a piece bought online within the return window, counted from the day it's delivered or collected, for a full refund to the way you paid. Tell us first from your page (the link on your WhatsApp), with the reason and a photo if it's damaged; we reply within a day. Send or bring it back unworn, with its box, tags, certificate and bill. We check its weight and hallmark when it comes back, then refund within 7 working days. Pieces made or altered to order, and pieces resized at your request, can't be returned. Exchanges work the same way: choose another piece, and pay or get back the difference at that day's rates.";

export const SHIPPING_POLICY =
  "We pack and send paid orders within 2 working days, with a tracked courier, fully insured until it's in your hands. Delivery takes 2 to 7 working days depending on the city. The parcel is plain, and needs the buyer's signature and a photo ID on delivery. Don't accept a parcel that's been opened or tampered with; refuse it and call us. If you choose to collect from the store, we tell you on WhatsApp when it's ready; bring a photo ID.";

export const DEFAULT_SHOP: ShopSettings = {
  selling: true,
  delivery_charge: 0,
  free_delivery_above: null,
  insured_note: "Every parcel is fully insured, tracked and needs a signature on delivery.",
  delivery_area: "india",
  delivery_pins: [],
  pickup: true,
  hold_minutes: 15,
  return_days: 7,
  exchange_days: 15,
  return_policy: RETURN_POLICY,
  shipping_policy: SHIPPING_POLICY,
  grievance: { name: "", email: "", phone: "" },
};

const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;

export async function shopSettingsOf(env: Env): Promise<ShopSettings> {
  const s = await getSetting<ShopSettings>(env.DB, SHOP_KEY, DEFAULT_SHOP);
  return { ...DEFAULT_SHOP, ...s, grievance: { ...DEFAULT_SHOP.grievance, ...(s.grievance ?? {}) }, delivery_pins: Array.isArray(s.delivery_pins) ? s.delivery_pins : [] };
}

const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

function paise(v: unknown, label: string, max: number, field: string): number {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n > max) throw bad(`${label} must be whole paise, from 0 up to ${max / 100} rupees.`, field);
  return n;
}

function whole(v: unknown, label: string, lo: number, hi: number, field: string): number {
  const n = Number(v);
  if (!Number.isInteger(n) || n < lo || n > hi) throw bad(`${label} must be a whole number from ${lo} to ${hi}.`, field);
  return n;
}

/** Checks what Settings → Online shop saves; anything not sent keeps its default. */
export function validateShop(v: Record<string, unknown>): ShopSettings {
  const d = DEFAULT_SHOP;
  const area = v.delivery_area === undefined ? d.delivery_area : v.delivery_area;
  if (area !== "india" && area !== "pins") throw bad("Choose where you deliver: anywhere in India, or only to some PIN codes.", "delivery_area");
  const rawPins = v.delivery_pins === undefined ? d.delivery_pins : v.delivery_pins;
  const list = Array.isArray(rawPins) ? rawPins : typeof rawPins === "string" ? rawPins.split(/[\s,]+/) : null;
  if (!list) throw bad("List the PIN codes you deliver to, separated by commas.", "delivery_pins");
  const pins = [...new Set(list.map((p) => String(p).trim()).filter(Boolean))];
  if (pins.length > 200) throw bad("200 PIN code prefixes at most.", "delivery_pins");
  const wrong = pins.find((p) => !/^[1-8]\d{0,5}$/.test(p));
  if (wrong) throw bad(`"${wrong.slice(0, 10)}" isn't a PIN code or the start of one: use 1 to 6 digits, like 500 or 500034.`, "delivery_pins");
  if (area === "pins" && !pins.length) throw bad("Add at least one PIN code (or its first digits), or deliver anywhere in India.", "delivery_pins");
  const freeRaw = v.free_delivery_above === undefined ? d.free_delivery_above : v.free_delivery_above;
  const free = freeRaw === null || freeRaw === "" || freeRaw === 0 ? null : paise(freeRaw, "Free delivery above", 1e10, "free_delivery_above");
  const g = obj(v.grievance ?? d.grievance);
  const email = settingText(g.email, 120, "The grievance officer's email");
  if (email && !EMAIL.test(email)) throw bad("The grievance officer's email doesn't look right.", "grievance");
  const phoneRaw = settingText(g.phone, 20, "The grievance officer's phone");
  const phone = phoneRaw ? normalisePhone(phoneRaw) : "";
  if (phone === null) throw bad("The grievance officer's phone number doesn't look right.", "grievance");
  const policy = (x: unknown, fallback: string, label: string) => settingText(x === undefined ? fallback : x, 4000, label) || fallback;
  return {
    selling: v.selling === undefined ? d.selling : v.selling === true,
    delivery_charge: paise(v.delivery_charge ?? d.delivery_charge, "The delivery charge", 10_000_000, "delivery_charge"),
    free_delivery_above: free,
    insured_note: settingText(v.insured_note ?? d.insured_note, 300, "The line about insured delivery") || d.insured_note,
    delivery_area: area,
    delivery_pins: pins,
    pickup: v.pickup === undefined ? d.pickup : v.pickup === true,
    hold_minutes: whole(v.hold_minutes ?? d.hold_minutes, "Minutes to hold pieces while a buyer pays", 5, 60, "hold_minutes"),
    return_days: whole(v.return_days ?? d.return_days, "Days to ask for a return", 0, 30, "return_days"),
    exchange_days: whole(v.exchange_days ?? d.exchange_days, "Days to ask for an exchange", 0, 60, "exchange_days"),
    return_policy: policy(v.return_policy, d.return_policy, "The return policy"),
    shipping_policy: policy(v.shipping_policy, d.shipping_policy, "The shipping policy"),
    grievance: { name: settingText(g.name, 80, "The grievance officer's name"), email, phone: phone ?? "" },
  };
}
