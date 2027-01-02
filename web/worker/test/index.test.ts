import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker, { cleanUp, type Env } from "../index.ts";
import { fakeD1 } from "./d1.ts";
import { runXray } from "../xray.ts";
import { rateLimit } from "../lib/guards.ts";
import { retryAlerts } from "../notify.ts";

const ORIGIN = "https://actuateops.com";

/** What Resend was asked to send, in the shape the tests read. */
interface SentMail {
  to: string;
  /** Every address the alert was sent to. */
  recipients: string[];
  from: { name: string; email: string };
  replyTo?: string;
  subject: string;
  text: string;
  html?: string;
  idempotencyKey: string;
}
// Resend's API, faked: every call is kept in `outbox`; `resendReply` decides the answer.
let outbox: SentMail[] = [];
let resendReply: (payload: Record<string, unknown>) => Response = () => Response.json({ id: "email_1" });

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
    RESEND_API_KEY: "re_test",
    NOTIFY_TO: "owner@example.com",
    NOTIFY_FROM: "website@actuateops.com",
    ...overrides,
  } as unknown as Env;
  return { env, db, seen, sent: outbox };
}

// Work handed to ctx.waitUntil (the alert email), awaited with settle().
let pending: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => void pending.push(p), passThroughOnException() {} };
const settle = async () => {
  while (pending.length) await Promise.all(pending.splice(0));
};

const post = (path: string, body: unknown, env: Env, headers: Record<string, string> = {}) =>
  worker.fetch(
    new Request(`https://actuateops.com${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN, "cf-connecting-ip": "203.0.113.7", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }) as never,
    env,
    ctx as never,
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
  pending = [];
  outbox = [];
  resendReply = () => Response.json({ id: "email_1" });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (String(url) === "https://api.resend.com/emails") {
      const payload = JSON.parse(String(init.body)) as Record<string, unknown>;
      const headers = new Headers(init.headers);
      expect(headers.get("authorization")).toBe("Bearer re_test");
      const [, name = "", email = ""] = /^(.*) <(.*)>$/.exec(String(payload.from)) ?? [];
      outbox.push({
        to: (payload.to as string[])[0]!,
        recipients: payload.to as string[],
        from: { name, email },
        replyTo: payload.reply_to as string | undefined,
        subject: String(payload.subject),
        text: String(payload.text),
        html: payload.html as string | undefined,
        idempotencyKey: headers.get("idempotency-key") ?? "",
      });
      return resendReply(payload);
    }
    turnstileCalls++;
    const token = (init.body as FormData).get("response");
    return Response.json({ success: !String(token).startsWith("bad"), action: "test" });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("routing", () => {
  it("hands pages to the static assets", async () => {
    const { env, seen } = setup();
    const res = await worker.fetch(new Request("https://actuateops.com/privacy") as never, env, ctx as never);
    expect(res.status).toBe(200);
    expect(seen).toEqual(["/privacy"]);
  });

  it("answers unknown API paths with a JSON 404 and safe headers", async () => {
    const { env, seen } = setup();
    const res = await worker.fetch(new Request("https://actuateops.com/api/unknown") as never, env, ctx as never);
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toMatch(/^application\/json/);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(seen).toEqual([]);
  });

  it("doesn't mistake /apix for the API", async () => {
    const { env, seen } = setup();
    await worker.fetch(new Request("https://actuateops.com/apix") as never, env, ctx as never);
    expect(seen).toEqual(["/apix"]);
  });

  it("only accepts POST", async () => {
    const { env } = setup();
    const res = await worker.fetch(new Request("https://actuateops.com/api/apply") as never, env, ctx as never);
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

  it("pretends to accept honeypot submissions without storing or emailing them", async () => {
    const { env, db, sent } = setup();
    const res = await post("/api/apply", { ...application, website: "http://spam.example" }, env);
    await settle();
    expect(res.status).toBe(201);
    expect(db.prepare("SELECT COUNT(*) AS n FROM applications").get()).toEqual({ n: 0 });
    expect(turnstileCalls).toBe(0);
    expect(sent).toHaveLength(0);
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
    const { env, db, sent } = setup();
    const xray = (await runXray({ DB: env.DB }, "We answer quote requests from a spreadsheet")).xray;
    await post("/api/apply", { ...application, xray: { text: "quotes from a spreadsheet", xray } }, env);
    await post("/api/apply", { ...application, xray: { text: "junk", xray: { steps: [] } } }, env, { "cf-connecting-ip": "203.0.113.8" });
    const rows = db.prepare("SELECT xray_json FROM applications ORDER BY rowid").all() as { xray_json: string | null }[];
    expect(JSON.parse(rows[0]!.xray_json!).xray.workflow).toBe(xray.workflow);
    expect(rows[1]!.xray_json).toBeNull();
    await settle();
    expect(sent[0]!.text).toContain(`Their X-ray: ${xray.workflow}\n1. ${xray.steps[0]!.name}`);
    expect(sent[1]!.text).not.toContain("Their X-ray");
  });
});

describe("email alerts", () => {
  const notifiedAt = (db: ReturnType<typeof setup>["db"]) => db.prepare("SELECT notified_at FROM applications").get();

  it("sends one alert to every address in NOTIFY_TO", async () => {
    const { env, sent } = setup({ NOTIFY_TO: " info@actuateops.com, backup@gmail.com ,info@actuateops.com" });
    await post("/api/apply", application, env);
    await settle();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.recipients).toEqual(["info@actuateops.com", "backup@gmail.com"]);
  });
  it("doesn't send when NOTIFY_TO has no address in it", async () => {
    const { env, db, sent } = setup({ NOTIFY_TO: " , " });
    await post("/api/apply", application, env);
    await settle();
    expect(sent).toHaveLength(0);
    expect(notifiedAt(db)).toEqual({ notified_at: null });
  });
  it("emails each new message to your inbox, with Reply-To set to the visitor", async () => {
    const { env, db, sent } = setup();
    const res = await post("/api/apply", { ...application, phone: "98450 12345", message: "Mornings suit us." }, env);
    expect(res.status).toBe(201);
    await settle();
    expect(sent).toHaveLength(1);
    const mail = sent[0]!;
    expect(mail).toMatchObject({
      to: "owner@example.com",
      from: { name: "Actuate Ops website", email: "website@actuateops.com" },
      replyTo: "asha@example.com",
      subject: "New message from Asha Rao, Rao Traders",
    });
    expect(mail.html).toBeUndefined();
    expect(mail.text).toContain("Reply to this email to answer them at asha@example.com.");
    expect(mail.text).toContain("The task that eats the most time\nWe answer quote requests by hand from a spreadsheet.");
    expect(mail.text).toContain("Anything else\nMornings suit us.");
    expect(mail.text).toContain("WhatsApp them: https://wa.me/919845012345");
    expect(mail.text).toContain("Would like to work: Remote");
    expect(mail.text).toMatch(/Sent: .+ IST\n/);
    expect(notifiedAt(db)).toEqual({ notified_at: expect.stringMatching(/^\d{4}-\d\d-\d\dT/) });
  });

  it("keeps the subject on one line, whatever was posted", async () => {
    const { env, sent } = setup();
    await post("/api/apply", { ...application, name: "Asha\nBcc: everyone@example.com", business: "Rao\r\nTraders\u2028Ltd" }, env);
    await settle();
    expect(sent[0]!.subject).toBe("New message from Asha Bcc: everyone@example.com, Rao Traders Ltd");
  });

  it("still saves the message when the email fails, and the hourly run sends it later, once", async () => {
    const { env, db } = setup();
    resendReply = () => Response.json({ name: "restricted_api_key", message: "nope" }, { status: 403 });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await post("/api/apply", application, env)).status).toBe(201);
    await settle();
    expect(outbox).toHaveLength(1);
    expect(notifiedAt(db)).toEqual({ notified_at: null });

    resendReply = () => Response.json({ id: "email_2" });
    const hourLater = Date.now() + 3_600_000;
    expect(await retryAlerts(env, hourLater)).toBe(1);
    expect(outbox[1]!.subject).toBe("New message from Asha Rao, Rao Traders");
    expect(outbox[1]!.idempotencyKey).toBe(outbox[0]!.idempotencyKey);
    expect(await retryAlerts(env, hourLater + 3_600_000)).toBe(0);
  });

  it("waits until email is set up, then sends what arrived before", async () => {
    const { env, db, sent } = setup({ NOTIFY_TO: undefined });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect((await post("/api/apply", application, env)).status).toBe(201);
    await settle();
    expect(notifiedAt(db)).toEqual({ notified_at: null });
    expect(await retryAlerts(env, Date.now() + 3_600_000)).toBe(0);
    env.NOTIFY_TO = "owner@example.com";
    expect(await retryAlerts(env, Date.now() + 3_600_000)).toBe(1);
    expect(sent).toHaveLength(1);
  });

  it("retries messages from the last 14 days, oldest first, and leaves brand-new ones to the form's own send", async () => {
    const { env, db, sent } = setup();
    const now = Date.parse("2026-11-13T12:00:00Z");
    const ago = (ms: number) => new Date(now - ms).toISOString();
    const day = 86_400_000;
    const insert = db.prepare(
      "INSERT INTO applications (id, created_at, name, email, business, city, team_size, task, mode, notified_at) VALUES (?, ?, ?, 'x@example.com', 'Biz', '', '', 'A task to do.', '', ?)",
    );
    for (const [id, created, notified] of [
      ["old", ago(20 * day), null],
      ["done", ago(2 * day), ago(2 * day)],
      ["b", ago(3 * day), null],
      ["a", ago(5 * day), null],
      ["new", ago(2 * 60_000), null],
    ] as const) {
      insert.run(id, created, id, notified);
    }
    expect(await retryAlerts(env, now)).toBe(2);
    expect(sent.map((m) => m.subject)).toEqual(["New message from a, Biz", "New message from b, Biz"]);
    // The time it was sent through the form, in India time.
    expect(sent[0]!.text).toContain("Sent: Sun 8 Nov 2026, 5:30 pm IST\n");
  });

  it("drops the Reply-To when the mail service won't take the visitor's address", async () => {
    resendReply = (payload) =>
      payload.reply_to
        ? Response.json({ name: "validation_error", message: "invalid reply_to" }, { status: 422 })
        : Response.json({ id: "email_1" });
    const { env, db } = setup();
    await post("/api/apply", application, env);
    await settle();
    expect(outbox).toHaveLength(2);
    expect(outbox[1]!.replyTo).toBeUndefined();
    expect(outbox[1]!.text).toContain("Write to them at asha@example.com. Replying to this email won't reach them.");
    expect(notifiedAt(db)).toEqual({ notified_at: expect.any(String) });
  });

  it("waits when the Resend key isn't set", async () => {
    const { env, db } = setup({ RESEND_API_KEY: undefined });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect((await post("/api/apply", application, env)).status).toBe(201);
    await settle();
    expect(outbox).toHaveLength(0);
    expect(notifiedAt(db)).toEqual({ notified_at: null });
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
      ctx as never,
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
