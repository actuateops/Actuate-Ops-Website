// Calls the Worker the way a browser would: JSON in and out, the session
// cookie kept between calls, and background work (waitUntil) collected so
// a test can wait for it.

import worker from "../worker/index.ts";
import type { Env } from "../worker/env.ts";
import { fakeD1, fakeR2 } from "./d1.ts";

export function makeEnv(product: string, extra: Partial<Env> = {}) {
  const { d1, db } = fakeD1();
  const env: Env = { DB: d1, FILES: fakeR2(), PRODUCT: product, DEMO: "1", TZ: "Asia/Kolkata", AI_LIVE: "0", LINK_SECRET: "test-only-link-secret-0123456789", ...extra };
  return { env, db };
}

export interface Res<T = Record<string, unknown>> {
  status: number;
  json: T;
  text: string;
  headers: Headers;
}

export function browser(env: Env) {
  let cookie = "";
  const pending: Promise<unknown>[] = [];
  const ctx = { waitUntil: (p: Promise<unknown>) => void pending.push(p), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
  async function call<T = Record<string, unknown>>(method: string, path: string, json?: unknown, headers: Record<string, string> = {}): Promise<Res<T>> {
    const init: RequestInit = { method, headers: { ...(json !== undefined && !(json instanceof FormData) ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}), ...headers } };
    if (json instanceof FormData) init.body = json;
    else if (json !== undefined) init.body = JSON.stringify(json);
    const res = await worker.fetch!(new Request(`http://localhost${path}`, init) as never, env, ctx);
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0]!.endsWith("=") ? "" : set.split(";")[0]!;
    const text = await res.text();
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
    return { status: res.status, json: parsed as T, text, headers: res.headers };
  }
  return {
    call,
    get: <T = Record<string, unknown>>(p: string) => call<T>("GET", p),
    post: <T = Record<string, unknown>>(p: string, j: unknown = {}) => call<T>("POST", p, j),
    patch: <T = Record<string, unknown>>(p: string, j: unknown) => call<T>("PATCH", p, j),
    put: <T = Record<string, unknown>>(p: string, j: unknown) => call<T>("PUT", p, j),
    del: <T = Record<string, unknown>>(p: string) => call<T>("DELETE", p),
    settle: async () => {
      while (pending.length) await Promise.all(pending.splice(0));
    },
    signOut: () => void (cookie = ""),
    async as(role: string) {
      cookie = "";
      const r = await call("POST", "/api/auth/demo", { role });
      if (r.status !== 200) throw new Error(`demo sign-in as ${role} failed: ${r.status} ${r.text}`);
    },
  };
}
