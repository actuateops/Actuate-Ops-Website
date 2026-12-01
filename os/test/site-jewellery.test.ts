// Jewellery OS's website: what the built site relies on from the API. The
// rates say when the studio set them, the hallmark line points to the BIS
// CARE app, Price it's default example comes out of the one calculator line
// by line, and nothing the public sees carries a cost, a margin or a
// craftsman's rate. The website's own fields are checked on save.
import { beforeAll, describe, expect, it } from "vitest";
import { browser, makeEnv } from "./harness.ts";
import type { OldGoldCard, PriceItCard, SiteJewellery } from "../shared/products/jewellery/site.ts";
import type { SiteAnswer, SiteContent, SiteResponse } from "../shared/site.ts";

const { env } = makeEnv("jewellery");
const b = browser(env);
let ipSeq = 0;
const ip = () => ({ "cf-connecting-ip": `198.51.100.${++ipSeq}` });
/** Every key anywhere in a JSON value. */
const keysIn = (v: unknown, out = new Set<string>()): Set<string> => {
  if (Array.isArray(v)) v.forEach((x) => keysIn(x, out));
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) (out.add(k), keysIn(x, out));
  return out;
};
const COSTS = /cost|margin|wage|karigar|craftsman_rate|labour_rate/i;

describe("Jewellery OS website", () => {
  let j: SiteJewellery;
  beforeAll(async () => {
    const r = await b.get<SiteResponse>("/api/public/site");
    expect(r.status, r.text).toBe(200);
    j = r.json.jewellery!;
  });

  it("says when the studio set today's rates, in the install's time", () => {
    expect(j.rates.today).toBe(true);
    expect(j.rates.note).toBe("Set by the studio this morning, a gram");
    // The demo's rates are entered at 10:40 in the morning, India time.
    expect(j.rates.set_label).toBe(`Set at 10:40 am on ${j.rates.date_label}`);
  });

  it("points to checking the HUID in the BIS CARE app", () => {
    expect(j.hallmark.text).toMatch(/HUID/);
    expect(j.hallmark.check).toMatch(/BIS CARE app/);
  });

  it("works out Price it's default example line by line: 10 g of 22K at 10% making", async () => {
    const r = await b.call<SiteAnswer>("POST", "/api/public/site/jewellery/price", { purity: "k22", grams: "10", making_pct: "10" }, ip());
    expect(r.status, r.text).toBe(200);
    const c = r.json.cards.find((x) => x.type === "gold_price") as PriceItCard;
    expect(c.lines.map((l) => [l.label, l.amount.label])).toEqual([
      ["Gold, 10 g × ₹11,780", "₹1,17,800"],
      ["Making, 10%", "₹11,780"],
    ]);
    expect(c.gst.map((g) => [g.label, g.amount.label])).toEqual([["GST 3% on ₹1,29,580", "₹3,887.40"]]);
    expect(c.about.label).toBe("₹1,33,467");
    expect(c.rule_note).toBeNull();
  });

  it("says what's wrong with a weight or making the calculator can't use", async () => {
    const w = await b.call<{ error: string; field?: string }>("POST", "/api/public/site/jewellery/price", { purity: "k22", grams: "ten" }, ip());
    expect(w.status).toBe(400);
    const m = await b.call<{ error: string; field?: string }>("POST", "/api/public/site/jewellery/price", { purity: "k22", grams: "10", making_pct: "abc" }, ip());
    expect(m.status).toBe(400);
  });

  it("puts the PAN and cash rules on a price above ₹2 lakh", async () => {
    const r = await b.call<SiteAnswer>("POST", "/api/public/site/jewellery/price", { purity: "k22", grams: "30", making_pct: "12" }, ip());
    expect(r.status, r.text).toBe(200);
    const c = r.json.cards.find((x) => x.type === "gold_price") as PriceItCard;
    expect(c.rule_note).toMatch(/PAN/);
    expect(c.rule_note).toMatch(/cash/);
  });

  it("estimates old gold at today's rate less the melting deduction", async () => {
    const r = await b.call<SiteAnswer>("POST", "/api/public/site/jewellery/oldgold", { grams: "20", purity: "k22" }, ip());
    expect(r.status, r.text).toBe(200);
    const c = r.json.cards.find((x) => x.type === "old_gold") as OldGoldCard;
    expect([c.value?.label, c.deduction?.label, c.estimate?.label, c.deduction_pct]).toEqual(["₹2,35,600", "₹4,712", "₹2,30,888", 2]);
  });

  it("never shows a cost, a margin or a craftsman's rate on the website", async () => {
    const cat = await b.call<SiteAnswer>("POST", "/api/public/site/jewellery/catalogue", { text: "" }, ip());
    expect(cat.status, cat.text).toBe(200);
    for (const k of [...keysIn(j), ...keysIn(cat.json)]) expect(k).not.toMatch(COSTS);
  });

  it("approves the design from the customer's own page, as its Approve button does", async () => {
    const link = await b.call<{ link?: string }>("POST", "/api/public/me/link", { phone: "+919000070001" }, ip());
    expect(link.status, link.text).toBe(200);
    const token = String(link.json.link).split("/p/me/")[1]!;
    const page = await b.get<{ first_name: string; orders: { number: string; design: { version: number; token: string | null; approval: string } | null; money: unknown; team: unknown }[] }>(`/api/public/me/${token}`);
    expect(page.status, page.text).toBe(200);
    expect(page.json.first_name).toBe("Sneha");
    for (const k of keysIn(page.json)) expect(k).not.toMatch(COSTS);
    const d = page.json.orders.find((o) => o.design?.approval === "waiting")!.design!;
    expect(d.token).toBeTruthy();
    // Approving needs their name.
    const noName = await b.call("POST", `/api/public/jewellery/approval/${d.token}`, { decision: "approve", version: d.version, name: "" }, ip());
    expect(noName.status).toBe(400);
    const ok = await b.call<{ ok: boolean; state: string; reply: string }>("POST", `/api/public/jewellery/approval/${d.token}`, { decision: "approve", version: d.version, name: "Sneha Reddy" }, ip());
    expect(ok.status, ok.text).toBe(200);
    expect(ok.json.state).toBe("approved");
    const after = await b.get<{ orders: { design: { approval: string; approved_label: string; actions: unknown[] } | null }[] }>(`/api/public/me/${token}`);
    const approved = after.json.orders.find((o) => o.design?.approval === "approved")!.design!;
    expect(approved.approved_label).toMatch(/^Approved by Sneha Reddy on /);
    expect(approved.actions).toEqual([]);
  });

  it("checks the website's own fields when the owner saves them", async () => {
    await b.as("owner");
    const content = (await b.get<{ site: SiteContent }>("/api/admin/settings")).json.site;
    const tooMany = Array.from({ length: 13 }, (_, i) => ({ title: `Tip ${i + 1}`, text: "Wipe it with a soft cloth." }));
    const bad = await b.call("PUT", "/api/admin/settings/site", { ...content, jewellery_care: tooMany });
    expect(bad.status, bad.text).toBe(400);
    const ok = await b.call("PUT", "/api/admin/settings/site", { ...content, jewellery_care: [{ title: "Gold", text: "Wipe it with a soft cloth." }], ring_note: "We measure it free." });
    expect(ok.status, ok.text).toBe(200);
    const site = (await b.get<SiteResponse>("/api/public/site")).json.jewellery!;
    expect(site.care).toEqual([{ title: "Gold", text: "Wipe it with a soft cloth." }]);
    expect(site.ring_note).toBe("We measure it free.");
  });
});
