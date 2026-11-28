import { beforeAll, describe, expect, it } from "vitest";
import { browser, makeEnv } from "./harness.ts";
import type { Boot, QueueItem } from "../shared/api.ts";
import type { Rec } from "../shared/schema.ts";
import { addDays, dayName, weekdayOf } from "../shared/dates.ts";

const { env } = makeEnv("dental");
const b = browser(env);
/** The next day the clinic is open (it's closed on Sundays). */
const nextOpen = (today: string) => (weekdayOf(addDays(today, 1)) === 0 ? addDays(today, 2) : addDays(today, 1));

describe("Dental OS demo", () => {
  let boot: Boot;
  beforeAll(async () => {
    const r = await b.get<Boot>("/api/boot");
    expect(r.status, r.text).toBe(200);
    boot = r.json;
  });

  it("seeds a branded demo with one person per role", () => {
    expect(boot.product).toBe("dental");
    expect(boot.brand.name).toBe("Smileline Dental");
    expect(boot.demoReady).toBe(true);
    expect(boot.demoUsers?.map((u) => u.role)).toEqual(["owner", "dentist", "frontdesk", "assistant"]);
  });

  it("refuses data until someone signs in", async () => {
    expect((await b.get("/api/dental/today")).status).toBe(401);
  });

  it("shows the front desk its day", async () => {
    await b.as("frontdesk");
    const r = await b.get<{ appointments: Rec[]; counts: Record<string, number>; queue: { open: number } }>("/api/dental/today");
    expect(r.status, r.text).toBe(200);
    expect(r.json.queue.open).toBeGreaterThan(0);
    const cal = await b.get<{ providers: Rec[]; chairs: Rec[]; appointments: Rec[] }>(`/api/dental/calendar?day=${addDays(boot.today, 1)}`);
    expect(cal.status, cal.text).toBe(200);
    expect(cal.json.providers.length).toBe(3);
    expect(cal.json.chairs.length).toBe(3);
  });

  it("drafts replies for the front desk to approve", async () => {
    const q = await b.get<{ items: (QueueItem & { draft: string | null })[] }>("/api/queue");
    expect(q.status, q.text).toBe(200);
    const titles = q.json.items.map((i) => i.title).join("\n");
    expect(titles).toMatch(/Urgent: Rahul Verma has a clinical problem/);
    expect(titles).toMatch(/Book Kavya Gowda: offer/);
    const urgent = q.json.items.find((i) => i.urgent);
    expect(urgent?.draft).toMatch(/call you shortly/);
  });

  it("books an appointment from WhatsApp, end to end", async () => {
    const before = await b.get<{ items: QueueItem[] }>("/api/queue");
    const sim = await b.post<{ conversation_id: string; outcome: string }>("/api/simulate", { phone: "9876500001", name: "Test Patient", text: `Can I book a check-up on ${dayName(nextOpen(boot.today))} evening?` });
    expect(sim.status, sim.text).toBe(200);
    expect(sim.json.outcome).toBe("offer");
    const q = await b.get<{ items: QueueItem[] }>("/api/queue");
    expect(q.json.items.length).toBe(before.json.items.length + 1);
    const offer = q.json.items.find((i) => i.conversation_id === sim.json.conversation_id)!;
    expect((await b.post(`/api/queue/${offer.id}/approve`)).status).toBe(200);

    const pick = await b.post<{ outcome: string }>("/api/simulate", { phone: "9876500001", name: "Test Patient", text: "1" });
    expect(pick.json.outcome).toBe("book");
    const q2 = await b.get<{ items: QueueItem[] }>("/api/queue");
    const booking = q2.json.items.find((i) => i.conversation_id === sim.json.conversation_id)!;
    expect(booking.title).toMatch(/^Book Test Patient on/);
    const ok = await b.post(`/api/queue/${booking.id}/approve`);
    expect(ok.status, ok.text).toBe(200);

    const patients = await b.get<{ items: Rec<{ phone: string }>[] }>("/api/r/patient?q=Test%20Patient");
    expect(patients.json.items).toHaveLength(1);
    const appts = await b.get<{ items: Rec<{ source: string; start: string }>[] }>(`/api/r/appointment?parent=${patients.json.items[0]!.id}`);
    expect(appts.json.items).toHaveLength(1);
    expect(appts.json.items[0]!.data.source).toBe("whatsapp");
    expect(appts.json.items[0]!.data.start.slice(0, 10)).toBe(nextOpen(boot.today));

    const conv = await b.get<{ messages: { direction: string; status: string; body: string }[] }>(`/api/conversations/${sim.json.conversation_id}`);
    expect(conv.json.messages.map((m) => `${m.direction}:${m.status}`)).toEqual(["in:received", "out:sent", "in:received", "out:sent"]);
    expect(conv.json.messages[3]!.body).toMatch(/^Done, Test\. You're booked with Dr/);
  });

  it("won't double-book a dentist", async () => {
    const cal = await b.get<{ appointments: Rec<{ provider_id: string; start: string; end: string; patient_id: string; status: string }>[] }>(`/api/dental/calendar?day=${nextOpen(boot.today)}`);
    const a = cal.json.appointments.find((x) => x.data.status !== "cancelled")!;
    const clash = await b.post("/api/r/appointment", { patient_id: a.data.patient_id, provider_id: a.data.provider_id, start: a.data.start, end: a.data.end });
    expect(clash.status).toBe(409);
  });

  it("bills a plan, takes a part payment and keeps the receipt numbers", async () => {
    await b.as("owner");
    const plans = await b.get<{ items: Rec<{ title: string; items: { id: string; status: string }[] }>[] }>("/api/r/plan?q=root");
    const plan = plans.json.items[0]!;
    const inv = await b.post<Rec<{ status: string; items: unknown[] }>>(`/api/dental/plans/${plan.id}/invoice`, {});
    expect(inv.status, inv.text).toBe(201);
    expect(inv.json.data.status).toBe("draft");
    const issued = await b.post<Rec<{ number: string; status: string }>>(`/api/billing/invoices/${inv.json.id}/issue`);
    expect(issued.json.data.number).toMatch(/^INV\/\d{2}-\d{2}\/\d{4}$/);
    const pay = await b.post<Rec<{ receipt: string }>>(`/api/billing/invoices/${inv.json.id}/payments`, { amount: 100000, mode: "upi" });
    expect(pay.status, pay.text).toBe(201);
    const view = await b.get<{ due: number; invoice: Rec<{ status: string; paid: number }>; upi: string | null; link: string | null }>(`/api/billing/invoices/${inv.json.id}`);
    expect(view.json.invoice.data.status).toBe("part_paid");
    expect(view.json.upi).toMatch(/^upi:\/\/pay\?pa=smileline\.demo%40examplebank/);
    expect(view.json.link).toMatch(/\/p\/invoice\//);
    const token = view.json.link!.split("/p/invoice/")[1]!;
    const pub = await b.get<{ due: number }>(`/api/public/invoice/${token}`);
    expect(pub.status).toBe(200);
    expect(pub.json.due).toBe(view.json.due);
    expect((await b.get(`/api/public/invoice/${token.slice(0, -2)}xx`)).status).toBe(404);
  });

  it("sends tomorrow's reminders on their own (Within limits)", async () => {
    const r = await b.post<{ result: Record<string, number> }>("/api/admin/jobs/run", { job: "reminders" });
    expect(r.status, r.text).toBe(200);
    // None on a Saturday: the clinic is closed on Sundays.
    if (weekdayOf(addDays(boot.today, 1)) !== 0) expect(r.json.result.reminders).toBeGreaterThan(0);
    const again = await b.post<{ result: Record<string, number> }>("/api/admin/jobs/run", { job: "reminders" });
    expect(again.json.result.reminders).toBe(0);
  });

  it("lets patients book online", async () => {
    b.signOut();
    const page = await b.get<{ treatments: { id: string; name: string }[] }>("/api/public/booking");
    expect(page.status, page.text).toBe(200);
    const t = page.json.treatments.find((x) => /Check-up/.test(x.name))!;
    const day = addDays(boot.today, 2);
    const slots = await b.get<{ slots: { start: string; provider_id: string }[] }>(`/api/public/booking/slots?treatment_id=${t.id}&day=${day}`);
    expect(slots.status, slots.text).toBe(200);
    if (!slots.json.slots.length) return;
    const s = slots.json.slots[0]!;
    const booked = await b.post<{ ok: boolean; when: string }>("/api/public/booking", { name: "Online Person", phone: "9876500002", treatment_id: t.id, start: s.start, provider_id: s.provider_id });
    expect(booked.status, booked.text).toBe(200);
    expect(booked.json.ok).toBe(true);
  });

  it("produces reports", async () => {
    await b.as("owner");
    const r = await b.get<{ collections: unknown[]; byProvider: { name: string; payout: number }[] }>("/api/dental/reports");
    expect(r.status, r.text).toBe(200);
    expect(r.json.collections.length).toBeGreaterThan(80);
    expect(r.json.byProvider.find((p) => p.name === "Dr Sameer Khan")?.payout).toBeGreaterThan(0);
  });
});
