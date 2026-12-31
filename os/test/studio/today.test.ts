// Studio OS's Today (GET /api/studio/today): only counts the data gives,
// the same numbers the menu shows, and money only for roles with Billing.
import { describe, expect, it } from "vitest";
import { browser, makeEnv } from "../harness.ts";
import type { Boot } from "../../shared/api.ts";

interface Today {
  today: string;
  queue: { open: number; urgent: number } | null;
  unread: number | null;
  billing: { open_invoices: number; outstanding: number; collected: number; week: { payments: number; amount: number } } | null;
}
type Counts = { queue: number; urgent: number; unread: number };

describe("Studio OS Today", () => {
  const { env } = makeEnv("studio");
  const owner = browser(env);
  const manager = browser(env);
  const member = browser(env);

  it("starts empty on a new demo: nothing waiting, no money", async () => {
    const boot = await owner.get<Boot>("/api/boot");
    expect(boot.status, boot.text).toBe(200);
    await owner.as("owner");
    const r = await owner.get<Today>("/api/studio/today");
    expect(r.status, r.text).toBe(200);
    expect(r.json.today).toBe(boot.json.today);
    expect(r.json.queue).toEqual({ open: 0, urgent: 0 });
    expect(r.json.unread).toBe(0);
    expect(r.json.billing).toEqual({ open_invoices: 0, outstanding: 0, collected: 0, week: { payments: 0, amount: 0 } });
  });

  it("counts a WhatsApp message waiting for a person, as the menu does", async () => {
    const sim = await owner.post<{ outcome: string }>("/api/simulate", { phone: "9000030099", name: "Test Client", text: "Hello, can someone call me about our website?" });
    expect(sim.status, sim.text).toBe(200);
    await owner.settle();
    const [today, counts] = await Promise.all([owner.get<Today>("/api/studio/today"), owner.get<Counts>("/api/counts")]);
    expect(today.json.queue?.open).toBe(1);
    expect(today.json.queue).toEqual({ open: counts.json.queue, urgent: counts.json.urgent });
    expect(today.json.unread).toBe(counts.json.unread);
  });

  it("gives money only to roles with Billing", async () => {
    await manager.as("manager");
    const m = await manager.get<Today>("/api/studio/today");
    expect(m.status, m.text).toBe(200);
    expect(m.json.billing).not.toBeNull();

    await member.as("member");
    const t = await member.get<Today>("/api/studio/today");
    expect(t.status, t.text).toBe(200);
    expect(t.json.billing).toBeNull();
    expect(t.text).not.toMatch(/outstanding|collected/);
    expect(t.json.queue?.open).toBe(1);
  });

  it("answers only for people signed in", async () => {
    const stranger = browser(env);
    expect((await stranger.get("/api/studio/today")).status).toBe(401);
  });
});
