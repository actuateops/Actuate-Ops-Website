// CA OS's public page (under /api/public/, answering only on CA OS
// installs): a client's upload page, from a signed link that a new portal
// key cancels.

import { Hono } from "hono";
import type { Rec } from "../../../shared/schema.ts";
import { addDays } from "../../../shared/dates.ts";
import { getRec, listAll } from "../../db.ts";
import { todayOf, type AppEnv } from "../../context.ts";
import type { Env } from "../../env.ts";
import { HttpError } from "../../http.ts";
import { rateLimit, readToken } from "../../guards.ts";
import { firstName } from "../../settings.ts";
import { face } from "../../public.ts";
import { addDocuments, periodFor, readDocument, type Client, type Doc } from "../../ca.ts";

export const caPublic = new Hono<AppEnv>();

async function portalClient(env: Env, token: string): Promise<Rec<Client>> {
  const id = await readToken(env, "portal", token, async (cid) => (await getRec<Client>(env.DB, cid, "client"))?.data.portal_key || crypto.randomUUID());
  const client = await getRec<Client>(env.DB, id, "client");
  if (!client || client.data.status === "left") throw new HttpError(404, "This link doesn't work. Ask for a new one.");
  return client;
}

caPublic.get("/portal/:token", async (c) => {
  const client = await portalClient(c.env, c.req.param("token"));
  const docs = await listAll<Doc>(c.env.DB, "doc", { parent: client.id });
  const period = periodFor(todayOf(c.env));
  const months = [period, addDays(`${period}-01`, -1).slice(0, 7), addDays(`${addDays(`${period}-01`, -1).slice(0, 7)}-01`, -1).slice(0, 7)];
  const has = (m: string, kinds: string[]) => docs.some((d) => d.data.period === m && kinds.includes(d.data.kind));
  return c.json({
    ...(await face(c.env)),
    client: { name: client.data.name, contact: firstName(client.data.contact || client.data.name), gst: client.data.services?.includes("gst") ?? false },
    period,
    months: months.map((m) => ({
      period: m,
      count: docs.filter((d) => d.data.period === m).length,
      missing: client.data.services?.includes("gst")
        ? [!has(m, ["sales_invoice", "sales_register"]) && "Sales bills or the sales register", !has(m, ["purchase_bill", "purchase_register"]) && "Purchase bills", !has(m, ["bank_statement"]) && "Bank statement"].filter((x): x is string => !!x)
        : [],
    })),
    recent: docs
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 20)
      .map((d) => ({ filename: d.data.filename, period: d.data.period, at: d.created_at, status: d.status === "accepted" ? "Checked" : d.status === "rejected" ? "Not needed" : "Received" })),
  });
});

caPublic.post("/portal/:token/upload", async (c) => {
  const token = c.req.param("token");
  await rateLimit(c.env, token, "portal-upload", 60);
  const client = await portalClient(c.env, token);
  const form = await c.req.formData();
  const files = form.getAll("files").filter((f): f is File => typeof f !== "string");
  const period = String(form.get("period") ?? periodFor(todayOf(c.env)));
  const docs = await addDocuments(c.env, { client, period, files, source: "upload", by: null, note: String(form.get("note") ?? "").slice(0, 200) });
  c.executionCtx.waitUntil(
    (async () => {
      for (const d of docs) await readDocument(c.env, d.id, null).catch((e: unknown) => console.error("read failed", e instanceof Error ? e.message : e));
    })(),
  );
  return c.json({ ok: true, added: docs.length });
});
