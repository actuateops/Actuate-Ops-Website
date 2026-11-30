// Dance OS on the server: its API at /api/dance/ (./api.ts), its settings
// ("dance": rooms, styles and levels, hours, holidays, the make-up rule,
// fees, instructor pay, choreography packages and rates), the demo seed for
// Laya Dance Studio, scheduled jobs, the WhatsApp pipeline and the actions
// its approved replies run, record hooks, search, and the website's live
// data, assistant, student pages and routes.

import type { ServerProduct } from "../../products.ts";
import { danceApi } from "./api.ts";
import { cleanDanceSettings, danceSettings } from "./core.ts";
import { danceHooks } from "./hooks.ts";
import { danceJobs } from "./jobs.ts";
import { danceAbout, danceActions, danceInbound } from "./whatsapp.ts";
import { askDance, danceClean, danceDefaults, danceFacts, danceLive, danceMe, danceOwn, dancePage, dancePerson, danceSite } from "./site.ts";
import { danceChats, DANCE_SITE, seedDance } from "./seed.ts";

export const danceServer: ServerProduct = {
  id: "dance",
  router: danceApi,
  settings: [{ key: "dance", read: (env) => danceSettings(env), validate: (env, v) => cleanDanceSettings(env, v) }],
  seed: seedDance,
  demoSite: DANCE_SITE,
  chats: danceChats,
  jobs: danceJobs,
  inbound: danceInbound,
  actions: danceActions,
  hooks: danceHooks,
  about: danceAbout,
  search: ["student", "trial", "batch", "choreo", "instructor", "invoice"],
  web: {
    suggestions: () => ["Bollywood for my 7-year-old", "Weekend classes for adults", "Sangeet for 8 people in 3 weeks", "What does it cost?"],
    live: (env, site) => danceLive(env, site),
    defaults: danceDefaults,
    clean: danceClean,
    ask: askDance,
    facts: danceFacts,
    guard: "Never promise a place, a price, a date or a discount that isn't in the facts. Free trials are booked only with the form in the chat.",
    own: (env, page, text) => danceOwn(env, page, text),
    person: dancePerson,
    page: dancePage,
    meSuggestions: ["When is the next class?", "How many classes this month?", "What fees are due?", "Can a missed class be made up?", "What's the costume fee for the show?", "Any practice notes?"],
    leads: {
      callback: { title: (name) => `${name} asked the studio to call back`, reply: "Thank you. Someone from the studio will call you today.", hint: "Call them back today." },
      studio_hire: { title: (name) => `${name} asked about hiring the studio`, reply: "Thank you. The studio will confirm the free times with you shortly.", hint: "Check the free times (Private and wedding, Studio hire) and call them back." },
      choreography: { title: (name) => `${name} asked about choreography`, reply: "Thank you. The studio will call you to talk it through.", hint: "Call them to talk about the dates, songs and sessions." },
    },
    siteRoutes: danceSite,
    meRoutes: danceMe,
  },
};
