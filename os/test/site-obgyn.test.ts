// OB/GYN OS's website parts the React site reads (src/pages/obgyn/site/):
// the law line on the site block, each scan or test's plain-words key, and
// her page's discreet reminder. Against the demo.
import { beforeAll, describe, expect, it } from "vitest";
import { browser, makeEnv } from "./harness.ts";
import type { Rec } from "../shared/schema.ts";
import type { AskResponse, MeLinkResponse, MePage, SiteResponse, SlotsCard } from "../shared/site.ts";
import type { MeObgyn, ObgynDueCard, OpenResponse } from "../shared/products/obgyn/site.ts";
import { EXPLAIN_KEYS } from "../shared/products/obgyn/explain.ts";
import { addDays, formatDate } from "../shared/dates.ts";

const { env } = makeEnv("obgyn");
const b = browser(env);
let ipSeq = 0;
const ip = () => ({ "cf-connecting-ip": `198.51.100.${++ipSeq}` });

describe("OB/GYN OS website parts", () => {
  let site: SiteResponse;
  beforeAll(async () => {
    const r = await b.get<SiteResponse>("/api/public/site");
    expect(r.status, r.text).toBe(200);
    site = r.json;
  });

  it("gives the law on the baby's sex for wherever scans are offered", () => {
    expect(site.obgyn!.law).toMatch(/PCPNDT Act/);
    expect(site.obgyn!.law).toMatch(/baby's sex/);
  });

  it("links each scan and test to its plain-words note", () => {
    const items = site.obgyn!.scans_tests;
    const notes = site.site.obgyn_explain ?? [];
    expect(items.length).toBeGreaterThan(3);
    for (const t of items) if (t.key) expect(Object.keys(EXPLAIN_KEYS)).toContain(t.key);
    const anomaly = items.find((t) => /anomaly/i.test(t.name));
    expect(anomaly?.key).toBe("anomaly");
    expect(notes.some((n) => n.key === anomaly?.key)).toBe(true);
    expect(items.find((t) => /glucose/i.test(t.name))?.key).toBe("gtt");
    expect(items.find((t) => /pap/i.test(t.name))?.key).toBe("pap");
  });

  it("reads a date in a due-date question as her last period, never as a day to book", async () => {
    const today = site.today;
    // A day and month without a year, some weeks ago (it could also be read as next year's).
    const lmp = addDays(today, -140);
    const r = await b.call<AskResponse>("POST", "/api/public/site/ask", { message: `My last period started on ${formatDate(lmp, { long: true, noYear: true })}` }, ip());
    expect(r.status, r.text).toBe(200);
    const due = r.json.cards.find((c) => c.type === "obgyn_due") as ObgynDueCard | undefined;
    expect(due?.lmp).toBe(lmp);
    const slots = r.json.cards.find((c) => c.type === "slots") as SlotsCard | undefined;
    if (slots?.slots[0]) expect(slots.slots[0].date <= addDays(today, 21)).toBe(true);
    for (const m of r.json.reply.match(/\b20\d\d\b/g) ?? []) expect(Number(m)).toBeLessThanOrEqual(Number(due!.edd.slice(0, 4)));
  });

  it("keeps the capital on days and months when the next step is later", async () => {
    // About 15 weeks: the next step (the anomaly scan) is weeks away, so its window starts with a day's name.
    const r = await b.call<AskResponse>("POST", "/api/public/site/due-date", { weeks: 15, days: 0 }, ip());
    expect(r.status, r.text).toBe(200);
    expect(r.json.reply).not.toMatch(/\b(mon|tue|wed|thu|fri|sat|sun) \d/);
    const lmp = addDays(site.today, -105);
    const l = await b.call<AskResponse>("POST", "/api/public/site/due-date", { lmp }, ip());
    expect(l.status, l.text).toBe(200);
    expect(l.json.reply).toMatch(/Next: the /);
    expect(l.json.reply).not.toMatch(/\b(mon|tue|wed|thu|fri|sat|sun) \d/);
  });

  describe("her page", () => {
    let token = "";
    let dob = "";
    beforeAll(async () => {
      await b.as("owner");
      const pt = (await b.get<{ items: Rec<{ phone: string; dob: string }>[] }>("/api/r/patient?q=Sneha%20Patil")).json.items[0]!;
      dob = pt.data.dob;
      b.signOut();
      const r = await b.call<MeLinkResponse>("POST", "/api/public/me/link", { phone: pt.data.phone }, ip());
      expect(r.status, r.text).toBe(200);
      token = r.json.link!.split("/p/me/")[1]!;
    });

    it("says nothing about reminders or scans while locked", async () => {
      const r = await b.get<MePage & MeObgyn>(`/api/public/me/${token}`);
      expect(r.status, r.text).toBe(200);
      expect(r.json.locked).toBe(true);
      expect(r.json.reminder).toBeNull();
      expect(r.json.reminder_rule).toBe("");
      expect(r.json.law).toBe("");
    });

    it("shows the reminder as it will be sent: when and where, never a test, a scan or her pregnancy", async () => {
      const r = await b.call<OpenResponse>("POST", `/api/public/me/${token}/obgyn/open`, { dob }, ip());
      expect(r.status, r.text).toBe(200);
      const page = r.json.page;
      expect(page.law).toMatch(/PCPNDT Act/);
      expect(page.reminder_rule).toMatch(/never a test or a condition/);
      const next = page.upcoming.find((v) => v.status !== "cancelled");
      if (!next) return expect(page.reminder).toBeNull();
      expect(page.reminder).not.toBeNull();
      const text = page.reminder!.text;
      expect(text).toMatch(/Sneha/);
      expect(text).toMatch(/Janani/);
      expect(text).not.toMatch(/scan|test|pregnan|antenatal|anomaly|ultrasound|baby|vaccine|weeks?\b/i);
      expect(page.reminder!.when_label).toMatch(/the day before$/);
    });
  });
});
