import { describe, expect, it } from "vitest";
import worker, { type Env } from "../index.ts";

// A stand-in for the static-assets binding that records what it was asked for.
function fakeEnv() {
  const seen: string[] = [];
  const env = {
    ASSETS: {
      async fetch(input: Request | string) {
        const url = typeof input === "string" ? input : input.url;
        seen.push(new URL(url).pathname);
        return new Response("<!doctype html><title>page</title>", {
          headers: { "content-type": "text/html" },
        });
      },
    },
  } as unknown as Env;
  return { env, seen };
}

const call = (path: string, env: Env) =>
  worker.fetch(new Request(`https://suvriti.com${path}`) as never, env);

describe("worker", () => {
  it("hands pages to the static assets", async () => {
    const { env, seen } = fakeEnv();
    const res = await call("/privacy", env);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("<title>page</title>");
    expect(seen).toEqual(["/privacy"]);
  });

  it("answers unknown API paths with a JSON 404", async () => {
    const { env, seen } = fakeEnv();
    const res = await call("/api/unknown", env);
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toMatch(/^application\/json/);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await res.json()).toEqual({ error: "There's nothing at /api/unknown." });
    expect(seen).toEqual([]);
  });

  it("treats /api itself as an API path", async () => {
    const { env } = fakeEnv();
    const res = await call("/api", env);
    expect(res.status).toBe(404);
  });

  it("does not mistake /apix for the API", async () => {
    const { env, seen } = fakeEnv();
    await call("/apix", env);
    expect(seen).toEqual(["/apix"]);
  });
});
