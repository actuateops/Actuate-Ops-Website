// Task 27: the full service catalogue. Studio OS sells what actuateops.com
// sells (shared/products/studio/vocab.ts), in the website's groups, and
// every service has a valid built-in playbook that never asks for a
// password. Plain functions, no Worker.
import { describe, expect, it } from "vitest";
import { PLAYBOOKS, SECRET_WORDS, planFromPlaybook, playbookFor, validatePlaybook } from "../../shared/products/studio/playbooks.ts";
import { SERVICE_GROUPS, SERVICES, groupOf, serviceLabelOf, serviceLineOf } from "../../shared/products/studio/vocab.ts";

/** Every string anywhere in a value. */
const strings = (v: unknown): string[] => (typeof v === "string" ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === "object" ? Object.values(v).flatMap(strings) : []);
const ids = SERVICES.map((s) => s.value as string);
const byService = (s: string) => PLAYBOOKS.find((p) => p.service === s)!;
const textOf = (s: string) => strings(byService(s)).join("\n");

describe("The service list", () => {
  it("keeps the first seven ids, so saved records and the demo stay valid", () => {
    for (const id of ["website", "branding", "seo", "marketing", "crm", "ai_os", "other"]) expect(ids).toContain(id);
  });

  it("has every service actuateops.com sells, named as the website names them, plus CRM, the AI OS and Other", () => {
    expect(SERVICES.map((s) => [s.value, s.label])).toEqual([
      ["website", "Website design and development"],
      ["store", "Online stores"],
      ["webapp", "Web apps and portals"],
      ["mobile", "Mobile apps"],
      ["crm", "CRM and sales tools"],
      ["seo", "SEO"],
      ["aeo", "AEO"],
      ["marketing", "Digital marketing"],
      ["content", "Content and copywriting"],
      ["local", "Local listings"],
      ["branding", "Brand identity"],
      ["uiux", "UI and UX design"],
      ["graphics", "Graphics and video"],
      ["dashboards", "Dashboards and reports"],
      ["integrations", "Integrations"],
      ["migration", "Data clean-up and migration"],
      ["hosting", "Hosting and care"],
      ["security", "Security and backups"],
      ["support", "Support"],
      ["ai_os", "AI OS"],
      ["other", "Other"],
    ]);
  });

  it("uses unique ids, labels and lines", () => {
    expect(new Set(ids).size).toBe(SERVICES.length);
    expect(new Set(SERVICES.map((s) => s.label.toLowerCase())).size).toBe(SERVICES.length);
    expect(new Set(SERVICES.map((s) => s.line)).size).toBe(SERVICES.length);
  });

  it("gives every service its own one-line description", () => {
    for (const s of SERVICES) {
      expect(s.line.trim(), s.value).toBe(s.line);
      expect(s.line, s.value).toMatch(/^[A-Z].{10,140}\.$/);
      expect(serviceLineOf(s.value)).toBe(s.line);
    }
  });

  it("finds a label for every service, and falls back to the value", () => {
    expect(serviceLabelOf("crm")).toBe("CRM and sales tools");
    expect(serviceLabelOf("podcasts")).toBe("podcasts");
    expect(serviceLineOf("podcasts")).toBe("");
  });
});

describe("The service groups", () => {
  it("are the website's five, then the AI OS and Other, each with a label and a line", () => {
    expect(SERVICE_GROUPS.map((g) => [g.id, g.label])).toEqual([
      ["build", "Build"],
      ["grow", "Grow"],
      ["design", "Design"],
      ["data", "Data"],
      ["care", "Care"],
      ["ai_os", "AI OS"],
      ["other", "Other"],
    ]);
    for (const g of SERVICE_GROUPS) {
      expect(g.line, g.id).toMatch(/^[A-Z].{10,140}\.$/);
      expect(g.services.length, g.id).toBeGreaterThan(0);
    }
    expect(new Set(SERVICE_GROUPS.map((g) => g.label)).size).toBe(SERVICE_GROUPS.length);
  });

  it("put every service in exactly one group, and list them in the order of SERVICES", () => {
    const grouped: string[] = SERVICE_GROUPS.flatMap((g) => [...g.services]);
    for (const id of ids) expect(grouped.filter((x) => x === id), id).toHaveLength(1);
    expect(grouped).toEqual(ids);
  });

  it("match the website's groups", () => {
    const members = Object.fromEntries(SERVICE_GROUPS.map((g) => [g.id, [...g.services]]));
    expect(members).toEqual({
      build: ["website", "store", "webapp", "mobile", "crm"],
      grow: ["seo", "aeo", "marketing", "content", "local"],
      design: ["branding", "uiux", "graphics"],
      data: ["dashboards", "integrations", "migration"],
      care: ["hosting", "security", "support"],
      ai_os: ["ai_os"],
      other: ["other"],
    });
    expect(groupOf("crm").id).toBe("build");
    expect(groupOf("podcasts").id).toBe("other");
  });
});

describe("Every service's playbook", () => {
  it("exists, is valid and has its own name", () => {
    for (const id of ids) {
      const p = playbookFor(id as never);
      expect(p.service, id).toBe(id);
      expect(validatePlaybook(p), id).toEqual([]);
      expect(() => planFromPlaybook(p, "2027-02-01"), id).not.toThrow();
    }
    expect(PLAYBOOKS.map((p) => p.service)).toEqual(ids);
    expect(new Set(PLAYBOOKS.map((p) => p.name.toLowerCase())).size).toBe(PLAYBOOKS.length);
  });

  it("has stages, items, deliverables, requests and, where it needs them, access", () => {
    for (const p of PLAYBOOKS) {
      expect(p.stages.length, p.service).toBeGreaterThanOrEqual(2);
      expect(p.stages.flatMap((s) => s.items).length, p.service).toBeGreaterThanOrEqual(6);
      expect(p.deliverables.length, p.service).toBeGreaterThan(0);
      expect(p.requests.length, p.service).toBeGreaterThanOrEqual(2);
    }
    for (const id of ids.filter((x) => !["branding", "graphics", "other"].includes(x))) expect(byService(id).access.length, id).toBeGreaterThan(0);
  });

  it("never asks for a password, a passcode, login details or a one-time code", () => {
    for (const p of PLAYBOOKS) {
      for (const s of strings(p)) {
        expect(s, p.service).not.toMatch(/pass\s?word|pass\s?code|log-?\s?in details|sign-?\s?in details/i);
        expect(s, p.service).not.toMatch(SECRET_WORDS);
      }
    }
  });

  it("asks for access by adding our team (or our business) with a role, never by sending a key", () => {
    for (const p of PLAYBOOKS) {
      for (const a of p.access) {
        expect(`${a.what}\n${a.how}`, `${p.service} ${a.system}`).toMatch(/our team email|business portfolio ID|No user needed/);
        expect(a.how, `${p.service} ${a.system}`).not.toMatch(/send (?:us )?(?:the|your) key|email (?:us )?(?:the|your) key/i);
      }
    }
  });

  it("keeps the playbooks short enough that several fit in one onboarding", () => {
    for (const p of PLAYBOOKS) expect(p.stages.flatMap((s) => s.items).length, p.service).toBeLessThanOrEqual(30);
  });
});

describe("The ongoing services", () => {
  it("bill monthly by default, and the projects bill once", () => {
    const monthly = ["seo", "aeo", "marketing", "content", "local", "hosting", "security", "support"];
    for (const p of PLAYBOOKS) expect(p.billing, p.service).toBe(monthly.includes(p.service) ? "monthly" : "one_time");
  });

  it("AEO: answer-style guides, FAQs, structured data, llms.txt, citations, and monthly checks of ChatGPT, Gemini and Google's AI Overviews", () => {
    const text = textOf("aeo");
    for (const want of [/answer-style guide/i, /FAQ/, /structured data/i, /llms\.txt/, /cite/i, /ChatGPT/, /Gemini/, /AI Overviews?/]) expect(text).toMatch(want);
    const monthly = byService("aeo").stages.at(-1)!.items.map((it) => it.title).join(" | ");
    expect(monthly).toMatch(/monthly AI answers check/i);
  });

  it("Local listings: a Business Profile for each office and factory, one name, address and phone on IndiaMART, JustDial and ExporterIndia, photos and review replies", () => {
    const text = textOf("local");
    for (const want of [/Business Profile for each office and factory/, /name, address and phone/i, /IndiaMART/, /JustDial/, /ExporterIndia/, /photos/i, /review repl/i]) expect(text).toMatch(want);
    expect(byService("local").access.map((a) => a.system)).toContain("gbp");
  });

  it("Integrations: IndiaMART and ExporterIndia lead feeds, WhatsApp Business and call tracking into the CRM, each tested on past data first", () => {
    const p = byService("integrations");
    const titles = p.stages.flatMap((s) => s.items.map((it) => it.title));
    for (const want of [/IndiaMART lead feed/, /ExporterIndia lead feed/, /WhatsApp Business into the CRM/, /Call tracking into the CRM/]) expect(titles.join(" | ")).toMatch(want);
    // The tests on past data come before anything is switched on.
    const day = (re: RegExp) => p.stages.flatMap((s) => s.items).find((it) => re.test(it.title))!.start;
    expect(day(/Test the feeds on past leads/)).toBeLessThan(day(/Switch on/));
    expect(day(/Test on past chats and calls/)).toBeLessThan(day(/Switch on/));
    expect(p.access.map((a) => a.system)).toEqual(expect.arrayContaining(["whatsapp", "other"]));
  });
});
