import { beforeAll, describe, expect, it } from "vitest";
import { browser, makeEnv } from "./harness.ts";
import type { Boot, QueueItem } from "../shared/api.ts";
import type { Rec } from "../shared/schema.ts";
import { prevMonth } from "../shared/dates.ts";
import { sampleBill } from "../worker/seed/ca.ts";

const { env } = makeEnv("ca");
const b = browser(env);

describe("CA OS demo", () => {
  let boot: Boot;
  let shreeji: Rec<{ phone: string; gstins: { gstin: string }[] }>;
  let month: string;
  beforeAll(async () => {
    boot = (await b.get<Boot>("/api/boot")).json;
    month = prevMonth(boot.today.slice(0, 7));
    await b.as("staff");
    shreeji = (await b.get<{ items: Rec<{ phone: string; gstins: { gstin: string }[] }>[] }>("/api/r/client?q=shreeji")).json.items[0]!;
  });

  it("seeds the firm with its roles and clients", async () => {
    expect(boot.brand.name).toBe("Mehra Rao & Associates");
    expect(boot.demoUsers?.map((u) => u.role)).toEqual(["partner", "manager", "staff", "article"]);
    const today = await b.get<{ docs: { needsReview: number }; review: unknown[]; clients: number }>("/api/ca/today");
    expect(today.status, today.text).toBe(200);
    expect(today.json.clients).toBe(24);
    expect(today.json.docs.needsReview).toBeGreaterThanOrEqual(4);
  });

  it("reads last month's bills and flags the ones that fail a check", async () => {
    const docs = await b.get<{ items: Rec<{ checks: { key: string; ok: boolean }[]; period: string; party: string }>[] }>(`/api/r/doc?parent=${shreeji.id}&status=needs_review`);
    const failing = docs.json.items.filter((d) => d.data.period === month).flatMap((d) => d.data.checks.filter((x) => !x.ok).map((x) => x.key));
    expect(failing.sort()).toEqual(["duplicate", "gstin", "place", "sum"]);
  });

  it("matches the purchase register against GSTR-2B", async () => {
    const m = await b.get<{ recon: { summary: Record<string, number> }; purchase: unknown[]; sales: unknown[]; estimate: { payable: number } }>(`/api/ca/gst/${shreeji.id}/${month}`);
    expect(m.status, m.text).toBe(200);
    expect(m.json.purchase).toHaveLength(14);
    expect(m.json.sales).toHaveLength(6);
    const s = m.json.recon.summary;
    expect([s.matched, s.differs, s.notIn2b, s.notInBooks]).toEqual([10, 1, 3, 2]);
    expect(s.itcAtRisk).toBeGreaterThan(0);
  });

  it("exports accepted bills for Tally", async () => {
    const r = await b.get(`/api/ca/gst/${shreeji.id}/${month}/export?kind=purchase&format=xml`);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-disposition")).toMatch(/shreeji-textiles-.*-purchase\.xml/);
    expect(r.text.match(/<VOUCHER VCHTYPE="Purchase"/g)).toHaveLength(10);
  });

  it("needs a partner's sign-off before filing", async () => {
    const items = await b.get<{ items: Rec<{ status: string }>[] }>("/api/r/compliance?status=review&limit=1");
    const item = items.json.items[0]!;
    const early = await b.patch(`/api/r/compliance/${item.id}`, { status: "filed" });
    expect(early.status).toBe(409);
    expect((await b.patch(`/api/r/compliance/${item.id}`, { status: "approved" })).status).toBe(403);
    await b.as("partner");
    const ok = await b.patch<Rec<{ reviewed_by: string }>>(`/api/r/compliance/${item.id}`, { status: "approved" });
    expect(ok.json.data.reviewed_by).toBe("u_demo_partner");
    await b.as("staff");
    const filed = await b.patch<Rec<{ filed_on: string }>>(`/api/r/compliance/${item.id}`, { status: "filed", ack: "AA2411260012345" });
    expect(filed.status, filed.text).toBe(200);
    expect(filed.json.data.filed_on).toBe(boot.today);
  });

  it("turns a bill sent on WhatsApp into a document that's been read", async () => {
    const text = sampleBill("Test Supplier Co", "Shreeji Textiles", shreeji.data.gstins[0]!.gstin, boot.today);
    const sim = await b.post<{ outcome: string; conversation_id: string }>("/api/simulate", { phone: shreeji.data.phone, name: "Mahesh Patel", file: { name: "bill.txt", type: "text/plain", base64: Buffer.from(text).toString("base64") } });
    expect(sim.status, sim.text).toBe(200);
    expect(sim.json.outcome).toBe("document");
    const docs = await b.get<{ items: Rec<{ party: string; total: number; read_by: string; source: string }>[] }>(`/api/r/doc?parent=${shreeji.id}&q=test%20supplier`);
    expect(docs.json.items).toHaveLength(1);
    expect(docs.json.items[0]!.data).toMatchObject({ party: "Test Supplier Co", read_by: "rules", source: "whatsapp" });
    expect(docs.json.items[0]!.data.total).toBe(2725800);
    const q = await b.get<{ items: QueueItem[] }>("/api/queue");
    expect(q.json.items.some((i) => i.conversation_id === sim.json.conversation_id && /files? from Shreeji Textiles/.test(i.title))).toBe(true);
  });

  it("gives each client an upload page", async () => {
    const link = await b.post<{ link: string }>(`/api/ca/clients/${shreeji.id}/portal`, {});
    expect(link.status, link.text).toBe(200);
    const token = link.json.link.split("/p/portal/")[1]!;
    b.signOut();
    const page = await b.get<{ client: { name: string }; months: { period: string; missing: string[] }[] }>(`/api/public/portal/${token}`);
    expect(page.status, page.text).toBe(200);
    expect(page.json.client.name).toBe("Shreeji Textiles");
    const form = new FormData();
    form.append("files", new File([sampleBill("Portal Supplier", "Shreeji Textiles", shreeji.data.gstins[0]!.gstin, boot.today)], "portal-bill.txt", { type: "text/plain" }));
    form.append("period", boot.today.slice(0, 7));
    const up = await b.call<{ added: number }>("POST", `/api/public/portal/${token}/upload`, form);
    expect(up.status, up.text).toBe(200);
    expect(up.json.added).toBe(1);
    await b.settle();
    await b.as("staff");
    const docs = await b.get<{ items: Rec<{ source: string; party: string }>[] }>(`/api/r/doc?parent=${shreeji.id}&q=portal`);
    expect(docs.json.items[0]?.data).toMatchObject({ source: "upload", party: "Portal Supplier" });
    // A rotated key cancels the old link.
    await b.post(`/api/ca/clients/${shreeji.id}/portal`, { rotate: true });
    b.signOut();
    expect((await b.get(`/api/public/portal/${token}`)).status).toBe(404);
    await b.as("staff");
  });

  it("summarises notices", async () => {
    const n = await b.get<{ items: Rec<{ form: string }>[] }>("/api/r/notice?q=asmt");
    const r = await b.post<Rec<{ summary: { summary: string; demand: number; actions: string[] } }>>(`/api/ca/notices/${n.json.items[0]!.id}/summarise`, {});
    expect(r.status, r.text).toBe(200);
    expect(r.json.data.summary.demand).toBe(18432000);
    expect(r.json.data.summary.actions.length).toBeGreaterThan(0);
  });

  it("produces reports", async () => {
    await b.as("partner");
    const r = await b.get<{ filings: { due: number; filed: number }[]; fees: unknown[] }>("/api/ca/reports");
    expect(r.status, r.text).toBe(200);
    expect(r.json.filings.some((f) => f.filed > 0)).toBe(true);
  });
});
