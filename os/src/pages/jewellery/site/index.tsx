// Jewellery OS's website (registered in src/site/products.ts), from the
// approved mocks (os/mocks/app/jewellery-home.html, jewellery-phone-home.html
// and jewellery-order.html). Home: "What are you looking for?" (the
// assistant), today's rates on the board (the studio's own, entered each
// morning, with the time they were set), price it (POST /api/public/site/
// jewellery/price), design with us (a brief from a photo, consultations),
// old gold, the catalogue searched in plain words and "Your order"; on
// phones the board, quick actions and three pieces. Screens (screens.tsx):
// today's rates with the calculator, the catalogue with filters, design
// with us, old gold, and ring sizes with care. The assistant's cards and
// actions are in cards.tsx; the customer's page (/p/me/<token>: the order's
// stages, the CAD design to approve, payments, who's making it, repairs,
// plans and bills, and their online orders) in me.tsx; shared parts in
// parts.tsx. The online shop (module "shop": shop, a piece's page, the bag
// and checkout) is in shop/. Every price comes
// from the Worker's one calculator; nothing here does its own sums, and no
// cost price, margin or craftsman's rate ever reaches the website.

import { sessionHours } from "../../../site/hours.ts";
import type { NavItem, Screen, SiteProduct } from "../../../site/registry.ts";
import { GENERIC_SCREENS, HINDI_STARTER, homeScreen } from "../../../site/screens.tsx";
import { AskWidget, greeting, shortName } from "../../../site/widgets.tsx";
import { JEWELLERY_ACTIONS, JEWELLERY_CARDS } from "./cards.tsx";
import { jewelleryMe } from "./me.tsx";
import { JEWELLERY_SCREENS } from "./screens.tsx";
import { DesignWidget, OldGoldWidget, PriceItWidget, QuickActions, RatesWidget, YourOrderWidget } from "./widgets.tsx";
import { SHOP_NAV, SHOP_PHONE_WIDGETS, SHOP_SCREENS, SHOP_WIDGETS } from "./shop/index.tsx";
import "./site.css";

const ask = AskWidget({ title: "What are you looking for?", desc: (x) => (x.phone ? "In your own words, English or Hindi. The answer opens in the chat." : "In your own words, English or Hindi. Answers appear on the right."), placeholder: "Type it the way you'd say it" });

const home: Screen = {
  ...homeScreen,
  // The shop's widgets take the catalogue's place: "Shop online" while the shop takes orders, the catalogue otherwise.
  widgets: [ask, RatesWidget(), PriceItWidget(), DesignWidget(), OldGoldWidget(), ...SHOP_WIDGETS, YourOrderWidget()],
  phoneWidgets: [AskWidget({ title: "What are you looking for?", placeholder: "A pendant, a chain, a ring" }), RatesWidget({ max: 4 }), QuickActions, ...SHOP_PHONE_WIDGETS, YourOrderWidget()],
};

const nav: NavItem[] = [
  { id: "home", label: "Home", icon: "home", to: "" },
  { id: "ask", label: "Ask", icon: "chat", ask: true },
  { id: "rates", label: "Today's rates", icon: "bars", to: "rates" },
  { id: "catalogue", label: "Catalogue", icon: "image", to: "catalogue" },
  ...SHOP_NAV,
  { id: "design", label: "Design with us", icon: "edit", to: "design" },
  { id: "old", label: "Old gold", icon: "repeat", to: "old-gold" },
  { id: "me", label: "Your order", icon: "gem", to: "your-page" },
];

export const jewellerySite: SiteProduct = {
  id: "jewellery",
  nav,
  tabs: ["home", "ask", "catalogue", "me"],
  screens: [home, ...JEWELLERY_SCREENS, ...SHOP_SCREENS, ...GENERIC_SCREENS.filter((s) => s.path !== "")],
  hours: (s) => (s.jewellery ? sessionHours(s.jewellery.hours.days, s.jewellery.hours, s.jewellery.hours.text, s.today) : null),
  art: ["solitaire", "jhumka", "pear", "cluster", "bar"],
  callback: "callback",
  assistant: (x) => ({
    sub: `Answers from ${shortName(x)}'s rates and catalogue`,
    hello: [`${greeting(x.site.now)}. I can show today's rates, work out a price, search the catalogue, or start a design from a photo.`, "Every price is worked out from the studio's own rates, and I'll put you through to the team whenever you like."],
    starters: [...x.site.suggestions.slice(0, 3).map((s, i) => ({ ask: s, icon: (["gem", "ruler", "scale"] as const)[i] ?? "spark", hue: (["a", "c", "b"] as const)[i] })), { ...HINDI_STARTER, hue: "d" as const }],
    promises: [[`Uses only ${shortName(x)}'s own rates and catalogue`, "shield"], ["Shows how every price is worked out", "scale"], ["Hands you to a person whenever you ask", "person"]],
    placeholder: "Ask about pieces, prices or your order",
  }),
  cards: JEWELLERY_CARDS,
  actions: JEWELLERY_ACTIONS,
  me: jewelleryMe,
};
