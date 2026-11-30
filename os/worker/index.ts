// One Worker per client install. It serves the API under /api (the app's
// pages come from static assets) and runs the hourly jobs. The product
// (PRODUCT), the brand and every record live in this install's own D1
// database and R2 bucket, so clients never share data. Every product's
// routes come from the registry (worker/products/index.ts), each answering
// only on its own installs.

import { Hono } from "hono";
import type { Boot } from "../shared/api.ts";
import { hasCapability } from "../shared/products.ts";
import { autoMigrate, bindProduct, getSetting, setSetting } from "./db.ts";
import { isDemo, me, need, needAdmin, nowOf, product, tzOf, type AppEnv, type Ctx } from "./context.ts";
import type { Env } from "./env.ts";
import { HttpError } from "./http.ts";
import { auth, sessionUser } from "./auth.ts";
import { brandOf, businessOf, modulesOf } from "./settings.ts";
import { aiLive } from "./ai.ts";
import { waConnected } from "./messaging.ts";
import { records, imports, exportsApi, search, entityFor, canRead, canWrite } from "./records.ts";
import { admin } from "./admin.ts";
import { inbox, webhook } from "./inbox.ts";
import { billing } from "./billing.ts";
import { pub } from "./public.ts";
import { customerArea, website } from "./website.ts";
import { fileResponse, fileRow, saveFile } from "./files.ts";
import { runJobs } from "./jobs.ts";
import { ensureDemo } from "./seed/index.ts";
import { mountGuarded, registerProducts, registeredCores, registeredProducts, type ServerCore, type ServerProduct } from "./products.ts";
import { SERVER_CORES, SERVER_PRODUCTS } from "./products/index.ts";

registerProducts(SERVER_PRODUCTS, SERVER_CORES);

const app = new Hono<AppEnv>();

app.onError((err, c) => {
  if (err instanceof HttpError) return c.json({ error: err.message, field: err.field ?? null }, err.status as 400);
  console.error(err);
  return c.json({ error: "Something went wrong on our side. Try again in a moment." }, 500);
});

app.notFound((c) => c.json({ error: "Not found." }, 404));

app.use("/api/*", async (c, next) => {
  // Changes only from this site's own pages (the WhatsApp webhook has no Origin).
  if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
    const origin = c.req.header("origin");
    if (origin && origin !== new URL(c.req.url).origin) throw new HttpError(403, "That request came from another site.");
  }
  bindProduct(c.env.DB, c.env.PRODUCT);
  if (c.env.AUTO_MIGRATE === "1") await autoMigrate(c.env.DB);
  c.set("product", product(c.env));
  c.set("enabled", await modulesOf(c.env));
  c.set("user", await sessionUser(c));
  await next();
  try {
    if (!c.res.headers.has("cache-control")) c.res.headers.set("cache-control", "no-store");
    c.res.headers.set("x-content-type-options", "nosniff");
  } catch {
    // some responses' headers can't be changed
  }
});

// Demo installs make today's sample data on the first request of the day.
app.use("/api/*", async (c, next) => {
  if (isDemo(c.env) && !c.req.path.startsWith("/api/whatsapp")) await ensureDemo(c.env);
  await next();
});

/** Everything the app needs to start: product, brand, who's signed in. */
app.get("/api/boot", async (c) => {
  const env = c.env;
  const origin = new URL(c.req.url).origin;
  if (!env.PUBLIC_URL && (await getSetting<string>(env.DB, "origin", "")) !== origin) await setSetting(env.DB, "origin", origin);
  const [brand, business, setup, seed] = await Promise.all([
    brandOf(env),
    businessOf(env),
    getSetting<{ done: boolean }>(env.DB, "setup", { done: false }),
    isDemo(env) ? getSetting<{ state: string } | null>(env.DB, "seed", null) : null,
  ]);
  const user = c.get("user");
  const p = product(env);
  const now = nowOf(env);
  const boot: Boot = {
    product: p.id,
    productName: p.name,
    demo: isDemo(env),
    brand,
    business: user ? business : { ...business, upi: "", gstin: "", review_link: "" },
    modules: c.get("enabled"),
    me: user,
    setupDone: setup.done || isDemo(env),
    ai: { live: aiLive(env) },
    whatsapp: { connected: waConnected(env), number: business.phone },
    today: now.date,
    now: now.at,
    tz: tzOf(env),
    links: !!env.LINK_SECRET && env.LINK_SECRET.length >= 16,
  };
  if (isDemo(env)) {
    boot.demoReady = seed?.state === "done";
    if (!user) {
      const rows = await env.DB.prepare("SELECT role, name FROM users WHERE status = 'active' AND id LIKE 'u_demo_%' ORDER BY created_at").all<{ role: string; name: string }>();
      const seen = new Set<string>();
      boot.demoUsers = rows.results.filter((r) => (seen.has(r.role) ? false : (seen.add(r.role), true)));
    }
  }
  return c.json(boot);
});

/** The favicon: the logo if there is one, else the brand's initials in its colour. */
app.get("/api/brand/icon", async (c) => {
  const brand = await brandOf(c.env);
  if (brand.logo && c.env.FILES) {
    const res = await fileResponse(c.env, brand.logo).catch(() => null);
    if (res) {
      res.headers.set("cache-control", "public, max-age=3600");
      return res;
    }
  }
  // An acronym like "MRA" as it is; otherwise the first letters of the name.
  const letters = /^[A-Z0-9]{2,3}$/.test(brand.short.trim())
    ? brand.short.trim()
    : (brand.short || brand.name)
        .split(/[\s&]+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]!.toUpperCase())
        .join("")
        .replace(/[^A-Z0-9]/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${brand.colour}"/><text x="32" y="41" font-family="system-ui, sans-serif" font-size="${letters.length > 1 ? 26 : 32}" font-weight="700" fill="#fff" text-anchor="middle">${letters || "•"}</text></svg>`;
  return new Response(svg, { headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=600" } });
});

app.get("/api/brand/logo", async (c) => {
  const brand = await brandOf(c.env);
  if (!brand.logo) throw new HttpError(404, "No logo.");
  const res = await fileResponse(c.env, brand.logo);
  res.headers.set("cache-control", "public, max-age=600");
  return res;
});

app.route("/api/auth", auth);
app.route("/api/r", records);
app.route("/api/import", imports);
app.route("/api/export", exportsApi);
app.route("/api/search", search);
app.route("/api/admin", admin);
app.route("/api", inbox);
app.route("/api/whatsapp/webhook", webhook);
app.route("/api/billing", billing);

// ---------- Each product's routes, answering only on its installs ----------

const isProduct = (p: ServerProduct) => (env: Env) => product(env).id === p.id;
const hasCore = (k: ServerCore) => (env: Env) => hasCapability(product(env), k.capability);
const parts = [...registeredCores().map((k) => ({ allow: hasCore(k), part: k })), ...registeredProducts().map((p) => ({ allow: isProduct(p), part: p }))];

// The client's website and customer area (worker/website.ts), then the other public pages, each with the products' own.
app.route("/api/public/site", website);
for (const { allow, part } of parts) if (part.web?.siteRoutes) mountGuarded(app, "/api/public/site", part.web.siteRoutes, allow);
app.route("/api/public/me", customerArea);
for (const { allow, part } of parts) if (part.web?.meRoutes) mountGuarded(app, "/api/public/me", part.web.meRoutes, allow);
app.route("/api/public", pub);
for (const { allow, part } of parts) if (part.publicRoutes) mountGuarded(app, "/api/public", part.publicRoutes, allow);

/** A product's API, at /api/<id>/, answers only on installs of that product; a core's, at /api/<capability>/, on products with it. */
const only = (allow: (env: Env) => boolean) => async (c: Ctx, next: () => Promise<void>) => {
  if (!allow(c.env)) throw new HttpError(404, "Not found.");
  await next();
};
for (const p of registeredProducts()) {
  if (!p.router) continue;
  app.use(`/api/${p.id}/*`, only(isProduct(p)));
  app.route(`/api/${p.id}`, p.router);
}
for (const k of registeredCores()) {
  if (!k.router) continue;
  app.use(`/api/${k.capability}/*`, only(hasCore(k)));
  app.route(`/api/${k.capability}`, k.router);
}

// ---------- Files ----------

/** Who may see a file: whoever may see the record it belongs to. */
async function fileAccess(c: Ctx, entity: string | null, write: boolean): Promise<void> {
  if (!entity || entity === "misc") return void me(c);
  if (entity === "brand") return void (write ? needAdmin(c) : me(c));
  if (entity === "conversation") return void need(c, "messages", write ? "edit" : "view");
  const def = entityFor(c, entity);
  if (write) canWrite(c, def);
  else canRead(c, def);
}

app.post("/api/files", async (c) => {
  const u = me(c);
  const form = await c.req.formData();
  const file = form.get("file");
  if (!file || typeof file === "string") throw new HttpError(400, "Choose a file.");
  const entity = String(form.get("entity") ?? "") || null;
  const entityId = String(form.get("entity_id") ?? "") || null;
  await fileAccess(c, entity, true);
  const row = await saveFile(c.env, { name: file.name, type: file.type, bytes: await file.arrayBuffer(), entity, entity_id: entityId, by: u.id });
  return c.json(row, 201);
});

app.get("/api/files", async (c) => {
  const entity = c.req.query("entity") ?? "";
  const id = c.req.query("entity_id") ?? "";
  await fileAccess(c, entity, false);
  const rows = await c.env.DB.prepare("SELECT id, name, type, size, created_at FROM files WHERE entity = ? AND entity_id = ? ORDER BY created_at DESC").bind(entity, id).all();
  return c.json({ items: rows.results });
});

app.get("/api/files/:id", async (c) => {
  const row = await fileRow(c.env, c.req.param("id"));
  if (!row) throw new HttpError(404, "That file doesn't exist.");
  await fileAccess(c, row.entity, false);
  return fileResponse(c.env, row.id, c.req.query("download") === "1");
});

app.delete("/api/files/:id", async (c) => {
  const row = await fileRow(c.env, c.req.param("id"));
  if (!row) throw new HttpError(404, "That file doesn't exist.");
  await fileAccess(c, row.entity, true);
  await c.env.FILES?.delete(row.r2_key);
  await c.env.DB.prepare("DELETE FROM files WHERE id = ?").bind(row.id).run();
  return c.json({ ok: true });
});

export default {
  fetch: app.fetch,
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(
      (async () => {
        bindProduct(env.DB, env.PRODUCT);
        if (env.AUTO_MIGRATE === "1") await autoMigrate(env.DB);
        if (isDemo(env)) await ensureDemo(env);
        await runJobs(env);
      })(),
    );
  },
} satisfies ExportedHandler<Env>;

export { app };
