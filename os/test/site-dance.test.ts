// Dance OS's website parts the React site reads (src/pages/dance/site/):
// the site block's batches and live free places, the finder's filter over
// them, the free trial, a family's fees, the sangeet estimate and enquiry,
// and a parent's page for their child with "can't come". Against the demo.
import { beforeAll, describe, expect, it } from "vitest";
import { browser, makeEnv } from "./harness.ts";
import type { Card, MePage, SiteAnswer, SiteResponse } from "../shared/site.ts";
import type { DanceChoreoCard, DanceFeesCard, DanceSessionItem, DanceTrialCard, MeDance, SiteDance } from "../shared/products/dance/site.ts";
import { batchesFor, fitLine } from "../src/pages/dance/site/find.ts";

const { env } = makeEnv("dance");
const b = browser(env);
let ipSeq = 0;
const ip = () => ({ "cf-connecting-ip": `198.51.100.${++ipSeq}` });
const card = <T extends Card>(a: { cards: Card[] }, type: T["type"]) => a.cards.find((c) => c.type === type) as T | undefined;
/** British style: no exclamation marks or em dashes. */
const plain = (a: unknown) => expect(JSON.stringify(a)).not.toMatch(/[!—]/);

describe("Dance OS website parts", () => {
  let site: SiteResponse;
  let d: SiteDance;
  beforeAll(async () => {
    const r = await b.get<SiteResponse>("/api/public/site");
    expect(r.status, r.text).toBe(200);
    site = r.json;
    d = site.dance!;
  });

  it("gives each batch its live free places, never more than the room holds", () => {
    expect(d.batches.length).toBeGreaterThan(3);
    for (const x of d.batches) {
      expect(x.free).toBeGreaterThanOrEqual(0);
      expect(x.free).toBeLessThanOrEqual(x.capacity);
      expect(x.free_label).toBe(x.free === 0 ? "Full" : x.free === 1 ? "1 place left" : `${x.free} places left`);
      // A free trial only goes where there's a place.
      if (x.next) expect(x.next.free).toBeGreaterThan(0);
    }
    expect(d.week.classes.length).toBeGreaterThan(0);
    expect(d.show?.name).toBeTruthy();
  });

  it("finds batches by age, style and day the way the home finder does", () => {
    const kids = batchesFor(d, { age: "7", style: "bollywood", days: "weekdays" });
    expect(kids.map((x) => x.name)).toContain("Bollywood kids");
    for (const x of kids) {
      expect(x.style).toBe("bollywood");
      expect(x.age_min ?? 0).toBeLessThanOrEqual(7);
      expect(x.age_max === null || x.age_max >= 7).toBe(true);
      expect(x.days.some((day) => day !== "sat" && day !== "sun")).toBe(true);
    }
    for (const x of batchesFor(d, { age: "adult", style: "any", days: "weekends" })) {
      expect(x.age_max === null || x.age_max >= 18).toBe(true);
      expect(x.days.some((day) => day === "sat" || day === "sun")).toBe(true);
    }
    expect(fitLine([])).toBe("Nothing fits that yet");
    expect(fitLine(kids)).toMatch(/^1 batch fits|^\d batches fit/);
  });

  it("books a free trial for a child, asking for the child's name", async () => {
    const batch = d.batches.find((x) => x.trial && x.next && x.age_max !== null && x.age_max < 18)!;
    const trial = { batch_id: batch.id, date: batch.next!.date };
    const missing = await b.call<{ field?: string }>("POST", "/api/public/site/trial", { name: "Meera Shah", phone: "+91 98200 12345", trials: [trial] }, ip());
    expect(missing.status).toBe(400);
    expect(missing.text).toMatch(/child/i);
    const r = await b.call<SiteAnswer>("POST", "/api/public/site/trial", { name: "Meera Shah", phone: "+91 98200 12345", trials: [{ ...trial, child_name: "Kabir", age: batch.age_min ?? 8 }] }, ip());
    expect(r.status, r.text).toBe(200);
    const booked = card<DanceTrialCard>(r.json, "dance_trial")!;
    expect(booked.state).toBe("booked");
    expect(booked.sessions[0]!.batch).toBe(batch.name);
    expect(booked.text).toMatch(/WhatsApp/);
    plain(r.json);
  });

  it("prices a family and a sangeet from the studio's own fees", async () => {
    const fees = await b.call<SiteAnswer>("POST", "/api/public/site/fees", { kids: [{ age: 7 }, { age: 11 }] }, ip());
    expect(fees.status, fees.text).toBe(200);
    const q = card<DanceFeesCard>(fees.json, "dance_fees")!.quote!;
    expect(q.lines).toHaveLength(2);
    if (d.sibling_pct > 0) expect(q.lines[1]!.discount?.amount).toBeGreaterThan(0);
    expect(q.monthly.amount).toBe(q.lines.reduce((s, l) => s + l.amount.amount, 0));
    const est = await b.call<SiteAnswer>("POST", "/api/public/site/choreo/estimate", { kind: "sangeet", dancers: 8, weeks: 3 }, ip());
    expect(est.status, est.text).toBe(200);
    const c = card<DanceChoreoCard>(est.json, "dance_choreo")!;
    expect(c.estimate.total.amount).toBeGreaterThan(0);
    const lead = await b.call<SiteAnswer>("POST", "/api/public/site/choreo", { name: "Riya Kapoor", phone: "+91 98200 54321", facts: { kind: "sangeet", dancers: 8, weeks: 3 } }, ip());
    expect(lead.status, lead.text).toBe(200);
    expect(lead.json.cards[0]).toMatchObject({ type: "lead", state: "sent" });
    plain([fees.json, est.json, lead.json]);
  });

  describe("a parent's page for their child", () => {
    let token = "";
    let page: MeDance & MePage;
    beforeAll(async () => {
      const r = await b.call<{ link?: string }>("POST", "/api/public/me/link", { phone: "+919000051001" }, ip());
      expect(r.status, r.text).toBe(200);
      token = r.json.link!.split("/p/me/")[1]!;
      const p = await b.get<MeDance & MePage>(`/api/public/me/${token}`);
      expect(p.status, p.text).toBe(200);
      page = p.json;
    });

    it("greets the parent and names the child", () => {
      expect(page.student.minor).toBe(true);
      expect(page.first_name).not.toBe(page.student.first);
      expect(page.student.batches.length).toBeGreaterThan(0);
    });

    it("marks a class as missed with notice and offers only make-ups with a free place", async () => {
      const next = page.upcoming.find((u) => u.status === "on" && !u.mark)!;
      const r = await b.call<{ reply: string; credit_id: string; options: DanceSessionItem[] }>("POST", `/api/public/me/${token}/excuse`, { batch_id: next.batch_id, date: next.date }, ip());
      expect(r.status, r.text).toBe(200);
      expect(r.json.reply).toMatch(/^Done:/);
      for (const o of r.json.options) expect(o.free).toBeGreaterThan(0);
      const again = await b.get<MeDance & MePage>(`/api/public/me/${token}`);
      expect(again.json.upcoming.find((u) => u.batch_id === next.batch_id && u.date === next.date)?.mark).toBeTruthy();
      // Someone else's class looks like no class at all.
      const other = d.batches.find((x) => !page.student.batches.some((s) => s.id === x.id))!;
      expect((await b.call("POST", `/api/public/me/${token}/excuse`, { batch_id: other.id, date: next.date }, ip())).status).toBe(404);
      plain(r.json);
    });
  });
});
