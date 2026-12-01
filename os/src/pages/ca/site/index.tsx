// CA OS's website (registered in src/site/products.ts), from the approved
// mocks (os/mocks/app/ca-home.html and ca-notice.html): the visitor's due
// dates, the notice explainer, the GSTIN check, sending bills, services and
// fees, the team, and the client's own page (their upload link, what's
// still needed, their due dates and invoices). Tax answers come only from
// the API; the site explains and routes to a partner, never advises.

import type { NavItem, Screen, SiteProduct } from "../../../site/registry.ts";
import { GENERIC_SCREENS, HINDI_STARTER, homeScreen, yourPageScreen } from "../../../site/screens.tsx";
import { AskWidget, greeting, shortName } from "../../../site/widgets.tsx";
import { CaMe } from "./me.tsx";
import { CA_CARDS } from "./parts.tsx";
import { dueDatesScreen, noticesScreen, sendScreen, servicesScreen } from "./screens.tsx";
import { BillsWidget, DueDatesWidget, GstinWidget, NoticeWidget, ServicesWidget, TeamWidget } from "./widgets.tsx";
import "./site.css";

const nav: NavItem[] = [
  { id: "home", label: "Home", icon: "home", to: "" },
  { id: "ask", label: "Ask", icon: "chat", ask: true },
  { id: "dates", label: "Due dates", icon: "cal", to: "due-dates" },
  { id: "notices", label: "Notices", icon: "notice", to: "notices" },
  { id: "send", label: "Send documents", icon: "upload", to: "send" },
  { id: "services", label: "Services", icon: "briefcase", to: "services" },
  { id: "me", label: "Your page", icon: "user", to: "your-page" },
];

const home: Screen = {
  ...homeScreen,
  widgets: [AskWidget({ title: "What do you need help with?", placeholder: "Type your question" }), DueDatesWidget(), NoticeWidget(), GstinWidget(), BillsWidget(), ServicesWidget(), TeamWidget()],
};

const yourPage: Screen = {
  ...yourPageScreen,
  head: (x) => ({ ...yourPageScreen.head(x), lede: "Clients get their own page: the link to send documents, what's still needed, due dates and invoices. We send its link to your WhatsApp." }),
};

export const caSite: SiteProduct = {
  id: "ca",
  nav,
  tabs: ["home", "ask", "notices", "me"],
  screens: [home, dueDatesScreen, noticesScreen, sendScreen, servicesScreen, yourPage, ...GENERIC_SCREENS.filter((s) => s.path !== "" && s.path !== "your-page")],
  art: ["desk"],
  callback: "become_client",
  cards: CA_CARDS,
  assistant: (x) => ({
    sub: "Answers from the firm's dates, fees and team",
    hello: [`${greeting(x.site.now)}. I can tell you what falls due for a business like yours, explain a notice in plain words, or check a GSTIN.`, "I don't give tax advice: a CA at the firm decides anything that needs it, and I'll put you through."],
    starters: [...x.site.suggestions.slice(0, 3).map((s, i) => ({ ask: s, icon: (["cal", "search", "notice"] as const)[i] ?? "spark", hue: (["a", "b", "c"] as const)[i] })), { ...HINDI_STARTER, hue: "d" as const }],
    promises: [[`Uses only ${shortName(x)}'s own dates and fees`, "shield"], ["Explains, and never gives tax advice", "info"], ["Hands you to a CA whenever you ask", "person"]],
    placeholder: "Ask about dates, notices or fees",
  }),
  me: {
    body: CaMe,
    about: ["Your link to send documents", "What we still need from you", "Your due dates and where each has got to", "Your invoices, paid and due"],
  },
};
