// CA OS on the server, wrapped from where it lives: worker/ca.ts (the API,
// documents, the WhatsApp pipeline and jobs), its seed, website parts and
// public upload page.

import { DEFAULT_LEDGERS, type TallyLedgers } from "../../../shared/tally.ts";
import { lastDayOfMonth, nextMonth } from "../../../shared/dates.ts";
import { getSetting } from "../../db.ts";
import { nowOf } from "../../context.ts";
import { settingText } from "../../http.ts";
import type { ServerProduct } from "../../products.ts";
import { ca, caHooks, caInbound, caJobs } from "../../ca.ts";
import { caChats, seedCa } from "../../seed/ca.ts";
import { CA_SITE } from "../../seed/site.ts";
import { caClean, caDefaults, caTeam, genericDates, serviceItems } from "../../site.ts";
import { askCa, caFacts, caOwn } from "../../ask.ts";
import { caPage, caPerson } from "../../customer.ts";
import { caPublic } from "./public.ts";
import { caSite } from "./site.ts";

export const caServer: ServerProduct = {
  id: "ca",
  router: ca,
  settings: [
    { key: "firm", read: (env) => getSetting(env.DB, "firm", { signoff: true }), validate: (_env, v) => ({ signoff: v.signoff !== false }) },
    {
      key: "tally",
      read: (env) => getSetting<TallyLedgers>(env.DB, "tally", DEFAULT_LEDGERS),
      validate: (_env, v) => {
        const out = { ...DEFAULT_LEDGERS };
        for (const k of Object.keys(DEFAULT_LEDGERS) as (keyof TallyLedgers)[]) if (typeof v[k] === "string" && v[k]) out[k] = settingText(v[k], 80, "A ledger name");
        return out;
      },
    },
  ],
  seed: seedCa,
  demoSite: CA_SITE,
  chats: caChats,
  jobs: caJobs,
  inbound: caInbound,
  hooks: caHooks,
  search: ["client", "compliance", "doc", "notice", "invoice"],
  publicRoutes: caPublic,
  web: {
    suggestions: () => ["What do I need to file?", "Check a GSTIN", "I got an ASMT-10 notice", "What are your fees?"],
    live: async (env, site) => {
      const now = nowOf(env);
      return { services: serviceItems(site), team: await caTeam(env), dates: await genericDates(env, { from: now.date, to: lastDayOfMonth(nextMonth(now.date.slice(0, 7))) }) };
    },
    defaults: caDefaults,
    clean: caClean,
    ask: askCa,
    facts: caFacts,
    guard: "Never give tax advice or say what someone should claim or pay; point them to the right service or to the firm.",
    own: caOwn,
    person: caPerson,
    page: caPage,
    meSuggestions: ["What do you still need from me?", "What's due this month?", "Do I owe any fees?"],
    leads: {
      become_client: { title: (n) => `${n} wants to become a client`, reply: "Thank you. We'll call you to talk about your work.", hint: "Call them today." },
      notice: { title: (n) => `${n} wants help with a notice`, reply: "Thank you. A partner will look at it and call you. Keep the notice to hand, and note the reply date on it.", hint: "Call them today: notices have reply dates." },
      remind: { title: (n) => `${n} asked for reminders of their due dates`, reply: "Thank you. We'll call you to set up reminders of your due dates.", hint: "Call them to set up reminders, or to take them on as a client." },
    },
    siteRoutes: caSite,
  },
};
