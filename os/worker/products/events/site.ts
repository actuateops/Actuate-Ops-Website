// Event OS's own website routes (under /api/public/site/, answering only on
// Event OS installs): a budget range from the price list, and the idea
// theme closest to what someone describes.

import { Hono } from "hono";
import type { BudgetRequest, Decor, SiteAnswer } from "../../../shared/site.ts";
import type { AppEnv } from "../../context.ts";
import { bad, body, HttpError } from "../../http.ts";
import { clientIp, rateLimit } from "../../guards.ts";
import { budgetCard, ideasCard, liveSite, packagesOf } from "../../site.ts";
import { clean } from "../../website.ts";

export const eventsSite = new Hono<AppEnv>();

/** Event OS: a budget range by category, from the price list. */
eventsSite.post("/budget", async (c) => {
  await liveSite(c.env);
  await rateLimit(c.env, clientIp(c.req.raw), "site-budget", 60);
  const b = await body<BudgetRequest>(c.req.raw, 2000);
  const guests = Math.round(Number(b.guests));
  if (!(guests >= 1 && guests <= 100_000)) throw bad("Enter roughly how many guests, from 1 to 1,00,000.", "guests");
  const per = b.per_plate === undefined || b.per_plate === null ? null : Number(b.per_plate);
  if (per !== null && !(Number.isInteger(per) && per >= 1000 && per <= 10_000_000)) throw bad("The price a plate must be in whole paise, like 180000 for ₹1,800.", "per_plate");
  const decor: Decor = b.decor === undefined ? "classic" : b.decor;
  if (!["simple", "classic", "premium"].includes(decor)) throw bad("Choose simple, classic or premium decor.", "decor");
  const functions = Array.isArray(b.functions) ? b.functions.map((f) => clean(f, 60)).filter(Boolean).slice(0, 10) : [];
  const card = budgetCard(await packagesOf(c.env), { guests, per_plate: per, decor, functions });
  card.actions = [{ kind: "enquiry", label: "Get a proposal", facts: { event_type: null, date: null, city: null, guests, budget: null, functions: card.functions, message: `About ${guests} guests, ${decor} decor.` } }];
  const answer: SiteAnswer = { reply: `For ${guests} guests over ${card.functions.length} ${card.functions.length === 1 ? "function" : "functions"}, a typical budget is ${card.range_label} (${card.per_guest_label.toLowerCase()}).`, cards: [card], suggestions: ["Simple decor", "Premium decor", "Get a proposal"] };
  return c.json(answer);
});

/** Event OS: the idea theme closest to what someone asked for. */
eventsSite.post("/ideas", async (c) => {
  const site = await liveSite(c.env);
  await rateLimit(c.env, clientIp(c.req.raw), "site-ideas", 60);
  const b = await body<{ theme?: unknown }>(c.req.raw, 1000);
  const theme = clean(b.theme, 200);
  if (!theme) throw bad("Describe the look you have in mind.", "theme");
  const card = ideasCard(site, theme);
  if (!card) throw new HttpError(404, "There are no idea themes on this site yet.");
  card.actions = [{ kind: "enquiry", label: "Plan with this look", facts: { event_type: null, date: null, city: null, guests: null, budget: null, functions: [], message: `I like the ${card.name} look.` } }];
  const line = card.lines[0] ? ` ${card.lines[0].replace(/[.]?$/, ".")}` : "";
  const answer: SiteAnswer = { reply: `${card.fallback ? "Here's one of our favourite looks" : "Here's a look that fits"}: ${card.name}.${line}`, cards: [card], suggestions: card.others.slice(0, 3).map((o) => `Show me ${o}`) };
  return c.json(answer);
});
