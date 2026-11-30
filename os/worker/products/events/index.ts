// Event OS on the server, wrapped from where it lives: worker/events.ts (the
// API, the WhatsApp pipeline, RSVPs and jobs), its seed, website parts and
// public pages (proposals, passes, the enquiry form).

import { addDays } from "../../../shared/dates.ts";
import { getSetting } from "../../db.ts";
import { nowOf } from "../../context.ts";
import { bad, settingText } from "../../http.ts";
import type { ServerProduct } from "../../products.ts";
import { DEFAULT_EVENTS, events, eventsAbout, eventsActions, eventsHooks, eventsInbound, eventsJobs, type EventsSettings } from "../../events.ts";
import { eventsChats, seedEvents } from "../../seed/events.ts";
import { EVENTS_SITE } from "../../seed/site.ts";
import { bookedDates, citiesOf, eventsClean, eventsDefaults, packageGroups, packagesOf, portfolioItems } from "../../site.ts";
import { askEvents, eventsFacts, eventsOwn } from "../../ask.ts";
import { eventsPage } from "../../customer.ts";
import { eventsPublic } from "./public.ts";
import { eventsSite } from "./site.ts";

export const eventsServer: ServerProduct = {
  id: "events",
  router: events,
  settings: [
    {
      key: "events",
      read: (env) => getSetting<EventsSettings>(env.DB, "events", DEFAULT_EVENTS),
      validate: (_env, v) => {
        const list = Array.isArray(v.milestones) ? v.milestones : [];
        const milestones = list.slice(0, 6).map((m) => {
          const o = (m ?? {}) as Record<string, unknown>;
          const pct = Math.round(Number(o.pct));
          if (!(pct > 0 && pct <= 100)) throw bad("Each milestone needs a share between 1% and 100%.");
          const before = o.before === null || o.before === "" || o.before === undefined ? null : Math.round(Number(o.before));
          if (before !== null && !(before >= 0 && before <= 365)) throw bad("Days before the event must be between 0 and 365.");
          return { label: settingText(o.label, 60, "A milestone's name", true), pct, before };
        });
        if (milestones.length && milestones.reduce((s, m) => s + m.pct, 0) !== 100) throw bad("The milestones must add up to 100%.");
        const out: EventsSettings = { milestones: milestones.length ? milestones : DEFAULT_EVENTS.milestones, sac: settingText(v.sac ?? DEFAULT_EVENTS.sac, 8, "The SAC code") || DEFAULT_EVENTS.sac };
        return out;
      },
    },
  ],
  seed: seedEvents,
  demoSite: EVENTS_SITE,
  chats: eventsChats,
  jobs: eventsJobs,
  inbound: eventsInbound,
  actions: eventsActions,
  hooks: eventsHooks,
  about: eventsAbout,
  search: ["event", "enquiry", "guest", "vendor", "proposal", "invoice"],
  publicRoutes: eventsPublic,
  web: {
    suggestions: (_env, business) => [`Wedding${business.city ? ` in ${business.city}` : ""} for 300 guests in February, budget 40 lakh`, "Are you free on 14 February?", "Show me decor ideas", "What does catering cost per plate?"],
    live: async (env, site, business) => {
      const now = nowOf(env);
      const items = await packagesOf(env);
      return { packages: packageGroups(items), portfolio: portfolioItems(site), themes: site.themes, booked: await bookedDates(env, now.date, addDays(now.date, 365)), cities: citiesOf(site, business) };
    },
    defaults: eventsDefaults,
    clean: eventsClean,
    ask: askEvents,
    facts: eventsFacts,
    guard: "Never promise a price or a date; point them to a planner for a proposal.",
    own: eventsOwn,
    person: { entity: "customer" },
    page: eventsPage,
    meSuggestions: ["When is my next payment?", "How many guests have said yes?", "What's the schedule?"],
    siteRoutes: eventsSite,
  },
};
