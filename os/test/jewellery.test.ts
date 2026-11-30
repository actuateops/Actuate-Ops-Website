import { beforeAll, describe, expect, it } from "vitest";
import { browser, makeEnv } from "./harness.ts";
import type { Boot, QueueItem } from "../shared/api.ts";
import type { Rec } from "../shared/schema.ts";
import { localNow } from "../shared/dates.ts";

const { env } = makeEnv("jewellery");
const b = browser(env);
const today = localNow("Asia/Kolkata").date;

type Data = Record<string, unknown>;
type Q = { items: (QueueItem & { draft?: string })[] };

const one = async <T = Data>(entity: string, q: string) => (await b.get<{ items: Rec<T>[] }>(`/api/r/${entity}?q=${encodeURIComponent(q)}`)).json.items[0]!;
const queue = async () => (await b.get<Q>("/api/queue")).json.items;
/** Every key anywhere in a JSON value. */
const keysIn = (v: unknown, out = new Set<string>()): Set<string> => {
  if (Array.isArray(v)) v.forEach((x) => keysIn(x, out));
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) (out.add(k), keysIn(x, out));
  return out;
};

describe("Jewellery OS demo", () => {
  let boot: Boot;
  beforeAll(async () => {
    boot = (await b.get<Boot>("/api/boot")).json;
    await b.as("owner");
  });

  it("seeds Kanak Jewellery Studio with today's rates, a month of history and its team", async () => {
    expect(boot.brand.name).toBe("Kanak Jewellery Studio");
    expect(boot.demoUsers?.map((u) => u.name)).toEqual(["Nandini Reddy", "Sameera Khan", "Arvind Chary", "Suresh Goud"]);
    const r = await b.get<{ set: boolean; card: { items: { purity: string; per_gram: { amount: number } }[] }; history: { date: string }[] }>("/api/jewellery/rates");
    expect(r.status, r.text).toBe(200);
    expect(r.json.set).toBe(true);
    expect(Object.fromEntries(r.json.card.items.map((i) => [i.purity, i.per_gram.amount]))).toEqual({ k24: 1_285_000, k22: 1_178_000, k18: 964_000, k14: 752_000, silver: 16_500, platinum: 415_000 });
    expect(r.json.history.length).toBeGreaterThan(20);
    expect(r.json.history[0]!.date).toBe(today);
  });

  it("shows the day on Today", async () => {
    const t = await b.get<{ rates: { set: boolean; warning: string | null }; orders: { waiting_approval: { title: string }[]; ready: unknown[] }; repairs: { open: number }; consultations: unknown[]; jobs: { overdue: unknown[]; metal_out: unknown[] }; money?: unknown }>("/api/jewellery/today");
    expect(t.status, t.text).toBe(200);
    expect(t.json.rates).toMatchObject({ set: true, warning: null });
    expect(t.json.orders.waiting_approval.map((o) => o.title)).toContain("Bridal set");
    expect(t.json.orders.ready.length).toBe(1);
    expect(t.json.repairs.open).toBeGreaterThanOrEqual(6);
    expect(t.json.consultations.length).toBeGreaterThanOrEqual(4);
    expect(t.json.jobs.overdue.length).toBe(1);
    expect(t.json.jobs.metal_out.length).toBeGreaterThan(0);
    expect(t.json.money).toBeTruthy();
    // The shared Today page reads the day's money at the top level.
    expect(t.json).toMatchObject({ collected: expect.any(Number), open_invoices: expect.any(Number), outstanding: expect.any(Number), week: { payments: expect.any(Number), amount: expect.any(Number) } });
  });

  it("prices the worked example at today's rate", async () => {
    const r = await b.post<{ breakdown: { total: number; about_label: string; gst: { label: string; tax: number }[] } }>("/api/jewellery/price", { purity: "k22", grams: 10, category: "chain" });
    expect(r.status, r.text).toBe(200);
    expect(r.json.breakdown.total).toBe(13_346_740);
    expect(r.json.breakdown.about_label).toBe("About ₹1,33,467");
    expect(r.json.breakdown.gst[0]).toMatchObject({ label: "GST 3% on ₹1,29,580", tax: 388_740 });
  });

  it("answers the sample WhatsApp chats through the pipeline", async () => {
    const items = await queue();
    const draft = (title: RegExp) => items.find((i) => title.test(i.title))?.draft ?? "";
    expect(draft(/^Prakash Rao asked for today's rates/)).toBe("Today's rates at Kanak Jewellery Studio, a gram: 24K ₹12,850, 22K ₹11,780, 18K ₹9,640, 14K ₹7,520, silver ₹165 and platinum ₹4,150. The studio sets them each morning.");
    expect(draft(/^Karthik Rao asked what/)).toBe("A 10 g 22K chain at 10% making, at today's rate: gold 10 × ₹11,780 = ₹1,17,800, making ₹11,780, and GST of ₹3,887.40 (3% on ₹1,29,580). About ₹1,33,467. The final price depends on the exact weight and design. Making for plain gold is 8 to 12%.");
    expect(draft(/^Divya Sharma asked about their gold ring/)).toMatch(/^Hi Divya, your gold ring with a ruby \(REP-0042\) is being resized by our craftsman, and will be ready by /);
    expect(draft(/^Farhan Ali asked about exchanging old gold/)).toMatch(/less 2% for melting: today that's about ₹11,544 a gram for 22K .* If your 25 g tests at 22K, that's about ₹2,88,610 towards a new piece/);
    expect(draft(/asked for today's rates/)).toBeTruthy();
    expect(items.some((i) => /^\+91 90000 99204 asked for today's rates/.test(i.title) && /^Kanak Jewellery Studio में आज का भाव/.test(i.draft ?? ""))).toBe(true);
    const design = items.find((i) => /^Design enquiry from Ritika Agarwal, with a photo/.test(i.title))!;
    expect(design.draft).toMatch(/We've noted 18K\. To start a brief, tell us your budget and the date you need it by\./);
    const enq = await b.get<Rec<{ kind: string; purity: string; photos: string[] }>>(`/api/r/enquiry/${design.entity_id}`);
    expect(enq.json.data).toMatchObject({ kind: "copy", purity: "k18" });
    expect(enq.json.data.photos.length).toBe(1);
    // Beside Divya's chat: her open repair, and no money.
    const convs = await b.get<{ items: { id: string; name: string }[] }>("/api/conversations");
    const divya = await b.get<{ about: { repairs: { number: string }[] } }>(`/api/conversations/${convs.json.items.find((c) => c.name === "Divya Sharma")!.id}`);
    expect(divya.json.about.repairs.map((r) => r.number)).toContain("REP-0042");
  });

  it("books a consultation from WhatsApp once the times offered are sent and one is picked", async () => {
    const phone = "+919000099301";
    const sim = await b.post<{ outcome: string }>("/api/simulate", { phone, name: "Lavanya Rao", text: "Can I book a design consultation?" });
    expect(sim.json.outcome).toBe("consult_offer");
    const offer = (await queue()).find((i) => i.title === "Offer Lavanya Rao a design consultation")!;
    expect(offer.draft).toMatch(/^Hi Lavanya, Nandini Reddy can meet you in the studio on .* Reply 1 or 2\.$/);
    expect((await b.post(`/api/queue/${offer.id}/approve`, {})).status).toBe(200);
    const pick = await b.post<{ outcome: string }>("/api/simulate", { phone, name: "Lavanya Rao", text: "1" });
    expect(pick.json.outcome).toBe("consult_book");
    const book = (await queue()).find((i) => /^Book Lavanya Rao a design consultation/.test(i.title))!;
    expect((await b.post(`/api/queue/${book.id}/approve`, {})).status).toBe(200);
    const c = await one<{ status: string; source: string }>("consultation", "Lavanya");
    expect(c.data).toMatchObject({ status: "booked", source: "whatsapp" });
  });

  it("keeps cost prices to the owner and accounts", async () => {
    const owner = await b.get<{ items: (Rec & { price: { total: number }; cost?: number | null })[]; total: number }>("/api/jewellery/pieces?limit=500");
    expect(owner.json.total).toBeGreaterThanOrEqual(55);
    expect(owner.json.items.every((p) => p.price.total > 0)).toBe(true);
    expect(owner.json.items.some((p) => typeof p.cost === "number")).toBe(true);
    await b.as("sales");
    const sales = await b.get<{ items: Data[] }>("/api/jewellery/pieces?limit=500");
    expect(keysIn(sales.json).has("cost")).toBe(false);
    expect((await b.get("/api/r/cost")).status).toBe(403);
    expect((await b.get("/api/r/craftsman")).status).toBe(403);
    const stock = await b.get<{ totals: Data }>("/api/jewellery/stock");
    expect(stock.status).toBe(200);
    expect(stock.json.totals).not.toHaveProperty("cost");
    // Sales prices pieces, so it gets the making charges.
    expect((await b.get<{ settings: Data }>("/api/jewellery/settings")).json.settings).toHaveProperty("making");
    await b.as("accounts");
    const acc = await b.get<{ totals: Data }>("/api/jewellery/stock");
    expect(acc.json.totals).toHaveProperty("cost");
    await b.as("owner");
  });

  it("shows the craftsmen their work with no money in it", async () => {
    await b.as("craftsman");
    const w = await b.get<{ orders: { id: string; title: string; stage: string }[]; repairs: unknown[]; jobs: { id: string; number: string }[]; balances: unknown[] }>("/api/jewellery/workshop");
    expect(w.status, w.text).toBe(200);
    const keys = keysIn(w.json);
    for (const k of ["quote", "labour", "price", "advance", "budget", "rate", "rates", "amount", "estimate", "cost", "paid"]) expect(keys.has(k), k).toBe(false);
    // Needs a person too: its drafted WhatsApp replies quote rates and prices.
    for (const path of ["/api/r/order", "/api/r/repair", "/api/r/job", "/api/r/invoice", "/api/jewellery/orders", "/api/billing/summary", "/api/jewellery/rates", "/api/queue"]) expect((await b.get(path)).status, path).toBe(403);
    // Repairs come without their quote, even the record's own amount.
    const repairs = await b.get<{ items: { amount: number | null }[] }>("/api/jewellery/repairs");
    expect(repairs.status, repairs.text).toBe(200);
    expect(repairs.json.items.length).toBeGreaterThan(0);
    expect(repairs.json.items.every((r) => r.amount === null)).toBe(true);
    expect(keysIn(repairs.json).has("quote")).toBe(false);
    // The studio's settings: the purities and hours the workshop needs, none of its pricing.
    const set = await b.get<{ settings: Data }>("/api/jewellery/settings");
    expect(set.status, set.text).toBe(200);
    expect(Object.keys(set.json.settings).sort()).toEqual(["consult", "hours", "order_weeks", "purities", "repair_days"]);
    const kavya = w.json.orders.find((o) => o.title === "Anniversary diamond bracelet")!;
    const moved = await b.post<{ order: Rec<{ stage: string }> }>(`/api/jewellery/orders/${kavya.id}/stage`, { stage: "setting" });
    expect(moved.status, moved.text).toBe(200);
    expect(moved.json.order.data.stage).toBe("setting");
    const job = w.json.jobs.find((j) => j.number === "JW-0101")!;
    const got = await b.post<Rec<{ labour: number | null; status: string }>>(`/api/jewellery/jobs/${job.id}/receive`, { received_weight: 16200 });
    expect(got.status, got.text).toBe(200);
    expect(got.json.data).toMatchObject({ status: "received", labour: null });
    // Metal and stones issued from the workshop: the response carries no labour and no stone values.
    const setters = (w.json as unknown as { craftsmen: { id: string; name: string }[] }).craftsmen.find((x) => x.name === "Hyderabad Stone Setters")!;
    const issued = await b.post<Rec<{ labour: number | null; stones: Record<string, unknown>[] }>>("/api/jewellery/jobs", { craftsman_id: setters.id, work: "setting", description: "Set two rubies in the bracelet's clasp", purity: "k22", metal_issued: 1500, stones: [{ type: "ruby", count: 2, carat: 0.4, value: 900_000, note: "" }], order_id: kavya.id });
    expect(issued.status, issued.text).toBe(201);
    expect(issued.json.data.labour).toBeNull();
    expect(issued.json.data.stones[0]).toMatchObject({ type: "ruby", count: 2 });
    expect(issued.json.data.stones[0]).not.toHaveProperty("value");
    await b.as("owner");
    const back = await b.get<Rec<{ labour: number }>>(`/api/r/job/${job.id}`);
    expect(back.json.data.labour).toBe(Math.round((16200 * 15000) / 1000));
  });

  it("knows who holds how much metal, by purity", async () => {
    const r = await b.get<{ items: { name: string; purities: { purity: string; out: number; short: number; total: number }[] }[] }>("/api/jewellery/balances");
    const by = (n: string) => r.json.items.find((x) => x.name === n)!;
    expect(by("Faisal Meenakari Works").purities).toEqual([expect.objectContaining({ purity: "k18", out: 5800, short: 0, total: 5800 })]);
    expect(by("Hyderabad Stone Setters").purities.map((p) => [p.purity, p.short])).toEqual([["k22", 157], ["k18", 37]]);
    expect(by("Lakshmi Polishing Works").purities.find((p) => p.purity === "k22")!.out).toBe(40600 + 44000);
  });

  it("lets Sneha approve her CAD design on its link, and the order moves to casting", async () => {
    const sneha = await one<{ stage: string; approval: string; design: { version: number; files: string[] } }>("order", "Bridal set");
    expect(sneha.data.design.files.length).toBe(2);
    const link = await b.get<{ link: string }>(`/api/jewellery/orders/${sneha.id}/approval-link`);
    const token = link.json.link.split("/p/approval/")[1]!;
    b.signOut();
    const page = await b.get<{ order: { stages: { key: string; label: string; state: string; date_label: string }[]; design: { files: { url: string }[]; version: number }; money: Data }; can_decide: boolean }>(`/api/public/jewellery/approval/${token}`);
    expect(page.status, page.text).toBe(200);
    expect(page.json.can_decide).toBe(true);
    expect(page.json.order.stages.find((s) => s.key === "approval")).toMatchObject({ label: "Your approval", state: "now", date_label: "Waiting for you" });
    expect(keysIn(page.json).has("cost")).toBe(false);
    const file = await b.get(page.json.order.design.files[0]!.url);
    expect(file.status).toBe(200);
    expect(file.headers.get("content-type")).toBe("image/png");
    expect((await b.get(`/api/public/jewellery/approval/${token.slice(0, -2)}00`)).status).toBe(404);
    expect((await b.post(`/api/public/jewellery/approval/${token}`, { decision: "approve", version: 2 })).status).toBe(400);
    expect((await b.post(`/api/public/jewellery/approval/${token}`, { decision: "approve", version: 1, name: "Sneha Reddy" })).status).toBe(409);
    const ok = await b.post<{ state: string; stage: string }>(`/api/public/jewellery/approval/${token}`, { decision: "approve", version: 2, name: "Sneha Reddy" });
    expect(ok.status, ok.text).toBe(200);
    expect(ok.json).toMatchObject({ state: "approved", stage: "casting" });
    await b.as("owner");
    expect((await queue()).some((i) => i.title === "Sneha Reddy approved the design for ORD-1114")).toBe(true);
  });

  it("asks for changes on the design, and sends the designer the note", async () => {
    const o = await one<{ stage: string }>("order", "Temple necklace from a photo");
    const files = await b.post<{ id: string }>("/api/files", (() => {
      const f = new FormData();
      f.set("file", new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], { type: "image/png" }), "temple-v1.png");
      f.set("entity", "order");
      f.set("entity_id", o.id);
      return f;
    })());
    expect(files.status, files.text).toBe(201);
    const sent = await b.post<{ order: Rec<{ stage: string; approval: string }>; link: string; sent: number }>(`/api/jewellery/orders/${o.id}/design`, { file_ids: [files.json.id], note: "Version 1", parts: [{ label: "Necklace", weight: 45000 }] });
    expect(sent.status, sent.text).toBe(200);
    expect(sent.json.order.data).toMatchObject({ stage: "approval", approval: "waiting" });
    expect(sent.json.sent).toBe(1);
    const token = sent.json.link.split("/p/approval/")[1]!;
    b.signOut();
    const changes = await b.post<{ state: string; stage: string }>(`/api/public/jewellery/approval/${token}`, { decision: "changes", version: 1, note: "Could the pendant be a little smaller?" });
    expect(changes.json).toMatchObject({ state: "changes", stage: "cad" });
    await b.as("owner");
    expect((await queue()).some((i) => /asked for changes to the temple necklace from a photo design/.test(i.title) && /a little smaller/.test(i.detail))).toBe(true);
  });

  it("locks the rate with the first advance, and bills the final weight at it, with the PAN check", async () => {
    const o = await one<{ rate_locked: number | null; customer_id: string }>("order", "Polki earrings for her sangeet");
    expect(o.data.rate_locked).toBeNull();
    const pay = await b.post<{ locked: boolean; order: Rec<{ rate_locked: number; rate_locked_on: string }> }>(`/api/jewellery/orders/${o.id}/payments`, { amount: 8_000_000, mode: "upi", reference: "UPI123" });
    expect(pay.status, pay.text).toBe(201);
    expect(pay.json.locked).toBe(true);
    expect(pay.json.order.data).toMatchObject({ rate_locked: 1_178_000, rate_locked_on: today });
    // Tomorrow's rates move; the order keeps its locked rate.
    const moved = await b.put("/api/jewellery/rates", { k24: 1_300_000, k22: 1_192_000, k18: 975_000, k14: 760_000, silver: 16_600, platinum: 416_000 });
    expect(moved.status, moved.text).toBe(200);
    const quote = await b.get<{ quote: { rate: number; locked: boolean } }>(`/api/jewellery/orders/${o.id}`);
    expect(quote.json.quote).toMatchObject({ rate: 1_178_000, locked: true });
    // Too big a jump is checked first.
    expect((await b.put("/api/jewellery/rates", { k24: 1_500_000, k22: 1_375_000, k18: 1_125_000, k14: 877_000, silver: 16_600, platinum: 416_000 })).status).toBe(409);
    expect((await b.put("/api/jewellery/rates", { k24: 1_285_000, k22: 1_178_000, k18: 964_000, k14: 752_000, silver: 16_500, platinum: 415_000 })).status).toBe(200);
    expect((await b.post(`/api/jewellery/orders/${o.id}/stage`, { stage: "ready" })).status).toBe(409);
    expect((await b.post(`/api/jewellery/orders/${o.id}/stage`, { stage: "ready", force: true })).status).toBe(200);
    // Ayesha has no PAN, and the bill is above ₹2 lakh.
    const refused = await b.post<{ error: string; field: string }>(`/api/jewellery/orders/${o.id}/deliver`, { final_weight: 18_200 });
    expect(refused.status).toBe(400);
    expect(refused.json.field).toBe("pan");
    expect((await b.patch(`/api/r/customer/${o.data.customer_id}`, { pan: "abcpk1234q" })).status).toBe(200);
    const done = await b.post<{ order: Rec<{ status: string; stage: string }>; invoice: Rec<{ status: string; number: string; paid: number }>; bill: { lines: { net: number; rate: number }[]; checks: { pan: { ok: boolean } } } }>(`/api/jewellery/orders/${o.id}/deliver`, { final_weight: 18_200 });
    expect(done.status, done.text).toBe(200);
    expect(done.json.order.data).toMatchObject({ status: "delivered", stage: "delivered" });
    expect(done.json.invoice.data.status).toBe("part_paid");
    expect(done.json.invoice.data.paid).toBe(8_000_000);
    expect(done.json.bill.lines[0]).toMatchObject({ net: 18_200, rate: 1_178_000 });
    expect(done.json.bill.checks.pan.ok).toBe(true);
  });

  it("refuses cash of ₹2 lakh or more on one bill, however it's paid", async () => {
    const padma = await one("customer", "Padma Rao");
    const piece = await one("piece", "Kundan bridal set");
    const bill = await b.post<{ invoice: Rec<{ status: string }>; totals: { total: number } }>("/api/jewellery/bills", { customer_id: padma.id, lines: [{ piece_id: piece.id }] });
    expect(bill.status, bill.text).toBe(201);
    expect((await b.get<Rec<{ status: string }>>(`/api/r/piece/${piece.id}`)).json.data.status).toBe("reserved");
    const id = bill.json.invoice.id;
    expect((await b.post(`/api/jewellery/bills/${id}/payments`, { amount: 15_000_000, mode: "cash" })).status).toBe(201);
    const over = await b.post<{ error: string }>(`/api/jewellery/bills/${id}/payments`, { amount: 6_000_000, mode: "cash" });
    expect(over.status).toBe(400);
    expect(over.json.error).toMatch(/^Cash of ₹2 lakh or more can't be taken on one bill\. Up to ₹49,999 more can be paid in cash/);
    expect((await b.post(`/api/billing/invoices/${id}/payments`, { amount: 6_000_000, mode: "cash" })).status).toBe(400);
    expect((await b.post(`/api/billing/invoices/${id}/payments`, { amount: 100_000, mode: "old_gold" })).status).toBe(400);
    const rest = bill.json.totals.total - 15_000_000;
    expect((await b.post(`/api/jewellery/bills/${id}/payments`, { amount: rest, mode: "upi" })).status).toBe(201);
    expect((await b.get<Rec<{ status: string }>>(`/api/r/piece/${piece.id}`)).json.data.status).toBe("sold");
  });

  it("won't issue a bill above ₹2 lakh without the customer's PAN or Form 60", async () => {
    const rohit = await one("customer", "Rohit Naidu");
    const piece = await one("piece", "Diamond bangle");
    const bill = await b.post<{ invoice: Rec; totals: { total: number }; checks: { pan: { needed: boolean; ok: boolean } } }>("/api/jewellery/bills", { customer_id: rohit.id, lines: [{ piece_id: piece.id }] });
    expect(bill.json.totals.total).toBeGreaterThan(20_000_000);
    expect(bill.json.checks.pan).toMatchObject({ needed: true, ok: false });
    expect((await b.post(`/api/jewellery/bills/${bill.json.invoice.id}/issue`)).status).toBe(400);
    expect((await b.post(`/api/billing/invoices/${bill.json.invoice.id}/issue`)).status).toBe(400);
    expect((await b.patch(`/api/r/customer/${rohit.id}`, { pan: "ABC" })).status).toBe(400);
    await b.patch(`/api/r/customer/${rohit.id}`, { form60: true });
    const issued = await b.post<{ invoice: Rec<{ status: string; number: string }> }>(`/api/billing/invoices/${bill.json.invoice.id}/issue`);
    expect(issued.status, issued.text).toBe(200);
  });

  it("puts a deleted draft bill's pieces back in stock, and keeps an order's bill while it holds an advance", async () => {
    await b.as("owner");
    const padma = await one("customer", "Padma Rao");
    const piece = await one("piece", "Guttapusalu necklace");
    const bill = await b.post<{ invoice: Rec }>("/api/jewellery/bills", { customer_id: padma.id, lines: [{ piece_id: piece.id }] });
    expect(bill.status, bill.text).toBe(201);
    expect((await b.get<Rec<{ status: string }>>(`/api/r/piece/${piece.id}`)).json.data.status).toBe("reserved");
    expect((await b.del(`/api/r/invoice/${bill.json.invoice.id}`)).status).toBe(200);
    expect((await b.get<Rec<{ status: string; reserved_for: string }>>(`/api/r/piece/${piece.id}`)).json.data).toMatchObject({ status: "in_stock", reserved_for: "" });
    const haritha = await one<{ invoice_id: string }>("order", "Temple necklace from a photo");
    const kept = await b.del<{ error: string }>(`/api/r/invoice/${haritha.data.invoice_id}`);
    expect(kept.status).toBe(409);
    expect(kept.json.error).toMatch(/^This draft has payments on it/);
    expect((await b.get(`/api/r/invoice/${haritha.data.invoice_id}`)).status).toBe(200);
  });

  it("values old gold at today's rate less 2%, and uses it towards a bill", async () => {
    await b.as("accounts");
    const zainab = await one("customer", "Zainab Hussain");
    const og = await b.post<Rec<{ value: number; net: number; fine: number }>>("/api/r/oldgold", { customer_id: zainab.id, date: today, items: [{ desc: "An old chain", gross: 20_000, purity: "k22", fineness: 916 }] });
    expect(og.status, og.text).toBe(201);
    expect(og.json.data).toMatchObject({ value: 23_088_800, net: 20_000, fine: 18_320 });
    const est = await b.post<{ total: number }>("/api/jewellery/oldgold/estimate", { items: [{ gross: 20_000, purity: "k22" }] });
    expect(est.json.total).toBe(23_088_800);
    const piece = await one("piece", "Singapore chain");
    const bill = await b.post<{ invoice: Rec; totals: { total: number } }>("/api/jewellery/bills", { customer_id: zainab.id, lines: [{ piece_id: piece.id }] });
    const used = await b.post<{ payment: Rec<{ amount: number; mode: string }>; exchange: Rec<{ used: number; status: string }> }>(`/api/jewellery/oldgold/${og.json.id}/use`, { invoice_id: bill.json.invoice.id });
    expect(used.status, used.text).toBe(200);
    expect(used.json.payment.data).toMatchObject({ amount: bill.json.totals.total, mode: "old_gold" });
    expect(used.json.exchange.data.status).toBe("part_used");
    await b.as("owner");
  });

  it("runs savings plans: instalments, then redemption with the bonus", async () => {
    await b.as("accounts");
    const mounika = await one<{ instalments: { paid_on: string }[] }>("plan", "Mounika");
    const paid = await b.post<{ view: { paid_count: number } }>(`/api/jewellery/plans/${mounika.id}/instalments`, { mode: "upi" });
    expect(paid.status, paid.text).toBe(200);
    expect(paid.json.view.paid_count).toBe(3);
    expect((await b.post(`/api/jewellery/plans/${mounika.id}/instalments`, { amount: 100, mode: "upi" })).status).toBe(400);
    const plan = await b.post<Rec<{ instalments: unknown[]; maturity: string; bonus: number }>>("/api/r/plan", { customer_id: mounika.data.instalments ? (await one("customer", "Kavya Rao")).id : "", monthly: 300_000, months: 11, start: today });
    expect(plan.status, plan.text).toBe(201);
    expect(plan.json.data.instalments.length).toBe(11);
    expect(plan.json.data.bonus).toBe(300_000);
    const bhavana = await one<{ status: string; customer_id: string }>("plan", "Bhavana");
    expect(bhavana.data.status).toBe("matured");
    await b.as("owner");
    const piece = await one("piece", "Layered rani haar");
    const bill = await b.post<{ invoice: Rec }>("/api/jewellery/bills", { customer_id: bhavana.data.customer_id, lines: [{ piece_id: piece.id }] });
    await b.patch(`/api/r/customer/${bhavana.data.customer_id}`, { pan: "JKLPN4478E" });
    const r = await b.post<{ payment: Rec<{ amount: number; mode: string }>; plan: Rec<{ status: string }> }>(`/api/jewellery/plans/${bhavana.id}/redeem`, { invoice_id: bill.json.invoice.id });
    expect(r.status, r.text).toBe(200);
    expect(r.json.payment.data).toMatchObject({ amount: 24_000_000, mode: "plan" });
    expect(r.json.plan.data.status).toBe("redeemed");
  });

  it("moves repairs on, tells the customer when one is ready, and bills it on collection", async () => {
    const r = await one<{ status: string }>("repair", "Gold bangle, bent");
    expect((await b.post(`/api/jewellery/repairs/${r.id}/status`, { status: "ready" })).status).toBe(400);
    const ready = await b.post<Rec<{ status: string; weight_out: number }>>(`/api/jewellery/repairs/${r.id}/status`, { status: "ready", weight_out: 12_290 });
    expect(ready.status, ready.text).toBe(200);
    const convs = await b.get<{ items: { last_text: string }[] }>("/api/conversations");
    expect(convs.json.items.some((c) => /^You: Hi Sushma, your gold bangle, bent \(REP-0038\) is ready to collect from Kanak Jewellery Studio\. The charge is ₹350, as agreed, plus GST\./.test(c.last_text))).toBe(true);
    const done = await b.post<Rec<{ status: string; invoice_id: string }>>(`/api/jewellery/repairs/${r.id}/status`, { status: "delivered" });
    expect(done.json.data.status).toBe("delivered");
    const inv = await b.get<Rec<{ status: string; items: { tax: number }[] }>>(`/api/r/invoice/${done.json.data.invoice_id}`);
    expect(inv.json.data).toMatchObject({ status: "issued" });
    expect(inv.json.data.items[0]!.tax).toBe(5);
  });

  it("reports sales, making earned, orders on time, stock and balances", async () => {
    const r = await b.get<{ sales: { count: number; making: number; by_category: { key: string }[]; by_purity: { key: string }[] }; orders: { delivered: number; on_time: number }; repairs: { done: number; average_days: number | null }; stock: { by_purity: unknown[]; cost?: number }; craftsmen: unknown[] }>("/api/jewellery/reports");
    expect(r.status, r.text).toBe(200);
    expect(r.json.sales.count).toBeGreaterThanOrEqual(8);
    expect(r.json.sales.making).toBeGreaterThan(0);
    expect(r.json.sales.by_purity.map((x) => x.key)).toContain("k22");
    expect(r.json.orders.delivered).toBeGreaterThanOrEqual(3);
    expect(r.json.orders.on_time).toBeLessThan(r.json.orders.delivered);
    expect(r.json.repairs.average_days).not.toBeNull();
    expect(r.json.stock.cost).toBeGreaterThan(0);
    expect(r.json.craftsmen.length).toBe(4);
  });

  it("checks and saves the studio's settings", async () => {
    const s = await b.get<{ jewellery: { hallmark: number; old_gold_deduction: number; hours: Data } }>("/api/admin/settings");
    expect(s.json.jewellery).toMatchObject({ hallmark: 4500, old_gold_deduction: 2 });
    expect((await b.put("/api/admin/settings/jewellery", { ...s.json.jewellery, old_gold_deduction: 45 })).status).toBe(400);
    expect((await b.put("/api/admin/settings/jewellery", { ...s.json.jewellery, hallmark: 5000 })).status).toBe(200);
    await b.put("/api/admin/settings/jewellery", { ...s.json.jewellery, hallmark: 4500 });
  });

  it("answers the rest of its routes", async () => {
    const piece = await one("piece", "Rope chain");
    const order = await one("order", "Gold chain with a name pendant");
    const craftsman = await one("craftsman", "Venkat Rao");
    const customer = await one("customer", "Sneha Reddy");
    const consult = await one("consultation", "Keerthi");
    for (const path of ["/api/jewellery/settings", "/api/jewellery/orders", `/api/jewellery/orders/${order.id}`, `/api/jewellery/pieces/${piece.id}`, "/api/jewellery/repairs", "/api/jewellery/craftsmen", `/api/jewellery/craftsmen/${craftsman.id}`, "/api/jewellery/plans", "/api/jewellery/consultations", "/api/jewellery/consultations/slots", `/api/jewellery/customers/${customer.id}`, "/api/jewellery/workshop", "/api/search?q=sneha"]) {
      const r = await b.get(path);
      expect(r.status, `${path}: ${r.text.slice(0, 200)}`).toBe(200);
    }
    expect((await b.post(`/api/jewellery/pieces/${piece.id}/cost`, { amount: 9_000_000, supplier: "Our workshop" })).status).toBe(200);
    expect((await b.post(`/api/jewellery/pieces/${piece.id}/move`, { location: "locker", note: "Locker 1" })).status).toBe(200);
    expect((await b.post(`/api/jewellery/pieces/${piece.id}/reserve`, { customer_id: customer.id })).status).toBe(200);
    expect((await b.post(`/api/jewellery/pieces/${piece.id}/reserve`, { customer_id: null })).status).toBe(200);
    const job = await b.post<Rec<{ number: string; status: string }>>("/api/jewellery/jobs", { craftsman_id: craftsman.id, work: "casting", description: "Cast the chain's pendant", purity: "k22", metal_issued: 3000, order_id: order.id });
    expect(job.status, job.text).toBe(201);
    expect(job.json.data.status).toBe("issued");
    expect((await b.post(`/api/jewellery/jobs/${job.json.id}/receive`, { received_weight: 2950 })).status).toBe(200);
    expect((await b.get<{ labour: number }>(`/api/jewellery/jobs/${job.json.id}/labour`)).json.labour).toBe(Math.round((2950 * 15000) / 1000));
    expect((await b.post(`/api/jewellery/jobs/${job.json.id}/pay`)).status).toBe(200);
    const made = await b.post<Rec<{ number: string; stage: string; advance: number }>>("/api/jewellery/orders/from", { consultation_id: consult.id, title: "Bridal set for February", purity: "k22", category: "necklace" });
    expect(made.status, made.text).toBe(201);
    expect(made.json.data.stage).toBe("brief");
    const link = await b.post<{ ok: boolean; link: string }>(`/api/jewellery/customers/${customer.id}/page-link`);
    expect(link.json.ok).toBe(true);
    for (const role of ["sales", "craftsman", "accounts"]) {
      await b.as(role);
      const t = await b.get<Data>("/api/jewellery/today");
      expect(t.status, `${role}: ${t.text.slice(0, 200)}`).toBe(200);
      if (role === "craftsman") for (const k of ["money", "collected", "outstanding", "quote", "amount", "price", "labour"]) expect(keysIn(t.json).has(k), k).toBe(false);
      else expect(t.json, role).toHaveProperty("collected");
    }
    await b.as("owner");
  });

  it("warns on Today until today's rates are set, and holds rate questions for a person", async () => {
    const rates = await b.get<{ history: { id: string; date: string }[] }>("/api/jewellery/rates");
    const todays = rates.json.history.find((h) => h.date === today)!;
    expect((await b.del(`/api/r/rate/${todays.id}`)).status).toBe(200);
    const t = await b.get<{ rates: { set: boolean; warning: string | null } }>("/api/jewellery/today");
    expect(t.json.rates.set).toBe(false);
    expect(t.json.rates.warning).toMatch(/^Today's rates aren't set yet/);
    const sim = await b.post<{ outcome: string }>("/api/simulate", { phone: "+919000099302", name: "Early Bird", text: "gold rate today?" });
    expect(sim.json.outcome).toBe("rates_pending");
    expect((await b.post("/api/jewellery/bills", { customer_id: (await one("customer", "Sneha Reddy")).id, lines: [{ piece_id: (await one("piece", "Kasu mala")).id }] })).status).toBe(409);
    await b.as("sales");
    expect((await b.put("/api/jewellery/rates", { k24: 1_285_000, k22: 1_178_000, k18: 964_000, k14: 752_000, silver: 16_500, platinum: 415_000 })).status).toBe(403);
    await b.as("accounts");
    expect((await b.put("/api/jewellery/rates", { k24: 1_285_000, k22: 1_300_000, k18: 964_000, k14: 752_000, silver: 16_500, platinum: 415_000 })).status).toBe(400);
    expect((await b.put("/api/jewellery/rates", { k24: 1_285_000, k22: 1_178_000, k18: 964_000, k14: 752_000, silver: 16_500 })).status).toBe(400);
    expect((await b.put("/api/jewellery/rates", { k24: 1_285_000, k22: 1_178_000, k18: 964_000, k14: 752_000, silver: 16_500, platinum: 415_000 })).status).toBe(200);
    await b.as("owner");
    expect((await b.get<{ rates: { set: boolean } }>("/api/jewellery/today")).json.rates.set).toBe(true);
  });

  it("runs its jobs: due reminders, overdue job work and instalment reminders", async () => {
    const run = async (job: string) => (await b.post<{ result: Record<string, number> }>("/api/admin/jobs/run", { job })).json.result[job];
    expect(await run("due_reminders")).toBeGreaterThan(0);
    expect(await run("jobs_overdue")).toBe(1);
    expect(await run("due_reminders")).toBe(0);
    expect(await run("rates_reminder")).toBe(0);
    expect(await run("instalment_reminders")).toBeGreaterThanOrEqual(0);
    expect(await run("greetings")).toBeGreaterThanOrEqual(0);
    expect(await run("ready_messages")).toBeGreaterThanOrEqual(0);
  });
});

describe("Jewellery OS website", () => {
  it("shows today's rates, highlights at today's rate and consultation times, never a cost", async () => {
    b.signOut();
    const s = await b.get<{ jewellery: { rates: { items: unknown[]; today: boolean }; highlights: { name: string; price_label: string }[]; categories: unknown[]; consult: { next: unknown[] }; team: { name: string; title: string }[] } }>("/api/public/site");
    expect(s.status, s.text).toBe(200);
    const j = s.json.jewellery;
    expect(j.rates.today).toBe(true);
    expect(j.rates.items.length).toBe(6);
    expect(j.highlights.slice(0, 3).map((h) => [h.name, h.price_label])).toEqual([
      ["Solitaire drop", "about ₹35,800"],
      ["Diamond bar", "about ₹35,100"],
      ["Petal cluster", "about ₹46,200"],
    ]);
    expect(j.categories.length).toBeGreaterThan(5);
    expect(j.consult.next.length).toBeGreaterThan(0);
    expect(j.team.map((t) => t.title)).toEqual(["Owner and designer", "Sales and orders", "Master craftsman"]);
    expect(keysIn(s.json).has("cost")).toBe(false);
  });

  it("searches the catalogue in plain words, and prices the same pieces in 14K", async () => {
    const r = await b.post<{ reply: string; cards: { type: string; count: number; items: { name: string }[] }[]; suggestions: string[] }>("/api/public/site/ask", { message: "A light diamond pendant under ₹50,000" });
    expect(r.status, r.text).toBe(200);
    expect(r.json.reply).toBe("Four pendants fit, all in 18K gold and under 3 g. The lightest are the Solitaire drop (1.8 g, about ₹35,800) and the Diamond bar (2 g, about ₹35,100). You can try any of them in the studio, Tuesday to Sunday.");
    expect(r.json.cards[0]).toMatchObject({ type: "catalogue", count: 4 });
    const k14 = await b.post<{ reply: string }>("/api/public/site/ask", { message: r.json.suggestions[1]! });
    expect(k14.json.reply).toBe("We don't have these in 14K in stock, but we can make them. At ₹7,520 a gram today, the Solitaire drop would be about ₹31,300 and the Diamond bar would be about ₹30,200.");
  });

  it("answers the mock's other questions from live data", async () => {
    const ask = async (message: string) => (await b.post<{ reply: string; cards: { type: string }[] }>("/api/public/site/ask", { message })).json;
    expect((await ask("Price a 10 g 22K chain")).reply).toBe("A 10 g 22K chain at 10% making, at today's rate: about ₹1,33,467. The final price depends on the exact weight and design. Making is 8 to 12% for plain gold.");
    expect((await ask("Remake my old gold")).reply).toMatch(/For example, 20 g that tests at 22K is about ₹2,30,888 towards a new piece\./);
    expect((await ask("17.3 mm across")).reply).toMatch(/^That's Indian size 14/);
    expect((await ask("Is my gold hallmarked?")).cards[0]!.type).toBe("hallmark");
    expect((await ask("Do you need my PAN?")).reply).toBe("For a bill above ₹2 lakh we need your PAN. We can't take ₹2 lakh or more in cash on one bill; pay by UPI, card or bank transfer.");
    expect((await ask("Book a design consultation")).cards[0]!.type).toBe("design_consult");
    expect((await ask("I'd like a lighter temple choker in 22K with small rubies, about 35 g")).cards[0]!.type).toBe("design_brief");
    expect((await ask("10 ग्राम 22 कैरेट चेन की क़ीमत")).reply).toBe("10 ग्राम 22 कैरेट चेन, 10% बनवाई के साथ, आज के भाव पर: लगभग ₹1,33,467। आख़िरी क़ीमत असली वज़न पर निर्भर करेगी।");
  });

  it("books a consultation from the website, once per time", async () => {
    const slots = await b.get<{ slots: { start: string }[] }>("/api/public/site/jewellery/slots");
    const start = slots.json.slots[0]!.start;
    const ok = await b.post<{ cards: { type: string }[] }>("/api/public/site/jewellery/consultation", { name: "Site Visitor", phone: "9876500101", start, mode: "video", topic: "Engagement ring" });
    expect(ok.status, ok.text).toBe(200);
    expect(ok.json.cards[0]!.type).toBe("consult_booked");
    expect((await b.post("/api/public/site/jewellery/consultation", { name: "Someone Else", phone: "9876500102", start, mode: "studio" })).status).toBe(409);
  });

  it("takes a design brief with a photo", async () => {
    const f = new FormData();
    f.set("name", "Brief Person");
    f.set("phone", "9876500103");
    f.set("text", "A layered necklace in 22K, about 40 g, with small emeralds");
    f.set("file", new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0])], { type: "image/jpeg" }), "idea.jpg");
    const r = await b.post<{ cards: { type: string; state: string; brief: string }[] }>("/api/public/site/jewellery/brief", f);
    expect(r.status, r.text).toBe(200);
    expect(r.json.cards[0]).toMatchObject({ type: "design_brief", state: "sent" });
    expect(r.json.cards[0]!.brief).toBe("A layered necklace in 22K, with small emeralds. About 40 g, making 12 to 18%.");
  });

  it("opens a customer's own page from WhatsApp, with the same answer for an unknown number", async () => {
    const unknown = await b.post<{ message: string; link?: string }>("/api/public/me/link", { phone: "9876599999" });
    const known = await b.post<{ message: string; link: string }>("/api/public/me/link", { phone: "9000070002" });
    expect(unknown.json.message).toBe(known.json.message);
    expect(unknown.json.link).toBeUndefined();
    const token = known.json.link.split("/p/me/")[1]!;
    const page = await b.get<{ product: string; first_name: string; ring_size: string; orders: { title: string; stages: unknown[] }[]; plans: unknown[] }>(`/api/public/me/${token}`);
    expect(page.status, page.text).toBe(200);
    expect(page.json).toMatchObject({ product: "jewellery", first_name: "Kavya", ring_size: "13" });
    expect(page.json.orders.map((o) => o.title)).toContain("Anniversary diamond bracelet");
    expect(keysIn(page.json).has("cost")).toBe(false);
    expect(keysIn(page.json).has("labour")).toBe(false);
    const lighter = await b.post<{ reply: string; cards: { type: string; actions: { message: string }[] }[] }>(`/api/public/me/${token}/ask`, { message: "Can the bracelet be a little lighter?" });
    expect(lighter.json.cards[0]!.type).toBe("design_note");
    const pass = await b.post<{ reply: string }>(`/api/public/me/${token}/ask`, { message: lighter.json.cards[0]!.actions[0]!.message });
    expect(pass.json.reply).toMatch(/^Done\. Nandini Reddy has your note/);
    await b.as("owner");
    expect((await queue()).some((i) => /^Kavya left a note on the anniversary diamond bracelet design/.test(i.title))).toBe(true);
  });
});
