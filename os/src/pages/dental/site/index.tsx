// Dental OS's website (registered in src/site/products.ts), from the
// approved mocks (os/mocks/app/dental-*.html): the home screen (ask, the next
// free times, where does it hurt, the dentists, today, what happens after
// booking, your page), Book (days, times by dentist, booking in the
// assistant), Prices and estimates (the tooth chart, the estimate slip and
// the price list), the dental cards and actions, and the patient's own page
// (next visit, treatment plan, bills, prescriptions, aftercare, reminders).
// Rules: never a diagnosis; prices and medical words come from the API.

import { clinicHours, clinicSite, NextFreeWidget } from "../../../site/clinic/index.tsx";
import type { NavItem, Screen, SiteProduct } from "../../../site/registry.ts";
import { GENERIC_SCREENS, HINDI_STARTER, homeScreen } from "../../../site/screens.tsx";
import { AskWidget, greeting, shortName, TodayWidget, YourPageWidget } from "../../../site/widgets.tsx";
import { bookScreen } from "./book.tsx";
import { DENTAL_ACTIONS, DENTAL_CARDS } from "./cards.tsx";
import { AfterWidget, DentistsWidget, PhoneDentists, QuickActions, WhereWidget } from "./home.tsx";
import { dentalMe } from "./me.tsx";
import { pricesScreen } from "./prices.tsx";
import "./site.css";

const Ask = AskWidget({
  title: "What brings you in?",
  examples: () => ["My tooth hurts when I drink something cold", "Cleaning on Monday evening", "How much is a root canal?", "I'm nervous about dentists"],
});
const NextFree = NextFreeWidget({ slots: (x) => x.site.dental?.board ?? [], more: { label: "All times", to: "book" } });
const PhoneNextFree = NextFreeWidget({ slots: (x) => x.site.dental?.board ?? [], more: { label: "All times", to: "book" }, count: 3 });
const YourPage = YourPageWidget({ desc: "Your visits, bills and prescriptions, in one private link." });

const home: Screen = {
  ...homeScreen,
  widgets: [Ask, NextFree, WhereWidget(), DentistsWidget(), TodayWidget({ span: 4 }), AfterWidget(), YourPage],
  phoneWidgets: [Ask, PhoneNextFree, QuickActions, PhoneDentists, WhereWidget({ span: 12 }), TodayWidget({ span: 12 }), AfterWidget({ span: 12 }), YourPage],
};

const nav: NavItem[] = [
  { id: "home", label: "Home", icon: "home", to: "" },
  { id: "ask", label: "Ask", icon: "chat", ask: true },
  { id: "book", label: "Book", icon: "cal", to: "book" },
  { id: "prices", label: "Prices", icon: "tag", to: "prices" },
  { id: "me", label: "Your page", icon: "user", to: "your-page" },
];

export const dentalSite: SiteProduct = {
  id: "dental",
  cores: [clinicSite],
  nav,
  tabs: ["home", "ask", "book", "me"],
  screens: [home, bookScreen, pricesScreen, ...GENERIC_SCREENS.filter((s) => s.path !== "")],
  hours: (s) => (s.dental ? clinicHours(s.dental.hours, s.dental.open, s.dental.hours_text, s.today) : null),
  art: ["clinic"],
  callback: "callback",
  cards: DENTAL_CARDS,
  actions: DENTAL_ACTIONS,
  assistant: (x) => ({
    sub: `Answers from ${shortName(x)}'s diary, prices and notes`,
    hello: [`${greeting(x.site.now)}. I can find you a real free time, suggest which dentist to see, or work out what a treatment costs.`, "I'm not a dentist, so I won't diagnose anything. If something sounds urgent, I'll put you through to the clinic."],
    starters: [
      { ask: "Which visit do I need?", desc: "Tell me what's wrong; I'll suggest the dentist", icon: "stethoscope", hue: "b" },
      { ask: "Find me a time after 6 pm", desc: "Real free times from the diary", icon: "clock", hue: "a" },
      { ask: "What will my treatment cost?", desc: "Worked out from the price list", icon: "tag", hue: "c" },
      { ...HINDI_STARTER, hue: "d" },
    ],
    promises: [[`Uses only ${shortName(x)}'s own diary, prices and notes`, "shield"], ["Suggests the right dentist, and never diagnoses", "stethoscope"], ["Hands you to a person whenever you ask", "person"]],
  }),
  me: dentalMe,
};
