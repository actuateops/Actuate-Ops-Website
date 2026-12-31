// Studio OS's service playbooks (shared/products/studio/playbooks.ts): the
// built-in ones are valid and never ask for a password, the planner works
// dates out right, and validation names the field of each problem. Plain
// functions, no Worker.
import { describe, expect, it } from "vitest";
import { PLAYBOOKS, PlaybookError, SECRET_WORDS, planFromPlaybook, playbookFor, validatePlaybook, type Playbook } from "../../shared/products/studio/playbooks.ts";
import { ACCESS_SYSTEMS, GROUP_COLOURS, PRIORITIES, SERVICES } from "../../shared/products/studio/vocab.ts";

/** Every string anywhere in a value, with its path. */
function strings(v: unknown, path = ""): [string, string][] {
  if (typeof v === "string") return [[path, v]];
  if (Array.isArray(v)) return v.flatMap((x, i) => strings(x, `${path}[${i}]`));
  if (v && typeof v === "object") return Object.entries(v).flatMap(([k, x]) => strings(x, path ? `${path}.${k}` : k));
  return [];
}
const byService = (s: string) => PLAYBOOKS.find((p) => p.service === s)!;
const stageNames = (p: Playbook) => p.stages.map((s) => s.name);
const allItems = (p: Playbook) => p.stages.flatMap((s) => s.items);
const lastDay = (p: Playbook) => Math.max(...allItems(p).map((it) => it.start + it.days - 1));

/** A small valid playbook with known offsets, made fresh for each test. */
const sample = (): Playbook => ({
  service: "other",
  name: "Sample",
  about: "A playbook for tests.",
  billing: "one_time",
  stages: [
    {
      name: "A",
      colour: "blue",
      items: [
        { title: "One", start: 0, days: 1, show_client: true, priority: "high", description: "The first day." },
        { title: "Two", start: 2, days: 3, show_client: false, priority: "low" },
      ],
    },
    { name: "B", colour: "green", items: [{ title: "Three", start: 30, days: 2, show_client: true, priority: "critical" }] },
  ],
  deliverables: [
    { title: "Doc", kind: "document", stage: "A", item: "Two", description: "A document." },
    { title: "Loose", kind: "other", stage: "B" },
  ],
  requests: [
    { title: "Files", details: "Send us your files.", due: 3 },
    { title: "Now", details: "Tell us who approves.", due: 0 },
  ],
  access: [{ system: "gbp", what: "Manager access for our team email", how: "1. Open your profile.\n2. Add our team email as a Manager." }],
});
const changed = (fn: (p: Playbook) => void): Playbook => {
  const p = sample();
  fn(p);
  return p;
};
const fields = (p: unknown) => validatePlaybook(p).map((e) => e.field);

describe("The built-in playbooks", () => {
  it("are one per service, in the order of SERVICES, each with its own name", () => {
    expect(PLAYBOOKS.map((p) => p.service)).toEqual(SERVICES.map((s) => s.value));
    expect(new Set(PLAYBOOKS.map((p) => p.name)).size).toBe(PLAYBOOKS.length);
  });

  it("are all valid", () => {
    for (const p of PLAYBOOKS) expect(validatePlaybook(p), p.service).toEqual([]);
  });

  it("use unique stage names, known colours (different in each stage), priorities and systems", () => {
    const colours: readonly string[] = GROUP_COLOURS;
    const priorities = PRIORITIES.map((x) => x.value as string);
    const systems = ACCESS_SYSTEMS.map((x) => x.value as string);
    for (const p of PLAYBOOKS) {
      expect(new Set(stageNames(p).map((n) => n.toLowerCase())).size, p.service).toBe(p.stages.length);
      expect(new Set(p.stages.map((s) => s.colour)).size, p.service).toBe(p.stages.length);
      for (const s of p.stages) expect(colours, `${p.service} ${s.name}`).toContain(s.colour);
      for (const it of allItems(p)) expect(priorities, `${p.service} ${it.title}`).toContain(it.priority);
      for (const a of p.access) expect(systems, `${p.service} ${a.what}`).toContain(a.system);
    }
  });

  it("keep every item inside a sensible span, with the stages in order", () => {
    for (const p of PLAYBOOKS) {
      expect(allItems(p).some((it) => it.start === 0), `${p.service} starts on day 0`).toBe(true);
      for (const it of allItems(p)) {
        expect(Number.isInteger(it.start) && it.start >= 0, `${p.service} ${it.title} start`).toBe(true);
        expect(Number.isInteger(it.days) && it.days >= 1 && it.days <= 30, `${p.service} ${it.title} days`).toBe(true);
      }
      expect(lastDay(p), `${p.service} ends within 90 days`).toBeLessThan(90);
      const firsts = p.stages.map((s) => Math.min(...s.items.map((it) => it.start)));
      for (let i = 1; i < firsts.length; i++) expect(firsts[i]!, `${p.service}: ${p.stages[i]!.name} starts after ${p.stages[i - 1]!.name}`).toBeGreaterThanOrEqual(firsts[i - 1]!);
      for (const r of p.requests) expect(r.due, `${p.service} ${r.title}`).toBeLessThanOrEqual(Math.min(30, lastDay(p)));
    }
  });

  it("show the client something in every stage, and link every deliverable to an item", () => {
    for (const p of PLAYBOOKS) {
      for (const s of p.stages) expect(s.items.some((it) => it.show_client), `${p.service} ${s.name}`).toBe(true);
      for (const d of p.deliverables) expect(d.item, `${p.service} ${d.title}`).toBeTruthy();
      expect(p.requests.length, p.service).toBeGreaterThan(0);
    }
  });

  it("bill the ongoing services monthly (SEO, AEO, marketing, content, listings, care, security, support), and the rest once", () => {
    expect(PLAYBOOKS.filter((p) => p.billing === "monthly").map((p) => p.service)).toEqual(["seo", "aeo", "marketing", "content", "local", "hosting", "security", "support"]);
  });

  it("never ask for a password, a passcode or login details, anywhere", () => {
    for (const p of PLAYBOOKS) {
      for (const [path, s] of strings(p)) {
        expect(s, `${p.service}.${path}`).not.toMatch(/pass\s?word|pass\s?code|log-?\s?in details/i);
        expect(s, `${p.service}.${path}`).not.toMatch(SECRET_WORDS);
      }
    }
  });

  it("write every access step as plain numbered lines that add a user, a partner, or need no user", () => {
    for (const p of PLAYBOOKS) {
      for (const a of p.access) {
        const lines = a.how.split("\n");
        expect(lines.length, `${p.service} ${a.system}`).toBeGreaterThanOrEqual(3);
        lines.forEach((line, i) => expect(line, `${p.service} ${a.system} step ${i + 1}`).toMatch(new RegExp(`^${i + 1}\\. \\S`)));
        expect(`${a.what}\n${a.how}`, `${p.service} ${a.system}`).toMatch(/our team email|business portfolio ID|No user needed/);
      }
    }
  });

  it("website: the proposal's phases, with its deliverables, requests and access", () => {
    const p = byService("website");
    expect(p.billing).toBe("one_time");
    expect(stageNames(p)).toEqual(["Kick-off", "Content check", "Design", "Build and test", "Launch", "Aftercare"]);
    expect(p.deliverables.map((d) => d.title)).toEqual(expect.arrayContaining(["Home page design", "Page wording", "Final site sign-off"]));
    const requests = p.requests.map((r) => r.title).join(" | ");
    for (const want of [/logo/i, /photos of recent work/i, /approves the wording/i, /domain and email/i]) expect(requests).toMatch(want);
    expect(p.access.map((a) => a.system)).toEqual(expect.arrayContaining(["search_console", "registrar", "dns", "email", "hosting"]));
  });

  it("branding, CRM and AI OS: their stages, in order", () => {
    expect(stageNames(byService("branding"))).toEqual(["Discovery", "Concepts", "Refine", "Brand kit"]);
    expect(stageNames(byService("crm"))).toEqual(["Discovery", "Set-up", "Import", "Training", "Go-live"]);
    const ai = byService("ai_os");
    expect(stageNames(ai)).toEqual(["Audit", "Test on past work", "Shadow mode", "Assisted", "Live"]);
    expect(ai.about).toMatch(/plain software/);
    expect(ai.about).toMatch(/a person approves anything that matters/);
  });

  it("SEO: set-up, then the monthly work", () => {
    const p = byService("seo");
    expect(stageNames(p)).toEqual(["Set-up", "Monthly work"]);
    const setup = p.stages[0]!.items.map((it) => it.title).join(" | ");
    for (const want of [/audit/i, /search console/i, /analytics/i, /business profile/i, /listings/i]) expect(setup).toMatch(want);
    const monthly = p.stages[1]!.items.map((it) => it.title).join(" | ");
    for (const want of [/new pages/i, /guide/i, /listings/i, /technical checks/i, /monthly report/i]) expect(monthly).toMatch(want);
  });

  it("digital marketing: set-up to report, with Meta, Google Ads, WhatsApp and Analytics access", () => {
    const p = byService("marketing");
    expect(stageNames(p)).toEqual(["Set-up", "Campaign plan", "Launch", "Optimise", "Report"]);
    const setup = p.stages[0]!.items.map((it) => it.title).join(" | ");
    for (const want of [/accounts/i, /tracking/i, /audiences/i]) expect(setup).toMatch(want);
    expect(p.access.map((a) => a.system)).toEqual(expect.arrayContaining(["meta", "ads", "whatsapp", "analytics"]));
  });

  it("other: short and generic", () => {
    const p = byService("other");
    expect(p.stages.length).toBeLessThanOrEqual(4);
    expect(allItems(p).length).toBeLessThanOrEqual(10);
  });

  it("can't be changed in place", () => {
    const p = byService("website");
    expect(() => {
      (p as { name: string }).name = "Changed";
    }).toThrow(TypeError);
    expect(() => p.stages[0]!.items.push(p.stages[0]!.items[0]!)).toThrow(TypeError);
    expect(p.name).toBe("Website");
  });
});

describe("planFromPlaybook", () => {
  it("works out each item's start and due date, across a month end", () => {
    const plan = planFromPlaybook(sample(), "2027-01-29");
    expect(plan.items.map((it) => [it.title, it.start, it.due])).toEqual([
      ["One", "2027-01-29", "2027-01-29"],
      ["Two", "2027-01-31", "2027-02-02"],
      ["Three", "2027-02-28", "2027-03-01"],
    ]);
    expect(plan.requests.map((r) => [r.title, r.due])).toEqual([
      ["Files", "2027-02-01"],
      ["Now", "2027-01-29"],
    ]);
    expect(plan.start).toBe("2027-01-29");
    expect(plan.end).toBe("2027-03-01");
  });

  it("counts a leap day, and crosses a year end", () => {
    expect(planFromPlaybook(sample(), "2028-01-29").items[2]).toMatchObject({ start: "2028-02-28", due: "2028-02-29" });
    expect(planFromPlaybook(sample(), "2026-12-30").items.map((it) => [it.start, it.due])).toEqual([
      ["2026-12-30", "2026-12-30"],
      ["2027-01-01", "2027-01-03"],
      ["2027-01-29", "2027-01-30"],
    ]);
  });

  it("returns the records to create, with section 8's field names and starting statuses", () => {
    const plan = planFromPlaybook(sample(), "2027-03-01");
    expect(plan).toMatchObject({ service: "other", billing: "one_time", playbook: "Sample" });
    expect(plan.stages).toEqual([
      { name: "A", colour: "blue", order: 0, client_visible: true },
      { name: "B", colour: "green", order: 1, client_visible: true },
    ]);
    expect(plan.items[0]).toEqual({ stage: 0, order: 0, title: "One", status: "not_started", priority: "high", start: "2027-03-01", due: "2027-03-01", show_client: true, description: "The first day." });
    expect(plan.items.map((it) => [it.stage, it.order, it.status, it.description])).toEqual([
      [0, 0, "not_started", "The first day."],
      [0, 1, "not_started", ""],
      [1, 0, "not_started", ""],
    ]);
    expect(plan.deliverables).toEqual([
      { title: "Doc", kind: "document", description: "A document.", state: "draft", stage: 0, item: 1 },
      { title: "Loose", kind: "other", description: "", state: "draft", stage: 1, item: null },
    ]);
    expect(plan.requests.every((r) => r.status === "open")).toBe(true);
    expect(plan.access).toEqual([{ system: "gbp", what: "Manager access for our team email", how: "1. Open your profile.\n2. Add our team email as a Manager.", status: "needed" }]);
  });

  it("is pure: it leaves the playbook as it was and gives the same plan each time", () => {
    const p = sample();
    const before = JSON.stringify(p);
    const a = planFromPlaybook(p, "2027-05-31");
    const b = planFromPlaybook(p, "2027-05-31");
    expect(JSON.stringify(p)).toBe(before);
    expect(a).toEqual(b);
  });

  it("plans every built-in playbook from a month end: one row per item, dates in order, links resolved", () => {
    for (const p of PLAYBOOKS) {
      const plan = planFromPlaybook(p, "2027-01-31");
      expect(plan.items.length, p.service).toBe(allItems(p).length);
      expect(plan.stages.map((s) => s.name), p.service).toEqual(stageNames(p));
      expect(plan.items.some((it) => it.start === "2027-01-31"), p.service).toBe(true);
      for (const it of plan.items) {
        expect(it.start >= plan.start && it.due >= it.start && it.due <= plan.end, `${p.service} ${it.title}`).toBe(true);
        expect(plan.stages[it.stage], `${p.service} ${it.title}`).toBeDefined();
      }
      expect(plan.end, p.service).toBe(plan.items.map((it) => it.due).sort().at(-1));
      for (const d of plan.deliverables) {
        expect(d.item, `${p.service} ${d.title}`).not.toBeNull();
        expect(plan.items[d.item!]!.stage, `${p.service} ${d.title}`).toBe(d.stage);
      }
      expect(plan.access.length, p.service).toBe(p.access.length);
      expect(plan.access.every((a) => a.status === "needed"), p.service).toBe(true);
    }
  });

  it("refuses a start date that isn't a real YYYY-MM-DD date", () => {
    for (const bad of ["2027-02-30", "31-12-2026", "2027-1-5", ""]) {
      expect(() => planFromPlaybook(sample(), bad), bad).toThrow(PlaybookError);
      try {
        planFromPlaybook(sample(), bad);
      } catch (err) {
        expect((err as PlaybookError).errors.map((e) => e.field), bad).toEqual(["start"]);
      }
    }
  });

  it("refuses an invalid playbook, naming its fields", () => {
    const p = changed((x) => {
      x.stages[0]!.items[0]!.days = 0;
      x.deliverables[0]!.stage = "Nope";
    });
    try {
      planFromPlaybook(p, "2027-01-01");
      expect.unreachable("it should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(PlaybookError);
      expect((err as PlaybookError).errors.map((e) => e.field)).toEqual(["stages[0].items[0].days", "deliverables[0].stage"]);
      expect((err as Error).message).toMatch(/stages\[0\]\.items\[0\]\.days/);
    }
  });
});

describe("playbookFor", () => {
  it("gives a copy of the built-in playbook when nothing is saved", () => {
    for (const s of SERVICES) {
      const p = playbookFor(s.value);
      expect(p).toEqual(byService(s.value));
      expect(p).not.toBe(byService(s.value));
    }
    const copy = playbookFor("website", null);
    copy.stages[0]!.name = "Changed";
    expect(byService("website").stages[0]!.name).toBe("Kick-off");
  });

  it("uses a saved playbook for its own service, from one or a list, and ignores others", () => {
    const mine = changed((x) => {
      x.service = "seo";
      x.name = "Our SEO";
    });
    expect(playbookFor("seo", mine).name).toBe("Our SEO");
    expect(playbookFor("seo", [changed((x) => (x.service = "crm")), mine]).name).toBe("Our SEO");
    expect(playbookFor("website", mine).name).toBe("Website");
    expect(playbookFor("website", []).name).toBe("Website");
    const got = playbookFor("seo", mine);
    got.name = "Changed";
    expect(mine.name).toBe("Our SEO");
  });

  it("refuses a service it doesn't know", () => {
    expect(() => playbookFor("podcasts" as never)).toThrow(/no playbook/);
  });
});

describe("validatePlaybook", () => {
  it("passes the sample, and refuses what isn't a playbook", () => {
    expect(validatePlaybook(sample())).toEqual([]);
    for (const bad of [null, undefined, "playbook", 3, []]) expect(fields(bad), String(bad)).toEqual(["playbook"]);
  });

  // Each change puts one deliberately wrong value in, so its argument is untyped.
  const cases: [string, (p: any) => void][] = [
    ["service", (p) => (p.service = "podcasts")],
    ["billing", (p) => (p.billing = "yearly")],
    ["name", (p) => (p.name = "  ")],
    ["about", (p) => delete p.about],
    ["stages", (p) => Object.assign(p, { stages: [], deliverables: [] })],
    ["stages", (p) => Object.assign(p, { stages: "Kick-off", deliverables: [] })],
    [
      "stages[1].name",
      (p) => {
        p.stages[1]!.name = " a ";
        p.deliverables.pop();
      },
    ],
    ["stages[0].colour", (p) => (p.stages[0]!.colour = "lime")],
    [
      "stages[0].items",
      (p) => {
        p.stages[0]!.items = [];
        delete p.deliverables[0]!.item;
      },
    ],
    ["stages[0].items[0].title", (p) => (p.stages[0]!.items[0]!.title = "")],
    [
      "stages[0].items[1].title",
      (p) => {
        p.stages[0]!.items[1]!.title = "one";
        p.deliverables[0]!.item = "One";
      },
    ],
    ["stages[0].items[0].start", (p) => (p.stages[0]!.items[0]!.start = -1)],
    ["stages[0].items[0].start", (p) => (p.stages[0]!.items[0]!.start = 400)],
    ["stages[0].items[0].start", (p) => (p.stages[0]!.items[0]!.start = "3")],
    ["stages[0].items[0].days", (p) => (p.stages[0]!.items[0]!.days = 0)],
    ["stages[0].items[0].days", (p) => (p.stages[0]!.items[0]!.days = 1.5)],
    ["stages[0].items[0].days", (p) => Object.assign(p.stages[0]!.items[0]!, { start: 300, days: 100 })],
    ["stages[0].items[0].show_client", (p) => (p.stages[0]!.items[0]!.show_client = "yes")],
    ["stages[0].items[0].priority", (p) => (p.stages[0]!.items[0]!.priority = "urgent")],
    ["stages[0].items[0].description", (p) => (p.stages[0]!.items[0]!.description = 42)],
    ["deliverables[0].kind", (p) => (p.deliverables[0]!.kind = "photo")],
    ["deliverables[0].stage", (p) => (p.deliverables[0]!.stage = "Nope")],
    ["deliverables[0].item", (p) => (p.deliverables[0]!.item = "Three")],
    ["deliverables[1].title", (p) => (p.deliverables[1]!.title = "DOC")],
    ["requests[0].details", (p) => (p.requests[0]!.details = "")],
    ["requests[0].due", (p) => (p.requests[0]!.due = -2)],
    ["requests[1].title", (p) => (p.requests[1]!.title = "files")],
    ["access", (p) => (p.access = { system: "gbp" })],
    ["access[0].system", (p) => (p.access[0]!.system = "ftp")],
    ["access[0].what", (p) => (p.access[0]!.what = "")],
    ["access[0].how", (p) => (p.access[0]!.how = "")],
    ["access[1].what", (p) => p.access.push({ ...p.access[0]! })],
  ];
  for (const [field, change] of cases) {
    it(`names ${field} when it's wrong`, () => {
      const errors = validatePlaybook(changed(change));
      expect(errors.map((e) => e.field)).toEqual([field]);
      expect(errors[0]!.message.length).toBeGreaterThan(5);
    });
  }

  it("refuses wording that asks for a password, a passcode, login details or a one-time code", () => {
    const asks: [string, (p: Playbook) => void][] = [
      ["access[0].how", (p) => (p.access[0]!.how = "1. Send us your password.")],
      ["access[0].how", (p) => (p.access[0]!.how = "1. Share the Pass Code by WhatsApp.")],
      ["requests[0].details", (p) => (p.requests[0]!.details = "Your login details for the website.")],
      ["requests[0].details", (p) => (p.requests[0]!.details = "Forward the OTP you receive.")],
      ["access[0].what", (p) => (p.access[0]!.what = "Your Google credentials")],
      ["stages[0].items[0].description", (p) => (p.stages[0]!.items[0]!.description = "Collect the log-in details.")],
    ];
    for (const [field, change] of asks) {
      const errors = validatePlaybook(changed(change));
      expect(errors.map((e) => e.field), field).toEqual([field]);
      expect(errors[0]!.message).toMatch(/team email/);
    }
  });

  it("doesn't refuse ordinary words like a PIN code or signing in", () => {
    const p = changed((x) => {
      x.requests[0]!.details = "Your full address with PIN code.";
      x.access[0]!.how = "1. Sign in to your Google account.\n2. Add our team email.\n3. Each person keeps their own sign-in.";
    });
    expect(validatePlaybook(p)).toEqual([]);
  });

  it("lists every problem at once, not just the first", () => {
    const p = changed((x) => {
      x.name = "";
      x.stages[0]!.colour = "lime" as never;
      x.requests[0]!.due = 1000;
      x.access[0]!.system = "ftp" as never;
    });
    expect(fields(p)).toEqual(["name", "stages[0].colour", "requests[0].due", "access[0].system"]);
  });

  it("caps the number of stages", () => {
    const p = changed((x) => {
      x.stages = Array.from({ length: 21 }, (_, i) => ({ name: `Stage ${i}`, colour: "blue" as const, items: [{ title: "Do it", start: i, days: 1, show_client: true, priority: "medium" as const }] }));
      x.deliverables = [];
    });
    expect(fields(p)).toEqual(["stages"]);
  });
});
