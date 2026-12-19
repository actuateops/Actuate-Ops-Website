// Jewellery OS's campaigns and loyalty: the audience is only customers who
// said yes with a mobile number and never anyone who replied STOP; sending
// goes as a conversation-starting template through the campaigns workflow
// and counts what went and the replies; points are earned once per bill paid
// in full and taken back when it isn't, used within the balance and the cap,
// adjusted by hand, expired by the monthly job, and every balance is the
// sum of its rows. Who may do what, and the module switched off.
import { beforeAll, describe, expect, it } from "vitest";
import { browser, makeEnv } from "./harness.ts";
import type { Rec } from "../shared/schema.ts";
import { productOf } from "../shared/products.ts";
import { MARKETING_TEMPLATES } from "../shared/products/jewellery/erp-templates/marketing.ts";
import { addDays } from "../shared/dates.ts";

type Data = Record<string, unknown>;
const API = "/api/jewellery/marketing";
interface Cust {
  name: string;
  phone: string;
  offers_ok?: boolean;
  points?: number;
}
interface Pts {
  customer_id: string;
  kind: string;
  points: number;
  invoice_id: string;
  date: string;
  note: string;
}
interface Bill {
  invoice: Rec<{ status: string; paid: number | null; party_id: string; number: string }>;
  totals: { total: number; taxable: number; rows: { id?: string; amount: number }[] };
  points?: { earned: number; will_earn: number; used: number; check: { balance: number; usable: number; cap: number; reason: string | null } };
}
interface View {
  campaign: Rec<{ status: string; sent: number; audience: number; replies: number; template: string; send_on: string }>;
  preview: { text: string; count: number; sample: string[]; template: string } | null;
  replies: { conversation_id: string; name: string }[];
  mode: string;
}

describe("Jewellery OS campaigns and loyalty", () => {
  const { env } = makeEnv("jewellery");
  const b = browser(env);
  let today = "";
  const run = async (job: string) => {
    const r = await b.post<{ result: Record<string, number> }>("/api/admin/jobs/run", { job });
    expect(r.status, r.text).toBe(200);
    return r.json.result[job];
  };
  const customers = async () => (await b.get<{ items: Rec<Cust>[] }>("/api/r/customer?limit=500")).json.items;
  const rows = async (q = "") => (await b.get<{ items: Rec<Pts>[] }>(`/api/r/points?limit=2000${q}`)).json.items;
  const balanceIsSum = async () => {
    const all = await rows();
    const sums = new Map<string, number>();
    for (const r of all) sums.set(r.data.customer_id, (sums.get(r.data.customer_id) ?? 0) + r.data.points);
    for (const c of await customers()) expect(c.data.points ?? 0, c.data.name).toBe(sums.get(c.id) ?? 0);
    return sums;
  };
  const named = async (name: string) => (await customers()).find((c) => c.data.name === name)!;
  /** A new paid-up-able bill: a 22K chain by weight, made by the calculator. */
  const newBill = async (customerId: string, grams = 10) => {
    const r = await b.post<Bill>("/api/jewellery/bills", { customer_id: customerId, lines: [{ desc: "Plain 22K chain", category: "chain", purity: "k22", net: grams * 1000 }] });
    expect(r.status, r.text).toBe(201);
    return r.json;
  };
  const bill = async (id: string) => (await b.get<Bill>(`/api/jewellery/bills/${id}`)).json;

  beforeAll(async () => {
    await b.get("/api/boot");
    await b.as("owner");
    today = (await b.get<{ today: string }>(`${API}/summary`)).json.today;
  });

  it("has the loyalty settings with their defaults, and checks what's saved", async () => {
    const s = await b.get<{ jewellery_loyalty: Data }>("/api/admin/settings");
    expect(s.json.jewellery_loyalty).toMatchObject({ on: true, per_100: 1, basis: "making", point_value: 100, max_pct: 10, expiry_months: 24, min_balance: 0 });
    expect(typeof s.json.jewellery_loyalty.started).toBe("string");
    expect((await b.put("/api/admin/settings/jewellery_loyalty", { basis: "gold" })).status).toBe(400);
    expect((await b.put("/api/admin/settings/jewellery_loyalty", { max_pct: 0 })).status).toBe(400);
    expect((await b.put("/api/admin/settings/jewellery_loyalty", { per_100: 1.234 })).status).toBe(400);
    expect((await b.put("/api/admin/settings/jewellery_loyalty", { per_100: 1 })).status).toBe(200);
  });

  it("seeds offers, points, a redemption, an adjustment and five campaigns, with every balance the sum of its rows", async () => {
    const all = await customers();
    const withPhone = all.filter((c) => c.data.phone);
    const yes = withPhone.filter((c) => c.data.offers_ok === true).length;
    expect(yes / withPhone.length).toBeGreaterThan(0.4);
    expect(yes / withPhone.length).toBeLessThan(0.75);
    const pts = await rows();
    expect(pts.filter((r) => r.data.kind === "earn").length).toBeGreaterThan(5);
    expect(pts.filter((r) => r.data.kind === "redeem")).toHaveLength(1);
    expect(pts.filter((r) => r.data.kind === "adjust")).toHaveLength(1);
    await balanceIsSum();
    const sum = await b.get<{ campaigns: { status: string; sent: number; audience: number; replies: number }[]; stats: Data; suggestions: unknown[] }>(`${API}/summary`);
    const by = (s: string) => sum.json.campaigns.filter((c) => c.status === s);
    expect(by("sent")).toHaveLength(3);
    expect(by("draft")).toHaveLength(1);
    expect(by("scheduled")).toHaveLength(1);
    for (const c of by("sent")) {
      expect(c.sent).toBeGreaterThan(0);
      expect(c.sent).toBe(c.audience);
    }
    expect(by("sent").reduce((t, c) => t + c.replies, 0)).toBeGreaterThan(0);
    expect(sum.json.stats.said_yes).toBeGreaterThan(0);
    expect(sum.json.stats.points_value).toBe((sum.json.stats.points_outstanding as number) * 100);
  });

  it("reaches only customers who said yes and have a mobile number", async () => {
    const all = await customers();
    const a = await b.get<{ count: number; sample: string[]; left_out: number }>(`${API}/audience?segment=all_ok`);
    expect(a.status, a.text).toBe(200);
    const phones = new Set(all.filter((c) => c.data.offers_ok === true && c.data.phone).map((c) => c.data.phone));
    // The seeded STOP reply has switched one customer off already.
    expect(a.json.count).toBe(phones.size);
    expect(a.json.sample.length).toBe(Math.min(5, a.json.count));
    // Saying no takes them out; a customer without a number is never in it.
    const yesOne = all.find((c) => c.data.offers_ok === true && c.data.phone)!;
    expect((await b.patch(`/api/r/customer/${yesOne.id}`, { offers_ok: false })).status).toBe(200);
    expect((await b.get<{ count: number }>(`${API}/audience?segment=all_ok`)).json.count).toBe(a.json.count - 1);
    const noPhone = await b.post<Rec<Cust>>("/api/r/customer", { name: "Walk-in Without Phone", offers_ok: true });
    expect(noPhone.status, noPhone.text).toBe(201);
    expect((await b.get<{ count: number }>(`${API}/audience?segment=all_ok`)).json.count).toBe(a.json.count - 1);
    expect((await b.patch(`/api/r/customer/${yesOne.id}`, { offers_ok: true })).status).toBe(200);
    expect((await b.get(`${API}/audience?segment=nobody`)).status).toBe(400);
  });

  it("honours STOP at once, switches offers off on the record, and lets START end it", async () => {
    const c = (await customers()).find((x) => x.data.offers_ok === true && x.data.phone && x.data.phone !== "+919000070005")!;
    const before = (await b.get<{ count: number }>(`${API}/audience?segment=all_ok`)).json.count;
    expect((await b.post("/api/simulate", { phone: c.data.phone, name: c.data.name, text: "Stop offers" })).status).toBe(200);
    expect((await b.get<{ count: number }>(`${API}/audience?segment=all_ok`)).json.count).toBe(before - 1);
    expect(await run("offers_stop")).toBeGreaterThanOrEqual(1);
    expect((await b.get<Rec<Cust>>(`/api/r/customer/${c.id}`)).json.data.offers_ok).toBe(false);
    const page = await b.get<{ points: { stopped: string | null; offers_ok: boolean } }>(`/api/jewellery/customers/${c.id}`);
    expect(page.json.points.stopped).toBe(today);
    // Saying yes again at the counter isn't enough until they write START.
    await b.patch(`/api/r/customer/${c.id}`, { offers_ok: true });
    expect((await b.get<{ count: number }>(`${API}/audience?segment=all_ok`)).json.count).toBe(before - 1);
    await b.post("/api/simulate", { phone: c.data.phone, name: c.data.name, text: "START" });
    expect((await b.get<{ count: number }>(`${API}/audience?segment=all_ok`)).json.count).toBe(before);
  });

  it("sends a campaign as a conversation-starting template with the opt-out line, and counts what went and the replies", async () => {
    for (const t of MARKETING_TEMPLATES) {
      expect(t.starts, t.key).toBe(true);
      expect(t.text.en).toContain("{message}");
      expect(t.text.en).toContain("{studio}");
      expect(t.text.en).toContain("Reply STOP to stop offers.");
    }
    const made = await b.post<Rec<Data>>(`${API}/campaigns`, { name: "Test: new studs", segment: "all_ok", text: "our new diamond studs are in.\nCome and see them.", link: "shop" });
    expect(made.status, made.text).toBe(201);
    const v = (await b.get<View>(`${API}/campaigns/${made.json.id}`)).json;
    expect(v.preview!.text).toMatch(/^Hello \S+, our new diamond studs are in\. Come and see them\.\n.+\/site\/shop\nFrom Kanak Jewellery Studio\. Reply STOP to stop offers\.$/);
    expect(v.preview!.template).toBe("os_campaign_link");
    const n = v.preview!.count;
    expect(n).toBeGreaterThan(0);
    // The count the person confirmed must still be right.
    expect((await b.post(`${API}/campaigns/${made.json.id}/send`, { count: n + 1 })).status).toBe(409);
    // Assisted (the default): one batch to approve in Needs a person.
    const sent = await b.post<{ sent: number; mode: string; view: View }>(`${API}/campaigns/${made.json.id}/send`, { count: n });
    expect(sent.status, sent.text).toBe(200);
    expect(sent.json).toMatchObject({ sent: n, mode: "assisted" });
    expect(sent.json.view.campaign.data).toMatchObject({ status: "sent", sent: n, audience: n, template: "campaign_link" });
    const q = await b.get<{ items: { kind: string; title: string; payload?: { message_ids?: string[] } }[] }>("/api/queue");
    const batch = q.json.items.find((i) => i.kind === "batch" && /Test: new studs/.test(i.title))!;
    expect(batch.payload?.message_ids?.length ?? n).toBe(n);
    // A sent campaign can't change or go again.
    expect((await b.post(`${API}/campaigns/${made.json.id}/send`, { count: n })).status).toBe(409);
    expect((await b.patch(`${API}/campaigns/${made.json.id}`, { text: "Something else entirely." })).status).toBe(409);
    // Within limits: they go straight away, and a reply is counted with its conversation.
    const modes = (await b.get<{ ai: { modes: Record<string, string> } }>("/api/admin/settings")).json.ai.modes;
    expect((await b.put("/api/admin/settings/ai", { modes: { ...modes, campaigns: "auto" } })).status).toBe(200);
    const two = await b.post<Rec<Data>>(`${API}/campaigns`, { name: "Test: plan members", segment: "plan_holders", text: "your plan can go towards any piece in the studio.", link: "none" });
    const v2 = (await b.get<View>(`${API}/campaigns/${two.json.id}`)).json;
    expect(v2.preview!.template).toBe("os_campaign");
    expect(v2.preview!.text).not.toContain("http");
    const s2 = await b.post<{ sent: number; mode: string; view: View }>(`${API}/campaigns/${two.json.id}/send`, { count: v2.preview!.count });
    expect(s2.json.mode).toBe("auto");
    const convs = await b.get<{ items: { id: string; name: string; phone: string; last_text: string }[] }>("/api/conversations");
    const got = convs.json.items.filter((c) => /^You: Hello .*your plan can go towards any piece/.test(c.last_text));
    expect(got.length).toBe(s2.json.sent);
    await b.post("/api/simulate", { phone: got[0]!.phone, name: got[0]!.name, text: "How much is in my plan?" });
    const after = (await b.get<View>(`${API}/campaigns/${two.json.id}`)).json;
    expect(after.campaign.data.replies).toBe(1);
    expect(after.replies[0]!.conversation_id).toBe(got[0]!.id);
    // Shadow: nothing would go, so it's refused.
    await b.put("/api/admin/settings/ai", { modes: { ...modes, campaigns: "shadow" } });
    const three = await b.post<Rec<Data>>(`${API}/campaigns`, { name: "Test: shadow", segment: "all_ok", text: "this should not go anywhere at all.", link: "none" });
    expect((await b.post(`${API}/campaigns/${three.json.id}/send`, {})).status).toBe(409);
    await b.put("/api/admin/settings/ai", { modes });
  });

  it("schedules a campaign for a day, sends it on that day at 10 am, and can cancel one", async () => {
    const made = await b.post<Rec<Data>>(`${API}/campaigns`, { name: "Test: scheduled", segment: "all_ok", text: "a short note to everyone who said yes.", link: "consult" });
    expect((await b.post(`${API}/campaigns/${made.json.id}/schedule`, { send_on: addDays(today, -1) })).status).toBe(400);
    const s = await b.post<View>(`${API}/campaigns/${made.json.id}/schedule`, { send_on: addDays(today, 3) });
    expect(s.status, s.text).toBe(200);
    expect(s.json.campaign.data).toMatchObject({ status: "scheduled", send_on: addDays(today, 3) });
    expect(await run("campaigns_send")).toBe(0);
    // Its day comes.
    await env.DB.prepare("UPDATE records SET day = ?, data = json_set(data, '$.send_on', ?) WHERE id = ?").bind(today, today, made.json.id).run();
    expect(await run("campaigns_send")).toBeGreaterThan(0);
    expect((await b.get<View>(`${API}/campaigns/${made.json.id}`)).json.campaign.data.status).toBe("sent");
    const other = await b.post<Rec<Data>>(`${API}/campaigns`, { name: "Test: cancel me", segment: "all_ok", text: "this one is cancelled before it goes.", link: "none" });
    const c = await b.post<View>(`${API}/campaigns/${other.json.id}/cancel`, {});
    expect(c.json.campaign.data.status).toBe("cancelled");
    expect((await b.post(`${API}/campaigns/${other.json.id}/send`, {})).status).toBe(409);
  });

  it("earns points once when a bill is paid in full, and takes them back when a payment is removed", async () => {
    const c = await named("Sneha Reddy");
    const start = (await b.get<Rec<Cust>>(`/api/r/customer/${c.id}`)).json.data.points ?? 0;
    const made = await newBill(c.id);
    const id = made.invoice.id;
    // Making only, at 1 point a ₹100, before GST.
    const making = made.totals.rows.filter((r) => r.id && /-[ms]$/.test(r.id)).reduce((t, r) => t + r.amount, 0);
    const want = Math.floor(making / 10_000);
    expect(want).toBeGreaterThan(0);
    expect(made.points?.will_earn).toBe(want);
    const half = Math.floor(made.totals.total / 2);
    const p1 = await b.post<{ payment: Rec<Data>; bill: Bill }>(`/api/jewellery/bills/${id}/payments`, { amount: half, mode: "upi" });
    expect(p1.status, p1.text).toBe(201);
    expect(p1.json.bill.points?.earned).toBe(0);
    const p2 = await b.post<{ payment: Rec<Data>; bill: Bill }>(`/api/jewellery/bills/${id}/payments`, { amount: made.totals.total - half, mode: "card" });
    expect(p2.status, p2.text).toBe(201);
    expect(p2.json.bill.points?.earned).toBe(want);
    // Looking at it again, or the hourly job, earns nothing more.
    await bill(id);
    await run("points_sync");
    const earned = (await rows()).filter((r) => r.data.invoice_id === id && r.data.kind === "earn");
    expect(earned).toHaveLength(1);
    expect((await b.get<Rec<Cust>>(`/api/r/customer/${c.id}`)).json.data.points).toBe(start + want);
    // A payment removed: no longer paid in full, so the points are taken back.
    expect((await b.del(`/api/r/payment/${p2.json.payment.id}`)).status).toBe(200);
    expect((await bill(id)).points?.earned).toBe(0);
    expect((await b.get<Rec<Cust>>(`/api/r/customer/${c.id}`)).json.data.points).toBe(start);
    // Paid again: earned again, once.
    await b.post(`/api/jewellery/bills/${id}/payments`, { amount: made.totals.total - half, mode: "upi" });
    expect((await bill(id)).points?.earned).toBe(want);
    await balanceIsSum();
  });

  it("uses points as a way of paying, within the balance, the smallest balance and the cap", async () => {
    const c = await named("Pooja Agarwal");
    const added = await b.post<{ balance: number }>(`${API}/customers/${c.id}/points`, { points: 20_000, note: "Test points" });
    expect(added.status, added.text).toBe(201);
    const balance = added.json.balance;
    const made = await newBill(c.id);
    const id = made.invoice.id;
    const cap = Math.floor((made.totals.total * 10) / 100);
    const most = Math.floor(cap / 100);
    expect(made.points?.check.usable).toBe(Math.min(most, balance));
    // Not straight through the payments route.
    expect((await b.post(`/api/jewellery/bills/${id}/payments`, { amount: 10_000, mode: "points" })).status).toBe(400);
    expect((await b.post(`${API}/bills/${id}/points`, { points: most + 1 })).status).toBe(400);
    expect((await b.post(`${API}/bills/${id}/points`, { points: 0 })).status).toBe(400);
    // The smallest balance to use.
    await b.put("/api/admin/settings/jewellery_loyalty", { min_balance: balance + 1 });
    expect((await b.post(`${API}/bills/${id}/points`, { points: 10 })).status).toBe(409);
    await b.put("/api/admin/settings/jewellery_loyalty", { min_balance: 0 });
    const used = await b.post<{ payment: Rec<{ mode: string; amount: number; reference: string }>; balance: number }>(`${API}/bills/${id}/points`, { points: most });
    expect(used.status, used.text).toBe(201);
    expect(used.json.payment.data).toMatchObject({ mode: "points", amount: most * 100, reference: `${most} points` });
    expect(used.json.balance).toBe(balance - most);
    // The cap is reached.
    expect((await b.post(`${API}/bills/${id}/points`, { points: 1 })).status).toBe(409);
    const redeem = (await rows()).filter((r) => r.data.invoice_id === id && r.data.kind === "redeem");
    expect(redeem.map((r) => r.data.points)).toEqual([-most]);
    // The points payment removed: the points come back.
    expect((await b.del(`/api/r/payment/${used.json.payment.id}`)).status).toBe(200);
    expect((await b.get<Rec<Cust>>(`/api/r/customer/${c.id}`)).json.data.points).toBe(balance);
    // A balance can't go below zero by hand.
    expect((await b.post(`${API}/customers/${c.id}/points`, { points: -(balance + 1), note: "Too many" })).status).toBe(400);
    expect((await b.post(`${API}/customers/${c.id}/points`, { points: 5, note: "" })).status).toBe(400);
    await balanceIsSum();
  });

  it("expires unused points with the monthly job, oldest first, once", async () => {
    await b.put("/api/admin/settings/jewellery_loyalty", { expiry_months: 1 });
    const n = await run("points_expire");
    expect(n).toBeGreaterThan(0);
    const expired = (await rows()).filter((r) => r.data.kind === "expire");
    expect(expired.length).toBe(n);
    expect(expired.every((r) => r.data.points < 0)).toBe(true);
    expect(await run("points_expire")).toBe(0);
    const sums = await balanceIsSum();
    for (const v of sums.values()) expect(v).toBeGreaterThanOrEqual(0);
    await b.put("/api/admin/settings/jewellery_loyalty", { expiry_months: 24 });
  });

  it("shows a customer their own points on their page", async () => {
    const c = await named("Sneha Reddy");
    const link = await b.post<{ link: string }>(`/api/jewellery/customers/${c.id}/page-link`);
    expect(link.status, link.text).toBe(200);
    const token = link.json.link.split("/p/me/")[1]!;
    const me = await b.get<{ balance: number; history: { kind: string; note: string }[] }>(`/api/public/me/${token}/jewellery/marketing/points`);
    expect(me.status, me.text).toBe(200);
    expect(me.json.balance).toBe((await b.get<Rec<Cust>>(`/api/r/customer/${c.id}`)).json.data.points);
    // Notes written by hand stay with the studio.
    expect(me.json.history.filter((h) => h.kind === "adjust").every((h) => h.note === "Adjusted by the studio")).toBe(true);
    expect((await b.get(`/api/public/me/not-a-token/jewellery/marketing/points`)).status).toBe(404);
  });

  it("lets sales look, accounts change things, and keeps craftsmen out", async () => {
    const c = await named("Sneha Reddy");
    await b.as("sales");
    expect((await b.get(`${API}/summary`)).status).toBe(200);
    expect((await b.get(`${API}/loyalty`)).status).toBe(200);
    expect((await b.post(`${API}/campaigns`, { name: "Sales try", segment: "all_ok", text: "sales shouldn't be able to make this.", link: "none" })).status).toBe(403);
    expect((await b.post(`${API}/customers/${c.id}/points`, { points: 10, note: "Sales try" })).status).toBe(403);
    expect((await b.post("/api/r/points", { customer_id: c.id, points: 10, note: "Sales try" })).status).toBe(403);
    await b.as("accounts");
    const made = await b.post<Rec<Data>>(`${API}/campaigns`, { name: "Accounts draft", segment: "lapsed", text: "it's been a while; we'd love to see you at the studio again.", link: "none" });
    expect(made.status, made.text).toBe(201);
    expect((await b.post(`${API}/customers/${c.id}/points`, { points: 10, note: "Accounts correction" })).status).toBe(201);
    // Points rows are never edited or removed, only adjusted.
    const one = (await rows())[0]!;
    expect((await b.patch(`/api/r/points/${one.id}`, { points: 1 })).status).toBe(409);
    expect((await b.del(`/api/r/points/${one.id}`)).status).toBe(409);
    await b.as("craftsman");
    for (const p of ["/summary", "/loyalty", `/customers/${c.id}/points`, "/audience?segment=all_ok"]) expect((await b.get(`${API}${p}`)).status, p).toBe(403);
    expect((await b.get("/api/r/campaign")).status).toBe(403);
    await b.as("owner");
    await balanceIsSum();
  });

  it("switched off: bills and customers work as before, and no points are earned or used", async () => {
    const before = (await rows()).length;
    const modules = productOf("jewellery").modules.map((m) => m.id).filter((m) => m !== "marketing");
    expect((await b.put("/api/admin/settings/modules", { on: modules })).status).toBe(200);
    expect((await b.get(`${API}/summary`)).status).toBe(403);
    const c = await named("Sneha Reddy");
    const page = await b.get<Data>(`/api/jewellery/customers/${c.id}`);
    expect(page.status).toBe(200);
    expect("points" in page.json).toBe(false);
    const made = await newBill(c.id, 5);
    expect("points" in made).toBe(false);
    const paid = await b.post<{ bill: Bill }>(`/api/jewellery/bills/${made.invoice.id}/payments`, { amount: made.totals.total, mode: "upi" });
    expect(paid.status, paid.text).toBe(201);
    expect(paid.json.bill.invoice.data.status).toBe("paid");
    expect((await b.post(`/api/jewellery/bills/${made.invoice.id}/payments`, { amount: 100, mode: "points" })).status).toBe(400);
    expect(await run("points_sync")).toBe(0);
    expect(await run("campaigns_send")).toBe(0);
    await b.put("/api/admin/settings/modules", { on: productOf("jewellery").modules.map((m) => m.id) });
    expect((await rows()).length).toBe(before);
  });
});
