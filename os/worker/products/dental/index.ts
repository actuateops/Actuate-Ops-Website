// Dental OS on the server. It runs on the clinic core (worker/clinic.ts and
// worker/clinic-site.ts: the calendar, bookings, prescriptions, reminders,
// recalls, the booking page and patients cancelling online), so the core's
// settings, jobs, actions and hooks come with the "clinic" capability. The
// rest is Dental's own, wrapped from where it lives.

import { Hono } from "hono";
import type { AppEnv } from "../../context.ts";
import type { ServerProduct } from "../../products.ts";
import { clinic } from "../../clinic.ts";
import { dental, dentalHooks, dentalInbound } from "../../dental.ts";
import { dentalChats, seedDental } from "../../seed/dental.ts";
import { DENTAL_SITE } from "../../seed/site.ts";
import { dentalClean, dentalDefaults, dentalLive } from "../../site.ts";
import { askDental, dentalFacts, dentalOwn } from "../../ask.ts";
import { dentalPage } from "../../customer.ts";
import { dentalSite } from "./site.ts";

// /api/dental/: Dental's own routes first (its patient page has the chart and plans), then the clinic core's.
const router = new Hono<AppEnv>();
router.route("/", dental);
router.route("/", clinic);

export const dentalServer: ServerProduct = {
  id: "dental",
  router,
  seed: seedDental,
  demoSite: DENTAL_SITE,
  chats: dentalChats,
  inbound: dentalInbound,
  hooks: dentalHooks,
  search: ["patient", "appointment", "invoice", "lab_order"],
  web: {
    suggestions: () => ["Book a check-up this week", "How much is a root canal?", "My tooth hurts when I drink cold water", "What is a root canal?", "Are you open on Sunday?"],
    live: (env) => dentalLive(env),
    defaults: dentalDefaults,
    clean: dentalClean,
    ask: askDental,
    facts: dentalFacts,
    guard: "Never diagnose or say what someone has; point them to the right visit or to the clinic.",
    own: dentalOwn,
    page: dentalPage,
    meSuggestions: ["When is my next visit?", "What do I still owe?", "Aftercare for my treatment", "Where's my prescription?"],
    leads: { callback: { title: (n) => `${n} asked the clinic to call back`, reply: "Thank you. The clinic will call you back.", hint: "Call them back today." } },
    siteRoutes: dentalSite,
  },
};
