// The online shop's demo data, made after the studio's own: 22 pieces
// across the categories put on the online shop, and eight online orders
// over the last month, one in each state (one waiting for payment with its
// pieces held, two paid to pack, one shipped with tracking, one ready to
// collect, two delivered, one cancelled when its hold ran out), with their
// bills and payments, and one return request. Prices are the calculator's
// at the rates of the day each order was placed. Existing records only
// change where an order needs them to: pieces put on the shop, held,
// or sold.

import type { Rec } from "../../../../../shared/schema.ts";
import { addDays, weekdayOf } from "../../../../../shared/dates.ts";
import { invoiceTotals } from "../../../../../shared/invoice.ts";
import { createRec, getSetting, listAll, setSetting, updateRec } from "../../../../db.ts";
import { nowOf } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import { uid } from "../../../../http.ts";
import { queueItem } from "../../../../messaging.ts";
import { rng, stamp } from "../../../../seed/kit.ts";
import { day, netOf, pricePiece, settingsOf, type Cust, type Piece } from "../../core.ts";
import { rowsFor, saleData } from "../../money.ts";
import { rateAt } from "../../seed.ts";
import { mainStoreId, pickupStores, shopCtx } from "./catalogue.ts";
import { plusMinutes, type OrderLine, type ShopOrder } from "./orders.ts";
import { DEFAULT_SHOP, SHOP_KEY } from "./settings.ts";

/** Pieces put on the online shop: none that the studio's own demo bills, holds or sells. */
const ON_SHOP = [
  "Kids' gold studs",
  "Kids' name ring",
  "Gold signet ring",
  "Silver chain",
  "Silver baby bangles",
  "Oxidised silver jhumkas",
  "Evil eye pendant",
  "Lakshmi coin pendant",
  "Pearl and gold short necklace",
  "Minimal gold choker",
  "Temple jhumkas with rubies",
  "Chandbalis with pearls",
  "Diamond huggies",
  "Emerald halo ring",
  "Floral cocktail ring",
  "Men's plain band",
  "Enamel peacock kada",
  "Gold link bracelet",
  "Ball chain, 16 inch",
  "Diamond mangalsutra",
  "Silver Lakshmi idol",
  "Diamond nose pin",
];

interface Buyer {
  existing?: string;
  name: string;
  email?: string;
  pan?: string;
  address: string;
  pincode: string;
}

interface Spec {
  buyer: Buyer;
  pieces: string[];
  delivery: "ship" | "pickup";
  /** Days from today it was placed, and the time. */
  placed: number;
  time: string;
  status: ShopOrder["status"];
  /** Days from today each step happened. */
  steps: Partial<Record<"packed" | "shipped" | "ready" | "delivered" | "collected", number>>;
  courier?: [string, string, string];
}

const SPECS: Spec[] = [
  { buyer: { existing: "Kavya Rao", name: "Kavya Rao", address: "Flat 402, Prestige Shantiniketan, Whitefield, Bengaluru", pincode: "560048" }, pieces: ["Diamond huggies"], delivery: "ship", placed: -26, time: "21:14", status: "delivered", steps: { packed: -25, shipped: -25, delivered: -22 }, courier: ["Blue Dart", "BD7712094563", "https://www.bluedart.com/tracking"] },
  { buyer: { name: "Rekha Iyer", email: "rekha.iyer@example.com", address: "12, 3rd Cross, Malleswaram, Bengaluru", pincode: "560003" }, pieces: ["Gold link bracelet"], delivery: "ship", placed: -15, time: "13:02", status: "cancelled", steps: {} },
  { buyer: { name: "Ishita Bose", email: "ishita.bose@example.com", address: "B-14, Sea Breeze, Carter Road, Bandra West, Mumbai", pincode: "400050" }, pieces: ["Emerald halo ring"], delivery: "ship", placed: -9, time: "22:40", status: "delivered", steps: { packed: -8, shipped: -7, delivered: -3 }, courier: ["Delhivery", "DLV1408833271", "https://www.delhivery.com/track"] },
  { buyer: { name: "Anita Deshmukh", email: "anita.d@example.com", address: "7, Lane 5, Koregaon Park, Pune", pincode: "411001" }, pieces: ["Temple jhumkas with rubies"], delivery: "ship", placed: -6, time: "11:25", status: "shipped", steps: { packed: -5, shipped: -4 }, courier: ["Blue Dart", "BD7712311802", "https://www.bluedart.com/tracking"] },
  { buyer: { existing: "Divya Sharma", name: "Divya Sharma", address: "", pincode: "" }, pieces: ["Ball chain, 16 inch"], delivery: "pickup", placed: -3, time: "19:48", status: "ready_pickup", steps: { packed: -2, ready: -1 } },
  { buyer: { name: "Priya Menon", email: "priya.menon@example.com", pan: "ABQPM4417K", address: "Thekkath House, Panampilly Nagar, Kochi", pincode: "682036" }, pieces: ["Pearl and gold short necklace"], delivery: "ship", placed: -1, time: "20:05", status: "paid", steps: {} },
  { buyer: { name: "Sana Rizvi", email: "sana.rizvi@example.com", address: "Flat 3B, Lake View Apartments, Road No. 12, Banjara Hills, Hyderabad", pincode: "500034" }, pieces: ["Silver Lakshmi idol", "Evil eye pendant"], delivery: "ship", placed: 0, time: "", status: "paid", steps: {} },
  { buyer: { name: "Meenakshi Pillai", address: "22, Bazullah Road, T. Nagar, Chennai", pincode: "600017" }, pieces: ["Floral cocktail ring"], delivery: "ship", placed: 0, time: "", status: "pending_payment", steps: {} },
];

export async function seedShop(env: Env): Promise<void> {
  const r = rng(20_261_205);
  const now = nowOf(env);
  const today = now.date;
  const d = (n: number) => addDays(today, n);
  const s = await settingsOf(env);
  // The demo's shop: free insured delivery anywhere in India, collection from the store, a named grievance officer.
  await setSetting(env.DB, SHOP_KEY, { ...DEFAULT_SHOP, grievance: { name: "Nandini Reddy", email: "hello@kanak.example", phone: "+919000000600" } });
  // Confirmations and shipping updates go out on their own in the demo.
  const ai = await getSetting<{ modes: Record<string, string> }>(env.DB, "ai", { modes: {} });
  if (!ai.modes?.shop) await setSetting(env.DB, "ai", { ...ai, modes: { ...(ai.modes ?? {}), shop: "auto" } });

  const pieces = await listAll<Piece>(env.DB, "piece", { status: ["in_stock"] });
  const byName = new Map(pieces.map((p) => [p.data.name, p]));
  for (const name of ON_SHOP) {
    const p = byName.get(name);
    if (p) await updateRec(env.DB, "piece", p.id, { on_shop: true }, { quiet: true });
  }
  const customers = await listAll<Cust>(env.DB, "customer", {});
  const ctx = await shopCtx(env);
  const mainStore = await mainStoreId(env);
  const pickup = (await pickupStores(env, ctx))[0]!;
  const ins = env.DB.prepare("INSERT INTO audit (id, at, user_id, action, entity, entity_id, summary) VALUES (?, ?, ?, ?, ?, ?, ?)");
  const audit = (n: number, time: string, by: string | null, what: string, id: string, text: string, entity = "shoporder") => ins.bind(uid("a_"), stamp(d(n), time), by, `shop:${what}`, entity, id, text).run();
  let phoneNo = 1;

  for (const spec of SPECS) {
    // The buyer: a customer already, or a new one from the website.
    let buyer: Rec<Cust> | undefined = spec.buyer.existing ? customers.find((c) => c.data.name === spec.buyer.existing) : undefined;
    if (!buyer) {
      const phone = `+91900007720${String(phoneNo++).padStart(1, "0")}`;
      buyer = await createRec<Cust>(env.DB, "customer", { name: spec.buyer.name, phone, email: spec.buyer.email ?? "", pan: spec.buyer.pan ?? "", form60: false, address: `${spec.buyer.address} ${spec.buyer.pincode}`.trim(), language: "en", source: "website", notes: "First bought on the website." }, { quiet: true });
    }
    const placedAt = spec.placed === 0 ? (spec.status === "pending_payment" ? plusMinutes(now.at, -4) : plusMinutes(now.at, -95)) : `${d(spec.placed)}T${spec.time}`;
    const placedDay = placedAt.slice(0, 10);
    const placedN = spec.placed;
    // The rates of the day (the studio is closed on Mondays: Sunday's stand).
    const rateN = placedN < 0 && weekdayOf(d(placedN)) === 1 ? placedN - 1 : placedN;
    const rates = rateAt(rateN);
    const lines: OrderLine[] = [];
    const recs: Rec<Piece>[] = [];
    for (const name of spec.pieces) {
      const p = byName.get(name);
      if (!p) continue;
      const b = pricePiece(s, p.data, rates);
      recs.push(p);
      lines.push({ piece_id: p.id, tag: p.data.tag, name: p.data.name, category: p.data.category, purity: p.data.purity, net: netOf(p.data), photo: p.data.photo ?? "", price: invoiceTotals(rowsFor("s_seed", name, b)).total, breakdown: b });
    }
    if (!lines.length) continue;
    const pieceRows = lines.flatMap((l) => rowsFor("s_seed", l.name, l.breakdown));
    const totals = invoiceTotals(pieceRows);
    const paid = !["pending_payment", "cancelled"].includes(spec.status);
    const ref = `test_pay_${r.digits(10)}`;
    const holdUntil = spec.status === "pending_payment" ? plusMinutes(placedAt, 15) : spec.status === "cancelled" ? plusMinutes(placedAt, 15) : "";
    const order = await createRec<ShopOrder>(
      env.DB,
      "shoporder",
      {
        customer_id: buyer.id,
        name: buyer.data.name,
        phone: buyer.data.phone,
        email: buyer.data.email ?? "",
        delivery: spec.delivery,
        address: spec.delivery === "ship" ? spec.buyer.address : "",
        pincode: spec.delivery === "ship" ? spec.buyer.pincode : "",
        branch_id: spec.delivery === "pickup" ? (pickup.id === "studio" ? "" : pickup.id) : mainStore,
        pan: spec.buyer.pan ?? "",
        lines,
        rates: { date: placedN === 0 ? today : d(rateN), set_at: stamp(placedN === 0 ? today : d(rateN), "10:40"), rates: Object.fromEntries([...new Set(lines.map((l) => l.purity))].map((k) => [k, rates[k]])), gst: s.gst.jewellery },
        subtotal: totals.subtotal,
        tax: totals.tax,
        shipping: 0,
        total: totals.total,
        payment: { gateway: "test", order_ref: `test_${uid("o_").slice(2, 14)}`, payment_ref: paid ? ref : "", state: paid ? "paid" : "created", at: paid ? stamp(placedDay, placedAt.slice(11, 16)) : "", method: paid ? "test" : "", attempts: 0, refunds: [] },
        placed_at: placedAt,
        placed_on: placedDay,
        hold_until: paid ? "" : holdUntil,
        courier: spec.courier?.[0] ?? "",
        awb: spec.status === "shipped" || spec.status === "delivered" ? (spec.courier?.[1] ?? "") : "",
        tracking_url: spec.status === "shipped" || spec.status === "delivered" ? (spec.courier?.[2] ?? "") : "",
        status: spec.status,
      },
      { today: placedDay, quiet: true },
    );
    const placedTime = placedAt.slice(11, 16);
    await audit(placedN, placedTime, null, "placed", order.id, `Placed on the website by ${buyer.data.name}: ${lines.length === 1 ? lines[0]!.name : `${lines.length} pieces`}. Held for 15 minutes while they pay.`);
    if (spec.status === "pending_payment") {
      for (const p of recs) await updateRec(env.DB, "piece", p.id, { status: "reserved", reserved_for: buyer.id, reserved_name: buyer.data.name }, { quiet: true });
      continue;
    }
    if (spec.status === "cancelled") {
      await audit(placedN, holdUntil.slice(11, 16), null, "payment_failed", order.id, "A payment didn't go through: the bank declined it.");
      await audit(placedN, holdUntil.slice(11, 16), null, "expired", order.id, "Not paid in time, so the pieces went back in stock.");
      continue;
    }
    // Paid: the bill, issued that day with the payment on it.
    const payTime = plusMinutes(placedAt, 3).slice(11, 16);
    await audit(placedN, payTime, null, "paid", order.id, `Paid by a test payment: ${ref}.`);
    const rows = [];
    const sales: { id: string; data: Record<string, unknown> }[] = [];
    for (const l of lines) {
      const sid = uid("s_");
      const desc = `${l.name} (${l.tag})`;
      rows.push(...rowsFor(sid, desc, l.breakdown));
      sales.push({ id: sid, data: saleData(l.breakdown, { invoice_id: "", date: placedDay, customer: buyer, customer_name: buyer.data.name, source: "piece", piece_id: l.piece_id, desc, category: l.category }) as Record<string, unknown> });
    }
    const inv = await createRec(env.DB, "invoice", { party_entity: "customer", party_id: buyer.id, party_name: buyer.data.name, party_phone: buyer.data.phone, party_address: spec.delivery === "ship" ? `${spec.buyer.address} ${spec.buyer.pincode}` : buyer.data.address, party_gstin: "", link_id: order.id, date: placedDay, due_date: placedDay, items: rows, discount: 0, notes: `Online order ${order.data.number}, paid by a test payment, reference ${ref}.`, paid: totals.total, status: "paid" }, { quiet: true });
    for (const x of sales) await createRec(env.DB, "sale", { ...x.data, invoice_id: inv.id }, { id: x.id, quiet: true });
    await createRec(env.DB, "payment", { invoice_id: inv.id, party_id: buyer.id, party_name: buyer.data.name, date: placedDay, amount: totals.total, mode: "upi", reference: ref, note: `Paid online for ${order.data.number} (test)` }, { quiet: true });
    await updateRec(env.DB, "shoporder", order.id, { invoice_id: inv.id }, { quiet: true });
    await audit(placedN, payTime, null, "billed", order.id, "Bill made and issued, with the payment on it.");
    const handed = spec.steps.delivered ?? spec.steps.collected;
    for (const p of recs) await updateRec(env.DB, "piece", p.id, handed !== undefined ? { status: "sold", sold_on: d(handed), reserved_for: buyer.id, reserved_name: buyer.data.name, invoice_id: inv.id } : { status: "reserved", reserved_for: buyer.id, reserved_name: buyer.data.name, invoice_id: inv.id }, { quiet: true });
    const by = "u_demo_sales";
    if (spec.steps.packed !== undefined) await audit(spec.steps.packed, "12:10", by, "packed", order.id, "Checked and packed with its bill.");
    if (spec.steps.shipped !== undefined) await audit(spec.steps.shipped, "16:30", by, "shipped", order.id, `Shipped with ${spec.courier![0]}, tracking number ${spec.courier![1]}.`);
    if (spec.steps.ready !== undefined) await audit(spec.steps.ready, "13:45", by, "ready", order.id, `Ready to collect from ${pickup.name}.`);
    if (spec.steps.delivered !== undefined) await audit(spec.steps.delivered, "15:20", by, "delivered", order.id, "The courier delivered it.");
    if (spec.status === "paid") {
      const pieceText = lines.map((l) => `${l.name} (${l.tag})`).join(", ");
      await queueItem(env.DB, { kind: "follow_up", title: `Pack and send: online order ${order.data.number} for ${buyer.data.name}`, detail: `${pieceText}. Paid. Insured delivery to ${spec.buyer.address}, ${spec.buyer.pincode}. Check each piece, its weight and HUID, pack it with the bill, then mark it shipped with the tracking number on the order.`, entity: "shoporder", entity_id: order.id, payload: { module: "shop", task: "pack" } });
    }
    // Ishita's ring looks different from the photos: she asked to return it yesterday.
    if (spec.buyer.name === "Ishita Bose") {
      const ask = await createRec(env.DB, "returnreq", { shoporder_id: order.id, order_number: order.data.number, customer_id: buyer.id, name: buyer.data.name, piece_ids: lines.map((l) => l.piece_id), kind: "return", reason: "look", note: "The emerald looks darker than in the photos, and the halo is smaller than I expected. It's unworn, with its box and certificate.", photos: [], asked_on: d(-1), refund: null, refund_ref: "", team_note: "", status: "requested" }, { today: d(-1), quiet: true });
      await audit(-1, "09:15", null, "return_asked", order.id, `${buyer.data.name} asked to return the ${lines[0]!.name}: looks different from the photos.`);
      await audit(-1, "09:15", null, "return_asked", ask.id, "Asked for on their page.", "returnreq");
      await queueItem(env.DB, { kind: "follow_up", title: `${buyer.data.name} asked to return the ${lines[0]!.name} (${order.data.number})`, detail: `Looks different from the photos. They wrote: "The emerald looks darker than in the photos, and the halo is smaller than I expected." The window ends on ${day(d(4), today)}. Approve or decline it on the request; they're told on WhatsApp.`, entity: "returnreq", entity_id: ask.id, payload: { module: "shop", task: "return" } });
    }
  }
}
