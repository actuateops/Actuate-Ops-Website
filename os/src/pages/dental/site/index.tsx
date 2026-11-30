// Dental OS's website (registered in src/site/products.ts). For now the
// basic site every product starts with: the shared screens and widgets, the
// clinic core's free times, booking, visits and prescriptions, and the
// clinic's own hours. Still to build here, from the approved mocks
// (os/mocks/app/dental-*.html): the tooth chart and estimate, the booking
// screen, the price list, the dentists, aftercare, and the patient's
// treatment plan on their page.

import { clinicHours, clinicSite, MePrescriptionsWidget, MeVisitsWidget, NextFreeWidget } from "../../../site/clinic/index.tsx";
import { MeBillsWidget, MeGrid, MeLinkInfoWidget } from "../../../site/me/widgets.tsx";
import type { MeData, Screen, SiteProduct } from "../../../site/registry.ts";
import { GENERIC_SCREENS, HINDI_STARTER, homeScreen } from "../../../site/screens.tsx";
import { AboutWidget, AskWidget, FaqWidget, greeting, HighlightsWidget, shortName, TodayWidget, YourPageWidget } from "../../../site/widgets.tsx";
import "./site.css";

const home: Screen = {
  ...homeScreen,
  widgets: [
    AskWidget({ title: "What brings you in?" }),
    NextFreeWidget({ slots: (x) => x.site.dental?.board ?? [], more: { label: "More times", ask: "Book a visit" } }),
    TodayWidget({ span: 4 }),
    FaqWidget(),
    AboutWidget(),
    HighlightsWidget(),
    YourPageWidget({ desc: "Your visits, bills and prescriptions, in one private link." }),
  ],
};

const meWidgets = [MeVisitsWidget(), MeBillsWidget(), MePrescriptionsWidget(), MeLinkInfoWidget()];

export const dentalSite: SiteProduct = {
  id: "dental",
  cores: [clinicSite],
  screens: [home, ...GENERIC_SCREENS.filter((s) => s.path !== "")],
  hours: (s) => (s.dental ? clinicHours(s.dental.hours, s.dental.open, s.dental.hours_text, s.today) : null),
  art: ["clinic"],
  callback: "callback",
  assistant: (x) => ({
    sub: "Answers from the clinic's diary, prices and notes",
    hello: [`${greeting(x.site.now)}. I can find you a real free time, suggest which dentist to see, or work out what a treatment costs.`, "I'm not a dentist, so I won't diagnose anything. If something sounds urgent, I'll put you through to the clinic."],
    starters: [
      { ask: "Which visit do I need?", desc: "Tell me what's wrong; I'll suggest the dentist", icon: "stethoscope", hue: "b" },
      { ask: "Book a check-up in the evening", desc: "Real free times from the diary", icon: "clock", hue: "a" },
      { ask: "What will my treatment cost?", desc: "Worked out from the price list", icon: "tag", hue: "c" },
      { ...HINDI_STARTER, hue: "d" },
    ],
    promises: [[`Uses only ${shortName(x)}'s own diary, prices and notes`, "shield"], ["Suggests the right dentist, and never diagnoses", "stethoscope"], ["Hands you to a person whenever you ask", "person"]],
  }),
  me: {
    body: (me: MeData) => <MeGrid x={me} widgets={meWidgets} />,
    about: ["Your next visit, and changing or cancelling it", "Your bills, paid and due", "Your prescriptions"],
  },
};
