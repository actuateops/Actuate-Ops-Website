// Campaigns and loyalty's back office, at /api/jewellery/marketing/. Every
// route needs "marketing": Sales may look (and use points on a bill they
// can take payments on), Owner and Accounts change things. Craftsmen never
// get in.
//
//   GET  /summary                   stat cards, suggestions, the campaigns
//   GET  /audience?segment=         who a segment reaches now: count, five names
//   POST /preview                   the message exactly as it goes, for a draft being written
//   POST /campaigns                 a new draft
//   GET  /campaigns/:id             one campaign, with its live audience, preview and replies
//   PATCH /campaigns/:id            change a draft or scheduled campaign
//   POST /campaigns/:id/schedule    { send_on }: goes at 10 am that day
//   POST /campaigns/:id/unschedule  back to a draft
//   POST /campaigns/:id/cancel
//   POST /campaigns/:id/send        { count }: now, to the count the person confirmed
//   GET  /loyalty                   top balances, recent points, totals
//   GET  /customers/:id/points      a customer's balance and history
//   POST /customers/:id/points      { points, note }: adjust by hand
//   GET  /bills/:id/points          what a bill earned, and what can be used on it
//   POST /bills/:id/points          { points }: pay part of the bill with points
import { Hono } from "hono";
import { optionLabel } from "../../../../../shared/schema.ts";
import { CAMPAIGN_STATUSES, POINT_KINDS, SEGMENTS } from "../../../../../shared/products/jewellery/erp.ts";
import { listAll, listRecs, mustGet } from "../../../../db.ts";
import { need, todayOf, type AppEnv } from "../../../../context.ts";
import { bad, body } from "../../../../http.ts";
import { modeFor } from "../../../../messaging.ts";
import type { Inv } from "../../../../billing.ts";
import { audienceCtx, audienceOf, maturingPlans, reachable, recentBridal, SEGMENT_ABOUT, SEGMENT_IDS, segmentLabel, stoppedPhones } from "./audience.ts";
import { campaignView, cancelCampaign, cleanDraft, createDraft, editDraft, LINK_WORDS, MAX_TEXT, previewOf, repliesTo, scheduleCampaign, sendCampaign, type Campaign } from "./campaigns.ts";
import { adjustPoints, billPoints, customerPoints, usePoints, worth, type PointsRow } from "./points.ts";
import { loyaltyOf } from "./settings.ts";

export const marketingApi = new Hono<AppEnv>();

const segmentOf = (v: unknown) => {
  const s = String(v ?? "");
  if (!SEGMENT_IDS.includes(s)) throw bad("Choose who gets it.", "segment");
  return s;
};

export interface Suggestion {
  id: string;
  title: string;
  detail: string;
  segment: string;
  /** Customers it would reach now. */
  count: number;
  draft: { name: string; segment: string; text: string; link: Campaign["link"] };
}

marketingApi.get("/summary", async (c) => {
  need(c, "marketing");
  const env = c.env;
  const today = todayOf(env);
  const month = today.slice(0, 7);
  const [x, s, campaigns, mode] = await Promise.all([audienceCtx(env), loyaltyOf(env), listAll<Campaign>(env.DB, "campaign", { sort: "-updated", limit: 200 }), modeFor(env, "campaigns")]);
  const yes = x.customers.filter((cu) => reachable(cu, x.stopped));
  const sentThisMonth = campaigns.filter((k) => k.data.status === "sent" && (k.data.send_on ?? "").slice(0, 7) === month);
  for (const k of sentThisMonth) k.data.replies = (await repliesTo(env, k)).length;
  const outstanding = x.customers.reduce((t, cu) => t + Math.max(0, cu.data.points ?? 0), 0);
  // Suggestions from the data: occasions this month, plans maturing, bridal enquiries without an order.
  const [birthdays, anniversaries, plans, bridal, bridalNew, maturing] = await Promise.all([
    audienceOf(env, "birthday_month", x),
    audienceOf(env, "anniversary_month", x),
    audienceOf(env, "plan_holders", x),
    audienceOf(env, "bridal", x),
    recentBridal(env, today),
    maturingPlans(env, today),
  ]);
  const monthName = new Date(`${today}T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });
  const suggestions: Suggestion[] = [];
  if (birthdays.count)
    suggestions.push({ id: "birthdays", title: `Birthdays in ${monthName}`, detail: `${birthdays.count} of the customers with a birthday this month said yes to offers.`, segment: "birthday_month", count: birthdays.count, draft: { name: `${monthName} birthdays`, segment: "birthday_month", text: "it's your birthday month, and we'd love to see you at the studio. Come in to see our new pieces, or book a time with our designer for something made just for you.", link: "consult" } });
  if (anniversaries.count)
    suggestions.push({ id: "anniversaries", title: `Anniversaries in ${monthName}`, detail: `${anniversaries.count} of the customers with an anniversary this month said yes to offers.`, segment: "anniversary_month", count: anniversaries.count, draft: { name: `${monthName} anniversaries`, segment: "anniversary_month", text: "your anniversary is this month. If you're thinking of a gift, our designer can help you choose a piece or make one to your idea.", link: "consult" } });
  if (maturing && plans.count)
    suggestions.push({ id: "plans", title: "Savings plans maturing", detail: `${maturing} ${maturing === 1 ? "plan matures" : "plans mature"} in the next 60 days. ${plans.count} plan members said yes to offers.`, segment: "plan_holders", count: plans.count, draft: { name: "Savings plans maturing", segment: "plan_holders", text: "your savings plan with us is nearly complete. Visit the studio to choose your piece at the day's rate, or book a time with our designer to plan something new.", link: "consult" } });
  if (bridalNew && bridal.count)
    suggestions.push({ id: "bridal", title: "Bridal enquiries without an order", detail: `${bridalNew} bridal ${bridalNew === 1 ? "enquiry" : "enquiries"} in the last 90 days haven't become an order. ${bridal.count} of those asking in the last year said yes to offers.`, segment: "bridal", count: bridal.count, draft: { name: "Bridal follow-up", segment: "bridal", text: "thank you for asking us about your bridal jewellery. Our designer can show you sets in polki, temple and kundan work, and sketch one around your outfit. Book a consultation in the studio or on a video call.", link: "consult" } });
  return c.json({
    today,
    mode,
    stats: {
      said_yes: yes.length,
      customers: x.customers.length,
      sent_this_month: sentThisMonth.length,
      messages_this_month: sentThisMonth.reduce((t, k) => t + (k.data.sent ?? 0), 0),
      replies_this_month: sentThisMonth.reduce((t, k) => t + (k.data.replies ?? 0), 0),
      points_outstanding: outstanding,
      points_value: worth(outstanding, s),
      points_on: s.on,
    },
    suggestions,
    campaigns: campaigns.map((k) => ({ id: k.id, name: k.data.name, segment: k.data.segment, segment_label: segmentLabel(k.data.segment), status: k.data.status, status_label: optionLabel(CAMPAIGN_STATUSES, k.data.status), send_on: k.data.send_on, audience: k.data.audience, sent: k.data.sent, replies: k.data.replies, updated_at: k.updated_at })),
    segments: SEGMENTS.map((g) => ({ value: g.value, label: g.label, about: SEGMENT_ABOUT[g.value] ?? "" })),
    links: Object.entries(LINK_WORDS).map(([value, label]) => ({ value, label })),
    max_text: MAX_TEXT,
  });
});

marketingApi.get("/audience", async (c) => {
  need(c, "marketing");
  const a = await audienceOf(c.env, segmentOf(c.req.query("segment")));
  return c.json({ segment: a.segment, label: segmentLabel(a.segment), about: SEGMENT_ABOUT[a.segment] ?? "", count: a.count, sample: a.sample, left_out: a.left_out });
});

marketingApi.post("/preview", async (c) => {
  need(c, "marketing");
  const b = await body(c.req.raw, 8000);
  const d = await cleanDraft(c.env, { name: "Preview", ...b });
  return c.json(await previewOf(c.env, d));
});

marketingApi.post("/campaigns", async (c) => {
  const u = need(c, "marketing", "edit");
  return c.json(await createDraft(c.env, await body(c.req.raw, 8000), u.id), 201);
});

marketingApi.get("/campaigns/:id", async (c) => {
  need(c, "marketing");
  return c.json(await campaignView(c.env, c.req.param("id")));
});

marketingApi.patch("/campaigns/:id", async (c) => {
  const u = need(c, "marketing", "edit");
  await editDraft(c.env, c.req.param("id"), await body(c.req.raw, 8000), u.id);
  return c.json(await campaignView(c.env, c.req.param("id")));
});

marketingApi.post("/campaigns/:id/schedule", async (c) => {
  const u = need(c, "marketing", "edit");
  const b = await body<{ send_on?: string }>(c.req.raw, 1000);
  await scheduleCampaign(c.env, c.req.param("id"), String(b.send_on ?? ""), u.id);
  return c.json(await campaignView(c.env, c.req.param("id")));
});

marketingApi.post("/campaigns/:id/unschedule", async (c) => {
  const u = need(c, "marketing", "edit");
  await cancelCampaign(c.env, c.req.param("id"), u.id, true);
  return c.json(await campaignView(c.env, c.req.param("id")));
});

marketingApi.post("/campaigns/:id/cancel", async (c) => {
  const u = need(c, "marketing", "edit");
  await cancelCampaign(c.env, c.req.param("id"), u.id);
  return c.json(await campaignView(c.env, c.req.param("id")));
});

marketingApi.post("/campaigns/:id/send", async (c) => {
  const u = need(c, "marketing", "edit");
  const b = await body<{ count?: number }>(c.req.raw, 1000);
  const expect = b.count === undefined ? undefined : Number(b.count);
  if (expect !== undefined && !Number.isInteger(expect)) throw bad("Send the number of customers you confirmed.", "count");
  const r = await sendCampaign(c.env, c.req.param("id"), u.id, expect);
  return c.json({ sent: r.sent, mode: r.mode, said: r.said, view: await campaignView(c.env, c.req.param("id")) });
});

// ---------- Loyalty ----------

marketingApi.get("/loyalty", async (c) => {
  need(c, "marketing");
  const env = c.env;
  const s = await loyaltyOf(env);
  const [top, recent, totals, holders] = await Promise.all([
    env.DB.prepare("SELECT id, title AS name, CAST(json_extract(data, '$.points') AS INTEGER) AS points, json_extract(data, '$.phone') AS phone FROM records WHERE entity = 'customer' AND deleted_at IS NULL AND CAST(json_extract(data, '$.points') AS INTEGER) > 0 ORDER BY points DESC, title LIMIT 12").all<{ id: string; name: string; points: number; phone: string }>(),
    listRecs<PointsRow>(env.DB, "points", { sort: "-day", limit: 25 }),
    env.DB.prepare(
      "SELECT COALESCE(SUM(CASE WHEN p > 0 AND kind = 'earn' THEN p ELSE 0 END), 0) AS earned, COALESCE(SUM(CASE WHEN kind = 'redeem' THEN -p ELSE 0 END), 0) AS used, COALESCE(SUM(CASE WHEN kind = 'expire' THEN -p ELSE 0 END), 0) AS expired, COALESCE(SUM(p), 0) AS balance FROM (SELECT parent_id, json_extract(data, '$.kind') AS kind, CAST(json_extract(data, '$.points') AS INTEGER) AS p FROM records WHERE entity = 'points' AND deleted_at IS NULL)",
    ).first<{ earned: number; used: number; expired: number; balance: number }>(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM records WHERE entity = 'customer' AND deleted_at IS NULL AND CAST(json_extract(data, '$.points') AS INTEGER) > 0").first<{ n: number }>(),
  ]);
  const items = [...recent.items].sort((a, b) => (b.data.date + b.created_at).localeCompare(a.data.date + a.created_at));
  return c.json({
    settings: s,
    totals: { ...totals, value: worth(Number(totals?.balance ?? 0), s), holders: Number(holders?.n ?? 0) },
    top: top.results.map((r) => ({ ...r, value: worth(r.points, s) })),
    recent: items.map((r) => ({ id: r.id, customer_id: r.data.customer_id, customer_name: r.data.customer_name, date: r.data.date, kind: r.data.kind, kind_label: optionLabel(POINT_KINDS, r.data.kind), points: r.data.points, note: r.data.note, invoice_id: r.data.invoice_id })),
  });
});

marketingApi.get("/customers/:id/points", async (c) => {
  need(c, "marketing");
  const cu = await mustGet<{ phone?: string }>(c.env.DB, c.req.param("id"), "customer");
  const stopped = cu.data.phone ? ((await stoppedPhones(c.env)).get(cu.data.phone) ?? null) : null;
  return c.json(await customerPoints(c.env, cu.id, stopped));
});

marketingApi.post("/customers/:id/points", async (c) => {
  const u = need(c, "marketing", "edit");
  const b = await body<{ points?: number; note?: string }>(c.req.raw, 2000);
  const r = await adjustPoints(c.env, c.req.param("id"), Number(b.points), String(b.note ?? ""), u.id);
  return c.json(r, 201);
});

marketingApi.get("/bills/:id/points", async (c) => {
  need(c, "marketing");
  need(c, "billing");
  return c.json({ points: await billPoints(c.env, await mustGet<Inv>(c.env.DB, c.req.param("id"), "invoice")) });
});

marketingApi.post("/bills/:id/points", async (c) => {
  need(c, "marketing");
  const u = need(c, "billing", "edit");
  const b = await body<{ points?: number }>(c.req.raw, 1000);
  const r = await usePoints(c.env, c.req.param("id"), Number(b.points), u.id);
  return c.json({ ...r, points: await billPoints(c.env, await mustGet<Inv>(c.env.DB, c.req.param("id"), "invoice")) }, 201);
});
