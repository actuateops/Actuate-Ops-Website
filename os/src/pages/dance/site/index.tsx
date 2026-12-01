// Dance OS's website (registered in src/site/products.ts), from the approved
// mocks (os/mocks/app/dance-home.html, dance-find.html,
// dance-phone-home.html). Home: "Find your class" (the assistant), Find a
// batch (age, style and day to batches with live free places), This week
// (the timetable), Fees and plans, Sangeet (the package and "Plan it"),
// the annual show's countdown and Your page; on phones the next classes as
// a board and quick tiles. Screens (screens.tsx): Find a class, Timetable
// (any week up to eight ahead), Fees (the family fee calculator) and
// Sangeet (the estimate, then the enquiry). The assistant's Dance cards
// and the free trial and choreography forms are in cards.tsx and
// parts.tsx; the student's own page (classes, "can't come", make-ups,
// attendance, fees, the show and notes) in me.tsx. Every figure, fee,
// time and free place comes from the API.

import type { NavItem, Screen, SiteProduct } from "../../../site/registry.ts";
import { labelHours } from "../../../site/hours.ts";
import { Icon } from "../../../site/icons.tsx";
import { GENERIC_SCREENS, HINDI_STARTER, homeScreen } from "../../../site/screens.tsx";
import { AskWidget, greeting, shortName, YourPageWidget } from "../../../site/widgets.tsx";
import { DANCE_ACTIONS, DANCE_CARDS } from "./cards.tsx";
import { danceMe } from "./me.tsx";
import { DANCE_SCREENS } from "./screens.tsx";
import { FeesWidget, FindBatchWidget, NextClassesWidget, QuickTiles, SangeetWidget, ShowWidget, WeekWidget } from "./widgets.tsx";
import "./site.css";

const Ask = AskWidget({
  title: "Find your class",
  desc: (x) => (x.phone ? "Who it's for and when you're free. The answer opens in the chat." : "Who it's for and when you're free, in your own words. Answers appear on the right."),
  placeholder: "Type it the way you'd say it",
  note: (x) =>
    x.site.dance?.first_free ? (
      <p className="ask__note">
        <Icon name="calplus" />
        <span>Your first class is free. Book it right here, in the chat.</span>
      </p>
    ) : null,
});
const YourPage = YourPageWidget({ desc: "Your next class, attendance, fees due, make-up classes and show costume, in one private link." });

const home: Screen = {
  ...homeScreen,
  widgets: [Ask, FindBatchWidget(), WeekWidget(), FeesWidget(), SangeetWidget(), ShowWidget(), YourPage],
  phoneWidgets: [Ask, NextClassesWidget(), QuickTiles, ShowWidget(), FindBatchWidget({ id: "find-phone" }), YourPage],
};

const nav: NavItem[] = [
  { id: "home", label: "Home", icon: "home", to: "" },
  { id: "ask", label: "Ask", icon: "chat", ask: true },
  { id: "find", label: "Find a class", icon: "search", to: "find" },
  { id: "timetable", label: "Timetable", icon: "cal", to: "timetable" },
  { id: "fees", label: "Fees", icon: "tag", to: "fees" },
  { id: "sangeet", label: "Sangeet", icon: "music", to: "sangeet" },
  { id: "me", label: "Your page", icon: "user", to: "your-page" },
];

export const danceSite: SiteProduct = {
  id: "dance",
  nav,
  tabs: ["home", "ask", "find", "me"],
  screens: [home, ...DANCE_SCREENS, ...GENERIC_SCREENS.filter((s) => s.path !== "")],
  hours: (s) => (s.dance ? labelHours(s.dance.hours, s.dance.open, s.dance.hours_text, s.today) : null),
  art: ["dancer"],
  callback: "callback",
  assistant: (x) => ({
    sub: `Answers from ${shortName(x)}'s timetable and fees`,
    hello: [`${greeting(x.site.now)}. Tell me who the class is for and when you're free, and I'll find a batch with free places.${x.site.dance?.first_free ? " The first class is free." : ""}`, "I'll put you through to the studio whenever you like."],
    starters: [...x.site.suggestions.slice(0, 3).map((s, i) => ({ ask: s, icon: (["child", "cal", "music"] as const)[i] ?? "spark", hue: (["a", "b", "c"] as const)[i] })), { ...HINDI_STARTER, hue: "d" as const }],
    promises: [[`Uses only ${shortName(x)}'s own timetable and fees`, "shield"], ["Free places shown live from the timetable", "check"], ["Hands you to a person whenever you ask", "person"]],
    placeholder: "Ask about classes, fees or the show",
  }),
  cards: DANCE_CARDS,
  actions: DANCE_ACTIONS,
  me: danceMe,
};
