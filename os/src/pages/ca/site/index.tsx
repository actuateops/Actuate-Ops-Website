// CA OS's website (registered in src/site/products.ts). For now the basic
// site every product starts with: the shared screens and widgets, with the
// firm's address and contacts in place of opening hours (its live block has
// none). Still to build here, from the approved mocks
// (os/mocks/app/ca-*.html): the due dates for a business like theirs, the
// notice explainer, the GSTIN check, sending bills, services and fees, the
// team, and the client's own page (what's still needed, due dates, fees).
// Tax answers come only from the API.

import { MeBillsWidget, MeContactWidget, MeGrid, MeLinkInfoWidget } from "../../../site/me/widgets.tsx";
import type { MeData, Screen, SiteProduct } from "../../../site/registry.ts";
import { GENERIC_SCREENS, HINDI_STARTER, homeScreen } from "../../../site/screens.tsx";
import { AboutWidget, AskWidget, FaqWidget, FindUsWidget, greeting, HighlightsWidget, PhotosWidget, shortName, YourPageWidget } from "../../../site/widgets.tsx";
import "./site.css";

const home: Screen = {
  ...homeScreen,
  widgets: [
    AskWidget({ title: "What do you need help with?" }),
    FindUsWidget(),
    AboutWidget(),
    FaqWidget(),
    PhotosWidget(),
    HighlightsWidget(),
    YourPageWidget({ desc: "What we still need from you, your due dates and fees, in one private link." }),
  ],
};

const meWidgets = [MeBillsWidget(), MeLinkInfoWidget(), MeContactWidget()];

export const caSite: SiteProduct = {
  id: "ca",
  screens: [home, ...GENERIC_SCREENS.filter((s) => s.path !== "")],
  art: ["desk"],
  callback: "become_client",
  assistant: (x) => ({
    sub: "Answers from the firm's dates, fees and team",
    hello: [`${greeting(x.site.now)}. I can tell you what falls due for a business like yours, explain a notice in plain words, or check a GSTIN.`, "I don't give tax advice: a CA at the firm decides anything that needs it, and I'll put you through."],
    starters: [...x.site.suggestions.slice(0, 3).map((s, i) => ({ ask: s, icon: (["cal", "notice", "tag"] as const)[i] ?? "spark", hue: (["a", "b", "c"] as const)[i] })), { ...HINDI_STARTER, hue: "d" as const }],
    promises: [[`Uses only ${shortName(x)}'s own dates and fees`, "shield"], ["Explains, and never gives tax advice", "info"], ["Hands you to a CA whenever you ask", "person"]],
  }),
  me: {
    body: (me: MeData) => <MeGrid x={me} widgets={meWidgets} />,
    about: ["What we still need from you", "Your due dates", "Your fees, paid and due"],
  },
};
