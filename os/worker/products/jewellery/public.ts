// Jewellery OS's public page (under /api/public/jewellery/, only on
// Jewellery OS installs): a custom order's design, for the customer to
// approve or ask for changes on a signed link sent on WhatsApp (or opened
// from their own page). It shows that one order and its design files only;
// a wrong or changed link looks the same as one that never existed.

import { Hono } from "hono";
import type { ApprovalRequest } from "../../../shared/products/jewellery/site.ts";
import { getRec } from "../../db.ts";
import type { AppEnv } from "../../context.ts";
import { bad, body, HttpError } from "../../http.ts";
import { clientIp, rateLimit, readLink } from "../../guards.ts";
import { fileResponse, fileRow } from "../../files.ts";
import { face } from "../../public.ts";
import { firstName } from "../../settings.ts";
import { settingsOf, type Order } from "./core.ts";
import { decideDesign } from "./work.ts";
import { orderView } from "./views.ts";

export const jewelleryPublic = new Hono<AppEnv>();

const GONE = "This link doesn't work. Ask the studio for a new one.";

async function orderFor(env: AppEnv["Bindings"], token: string) {
  const id = await readLink(env, "approval", token);
  const order = await getRec<Order>(env.DB, id, "order");
  if (!order || !order.data.design || order.data.status === "cancelled") throw new HttpError(404, GONE);
  return order;
}

/** The design to approve: the order's tracker, the design's views and notes, and the estimate. */
jewelleryPublic.get("/jewellery/approval/:token", async (c) => {
  await rateLimit(c.env, clientIp(c.req.raw), "approval-view", 120);
  const token = c.req.param("token");
  const order = await orderFor(c.env, token);
  const view = await orderView(c.env, order, { s: await settingsOf(c.env) });
  // The files are served on this link's own token.
  const design = view.design ? { ...view.design, files: view.design.files.map((f) => ({ ...f, url: `/api/public/jewellery/approval/${token}/files/${f.id}` })), link: null, token, actions: view.design.actions.map((a) => (a.kind === "design_approve" ? { ...a, token } : a)) } : null;
  return c.json({
    ...(await face(c.env)),
    first_name: firstName(order.data.customer_name),
    order: { ...view, design },
    state: order.data.approval,
    can_decide: order.data.approval === "waiting",
  });
});

/** Approve the design (with their name), or ask for changes (with a note). */
jewelleryPublic.post("/jewellery/approval/:token", async (c) => {
  const token = c.req.param("token");
  await rateLimit(c.env, `${clientIp(c.req.raw)}|${token}`, "approval", 10);
  const order = await orderFor(c.env, token);
  const b = await body<Partial<ApprovalRequest>>(c.req.raw, 4000);
  if (b.decision !== "approve" && b.decision !== "changes") throw bad("Approve the design, or ask for changes.", "decision");
  const version = Number(b.version);
  if (!Number.isInteger(version)) throw bad("Open the design again: the page is out of date.", "version");
  const done = await decideDesign(c.env, order.id, { decision: b.decision, name: typeof b.name === "string" ? b.name : "", note: typeof b.note === "string" ? b.note : "", version }, null);
  const reply = b.decision === "approve" ? `Thank you, ${firstName(order.data.customer_name)}. The design is approved, and the workshop starts the casting next.` : "Thank you. Your note is with the designer, who will send you a new version here and on WhatsApp before anything is made.";
  return c.json({ ok: true, state: done.data.approval, stage: done.data.stage, reply });
});

/** One of the design's views (only files in the design sent for approval). */
jewelleryPublic.get("/jewellery/approval/:token/files/:id", async (c) => {
  await rateLimit(c.env, clientIp(c.req.raw), "approval-file", 240);
  const order = await orderFor(c.env, c.req.param("token"));
  const id = c.req.param("id");
  const row = await fileRow(c.env, id);
  if (!row || row.entity !== "order" || row.entity_id !== order.id || !order.data.design?.files.includes(id)) throw new HttpError(404, "Not found.");
  const res = await fileResponse(c.env, id);
  res.headers.set("cache-control", "private, max-age=600");
  return res;
});
