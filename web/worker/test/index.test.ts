import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker, { cleanUp, type Env } from "../index.ts";
import { fakeD1 } from "./d1.ts";
import { runXray } from "../xray.ts";
import { rateLimit } from "../lib/guards.ts";

const ORIGIN = "https://suvriti.com";

function setup(overrides: Partial<Env> = {}) {
  const { d1, db } = fakeD1();
  const seen: string[] = [];
  const env = {
    ASSETS: {
      async fetch(input: Request | string) {
        seen.push(new URL(typeof input === "string" ? input : input.url).pathname);
        return new Response("<!doctype html><title>page</title>", { headers: { "content-type": "text/html" } });
      },
    },
    DB: d1,
    SITE_SECRET: "test",
    TURNSTILE_SECRET: "secret",
    ...overrides,
  } as unknown as Env;
  return { env, db, seen };
}

const post = (path: string, body: unknown, env: Env, headers: Record<string, string> = {}) =>
  worker.fetch(
    new Request(`https://suvriti.com${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN, "cf-connecting-ip": "203.0.113.7", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }) as never,
    env,
  );

const application = {
  name: "Asha Rao",
  email: "Asha@Example.com",
  business: "Rao Traders",
  city: "Pune",
  team: "11–50",
  task: "We answer quote requests by hand from a spreadsheet.",
  mode: "remote",
  message: "",
  consent: true,
  website: "",
  token: "tok",
};

// Turnstile's siteverify, faked: tokens starting "bad" fail.
let turnstileCalls = 0;
beforeEach(() => {
  turnstileCalls = 0;
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    turnstileCalls++;
    const token = (init.body as FormData).get("response");
    return Response.json({ success: !String(token).startsWith("bad"), action: "test" });
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("routing", () => {
  it("hands pages to the static assets", async () => {
    const { env, seen } = setup();
    const res = await worker.fetch(new Request("https://suvriti.com/privacy") as never, env);
    expect(res.status).toBe(200);
    expect(seen).toEqual(["/privacy"]);
  });

  it("answers unknown API paths with a JSON 404 and safe headers", async () => {
    const { env, seen } = setup();
    const res = await worker.fetch(new Request("https://suvriti.com/api/unknown") as never, env);
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toMatch(/^application\/json/);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(seen).toEqual([]);
  });

  it("doesn't mistake /apix for the API", async () => {
    const { env, seen } = setup();
    await worker.fetch(new Request("https://suvriti.com/apix") as never, env);
    expect(seen).toEqual(["/apix"]);
  });

  it("only accepts POST", async () => {
    const { env } = setup();
    const res = await worker.fetch(new Request("https://suvriti.com/api/apply") as never, env);
    expect(res.status).toBe(405);
  });
});

describe("POST /api/apply", () => {
  it("stores a valid application and lower-cases the email", async () => {
    const { env, db } = setup();
    const res = await post("/api/apply", application, env);
    expect(res.status).toBe(201);
    const row = db.prepare("SELECT * FROM applications").get() as Record<string, string>;
    expect(row).toMatchObject({ name: "Asha Rao", email: "asha@example.com", team_size: "11–50", mode: "remote", status: "new" });
    expect(row.xray_json).toBeNull();
  });

  it("needs only name, email, business and the task", async () => {
    const { env, db } = setup();
    const minimal = { name: "Ravi", email: "ravi@example.com", business: "Ravi Foods", task: "We retype orders from WhatsApp.", consent: true, token: "tok" };
    expect((await post("/api/apply", minimal, env)).status).toBe(201);
    expect(db.prepare("SELECT city, team_size, mode, phone FROM applications").get()).toEqual({ city: "", team_size: "", mode: "", phone: "" });
  });

  it("keeps a valid phone number and rejects a malformed one", async () => {
    const { env, db } = setup();
    expect((await post("/api/apply", { ...application, phone: "+91 98450 12345" }, env)).status).toBe(201);
    expect(db.prepare("SELECT phone FROM applications").get()).toEqual({ phone: "+91 98450 12345" });
    const bad = await post("/api/apply", { ...application, phone: "call me" }, env, { "cf-connecting-ip": "203.0.113.9" });
    expect(await bad.json()).toMatchObject({ field: "phone" });
  });

  it("rejects team sizes and work modes that aren't on the list", async () => {
    const { env } = setup();
    expect(await (await post("/api/apply", { ...application, team: "huge" }, env)).json()).toMatchObject({ field: "team" });
  });

  it("names the field that's wrong", async () => {
    const { env } = setup();
    const res = await post("/api/apply", { ...application, email: "not-an-email" }, env);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ field: "email" });
  });

  it("needs consent", async () => {
    const { env } = setup();
    const res = await post("/api/apply", { ...application, consent: false }, env);
    expect(await res.json()).toMatchObject({ field: "consent" });
  });

  it("rejects other origins", async () => {
    const { env } = setup();
    expect((await post("/api/apply", application, env, { origin: "https://evil.example" })).status).toBe(403);
  });

  it("rejects a failed bot check and a missing secret", async () => {
    expect((await post("/api/apply", { ...application, token: "bad" }, setup().env)).status).toBe(403);
    expect((await post("/api/apply", application, setup({ TURNSTILE_SECRET: undefined }).env)).status).toBe(503);
  });

  it("pretends to accept honeypot submissions without storing them", async () => {
    const { env, db } = setup();
    const res = await post("/api/apply", { ...application, website: "http://spam.example" }, env);
    expect(res.status).toBe(201);
    expect(db.prepare("SELECT COUNT(*) AS n FROM applications").get()).toEqual({ n: 0 });
    expect(turnstileCalls).toBe(0);
  });

  it("refuses bodies that are too large or not JSON", async () => {
    const { env } = setup();
    expect((await post("/api/apply", { ...application, message: "x".repeat(30_000) }, env)).status).toBe(413);
    expect((await post("/api/apply", "{not json", env)).status).toBe(400);
    expect((await post("/api/apply", application, env, { "content-type": "text/plain" })).status).toBe(415);
  });

  it("limits each visitor to 3 an hour", async () => {
    const { env } = setup();
    const codes = [];
    for (let i = 0; i < 4; i++) codes.push((await post("/api/apply", application, env)).status);
    expect(codes).toEqual([201, 201, 201, 429]);
  });

  it("keeps a valid attached X-ray and drops an invalid one", async () => {
    const { env, db } = setup();
    const xray = (await runXray({ DB: env.DB }, "We answer quote requests from a spreadsheet")).xray;
    await post("/api/apply", { ...application, xray: { text: "quotes from a spreadsheet", xray } }, env);
    await post("/api/apply", { ...application, xray: { text: "junk", xray: { steps: [] } } }, env, { "cf-connecting-ip": "203.0.113.8" });
    const rows = db.prepare("SELECT xray_json FROM applications ORDER BY rowid").all() as { xray_json: string | null }[];
    expect(JSON.parse(rows[0]!.xray_json!).xray.workflow).toBe(xray.workflow);
    expect(rows[1]!.xray_json).toBeNull();
  });
});

describe("POST /api/xray", () => {
  const ask = { text: "We type supplier invoices into Tally by hand every week.", token: "tok" };

  it("returns a labelled sample when the model isn't live, and logs the run without the text", async () => {
    const { env, db } = setup();
    const res = await post("/api/xray", ask, env);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { source: string; xray: { workflow: string } };
    expect(body.source).toBe("sample");
    expect(body.xray.workflow).toMatch(/invoice/i);
    const run = db.prepare("SELECT * FROM xray_runs").get() as Record<string, unknown>;
    expect(run).toMatchObject({ source: "sample", reason: "not-live", valid: 0 });
    expect(JSON.stringify(run)).not.toMatch(/Tally/);
  });

  it("asks for more detail when the description is too short", async () => {
    const res = await post("/api/xray", { text: "quotes", token: "tok" }, setup().env);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ field: "text" });
  });

  it("uses the model's answer when it passes the checks", async () => {
    const good = (await runXray({ DB: {} as D1Database }, "invoice")).xray;
    const AI = { run: vi.fn(async () => ({ response: good })) };
    const { env } = setup({ XRAY_LIVE: "1", AI: AI as unknown as Ai });
    const body = (await (await post("/api/xray", ask, env)).json()) as { source: string };
    expect(body.source).toBe("model");
    expect(AI.run).toHaveBeenCalledTimes(1);
  });

  it("retries once with the errors, then falls back to a sample", async () => {
    const AI = { run: vi.fn(async () => ({ response: JSON.stringify({ workflow: "x", steps: [] }) })) };
    const { env, db } = setup({ XRAY_LIVE: "1", AI: AI as unknown as Ai });
    const body = (await (await post("/api/xray", ask, env)).json()) as { source: string };
    expect(body.source).toBe("sample");
    expect(AI.run).toHaveBeenCalledTimes(2);
    const second = (AI.run.mock.calls[1] as unknown[])[1] as { messages: { content: string }[] };
    expect(second.messages.at(-1)!.content).toMatch(/broke these rules/);
    expect(db.prepare("SELECT reason, retried FROM xray_runs").get()).toEqual({ reason: "invalid", retried: 1 });
  });

  it("falls back to a sample when the model errors", async () => {
    const AI = { run: vi.fn(async () => Promise.reject(new Error("boom"))) };
    const { env } = setup({ XRAY_LIVE: "1", AI: AI as unknown as Ai });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const body = (await (await post("/api/xray", ask, env)).json()) as { source: string };
    expect(body.source).toBe("sample");
  });

  it("stops calling the model once the daily cap is reached", async () => {
    const good = (await runXray({ DB: {} as D1Database }, "invoice")).xray;
    const AI = { run: vi.fn(async () => ({ response: good })) };
    const { env, db } = setup({ XRAY_LIVE: "1", AI: AI as unknown as Ai, XRAY_DAILY_CAP: "0" });
    const body = (await (await post("/api/xray", ask, env)).json()) as { source: string };
    expect(body.source).toBe("sample");
    expect(AI.run).not.toHaveBeenCalled();
    expect(db.prepare("SELECT reason FROM xray_runs").get()).toEqual({ reason: "daily-cap" });
  });

  it("skips Turnstile only with DEV_BYPASS on localhost", async () => {
    const { env } = setup({ DEV_BYPASS: "1" });
    const local = await worker.fetch(
      new Request("http://localhost:8787/api/xray", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:8787" },
        body: JSON.stringify({ text: ask.text }),
      }) as never,
      env,
    );
    expect(local.status).toBe(200);
    expect(turnstileCalls).toBe(0);
    const prod = await post("/api/xray", { text: ask.text }, env);
    expect(prod.status).toBe(400);
  });
});

describe("rate limits and clean-up", () => {
  it("stores only hashed buckets, never the address", async () => {
    const { env, db } = setup();
    await rateLimit(env, "203.0.113.7", "xray", 5);
    const rows = db.prepare("SELECT bucket FROM rate_limits").all() as { bucket: string }[];
    expect(rows).toHaveLength(1);
    expect(rows[0]!.bucket).toMatch(/^[0-9a-f]{64}$/);
    expect(rows[0]!.bucket).not.toContain("203.0.113.7");
  });

  it("deletes expired buckets, year-old applications and 90-day-old run logs", async () => {
    const { env, db } = setup();
    const now = Date.parse("2026-11-09T12:00:00Z");
    db.exec(`INSERT INTO rate_limits VALUES ('old', 1, 0), ('new', 1, ${Math.floor(now / 1000) + 3600})`);
    db.exec(`INSERT INTO applications (id, created_at, name, email, business, city, team_size, task, mode)
      VALUES ('a', '2025-01-01T00:00:00Z', 'n','e','b','c','1–10','t','remote'), ('b', '2026-11-01T00:00:00Z', 'n','e','b','c','1–10','t','remote')`);
    db.exec(`INSERT INTO xray_runs VALUES ('r1', '2026-01-01T00:00:00Z', 'sample', null, 1, 0, 0, null), ('r2', '2026-11-08T00:00:00Z', 'sample', null, 1, 0, 0, null)`);
    await cleanUp(env, now);
    expect(db.prepare("SELECT bucket FROM rate_limits").all()).toEqual([{ bucket: "new" }]);
    expect(db.prepare("SELECT id FROM applications").all()).toEqual([{ id: "b" }]);
    expect(db.prepare("SELECT id FROM xray_runs").all()).toEqual([{ id: "r2" }]);
  });
});
