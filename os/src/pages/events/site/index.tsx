// Event OS's website (registered in src/site/products.ts), from the approved
// mock (os/mocks/app/events-home.html): the assistant's "Tell us about your
// event", the plan from one line with its budget split, the date check on
// the company's booked calendar, the budget builder, the mood board, the
// portfolio and "Your event"; a calm, fuller screen for each; the card
// renderers for its answers and the enquiry form ("Get a proposal",
// POST /api/public/enquiry); and the customer's own event page. A planner
// checks every proposal before it reaches the customer.

import type { NavItem, Screen, SiteProduct } from "../../../site/registry.ts";
import { GENERIC_SCREENS, HINDI_STARTER, homeScreen } from "../../../site/screens.tsx";
import { AskWidget, greeting, shortName } from "../../../site/widgets.tsx";
import { EVENTS_ACTIONS, EVENTS_CARDS } from "./cards.tsx";
import { eventsMe } from "./me.tsx";
import { EVENTS_SCREENS } from "./screens.tsx";
import { BudgetWidget, DatesWidget, IdeasWidget, PlanWidget, PortfolioWidget, YourEventWidget } from "./widgets.tsx";
import "./site.css";

const home: Screen = {
  ...homeScreen,
  widgets: [
    AskWidget({ title: "Tell us about your event", desc: (x) => (x.phone ? "One line is enough. The answer opens in the chat." : "One line is enough. Answers appear on the right."), placeholder: "Type it the way you'd say it" }),
    PlanWidget(),
    DatesWidget(),
    BudgetWidget(),
    IdeasWidget(),
    PortfolioWidget(),
    YourEventWidget(),
  ],
};

const nav: NavItem[] = [
  { id: "home", label: "Home", icon: "home", to: "" },
  { id: "plan", label: "Plan", icon: "list", to: "plan" },
  { id: "dates", label: "Dates", icon: "cal", to: "dates" },
  { id: "budget", label: "Budget", icon: "wallet", to: "budget" },
  { id: "ideas", label: "Ideas", icon: "palette", to: "ideas" },
  { id: "portfolio", label: "Portfolio", icon: "image", to: "portfolio" },
  { id: "questions", label: "Questions", icon: "chat", to: "questions" },
  { id: "me", label: "Your event", icon: "heart", to: "your-page" },
];

export const eventsSite: SiteProduct = {
  id: "events",
  nav,
  tabs: ["home", "ask", "dates", "me"],
  screens: [home, ...EVENTS_SCREENS, ...GENERIC_SCREENS.filter((s) => s.path !== "")],
  art: ["haveli", "garden", "palace"],
  assistant: (x) => ({
    sub: `Answers from ${shortName(x)}'s calendar and prices`,
    hello: [`${greeting(x.site.now)}. Tell me the occasion, the date and roughly how many guests, and I'll check the date and sketch a first plan from our own prices.`, "A planner checks every proposal before it reaches you, and I'll put you through to one whenever you like."],
    starters: [...x.site.suggestions.slice(0, 3).map((s, i) => ({ ask: s, icon: (["list", "cal", "palette"] as const)[i] ?? "spark", hue: (["a", "b", "c"] as const)[i] })), { ...HINDI_STARTER, hue: "d" as const }],
    promises: [[`Uses only ${shortName(x)}'s own calendar and prices`, "shield"], ["A planner checks every proposal", "check"], ["Hands you to a person whenever you ask", "person"]],
    placeholder: "Ask about dates, budgets or ideas",
  }),
  cards: EVENTS_CARDS,
  actions: EVENTS_ACTIONS,
  me: eventsMe,
};
