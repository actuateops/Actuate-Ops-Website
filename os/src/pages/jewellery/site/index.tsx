// Jewellery OS's website (registered in src/site/products.ts). For now the
// basic site every product starts with: the shared screens and widgets, the
// studio's hours, and the customer's bills on their page. Still to build
// here, from the approved mocks (os/mocks/app/jewellery-*.html): today's
// rates on the board, price it, the catalogue, design with us (a brief from
// a photo, consultations), old gold, ring sizes, care, and on the
// customer's page their order's stages and design approval. Prices come
// only from the API (today's rates are the studio's own, entered each day).

import { sessionHours } from "../../../site/hours.ts";
import { MeBillsWidget, MeContactWidget, MeGrid, MeLinkInfoWidget } from "../../../site/me/widgets.tsx";
import type { MeData, Screen, SiteProduct } from "../../../site/registry.ts";
import { GENERIC_SCREENS, HINDI_STARTER, homeScreen } from "../../../site/screens.tsx";
import { AboutWidget, AskWidget, FaqWidget, greeting, HighlightsWidget, PhotosWidget, shortName, TodayWidget, YourPageWidget } from "../../../site/widgets.tsx";
import "./site.css";

const home: Screen = {
  ...homeScreen,
  widgets: [
    AskWidget({ title: "What are you looking for?" }),
    TodayWidget(),
    AboutWidget(),
    FaqWidget(),
    PhotosWidget({ title: "From the studio" }),
    HighlightsWidget(),
    YourPageWidget({ desc: "Your orders, repairs and bills, in one private link." }),
  ],
};

const meWidgets = [MeBillsWidget(), MeLinkInfoWidget(), MeContactWidget()];

export const jewellerySite: SiteProduct = {
  id: "jewellery",
  screens: [home, ...GENERIC_SCREENS.filter((s) => s.path !== "")],
  hours: (s) => (s.jewellery ? sessionHours(s.jewellery.hours.days, s.jewellery.hours, s.jewellery.hours.text, s.today) : null),
  art: ["solitaire", "jhumka", "pear", "cluster", "bar"],
  callback: "callback",
  assistant: (x) => ({
    sub: `Answers from ${shortName(x)}'s rates and catalogue`,
    hello: [`${greeting(x.site.now)}. I can show today's rates, work out a price, search the catalogue, or start a design from a photo.`, "Every price is worked out from the studio's own rates, and I'll put you through to the team whenever you like."],
    starters: [...x.site.suggestions.slice(0, 3).map((s, i) => ({ ask: s, icon: (["gem", "ruler", "scale"] as const)[i] ?? "spark", hue: (["a", "c", "b"] as const)[i] })), { ...HINDI_STARTER, hue: "d" as const }],
    promises: [[`Uses only ${shortName(x)}'s own rates and catalogue`, "shield"], ["Shows how every price is worked out", "scale"], ["Hands you to a person whenever you ask", "person"]],
  }),
  me: {
    body: (me: MeData) => <MeGrid x={me} widgets={meWidgets} />,
    about: ["Your orders and where they've got to", "Repairs", "Your bills, paid and due"],
  },
};
