import { describe, expect, it } from "vitest";
import { checkInput, checkXray, clean, sampleFor, scoreXray, type Xray } from "../src/lib/xray.ts";

const good: Xray = {
  workflow: "Answering quote requests",
  steps: [
    { name: "Collect", owner: "software", why: "From the inbox.", exceptions: [] },
    { name: "Read", owner: "ai", why: "Messy text.", exceptions: ["Photos"] },
    { name: "Price", owner: "software", why: "Rate sheet.", exceptions: [] },
    { name: "Approve", owner: "person", why: "A price is a promise.", exceptions: [] },
  ],
  watch: ["Same as last time"],
  impact: { revenue: "More jobs won.", cost: "Hours back.", risk: "Person approves." },
  tools: ["Gmail", "Tally"],
  sprint: "Find the exceptions.",
};

describe("clean", () => {
  it("strips markup and control characters and collapses spaces", () => {
    expect(clean("<b>Hi</b>\n\tthere  <script>x</script>", 80)).toBe("Hi there x");
  });
  it("caps length on a word boundary with an ellipsis", () => {
    const out = clean("one two three four five six seven", 20);
    expect(out.length).toBeLessThanOrEqual(20);
    expect(out.endsWith("…")).toBe(true);
  });
  it("turns non-strings into empty text", () => {
    expect(clean(42, 10)).toBe("");
    expect(clean(null, 10)).toBe("");
  });
});

describe("checkXray", () => {
  it("accepts a well-formed result", () => {
    const r = checkXray(good);
    expect(r.errors).toEqual([]);
    expect(r.xray?.steps).toHaveLength(4);
  });

  it("requires a person step", () => {
    const r = checkXray({ ...good, steps: good.steps.map((s) => ({ ...s, owner: s.owner === "person" ? "software" : s.owner })) });
    expect(r.ok).toBe(false);
    expect(r.errors.join()).toMatch(/person/);
  });

  it("limits AI to half the steps", () => {
    // 4 of 7 steps would be AI; at most 3 are allowed.
    const ai = (name: string) => ({ name, owner: "ai", why: "x", exceptions: [] });
    const steps = [...good.steps, ai("Draft"), ai("Summarise"), ai("Classify")];
    const r = checkXray({ ...good, steps });
    expect(r.errors.join()).toMatch(/at most half/);
  });

  it("rejects too few steps and unknown owners", () => {
    const r = checkXray({ ...good, steps: [{ name: "x", owner: "robot", why: "y", exceptions: [] }] });
    expect(r.errors.join()).toMatch(/at least 3 steps/);
    expect(r.errors.join()).toMatch(/owner must be/);
  });

  it("cleans model text so it can never carry markup", () => {
    const r = checkXray({ ...good, workflow: '<img src=x onerror="alert(1)">Quotes' });
    expect(r.xray?.workflow).toBe("Quotes");
  });

  it("survives garbage", () => {
    for (const v of [null, "text", 3, [], { steps: "no" }]) expect(checkXray(v).ok).toBe(false);
  });
});

describe("checkInput", () => {
  it("asks for more detail when too short and less when too long", () => {
    expect(checkInput("quotes")).toMatch(/more detail/);
    expect(checkInput("x".repeat(801))).toMatch(/under 800/);
    expect(checkInput(undefined)).toMatch(/Describe/);
    expect(checkInput("Customers email us for quotes and we reply by hand.")).toBeNull();
  });
});

describe("samples", () => {
  it("every sample passes the house rules", () => {
    for (const text of ["quote", "invoice", "appointment", "something else entirely"]) {
      const r = checkXray(sampleFor(text));
      expect(r.errors, text).toEqual([]);
    }
  });
  it("picks a sample by topic", () => {
    expect(sampleFor("We type supplier invoices into Tally").workflow).toMatch(/invoice/i);
    expect(sampleFor("Patients book on WhatsApp").workflow).toMatch(/appointment/i);
  });
});

describe("scoreXray", () => {
  it("passes a good result and checks the tools are kept", () => {
    expect(scoreXray(good, { tools: ["tally"], personAbout: ["price", "promise"] }).pass).toBe(true);
    expect(scoreXray(good, { tools: ["zoho"] }).failures.join()).toMatch(/tools/);
  });
  it("fails a result that recommends switching software", () => {
    const r = scoreXray({ ...good, sprint: "Plan the migration to a new CRM." });
    expect(r.failures).toContain("suggests switching software");
  });
});
