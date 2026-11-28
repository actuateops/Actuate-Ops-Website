import { beforeAll, describe, expect, it } from "vitest";
import { browser, makeEnv } from "./harness.ts";
import type { Boot, QueueItem } from "../shared/api.ts";
import type { Rec } from "../shared/schema.ts";

const { env } = makeEnv("events");
const b = browser(env);

describe("Event OS demo", () => {
  let boot: Boot;
  beforeAll(async () => {
    boot = (await b.get<Boot>("/api/boot")).json;
    await b.as("manager");
  });

  it("seeds the company with tonight's engagement on the dashboard", async () => {
    expect(boot.brand.name).toBe("Utsav Weddings & Events");
    expect(boot.demoUsers?.map((u) => u.role)).toEqual(["owner", "manager", "coordinator"]);
    const t = await b.get<{ happening: { event: Rec; run: unknown[]; guests: { invited: number } }[]; fresh: unknown[] }>("/api/events/today");
    expect(t.status, t.text).toBe(200);
    expect(t.json.happening[0]?.event.title).toBe("Tanvi & Arjun's engagement");
    expect(t.json.happening[0]?.run.length).toBe(9);
    expect(t.json.fresh.length).toBeGreaterThanOrEqual(3);
  });

  it("turns a WhatsApp message into an enquiry and drafts a reply", async () => {
    const q = await b.get<{ items: (QueueItem & { draft: string })[] }>("/api/queue");
    const item = q.json.items.find((i) => i.title === "New enquiry from Neha Bhatia")!;
    expect(item.draft).toMatch(/^Hi Neha, thank you for reaching out to Utsav Weddings & Events about your wedding/);
    const enq = await b.get<Rec<{ guests: number; budget: number; city: string; event_type: string }>>(`/api/r/enquiry/${item.entity_id}`);
    expect(enq.json.data).toMatchObject({ guests: 300, budget: 400000000, city: "Jaipur", event_type: "wedding" });
  });

  it("records clear RSVPs on its own and leaves unclear ones for a person", async () => {
    const yes = await b.get<{ items: Rec<{ pax: number }>[] }>("/api/r/guest?status=yes&q=");
    expect(yes.status).toBe(200);
    const q = await b.get<{ items: QueueItem[] }>("/api/queue");
    expect(q.json.items.some((i) => / replied about Ishita & Kabir's wedding$/.test(i.title))).toBe(true);
    const convs = await b.get<{ items: { last_text: string }[] }>("/api/conversations");
    expect(convs.json.items.some((c) => /^You: Wonderful, .* We've noted 3 people/.test(c.last_text))).toBe(true);
  });

  it("lets a customer accept a proposal online, and drafts the milestone invoices", async () => {
    const props = await b.get<{ items: Rec<{ status: string; enquiry_id: string }>[] }>("/api/r/proposal?status=sent");
    const p = props.json.items[0]!;
    const view = await b.get<{ link: string; totals: { total: number; taxable: number } }>(`/api/events/proposals/${p.id}`);
    const token = view.json.link.split("/p/proposal/")[1]!;
    b.signOut();
    const pub = await b.get<{ proposal: { items: Record<string, unknown>[] }; totals: Record<string, number> }>(`/api/public/proposal/${token}`);
    expect(pub.status, pub.text).toBe(200);
    expect(pub.json.proposal.items[0]).not.toHaveProperty("cost");
    expect(pub.json.totals).not.toHaveProperty("margin");
    expect((await b.post(`/api/public/proposal/${token}/accept`, { name: "Anjali Mathur" })).status).toBe(400);
    const ok = await b.post<{ status: string }>(`/api/public/proposal/${token}/accept`, { name: "Anjali Mathur", agree: true });
    expect(ok.status, ok.text).toBe(200);
    await b.as("manager");
    const enq = await b.get<Rec<{ status: string }>>(`/api/r/enquiry/${p.data.enquiry_id}`);
    expect(enq.json.data.status).toBe("won");
    const after = await b.get<Rec<{ event_id: string }>>(`/api/r/proposal/${p.id}`);
    const inv = await b.get<{ items: Rec<{ status: string }>[] }>(`/api/r/invoice?ref=${after.json.data.event_id}`);
    expect(inv.json.items.map((i) => i.data.status)).toEqual(["draft", "draft", "draft"]);
    const money = await b.get<{ money: { contract: number; invoices: Rec[] } }>(`/api/events/events/${after.json.data.event_id}`);
    expect(money.json.money.contract).toBe(view.json.totals.taxable);
  });

  it("checks guests in from their pass, once", async () => {
    const evs = await b.get<{ items: Rec[] }>("/api/r/event?q=engagement");
    const ev = evs.json.items[0]!;
    const list = await b.get<{ guests: { id: string; status: string; at: string | null }[] }>(`/api/events/events/${ev.id}/checkin`);
    const g = list.json.guests.find((x) => x.status === "yes" && !x.at)!;
    const pass = await b.get<{ link: string }>(`/api/events/guests/${g.id}/pass`);
    const scan = await b.post<{ already: boolean }>(`/api/events/events/${ev.id}/checkin`, { token: pass.json.link });
    expect(scan.status, scan.text).toBe(200);
    expect(scan.json.already).toBe(false);
    const again = await b.post<{ already: boolean }>(`/api/events/events/${ev.id}/checkin`, { token: pass.json.link });
    expect(again.json.already).toBe(true);
    const wrong = await b.post(`/api/events/events/${ev.id}/checkin`, { token: `${pass.json.link.slice(0, -3)}abc` });
    expect(wrong.status).toBe(404);
  });

  it("shows money per event, with what's owed to vendors", async () => {
    const evs = await b.get<{ items: Rec[] }>("/api/r/event?q=birthday");
    const m = await b.get<{ money: { contract: number; vendorCost: number; margin: number; owedToVendors: number; dueFromCustomer: number } }>(`/api/events/events/${evs.json.items[0]!.id}`);
    expect(m.json.money.contract).toBe(64000000);
    expect(m.json.money.owedToVendors).toBe(0);
    expect(m.json.money.dueFromCustomer).toBe(0);
    expect(m.json.money.margin).toBe(64000000 - m.json.money.vendorCost - 1820000);
  });

  it("invites guests on WhatsApp with their pass", async () => {
    const evs = await b.get<{ items: Rec[] }>("/api/r/event?q=wedding");
    const wedding = evs.json.items.find((e) => /Ishita/.test(e.title))!;
    const invited = await b.get<{ items: Rec<{ phone: string }>[] }>(`/api/r/guest?parent=${wedding.id}&status=invited&limit=50`);
    const ids = invited.json.items.filter((g) => g.data.phone).slice(0, 2).map((g) => g.id);
    const r = await b.post<{ sent: number }>(`/api/events/events/${wedding.id}/invite`, { ids });
    expect(r.status, r.text).toBe(200);
    expect(r.json.sent).toBe(2);
  });

  it("takes enquiries from the website form", async () => {
    b.signOut();
    const r = await b.post("/api/public/enquiry", { name: "Form Person", phone: "9876500003", message: "Corporate offsite for 80 people in Jaipur next month", event_type: "corporate" });
    expect(r.status, r.text).toBe(200);
    await b.as("owner");
    const e = await b.get<{ items: Rec<{ source: string; guests: number }>[] }>("/api/r/enquiry?q=form%20person");
    expect(e.json.items[0]?.data).toMatchObject({ source: "website", guests: 80 });
    const rep = await b.get<{ bySource: unknown[]; profit: unknown[] }>("/api/events/reports");
    expect(rep.status, rep.text).toBe(200);
    expect(rep.json.profit.length).toBeGreaterThan(0);
  });
});
