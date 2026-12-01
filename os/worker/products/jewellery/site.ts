// Jewellery OS's website and customer pages. Live data: today's rates, the
// catalogue's highlights priced at today's rate, categories, consultation
// times, the team and the hours. The assistant (rules, with AI rewording
// when it's on) prices a piece, searches the catalogue in plain words,
// turns a description or photo into a design brief, books a consultation,
// estimates old gold, helps with ring sizes, care and hallmarks, and
// explains the PAN and cash rules, in English or Hindi. A customer's own
// page has their orders (with the stage tracker and design approval),
// repairs, savings plans, bills and ring size, and an assistant that
// answers from those records only. Nothing here shows a cost price or a
// craftsman's rate.

import { Hono } from "hono";
import type { Rec } from "../../../shared/schema.ts";
import { normalisePhone, optionLabel } from "../../../shared/schema.ts";
import { addDays, daysBetween, formatDate, formatTime } from "../../../shared/dates.ts";
import { money, moneyShort, phone as phoneText } from "../../../shared/format.ts";
import { matchFaqs, siteLang } from "../../../shared/ask.ts";
import { briefMissing, briefOf, readJewellery, styleFor, styleOf, type JewelRead } from "../../../shared/products/jewellery/read.ts";
import { CASH_LIMIT, gramsShort, isPurity, oldGoldPerGram, parseGrams, perGramAll, priceIt, PURITIES, purityOf, RING_SIZES, ringSize, roundHundred, valueOldGold, type PurityKey } from "../../../shared/products/jewellery/pricing.ts";
import { CATEGORIES, CATEGORY_PLURAL, CONSULT_MODES } from "../../../shared/products/jewellery/entities.ts";
import { PHOTO_TYPES, SITE_LIMITS, type Card, type HandoffCard, type HoursCard, type MePage, type SiteAction, type SiteAnswer, type SiteContent } from "../../../shared/site.ts";
import type { BillRulesCard, BriefCard, CareCard, CatalogueCard, ConsultBookedCard, ConsultCard, ConsultSlot, HallmarkCard, MeJewellery, OldGoldCard, PieceItem, RingSizeCard, SiteJewellery } from "../../../shared/products/jewellery/site.ts";
import { createRec, getRec, listAll } from "../../db.ts";
import { nowOf, todayOf, tzOf, type AppEnv } from "../../context.ts";
import type { Env } from "../../env.ts";
import { bad, body, formBody, HttpError } from "../../http.ts";
import { clientIp, expiringToken, rateLimit } from "../../guards.ts";
import { fileResponse, saveFile, toBase64 } from "../../files.ts";
import { queueItem } from "../../messaging.ts";
import { runTask } from "../../ai.ts";
import { brandOf, businessOf, originOf } from "../../settings.ts";
import type { MeBody, Person, SiteDraft, WebParts } from "../../products.ts";
import { contactActions, contactOf, hoursDays, liveSite, openState } from "../../site.ts";
import { clean, sniffImage } from "../../website.ts";
import type { Inv } from "../../billing.ts";
import { currentRates, customerByPhone, day, hoursSentence, makingOf, openDays, pricePiece, settingsOf, usersOf, type Current, type Cust, type JewellerySettings, type Order, type Piece, type Plan, type Repair } from "./core.ts";
import { m, orderView, pieceItem, planView, priceCard, ratesCard, repairView, teamCards } from "./views.ts";
import { bookConsult, consultSlots } from "./api.ts";
import { ITEM_HI, photoTask, readTask } from "./inbound.ts";
import { CARE_TIPS, jewelleryDefaults } from "./content.ts";

type Lang = "en" | "hi";

// ---------- Live data ----------

async function catalogue(env: Env): Promise<{ pieces: Rec<Piece>[]; s: JewellerySettings; cur: Current }> {
  const [pieces, s, cur] = await Promise.all([listAll<Piece>(env.DB, "piece", { status: ["in_stock", "reserved"], sort: "-updated", limit: 2000 }), settingsOf(env), currentRates(env)]);
  return { pieces: pieces.filter((p) => p.data.on_site !== false), s, cur };
}

const byTag = (a: Rec<Piece>, b: Rec<Piece>) => a.data.tag.localeCompare(b.data.tag);

function slotView(x: { start: string; end: string }, mode: "studio" | "video", host: string, today: string): ConsultSlot {
  const d = x.start.slice(0, 10);
  const dayLabel = d === today ? "Today" : d === addDays(today, 1) ? "Tomorrow" : day(d, today);
  const time = formatTime(x.start.slice(11, 16));
  return { start: x.start, end: x.end, date: d, label: `${dayLabel} at ${time}`, day_label: dayLabel, time_label: time, mode, mode_label: optionLabel(CONSULT_MODES, mode), host };
}

export async function jewelleryLive(env: Env, site: SiteContent): Promise<SiteJewellery> {
  const { pieces, s, cur } = await catalogue(env);
  const today = todayOf(env);
  const now = nowOf(env);
  const priced = pieces.map((p) => ({ p, item: pieceItem(p, pricePiece(s, p.data, cur.rates)) }));
  const highlights = priced.filter((x) => x.p.data.featured).sort((a, b) => byTag(a.p, b.p)).slice(0, 8).map((x) => x.item);
  const categories = CATEGORIES.map((c) => {
    const mine = priced.filter((x) => x.p.data.category === c.value);
    const from = mine.length ? Math.min(...mine.map((x) => x.item.price.amount)) : 0;
    return { value: c.value, label: CATEGORY_PLURAL[c.value] ?? c.label, count: mine.length, from: mine.length ? m(from) : null };
  }).filter((c) => c.count > 0);
  const open = openState(s.hours, now);
  const host = s.consult.host || (await brandOf(env)).name;
  const next = (await consultSlots(env, { from: today, days: 7, limit: 6 })).map((x) => slotView(x, "studio", host, today));
  const modes = CONSULT_MODES.filter((x) => x.value === "studio" || s.consult.video).map((x) => ({ value: x.value as "studio" | "video", label: x.label }));
  return {
    rates: ratesCard(cur, s, today, tzOf(env)),
    highlights,
    categories,
    making: (["plain", "studio", "polki"] as const).map((k) => ({ style: k, label: k === "plain" ? "Plain gold" : k === "studio" ? "Our own designs" : "Polki and temple work", low: s.styles[k][0], high: s.styles[k][1], text: `${s.styles[k][0]} to ${s.styles[k][1]}%` })),
    hallmark: { charge: m(s.hallmark), text: `Every gold piece carries a BIS hallmark with a six-character HUID. Hallmarking is ${money(s.hallmark)} a piece.`, check: "Check it yourself in the BIS CARE app: choose Verify HUID and type the code." },
    old_gold: { deduction_pct: s.old_gold_deduction, per_gram: perGramGold(s, cur), text: `Tested free, in front of you, then valued at today's rate for the purity it tests at, less ${s.old_gold_deduction}% for melting.` },
    gst: s.gst,
    rules: { pan_limit: m(s.pan_limit), cash_limit: m(s.cash_limit), text: rulesText(s) },
    hours: { open_now: open.open_now, label: open.label, days: hoursDays(s.hours), text: hoursSentence(s.hours) },
    consult: { modes, minutes: s.consult.minutes, days: hoursDays(s.consult.hours), text: `Design consultations are by appointment, ${s.consult.video ? "in the studio or on a video call" : "in the studio"}, ${s.consult.minutes} minutes${s.consult.host ? ` with ${s.consult.host}` : ""}.`, next },
    team: await teamCards(env, s),
    durations: { orders: `${s.order_weeks[0]} to ${s.order_weeks[1]} weeks`, repairs: `${s.repair_days[0]} to ${s.repair_days[1]} days`, advance_pct: s.advance_pct },
    ring_sizes: RING_SIZES,
    ring_note: site.ring_note ?? "",
    care: site.jewellery_care?.length ? site.jewellery_care : CARE_TIPS,
  };
}

const perGramGold = (s: JewellerySettings, cur: Current) => PURITIES.filter((p) => p.metal === "gold" && s.purities.includes(p.key) && cur.rates[p.key] > 0).map((p) => ({ purity: p.key, label: p.label, amount: m(Math.round(oldGoldPerGram(cur.rates[p.key], s.old_gold_deduction) / 100) * 100) }));
const rulesText = (s: JewellerySettings) => `Bills above ${moneyShort(s.pan_limit)} need your PAN, or Form 60 if you don't have one. We can't take ${moneyShort(s.cash_limit)} or more in cash on one bill: pay the rest by UPI, card or bank transfer.`;

// ---------- The assistant ----------

const CATEGORY_WORD: Record<string, [string, string]> = { necklace: ["necklace", "necklaces"], earrings: ["pair of earrings", "earrings"], ring: ["ring", "rings"], bangle: ["bangle", "bangles"], bracelet: ["bracelet", "bracelets"], chain: ["chain", "chains"], pendant: ["pendant", "pendants"], mangalsutra: ["mangalsutra", "mangalsutras"], nose_pin: ["nose pin", "nose pins"], silver: ["silver piece", "silver pieces"], other: ["piece", "pieces"] };
const COUNT = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
const countWord = (n: number) => COUNT[n] ?? String(n);
const an = (s: string) => (/^(8|11|18|8\d)(\D|$)|^[aeiou]/i.test(s) ? "An" : "A");

/** Pieces that fit what someone asked for, cheapest that fit first (lightest first when they asked for something light). */
function findPieces(priced: { p: Rec<Piece>; item: PieceItem }[], r: Pick<JewelRead, "category" | "purity" | "metal" | "budget" | "stones" | "occasion" | "light">) {
  let hits = priced;
  if (r.category) hits = hits.filter((x) => x.p.data.category === r.category);
  if (r.purity) hits = hits.filter((x) => x.p.data.purity === r.purity);
  else if (r.metal) hits = hits.filter((x) => purityOf(x.p.data.purity).metal === r.metal);
  if (r.stones.length) hits = hits.filter((x) => r.stones.every((st) => (x.p.data.stones ?? []).some((y) => y.type === st)));
  if (r.occasion) hits = hits.filter((x) => (x.p.data.occasions ?? []).includes(r.occasion!));
  if (r.budget?.max) hits = hits.filter((x) => x.item.price.amount <= r.budget!.max!);
  if (r.budget?.min) hits = hits.filter((x) => x.item.price.amount >= r.budget!.min!);
  return [...hits].sort((a, b) => (r.light ? a.item.weight - b.item.weight : a.item.price.amount - b.item.price.amount));
}

export async function askJewellery(env: Env, site: SiteContent, text: string, ctx: { topic?: string; turns?: number }): Promise<SiteDraft> {
  const today = todayOf(env);
  const [brand, business, { pieces, s, cur }] = await Promise.all([brandOf(env), businessOf(env), catalogue(env)]);
  const contact = contactOf(business, site);
  const { out: r } = await runTask(env, readTask, { text, photo: false });
  const lang: Lang = siteLang(text);
  const hi = lang === "hi";
  const base = { turns: (ctx.turns ?? 0) + 1, lang };
  const done = (reply: string, cards: Card[], suggestions: string[], topic: string, answered = true): SiteDraft => ({ reply, cards, suggestions, context: { ...base, topic }, answered, lang });
  const handoff = (): SiteDraft => {
    const card: HandoffCard = { type: "handoff", title: hi ? "टीम से बात करें" : `Talk to ${brand.name}`, text: hi ? "WhatsApp पर लिखें या फ़ोन करें, टीम मदद करेगी।" : "Message us on WhatsApp or call, and a person will help.", contact, actions: contactActions(contact, lang) };
    return done(hi ? `इसका जवाब यहाँ नहीं है। WhatsApp पर लिखें${contact.phone ? ` या ${contact.phone_label} पर फ़ोन करें` : ""}, ${brand.name} की टीम मदद करेगी।` : `We can't answer that here. Message us on WhatsApp${contact.phone ? ` or call ${contact.phone_label}` : ""}, and someone from ${brand.name} will help.`, [card], ["Price a 10 g 22K chain", "Ring size help", "Book a design consultation"], "handoff", false);
  };
  const t = text.toLowerCase();

  if (/^\s*(hindi|हिंदी|in hindi)\s*\??\s*$/i.test(text)) return done("ज़रूर। आप हिंदी में पूछ सकते हैं: आज का भाव, किसी गहने की क़ीमत, या पुराना सोना।", [], ["10 ग्राम 22 कैरेट चेन की क़ीमत", "आज का भाव", "पुराना सोना"], "hindi");

  // "Book a visit to try them": a time in the studio.
  if (/\b(book a visit|try (them|it|these|those|on)|come (and|to) (see|try))\b/i.test(t)) return consultAnswer("studio", `Try pieces: ${text.slice(0, 80)}`, true);

  const ratesSet = cur.today || cur.date !== "";
  const priced = pieces.map((p) => ({ p, item: pieceItem(p, pricePiece(s, p.data, cur.rates)) }));

  switch (r.intent) {
    case "rate": {
      const card = ratesCard(cur, s, today, tzOf(env));
      if (!card.items.length) return handoff();
      const list = card.items.map((x) => `${hi ? (PURITIES.find((p) => p.key === x.purity)?.hi ?? x.label) : x.purity === "silver" || x.purity === "platinum" ? x.label.toLowerCase() : x.label.replace(" gold", "")} ${x.per_gram.label}`);
      const listText = list.length > 1 ? `${list.slice(0, -1).join(", ")}${hi ? " और " : " and "}${list[list.length - 1]}` : list[0]!;
      const reply = hi ? `${cur.today ? "आज का भाव" : `${day(cur.date, today)} का भाव`}, एक ग्राम: ${listText}। स्टूडियो हर सुबह भाव तय करता है।` : `${cur.today ? "Today's rates" : `The last rates, from ${day(cur.date, today)}`}, a gram: ${listText}. The studio sets them each morning.`;
      return done(reply, [card], ["Price a 10 g 22K chain", "Remake my old gold", "A light diamond pendant under ₹50,000"], "rates");
    }

    case "price": {
      const purity: PurityKey | null = r.purity ?? (r.metal === "gold" ? "k22" : null);
      if (!r.weight || !purity) return done(hi ? "ज़रूर। वज़न और कैरेट बताइए, जैसे \"10 ग्राम 22 कैरेट चेन\"।" : "Happy to price it. Tell me the weight and the purity, like \"10 g 22K chain\" or \"5 g 18K ring\".", [], ["Price a 10 g 22K chain", "Price a 5 g 18K ring", "Today's rates"], "price");
      if (!ratesSet || !cur.rates[purity]) return handoff();
      const category = r.category ?? (purity === "silver" ? "silver" : "other");
      const making = r.making !== null ? { kind: "percent" as const, value: r.making } : makingOf(s, { category, style: styleOf(r) === "polki" ? "polki" : undefined });
      const style = styleFor(r, making, s.styles);
      const b = priceIt({ purity, net: r.weight, rate: cur.rates[purity], making, wastage: s.wastage, stones: [], hallmark: null, gst: s.gst });
      const item = CATEGORY_WORD[category]?.[0] ?? "piece";
      const w = gramsShort(r.weight);
      const pLabel = purity === "silver" || purity === "platinum" ? purityOf(purity).label.toLowerCase() : purityOf(purity).label;
      const title = `${an(w)} ${w} ${pLabel} ${item} at ${b.making_label} making`;
      const card = priceCard(b, { title, s, style, rateDate: cur.date, today });
      card.actions = [{ kind: "ask", label: "Book a visit", message: "Book a design consultation" }];
      const reply = hi ? `${w.replace(" g", " ग्राम")} ${purityOf(purity).hi} ${ITEM_HI[category] ?? "गहना"}, ${b.making_label} बनवाई के साथ, आज के भाव पर: लगभग ${money(b.about)}। आख़िरी क़ीमत असली वज़न पर निर्भर करेगी।` : `${title}, at ${cur.today ? "today's" : `the ${day(cur.date, today)}`} rate: ${b.about_label.toLowerCase()}. The final price depends on the exact weight and design.${card.making_note ? ` ${card.making_note}` : ""}`;
      const other = purity === "k22" ? "k18" : "k22";
      return done(reply, [card], [`Price a ${w} ${purityOf(other).label} ${item}`, "Remake my old gold", "Book a design consultation"], "price");
    }

    case "search": {
      if (!ratesSet) return handoff();
      let hits = findPieces(priced, r);
      let other: PurityKey | null = null;
      // Asked for a purity we don't have them in: show the same pieces priced as if made in it.
      if (!hits.length && r.purity && purityOf(r.purity).metal === "gold") {
        const same = findPieces(priced, { ...r, purity: null, budget: null });
        if (same.length) {
          other = r.purity;
          hits = same;
        }
      }
      const q = { text: text.slice(0, 200), category: r.category, purity: r.purity, min: r.budget?.min ?? null, max: r.budget?.max ?? null, stones: r.stones, occasion: r.occasion, light: r.light };
      if (!hits.length) {
        const card: CatalogueCard = { type: "catalogue", title: "Nothing in stock fits that yet", query: q, count: 0, items: [], more: 0, note: "We can make it for you: tell us about it, or book a design consultation.", actions: [{ kind: "ask", label: "Book a design consultation", message: "Book a design consultation" }] };
        return done(`Nothing in the catalogue fits that just now, but ${brand.name} can make it for you. Describe it, or book a design consultation.`, [card], ["Book a design consultation", "Show me pendants", "Today's rates"], "catalogue");
      }
      if (other) {
        const rate = cur.rates[other];
        const repriced = hits.slice(0, 4).map((x) => ({ x, b: pricePiece(s, { ...x.p.data, purity: other! }, cur.rates) }));
        const list = repriced.slice(0, 2).map(({ x, b }) => `the ${x.p.data.name} would be about ${money(roundHundred(b.total))}`);
        const card: CatalogueCard = { type: "catalogue", title: `The same pieces, made in ${purityOf(other).label}`, query: q, count: repriced.length, items: repriced.map(({ x, b }) => ({ ...pieceItem({ ...x.p, data: { ...x.p.data, purity: other! } }, b) })), more: Math.max(0, hits.length - 4), note: `Made to order in ${purityOf(other).label}, at today's rate of ${money(rate)} a gram, with making, the stones and ${s.gst.jewellery}% GST.`, actions: [{ kind: "ask", label: "Book a design consultation", message: "Book a design consultation" }] };
        return done(`We don't have these in ${purityOf(other).label} in stock, but we can make them. At ${money(rate)} a gram today, ${list.join(" and ")}.`, [card], ["Book a design consultation", "Book a visit to try them"], "catalogue");
      }
      const shown = hits.slice(0, 6);
      const purities = [...new Set(hits.map((x) => x.p.data.purity))];
      const maxW = Math.max(...hits.map((x) => x.item.weight));
      const kind = r.category ? (CATEGORY_WORD[r.category]?.[hits.length === 1 ? 0 : 1] ?? "pieces") : hits.length === 1 ? "piece" : "pieces";
      const all = purities.length === 1 && purityOf(purities[0]!).metal === "gold" ? `, all in ${purityOf(purities[0]!).label} gold` : "";
      const under = r.light && maxW < 10_000 ? ` and under ${Math.ceil(maxW / 1000)} g` : "";
      const two = shown.slice(0, 2).map((x) => `the ${x.p.data.name} (${x.item.weight_label}, ${x.item.price_label})`);
      const lead = hits.length === 1 ? `One ${kind.replace(/s$/, "")} fits: the ${shown[0]!.p.data.name} (${shown[0]!.item.detail}, ${shown[0]!.item.price_label}).` : `${countWord(hits.length)} ${kind} fit${all}${under}. ${r.light ? "The lightest are" : "The best priced are"} ${two.join(" and ")}.`;
      const reply = `${lead} You can try any of them in the studio, ${openDays(s.hours)}.`;
      const card: CatalogueCard = {
        type: "catalogue",
        title: `${countWord(hits.length)} ${hits.length === 1 ? "piece fits" : "pieces fit"}`,
        query: q,
        count: hits.length,
        items: shown.map((x) => x.item),
        more: Math.max(0, hits.length - shown.length),
        note: `At today's ${purities.length === 1 ? `${purityOf(purities[0]!).label} ` : ""}rate, with making, the stones and ${s.gst.jewellery}% GST. The final price depends on the exact weight.`,
        actions: [{ kind: "ask", label: "Book a visit to try them", message: `Book a visit to try the ${shown.slice(0, 2).map((x) => x.p.data.name).join(" and the ")}` }],
      };
      const sameIn = purities.length === 1 && purities[0] === "k18" ? "k14" : purities.length === 1 && purities[0] === "k22" ? "k18" : null;
      if (sameIn) card.actions.push({ kind: "ask", label: `Show me ${purityOf(sameIn).label} too`, message: `${text.replace(/\b(18|22|14|24)\s*k\b/gi, "").trim()} in ${purityOf(sameIn).label}` });
      return done(reply, [card], card.actions.map((a) => (a.kind === "ask" ? a.message : "")).filter(Boolean).concat(["Ring size help"]).slice(0, 4), "catalogue");
    }

    case "design": {
      const brief = briefOf(r, text, s.styles);
      if (!brief) return done(`Tell us about the piece you have in mind, or upload a photo of one you like. ${brand.name} turns it into a brief, then a sketch.`, [briefCardOf(r, "", s, cur, "words")], ["Book a design consultation", "Price a 10 g 22K chain"], "design");
      const card = briefCardOf(r, brief, s, cur, "words");
      const missing = card.missing.map((x) => (x === "metal" ? "the metal" : x === "budget" ? "your budget" : "the date you need it by"));
      return done(`Here's a brief from what you described. ${missing.length ? `To start, tell us ${andList(missing)}, or ` : ""}${missing.length ? "b" : "B"}ook a consultation with ${s.consult.host || "our designer"}, in the studio or on a video call.`, [card], ["Book a design consultation", "Remake my old gold"], "design");
    }

    case "consult":
      return consultAnswer(r.mode, "Design consultation", false);

    case "oldgold": {
      if (!ratesSet) return handoff();
      const purity: PurityKey = r.purity && purityOf(r.purity).metal === "gold" ? r.purity : "k22";
      const weight = r.weight ?? 20_000;
      const v = valueOldGold([{ gross: weight, purity }], cur.rates, s.old_gold_deduction);
      const card: OldGoldCard = {
        type: "old_gold",
        weight,
        weight_label: gramsShort(weight),
        purity,
        purity_label: purityOf(purity).label,
        rate: m(cur.rates[purity]),
        value: m(v.value),
        deduction_pct: v.deduction_pct,
        deduction: m(v.deduction),
        estimate: m(v.total),
        per_gram: perGramGold(s, cur),
        steps: ["Bring it to the studio: we weigh it in front of you.", "We test it free on a karat meter, so you see the purity it tests at.", `It's valued at today's rate for that purity, less ${s.old_gold_deduction}% for melting, and goes towards a new piece or a bill.`],
        note: r.weight ? "An estimate: the test in the studio decides the purity." : `For example, ${gramsShort(weight)} that tests at ${purityOf(purity).label}. The test in the studio decides the purity.`,
        actions: [{ kind: "ask", label: "Book a free test", message: "Book a visit to test my old gold" }],
      };
      const reply = hi ? `पुराना सोना स्टूडियो में आपके सामने मुफ़्त जाँचा जाता है। जाँच में जो कैरेट निकले, उसके आज के भाव से क़ीमत लगती है, पिघलाने के ${s.old_gold_deduction}% कम करके। जैसे, ${gramsShort(weight).replace(" g", " ग्राम")} ${purityOf(purity).hi} लगभग ${money(Math.round(v.total / 100) * 100)} का होगा।` : `Bring it in: we test it free in the studio, in front of you. It's valued at today's rate for the purity it tests at, less ${s.old_gold_deduction}% for melting. ${r.weight ? `${gramsShort(weight)} that tests at ${purityOf(purity).label} would be` : `For example, ${gramsShort(weight)} that tests at ${purityOf(purity).label} is`} about ${money(Math.round(v.total / 100) * 100)} towards a new piece. ${s.consult.host || "Our designer"} can then design something new with it.`;
      return done(reply, [card], ["Book a visit to test my old gold", "Book a design consultation", "Today's rates"], "oldgold");
    }

    case "ring": {
      const match = r.ring ? ringSize(r.ring) : null;
      const card: RingSizeCard = {
        type: "ring_size",
        ways: ["Measure across the inside of a ring that fits you, in millimetres.", "Or wrap a strip of paper round your finger, mark where it meets, and measure the length."],
        match: match ? { ...match, label: `Indian size ${match.size}` } : null,
        chart: RING_SIZES,
        note: site.ring_note || "In the studio we measure it free.",
      };
      const reply = match ? (hi ? `यह भारतीय साइज़ ${match.size} है: ${match.diameter} मिमी चौड़ाई, या ${match.circumference} मिमी घेरा।` : `That's Indian size ${match.size}: ${match.diameter} mm across, or ${match.circumference} mm round. ${card.note}`) : hi ? "घर पर दो आसान तरीक़े: जो अंगूठी ठीक आती हो, उसके अंदर की चौड़ाई मिलीमीटर में नापें, या उंगली पर काग़ज़ की पट्टी लपेटकर लंबाई नापें। नाप बताइए, साइज़ मैं बता दूँगा।" : `Two easy ways at home: measure across the inside of a ring that fits you, in millimetres, or wrap a strip of paper round your finger, mark where it meets, and measure the length. Tell me the number and I'll give you the size: about 17.3 mm across, or 54.4 mm round, is Indian size 14. ${card.note}`;
      return done(reply, [card], ["17.3 mm across", "54 mm round", "Book a design consultation"], "ring");
    }

    case "hallmark": {
      const card: HallmarkCard = { type: "hallmark", text: `Every gold piece from ${brand.name} carries a BIS hallmark with a HUID, a six-character code.`, steps: ["Open the BIS CARE app (on Android or iPhone).", "Choose Verify HUID.", "Type the six-character code from the piece: it shows the purity and the hallmarking centre."] };
      return done(hi ? `जी हाँ। ${brand.name} के हर सोने के गहने पर HUID हॉलमार्क होता है, छह अक्षरों का कोड। BIS CARE ऐप में Verify HUID चुनकर कोड लिखें, कैरेट और हॉलमार्किंग सेंटर दिखेगा।` : `Yes. Every gold piece from ${brand.name} carries a HUID hallmark, a six-character code. Open the BIS CARE app, choose Verify HUID and type it in to see the purity and the hallmarking centre.`, [card], ["Today's rates", "Remake my old gold"], "hallmark");
    }

    case "rules": {
      const card: BillRulesCard = { type: "bill_rules", items: [{ title: `Bills above ${moneyShort(s.pan_limit)}`, text: "We need your PAN, or Form 60 if you don't have one." }, { title: "Cash", text: `We can't take ${moneyShort(s.cash_limit)} or more in cash on one bill. Pay the rest by UPI, card or bank transfer.` }] };
      return done(hi ? `${moneyShort(s.pan_limit)} से ज़्यादा के बिल पर आपका पैन चाहिए। एक बिल पर ${moneyShort(s.cash_limit)} या उससे ज़्यादा नक़द नहीं ले सकते; बाक़ी UPI, कार्ड या बैंक ट्रांसफ़र से दें।` : `For a bill above ${moneyShort(s.pan_limit)} we need your PAN. We can't take ${moneyShort(s.cash_limit)} or more in cash on one bill; pay by UPI, card or bank transfer.`, [card], ["Price a 10 g 22K chain", "Today's rates"], "rules");
    }

    case "care": {
      const tips = site.jewellery_care?.length ? site.jewellery_care : CARE_TIPS;
      const words = [["silver", "Silver"], ["pearl", "Pearls"], ["diamond", "Diamonds"], ["emerald", "Diamonds"], ["polki", "Polki"], ["kundan", "Polki"], ["temple", "Polki"], ["store", "Storing"], ["gold", "Gold"]] as const;
      const want = words.find(([w]) => t.includes(w))?.[1];
      const items = want ? tips.filter((x) => x.title.startsWith(want)) : tips;
      const card: CareCard = { type: "jewellery_care", items: items.length ? items : tips };
      return done(items.length === 1 ? items[0]!.text : "Here's how to look after your jewellery at home. Bring it in once a year and we'll clean it and check the stones.", [card], ["Is my gold hallmarked?", "Ring size help"], "care");
    }

    case "repair":
      return done(`Repairs and resizing take ${s.repair_days[0]} to ${s.repair_days[1]} days. Bring the piece in, ${openDays(s.hours)}; we tell you the price before we start.`, [], ["Ring size help", "Is my gold hallmarked?"], "repair");

    case "status":
      return done("Your orders and repairs are on your own page. Get the link on WhatsApp: it opens your page, with where your order is and anything to approve.", [{ type: "handoff", title: "Your order", text: "We send the link to the number on your order.", contact, actions: [{ kind: "me", label: "Get my link on WhatsApp" }] }], ["Price a 10 g 22K chain"], "status");

    case "hours": {
      const open = openState(s.hours, nowOf(env));
      const card: HoursCard = { type: "hours", open_now: open.open_now, label: open.label, days: hoursDays(s.hours), text: `We're at ${business.address}. Design consultations are by appointment.`, contact, actions: contactActions(contact, lang) };
      return done(`${brand.name} is open ${hoursSentence(s.hours)}. ${open.label}. We're at ${business.address}.`, [card], ["Book a design consultation", "Today's rates"], "hours");
    }

    default: {
      const fq = matchFaqs(text, site.faqs);
      if (fq.length) return done(fq[0]!.a, [{ type: "faq", items: fq.map(({ q, a }) => ({ q, a })) }], ["Price a 10 g 22K chain", "Book a design consultation"], "faq");
      return handoff();
    }
  }

  async function consultAnswer(mode: "studio" | "video" | null, topic: string, tryOn: boolean): Promise<SiteDraft> {
    const host = s.consult.host || brand.name;
    const slots = await consultSlots(env, { from: today, days: 10, limit: 40 });
    const spread = slots.filter((x, i) => i === 0 || x.start.slice(0, 10) !== slots[i - 1]!.start.slice(0, 10)).slice(0, 3);
    const want: "studio" | "video" = tryOn ? "studio" : (mode ?? "studio");
    const picks = spread.map((x, i) => slotView(x, tryOn || !s.consult.video ? "studio" : i === 1 && !mode ? "video" : want, host, today));
    const card: ConsultCard = {
      type: "design_consult",
      title: tryOn ? "Come and try them" : "Book a design consultation",
      host,
      modes: CONSULT_MODES.filter((x) => x.value === "studio" || (s.consult.video && !tryOn)).map((x) => ({ value: x.value as "studio" | "video", label: x.label })),
      mode,
      slots: picks,
      minutes: s.consult.minutes,
      note: tryOn ? `We're open ${hoursSentence(s.hours)}.` : `${s.consult.minutes} minutes with ${host}. Bring a photo or two of what you like.`,
      actions: picks.map((x) => ({ kind: "design_consult", label: `${x.label}, ${x.mode === "video" ? "video call" : "in the studio"}`, start: x.start, mode: x.mode, topic }) as SiteAction),
    };
    if (!picks.length) return done(`There's no time free in the next few days. Message us on WhatsApp and ${host} will find one.`, [], [], "consult", false);
    const reply = tryOn ? `Come and try them in the studio. We're open ${hoursSentence(s.hours)}.` : `A design consultation is with ${host}, ${s.consult.video ? "in the studio or on a video call" : "in the studio"}. Bring a photo or two of what you like.`;
    return done(reply, [card], ["Remake my old gold", "Price a 10 g 22K chain"], "consult");
  }
}

const andList = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

function briefCardOf(r: JewelRead, brief: string, s: JewellerySettings, cur: Current, from: "words" | "photo"): BriefCard {
  const missing = briefMissing(r, false);
  const purity = r.purity ?? (r.metal === "gold" ? "k22" : null);
  let estimate: BriefCard["estimate"] = null;
  if (purity && (r.weight || r.weight_range) && cur.rates[purity]) {
    const [lo, hi] = r.weight_range ?? [r.weight!, r.weight!];
    const [ml, mh] = s.styles[styleOf(r)];
    const low = priceIt({ purity, net: lo, rate: cur.rates[purity], making: { kind: "percent", value: ml }, gst: s.gst }).total;
    const high = priceIt({ purity, net: hi, rate: cur.rates[purity], making: { kind: "percent", value: mh }, gst: s.gst }).total;
    estimate = { low: m(low), high: m(high), label: `${money(roundHundred(low))} to ${money(roundHundred(high))}${r.stones.length ? ", plus the stones" : ""}` };
  }
  return {
    type: "design_brief",
    state: "draft",
    brief,
    facts: { category: r.category, purity, weight_min: r.weight_range?.[0] ?? r.weight, weight_max: r.weight_range?.[1] ?? r.weight, stones: r.stones, styles: r.styles, budget: r.budget?.max ?? null, occasion: r.occasion, needed_by: null },
    missing,
    from,
    estimate,
    photo: { accept: [...PHOTO_TYPES], max_bytes: SITE_LIMITS.photoBytes },
    text: brief ? "A designer turns this into a sketch, then a CAD design you approve before anything is made." : "Describe it in your own words, or upload a photo of a piece you like.",
    actions: [{ kind: "design_brief", label: brief ? "Send this brief" : "Upload a photo", brief, facts: { category: r.category, purity, weight_min: r.weight_range?.[0] ?? r.weight, weight_max: r.weight_range?.[1] ?? r.weight, stones: r.stones, styles: r.styles, budget: r.budget?.max ?? null, occasion: r.occasion, needed_by: null } }, { kind: "ask", label: "Book a design consultation", message: "Book a design consultation" }],
  };
}

/** Facts the AI may use when it rewords an answer: the rates, making ranges, rules and hours. */
export async function jewelleryFacts(env: Env, site: SiteContent): Promise<string[]> {
  const [s, cur, business] = await Promise.all([settingsOf(env), currentRates(env), businessOf(env)]);
  const lines = [`Hours: ${hoursSentence(s.hours)}. Address: ${business.address}.`, `Making: plain gold ${s.styles.plain[0]} to ${s.styles.plain[1]}%, the studio's own designs ${s.styles.studio[0]} to ${s.styles.studio[1]}%, polki and temple work ${s.styles.polki[0]} to ${s.styles.polki[1]}%. Hallmarking ${money(s.hallmark)} a piece. GST ${s.gst.jewellery}% on jewellery.`, `Old gold: tested free, valued at today's rate for its purity less ${s.old_gold_deduction}% for melting.`, rulesText(s), `Custom orders take ${s.order_weeks[0]} to ${s.order_weeks[1]} weeks with a ${s.advance_pct}% advance; repairs ${s.repair_days[0]} to ${s.repair_days[1]} days.`];
  if (cur.date) lines.push(`Rates on ${cur.date}, a gram: ${PURITIES.filter((p) => cur.rates[p.key] > 0).map((p) => `${p.label} ${money(cur.rates[p.key])}`).join(", ")}.`);
  for (const c of site.jewellery_care ?? []) lines.push(`Care (${c.title}): ${c.text}`);
  return lines;
}

// ---------- The customer's own page ----------

export async function jewelleryPage(env: Env, person: Person, expires: string): Promise<MeBody> {
  const today = todayOf(env);
  const days = Math.max(0, daysBetween(today, expires));
  const [c, s, cur] = await Promise.all([getRec<Cust>(env.DB, person.id, "customer"), settingsOf(env), currentRates(env)]);
  if (!c) throw new HttpError(404, "This link doesn't work. Ask for a new one.");
  const [orders, repairs, plans, invoices] = await Promise.all([
    listAll<Order>(env.DB, "order", { parent: c.id, notStatus: ["cancelled"], sort: "day" }),
    listAll<Repair>(env.DB, "repair", { parent: c.id, notStatus: ["cancelled"], sort: "-day" }),
    listAll<Plan>(env.DB, "plan", { parent: c.id }),
    listAll<Inv>(env.DB, "invoice", { parent: c.id, sort: "-day" }),
  ]);
  const live = orders.filter((o) => o.data.status !== "delivered" || o.data.delivered_on >= addDays(today, -60));
  const views = [];
  for (const o of live) views.push(await orderView(env, o, { days, s, cur }));
  const bills = [];
  for (const inv of invoices) {
    if (inv.data.status === "draft" || inv.data.status === "cancelled") continue;
    const total = inv.amount ?? 0;
    const due = Math.max(0, total - (inv.data.paid ?? 0));
    const { token } = await expiringToken(env, "invoice", inv.id, days);
    bills.push({ number: inv.data.number, date: inv.data.date, date_label: formatDate(inv.data.date), label: `${inv.data.items[0]?.desc.split(":")[0] ?? "Jewellery"}${inv.data.items.length > 1 && !inv.data.items.every((x) => x.desc.split(":")[0] === inv.data.items[0]!.desc.split(":")[0]) ? " and more" : ""}`, total: m(total), paid: m(inv.data.paid ?? 0), due: m(due), due_date: inv.data.due_date || inv.data.date, due_date_label: formatDate(inv.data.due_date || inv.data.date), status: inv.data.status, status_label: inv.data.status === "paid" ? "Paid" : inv.data.status === "part_paid" ? "Part paid" : "Issued", link: env.LINK_SECRET ? `${await originOf(env)}/p/invoice/${token}` : null });
  }
  const page: MeJewellery = {
    product: "jewellery",
    first_name: person.first,
    ring_size: c.data.ring_size,
    pan_on_file: !!c.data.pan || c.data.form60,
    orders: views,
    repairs: repairs.filter((r) => r.data.status !== "delivered" || r.data.delivered_on >= addDays(today, -30)).map((r) => repairView(r, today)),
    plans: plans.map((p) => planView(p, today)),
    invoices: bills,
    balance: m(bills.reduce((sum, x) => sum + x.due.amount, 0)),
  };
  return page;
}

/** Questions about their own orders, repairs, plans and bills, answered from their page only. */
export async function jewelleryOwn(env: Env, page: MePage, text: string): Promise<SiteAnswer | null> {
  const p = page as MeJewellery & MePage;
  const t = text.toLowerCase();
  const order = p.orders.find((o) => o.status !== "delivered") ?? p.orders[0];
  const s = await settingsOf(env);
  const designer = s.team[0]?.name || (await usersOf(env)).find((u) => u.role === "owner")?.name || "the designer";
  const craftsman = order?.next_step.match(/^After you approve, (.+?) starts/)?.[1];
  const orderCard = (): Card[] => (order ? [{ type: "custom_order", order }] : []);

  // A note for the designer, as typed or from "Pass it to Nandini".
  const pass = /\b(pass (this|it|that) (on )?to|tell (nandini|the designer)|send (this|it) to)\b/i.exec(text);
  if (pass && order) {
    const note = text.includes(":") ? text.slice(text.indexOf(":") + 1).trim() : text.trim();
    const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM queue WHERE entity = 'order' AND entity_id = ? AND kind = 'design_note' AND created_at >= ?").bind(order.id, new Date(Date.now() - 86_400_000).toISOString()).first<{ n: number }>();
    if ((recent?.n ?? 0) >= 5) return { reply: "We have your notes for today. Someone from the studio will be in touch.", cards: [], suggestions: page.suggestions };
    await queueItem(env.DB, { kind: "design_note", title: `${p.first_name} left a note on the ${order.title.toLowerCase()} design`, detail: `"${note.slice(0, 600)}" From their own page, on ${order.number}. For ${designer}: reply with a new CAD view, or call them.`, entity: "order", entity_id: order.id });
    return { reply: `Done. ${designer[0]!.toUpperCase()}${designer.slice(1)} has your note, with this order. ${order.design?.approval === "waiting" ? `You'll get a new CAD view here and on WhatsApp before anything is cast.` : "The studio will be in touch about it."}`, cards: [], suggestions: ["When will it be ready?", "Show me the full estimate"] };
  }
  if (!order && !p.repairs.length && !p.plans.length && !p.invoices.length) return null;

  if (order && /\b(lighter|lighten|less weight|reduce the weight|heav(y|ier))\b/.test(t)) {
    const part = order.design?.parts.find((x) => t.includes(x.label.toLowerCase().split(/[ ,]/)[0]!.replace(/s$/, ""))) ?? order.design?.parts[0];
    const rate = order.money.rate.per_gram.amount;
    const making = order.money.lines.find((l) => l.key === "making");
    const metal = order.money.lines.find((l) => l.key === "metal");
    const pct = making && metal && metal.amount.amount ? Math.round((making.amount.amount / metal.amount.amount) * 1000) / 10 : 0;
    const gram = Math.round(perGramAll(rate, pct, s.gst.jewellery) / 100) * 100;
    const pair = !!part && /pair/i.test(part.label);
    const what = part ? (pair ? "pair" : part.label.toLowerCase()) : order.title.toLowerCase();
    const plural = pair || /s$/.test(what);
    const first = designer.split(" ")[0]!;
    const less = part && part.weight >= 10_000 ? 4 : 1;
    const card: Card = {
      type: "design_note",
      note: "A lighter piece needs a thinner shell or a smaller shape, so it dents more easily, and each stone needs enough gold around it to hold it.",
      rate_label: `${order.money.rate.locked ? "Your locked" : "Today's"} ${order.purity_label} rate`,
      per_gram: m(gram),
      example: less > 1 ? { label: `The ${what} ${less} g lighter`, amount: m(gram * less) } : null,
      actions: [{ kind: "ask", label: `Pass it to ${first}`, message: `Please pass this to ${first}: ${text.slice(0, 200)}` }, { kind: "ask", label: plural ? "Keep them as they are" : "Keep it as it is", message: "Keep the design as it is" }],
    };
    const reply = `Yes, ${plural ? "they" : "it"} can be. In this design the ${what} ${pair ? "is" : plural ? "are" : "is"} ${part?.weight_label || order.weight_label}. ${card.note} Each gram less saves about ${money(gram)} at ${order.money.rate.locked ? "your locked" : "today's"} rate, with its ${pct}% making and ${s.gst.jewellery}% GST. Shall I pass it to ${first}? ${order.design?.approval === "waiting" ? `${first} updates the CAD design before anything is cast, and tells you if the date of ${order.due_label} moves.` : ""}`.trim();
    return { reply, cards: [card], suggestions: ["When will it be ready?", "Show me the full estimate"] };
  }
  if (order && /\bkeep (the design|them|it)\b/.test(t)) return { reply: `Noted: the design stays as it is. When you're happy, approve it on your page.`, cards: orderCard(), suggestions: ["When will it be ready?"] };
  if (order && /\b(change|changes|different|alter|modify)\b/.test(t) && !/\bapprove/.test(t)) return { reply: `Of course. Tell me what you'd change, in your own words: the weight, the stones, the length or the finish. I'll pass it to ${designer} with your order, and you'll get a new CAD view before anything is made.`, cards: [], suggestions: [`Please pass this to ${designer.split(" ")[0]}: `] };
  if (order && /\bapprov/.test(t)) return { reply: order.design?.approval === "waiting" ? `Approve the design on your page when you're happy with it. After that, ${craftsman ?? "the workshop"} starts the casting.` : order.design?.approval === "approved" ? `${order.design.approved_label}. It's being made.` : "There's no design waiting for your approval just now.", cards: orderCard(), suggestions: ["When will it be ready?"] };
  if (order && /\b(estimate|breakdown|full price|how much (is|will) (it|my order)|total)\b/.test(t)) {
    const card: Card = { type: "gold_price", title: `Your ${order.title.toLowerCase()}, ${order.money.rate.locked ? "at your locked rate" : "today"}`, purity: order.purity, purity_label: order.purity_label, weight: 0, weight_label: order.weight_label, making_label: "", rate: order.money.rate.per_gram, rate_label: `${order.purity_label} at ${order.money.rate.per_gram.label} a gram`, locked: order.money.rate.locked, lines: order.money.lines, gst: order.money.gst, total: order.money.estimate, about: m(Math.round(order.money.estimate.amount / 100) * 100), note: order.money.note, making_note: "", rule_note: order.money.rules_note || null, actions: [] };
    return { reply: `About ${money(Math.round(order.money.estimate.amount / 100) * 100)} in all${order.money.rate.locked ? ", at your locked rate" : " today"}. ${order.money.advance.paid.amount ? `Less your advance of ${order.money.advance.paid.label}, the balance would be about ${money(Math.round(order.money.balance.amount / 100) * 100)}. ` : ""}${order.money.rate.text}`, cards: [card], suggestions: ["Pay the balance", "When will it be ready?"] };
  }
  if (/\b(pay|balance|owe|due|bill|invoice)\b/.test(t)) {
    if (order && order.status !== "delivered") return { reply: `The balance is due when you collect, on ${order.due_label}: about ${money(Math.round(order.money.balance.amount / 100) * 100)}${order.money.rate.locked ? " at your locked rate" : " at today's rate"}, on the final weight. Pay by UPI, card or bank transfer. We can't take ${moneyShort(s.cash_limit || CASH_LIMIT)} or more in cash on one bill.`, cards: orderCard(), suggestions: ["Show me the full estimate"] };
    return { reply: p.balance.amount > 0 ? `You have ${p.balance.label} left to pay. Each bill opens with a UPI link.` : "Nothing is due. Thank you.", cards: [{ type: "money", title: "Your bills", items: p.invoices, balance: p.balance, actions: [] }], suggestions: page.suggestions };
  }
  if (/\b(repair|resiz\w*|polish\w*|clasp|solder\w*|fixed)\b/.test(t) && p.repairs.length) {
    const r = p.repairs.find((x) => x.status !== "delivered") ?? p.repairs[0]!;
    const reply = r.status === "ready" ? `Your ${r.item.toLowerCase()} is ready to collect.` : r.status === "delivered" ? `Your ${r.item.toLowerCase()} was collected.` : `Your ${r.item.toLowerCase()} will be ready by ${r.ready_by_label}.`;
    return { reply, cards: [{ type: "jewellery_repairs", items: p.repairs }], suggestions: page.suggestions };
  }
  if (/\b(plan|instal\w*|scheme|monthly)\b/.test(t) && p.plans.length) {
    const pl = p.plans.find((x) => x.status === "active") ?? p.plans[0]!;
    return { reply: pl.next ? `You've paid ${pl.paid_count} of ${pl.months} instalments (${pl.paid.label}). The next, ${pl.next.amount.label}, is due on ${pl.next.due_label}.` : `Your plan has matured: it's worth ${pl.worth.label} towards a piece.`, cards: [{ type: "savings_plan", plans: p.plans, note: "" }], suggestions: page.suggestions };
  }
  if (/\bring size|my size\b/.test(t)) return { reply: p.ring_size ? `Your ring size on file is ${p.ring_size} (Indian). We can measure it again free in the studio.` : "We don't have your ring size on file. We can measure it free in the studio.", cards: [], suggestions: page.suggestions };
  if (order && /\b(ready|when|date|stage|status|where|progress|done)\b/.test(t)) {
    const words = (k: string) => (k === "polishing" ? "polishing with a final check" : (order.stages.find((x) => x.key === k)?.label ?? k).toLowerCase());
    const after = (from: string) => order.stages.filter((x) => x.state !== "done" && !["ready", "delivered", "approval", from].includes(x.key) && order.stages.findIndex((y) => y.key === x.key) > order.stages.findIndex((y) => y.key === from)).map((x) => words(x.key));
    const casting = order.stages.find((x) => x.key === "casting");
    const steps = order.stage === "approval" && order.design?.approval === "waiting" ? `After you approve the design, casting starts${casting?.date_label ? ` on ${casting.date_label}` : ""}${after("casting").length ? `, then ${andList(after("casting"))}` : ""}.` : order.stage !== "ready" ? `It's at ${words(order.stage)} now${after(order.stage).length ? `, then ${andList(after(order.stage))}` : ""}.` : "";
    const reply = order.status === "ready" ? `Your ${order.title.toLowerCase()} is ready to collect.` : order.status === "delivered" ? `Your ${order.title.toLowerCase()} was delivered.` : `Ready by ${formatDate(order.due, { weekday: true, long: true, noYear: true })}. ${steps}`.trim();
    return { reply, cards: orderCard(), suggestions: ["Show me the full estimate", "Pay the balance"] };
  }
  return null;
}

// ---------- Website routes (under /api/public/site/jewellery/) ----------

export const jewellerySite = new Hono<AppEnv>();

/** A price at today's rate for a piece described: purity, grams, and optionally the making % or the category. */
jewellerySite.post("/jewellery/price", async (c) => {
  await liveSite(c.env);
  await rateLimit(c.env, clientIp(c.req.raw), "site-price", 120);
  const b = await body<{ purity?: unknown; grams?: unknown; making_pct?: unknown; category?: unknown }>(c.req.raw, 2000);
  if (!isPurity(b.purity)) throw bad("Choose the metal.", "purity");
  const net = parseGrams(b.grams);
  if (!net) throw bad("Enter the weight in grams, like 10 or 10.5.", "grams");
  const [s, cur] = await Promise.all([settingsOf(c.env), currentRates(c.env)]);
  if (!cur.rates[b.purity]) throw new HttpError(409, "The studio hasn't set its rates yet.");
  const category = typeof b.category === "string" && CATEGORIES.some((x) => x.value === b.category) ? b.category : b.purity === "silver" ? "silver" : "chain";
  const pct = b.making_pct === undefined || b.making_pct === null || b.making_pct === "" ? null : Number(b.making_pct);
  if (pct !== null && !(pct >= 0 && pct <= 40)) throw bad("Making is a percentage from 0 to 40.", "making_pct");
  const making = pct !== null ? { kind: "percent" as const, value: pct } : makingOf(s, { category });
  const br = priceIt({ purity: b.purity, net, rate: cur.rates[b.purity], making, wastage: s.wastage, gst: s.gst });
  const style = pct !== null ? (pct < s.styles.studio[0] ? "plain" : pct < s.styles.polki[0] ? "studio" : "polki") : category === "chain" || category === "bangle" ? "plain" : "studio";
  const w = gramsShort(net);
  const card = priceCard(br, { title: `${an(w)} ${w} ${purityOf(b.purity).label} ${CATEGORY_WORD[category]?.[0] ?? "piece"}`, s, style, rateDate: cur.date, today: todayOf(c.env) });
  const answer: SiteAnswer = { reply: `${br.about_label}, at ${cur.today ? "today's" : "the last"} rate. The final price depends on the exact weight.`, cards: [card], suggestions: ["Book a design consultation"] };
  return c.json(answer);
});

/** What old gold would be worth: grams, and the purity it might test at. */
jewellerySite.post("/jewellery/oldgold", async (c) => {
  await liveSite(c.env);
  await rateLimit(c.env, clientIp(c.req.raw), "site-oldgold", 120);
  const b = await body<{ grams?: unknown; purity?: unknown }>(c.req.raw, 1000);
  const net = parseGrams(b.grams);
  if (!net) throw bad("Enter the weight in grams.", "grams");
  if (!isPurity(b.purity) || purityOf(b.purity).metal !== "gold") throw bad("Choose the purity it might test at.", "purity");
  const [s, cur] = await Promise.all([settingsOf(c.env), currentRates(c.env)]);
  if (!cur.rates[b.purity]) throw new HttpError(409, "The studio hasn't set its rates yet.");
  const v = valueOldGold([{ gross: net, purity: b.purity }], cur.rates, s.old_gold_deduction);
  const card: OldGoldCard = { type: "old_gold", weight: net, weight_label: gramsShort(net), purity: b.purity, purity_label: purityOf(b.purity).label, rate: m(cur.rates[b.purity]), value: m(v.value), deduction_pct: v.deduction_pct, deduction: m(v.deduction), estimate: m(v.total), per_gram: perGramGold(s, cur), steps: [], note: "An estimate: the free test in the studio decides the purity.", actions: [{ kind: "ask", label: "Book a free test", message: "Book a visit to test my old gold" }] };
  return c.json({ reply: `About ${money(Math.round(v.total / 100) * 100)} towards a new piece, if it tests at ${purityOf(b.purity).label}.`, cards: [card], suggestions: ["Remake my old gold"] } satisfies SiteAnswer);
});

/** The catalogue searched by its fields (the assistant takes plain words). */
jewellerySite.post("/jewellery/catalogue", async (c) => {
  await liveSite(c.env);
  await rateLimit(c.env, clientIp(c.req.raw), "site-catalogue", 120);
  const b = await body<{ text?: unknown; category?: unknown; purity?: unknown; max?: unknown; occasion?: unknown }>(c.req.raw, 2000);
  const { pieces, s, cur } = await catalogue(c.env);
  const r = readJewellery(clean(b.text, 300));
  const q = { category: typeof b.category === "string" && CATEGORIES.some((x) => x.value === b.category) ? b.category : r.category, purity: isPurity(b.purity) ? b.purity : r.purity, metal: r.metal, budget: Number.isInteger(b.max) && (b.max as number) > 0 ? { min: null, max: b.max as number } : r.budget, stones: r.stones, occasion: typeof b.occasion === "string" && /^[a-z]{3,12}$/.test(b.occasion) ? b.occasion : r.occasion, light: r.light };
  const hits = findPieces(pieces.map((p) => ({ p, item: pieceItem(p, pricePiece(s, p.data, cur.rates)) })), q);
  const card: CatalogueCard = { type: "catalogue", title: `${countWord(hits.length)} ${hits.length === 1 ? "piece fits" : "pieces fit"}`, query: { text: clean(b.text, 200), category: q.category, purity: q.purity, min: q.budget?.min ?? null, max: q.budget?.max ?? null, stones: q.stones, occasion: q.occasion, light: q.light }, count: hits.length, items: hits.slice(0, 24).map((x) => x.item), more: Math.max(0, hits.length - 24), note: `At today's rate, with making, the stones and ${s.gst.jewellery}% GST.`, actions: [] };
  return c.json({ reply: hits.length ? `${card.title}.` : "Nothing in the catalogue fits that just now.", cards: [card], suggestions: [] } satisfies SiteAnswer);
});

/** A piece's photo, for pieces shown on the website only. */
jewellerySite.get("/jewellery/photos/:id", async (c) => {
  await liveSite(c.env);
  // Generous: a catalogue page loads a photo a piece, and browsers cache them for an hour.
  await rateLimit(c.env, clientIp(c.req.raw), "site-piece-photo", 600);
  const id = c.req.param("id");
  const row = await c.env.DB.prepare("SELECT f.id FROM files f JOIN records r ON r.id = f.entity_id WHERE f.id = ? AND f.entity = 'piece' AND r.deleted_at IS NULL AND r.status IN ('in_stock', 'reserved') AND json_extract(r.data, '$.on_site') = 1").bind(id).first<{ id: string }>();
  if (!row) throw new HttpError(404, "Not found.");
  const res = await fileResponse(c.env, id);
  if (!(res.headers.get("content-type") ?? "").startsWith("image/")) throw new HttpError(404, "Not found.");
  res.headers.set("cache-control", "public, max-age=3600");
  return res;
});

/** Free consultation times (a day, or the next few days). */
jewellerySite.get("/jewellery/slots", async (c) => {
  await liveSite(c.env);
  await rateLimit(c.env, clientIp(c.req.raw), "site-slots", 120);
  const today = todayOf(c.env);
  const q = c.req.query("day");
  const d = q && /^\d{4}-\d{2}-\d{2}$/.test(q) && q >= today && q <= addDays(today, 30) ? q : undefined;
  const mode = c.req.query("mode") === "video" ? "video" : "studio";
  const [s, brand] = await Promise.all([settingsOf(c.env), brandOf(c.env)]);
  const slots = await consultSlots(c.env, d ? { day: d, limit: 30 } : { from: today, days: 7, limit: 30 });
  return c.json({ mode, minutes: s.consult.minutes, slots: slots.map((x) => slotView(x, mode, s.consult.host || brand.name, today)) });
});

/** Books a consultation from the website. The reply is the same whether or not the number is a customer's. */
jewellerySite.post("/jewellery/consultation", async (c) => {
  await liveSite(c.env);
  await rateLimit(c.env, clientIp(c.req.raw), "site-consult", 5);
  const b = await body<{ name?: unknown; phone?: unknown; start?: unknown; mode?: unknown; topic?: unknown; brief?: unknown; website?: unknown }>(c.req.raw, 6000);
  const name = clean(b.name, 80);
  const phone = normalisePhone(String(b.phone ?? "")) ?? "";
  const start = typeof b.start === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(b.start) ? b.start : "";
  const mode = b.mode === "video" ? "video" : "studio";
  if (b.website) return c.json({ ok: true, reply: "Thank you.", cards: [], suggestions: [] });
  if (name.length < 2) throw bad("Enter your name.", "name");
  if (!phone) throw bad("Enter your mobile number, so we can confirm on WhatsApp.", "phone");
  if (!start) throw bad("Choose a time.", "start");
  await rateLimit(c.env, phone, "site-consult-phone", 3);
  const existing = await customerByPhone(c.env, phone);
  const consult = await bookConsult(c.env, { customer_id: existing?.id ?? null, name, phone, start, mode, topic: clean(b.topic, 120) || "Design consultation", brief: clean(b.brief, 2000), source: "website" }, null);
  const [business, s, brand] = await Promise.all([businessOf(c.env), settingsOf(c.env), brandOf(c.env)]);
  const today = todayOf(c.env);
  const when = `${day(start.slice(0, 10), today)} at ${formatTime(start.slice(11, 16))}`;
  const host = s.consult.host || brand.name;
  await queueItem(c.env.DB, { kind: "follow_up", title: `${name} booked a design consultation for ${when}`, detail: `${mode === "video" ? "A video call: send them the link before it starts. " : ""}${phoneText(phone)}, from the website, a number nobody has checked.${clean(b.topic, 120) ? ` About: ${clean(b.topic, 120)}.` : ""}`, entity: "consultation", entity_id: consult.id });
  const card: ConsultBookedCard = { type: "consult_booked", start, end: consult.data.end, when, mode, mode_label: optionLabel(CONSULT_MODES, mode), host, address: business.address, maps: contactOf(business, null).maps, calendar: { title: `Design consultation at ${brand.name}`, start, end: consult.data.end, location: mode === "video" ? "Video call" : business.address }, text: `You're booked with ${host} on ${when}, ${mode === "video" ? "on a video call: we'll send the link before it starts" : "in the studio"}. The details are on their way on WhatsApp.` };
  return c.json({ ok: true, reply: card.text, cards: [card], suggestions: [] });
});

const briefSent = (phone: string, brief: string): SiteAnswer => ({
  reply: `Thank you. ${brief ? "Your brief is with our designer" : "Your photo is with our designer"}, who will reply on WhatsApp${phone ? ` on ${phoneText(phone)}` : ""}. Shall I book a consultation, in the studio or on a video call?`,
  cards: [{ type: "design_brief", state: "sent", brief, facts: { category: null, purity: null, weight_min: null, weight_max: null, stones: [], styles: [], budget: null, occasion: null, needed_by: null }, missing: [], from: "words", estimate: null, photo: { accept: [...PHOTO_TYPES], max_bytes: SITE_LIMITS.photoBytes }, text: "A designer turns it into a sketch, then a CAD design you approve.", actions: [{ kind: "ask", label: "Book a design consultation", message: "Book a design consultation" }] }],
  suggestions: ["Book a design consultation"],
});

/**
 * A design brief for the studio: a photo of a piece they like and/or a few
 * words, with their name and phone (multipart: file, text, name, phone,
 * budget, needed_by, website). With AI on, the photo is read into a brief.
 * It becomes a design enquiry for a person; the photo stays with it.
 */
jewellerySite.post("/jewellery/brief", async (c) => {
  await liveSite(c.env);
  await rateLimit(c.env, clientIp(c.req.raw), "site-brief", 5);
  const form = await formBody(c.req.raw, SITE_LIMITS.photoBytes + 64 * 1024, "That photo is larger than 8 MB.");
  const phone = normalisePhone(String(form.get("phone") ?? "")) ?? "";
  if (form.get("website")) return c.json(briefSent(phone, ""));
  const name = clean(form.get("name"), 80);
  if (name.length < 2) throw bad("Enter your name.", "name");
  if (!phone) throw bad("Enter your mobile number, so the designer can reply on WhatsApp.", "phone");
  const words = clean(form.get("text"), 2000);
  const file = form.get("file");
  if (!words && (!file || typeof file === "string")) throw bad("Describe the piece, or choose a photo of one you like.", "text");
  await rateLimit(c.env, phone, "site-brief-phone", 3);
  const s = await settingsOf(c.env);
  const r = readJewellery(words);
  let brief = briefOf(r, words, s.styles);
  let photoId: string | null = null;
  if (file && typeof file !== "string") {
    if (file.size > SITE_LIMITS.photoBytes) throw new HttpError(413, "That photo is larger than 8 MB.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = sniffImage(bytes);
    if (!type) throw new HttpError(415, "Send a photo: a JPEG, PNG or WebP picture.", "file");
    const saved = await saveFile(c.env, { name: `design-photo.${type.split("/")[1]}`, type, bytes, entity: "misc" });
    photoId = saved.id;
    const { out, provider } = await runTask(c.env, photoTask, { image: { type, base64: toBase64(bytes.buffer as ArrayBuffer) }, text: words });
    if (provider === "model" && out.brief) brief = out.brief;
  }
  const budgetRaw = Number(form.get("budget"));
  const neededRaw = String(form.get("needed_by") ?? "");
  // The number isn't checked, so the enquiry isn't joined to anyone's record or chat: the team does that when they reply.
  const enq = await createRec(c.env.DB, "enquiry", { name, phone, customer_id: "", kind: photoId && !brief ? "copy" : "design", message: words, brief, category: r.category ?? "", purity: r.purity ?? "", budget: Number.isInteger(budgetRaw) && budgetRaw > 0 && budgetRaw < 1e11 ? budgetRaw : (r.budget?.max ?? null), needed_by: /^\d{4}-\d{2}-\d{2}$/.test(neededRaw) && neededRaw >= todayOf(c.env) ? neededRaw : "", occasion: r.occasion ?? "", photos: photoId ? [photoId] : [], source: "website", status: "new" }, { user: null });
  await queueItem(c.env.DB, { kind: "follow_up", title: `Design enquiry from ${name} on the website${photoId ? ", with a photo" : ""}`, detail: `${words ? `They wrote: "${words.slice(0, 400)}". ` : ""}${brief ? `Brief: ${brief} ` : ""}${phoneText(phone)}, a number nobody has checked. They haven't written on WhatsApp, so reply with a template message or call them.`, entity: "enquiry", entity_id: enq.id, payload: { via: "website", ...(photoId ? { file_id: photoId } : {}) } });
  return c.json(briefSent(phone, brief));
});

// ---------- Leads ----------

const leads = {
  callback: { title: (name: string) => `Call ${name} back`, reply: "Thank you. Someone from the studio will call you shortly.", hint: "Call them back today." },
  old_gold_test: { title: (name: string) => `${name} wants their old gold tested`, reply: "Thank you. We'll call to fix a time for a free test in the studio.", hint: "Call them to fix a time for the test." },
};

export const jewelleryWeb: WebParts = {
  suggestions: () => ["A light diamond pendant under ₹50,000", "Ring size help", "Price a 10 g 22K chain", "Remake my old gold"],
  live: (env, site) => jewelleryLive(env, site),
  defaults: jewelleryDefaults,
  clean: (_env, pick, out) => {
    const tips = pick("jewellery_care" as keyof SiteContent);
    const list = Array.isArray(tips) ? tips : [];
    if (list.length > 12) throw bad("Care tips: 12 at most.");
    out.jewellery_care = list.map((x) => {
      const o = (x ?? {}) as Record<string, unknown>;
      const title = clean(o.title, 60);
      const text = clean(o.text, 800);
      if (!title || !text) throw bad("Each care tip needs a title and its text.");
      return { title, text };
    });
    out.ring_note = clean(pick("ring_note" as keyof SiteContent), 200);
  },
  ask: (env, site, text, ctx) => askJewellery(env, site, text, ctx),
  facts: jewelleryFacts,
  guard: "Never promise a final price, a weight or a date: prices are estimates at today's rate and the studio confirms them. Never mention cost prices, margins or craftsmen's rates.",
  own: (env, page, text) => jewelleryOwn(env, page, text),
  person: { entity: "customer" },
  page: jewelleryPage,
  meSuggestions: ["When will it be ready?", "Show me the full estimate", "Pay the balance", "What's my ring size?"],
  leads,
  siteRoutes: jewellerySite,
};

