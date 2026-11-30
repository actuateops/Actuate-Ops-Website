// Dance OS's website (registered in src/site/products.ts). For now the basic
// site every product starts with: the shared screens and widgets, the
// studio's hours, and the student's classes and fees on their page. Still
// to build here, from the approved mocks (os/mocks/app/dance-*.html): find
// a class and book a free trial, this week's timetable, fees, sangeet and
// choreography, the show countdown, instructors, and on the student's page
// attendance, make-ups and "can't come".

import type { MeDance } from "../../../../shared/products/dance/site.ts";
import type { MePage } from "../../../../shared/site.ts";
import { labelHours } from "../../../site/hours.ts";
import { Widget } from "../../../site/kit.tsx";
import { MeBillsWidget, MeGrid, MeLinkInfoWidget } from "../../../site/me/widgets.tsx";
import type { MeData, Screen, SiteProduct } from "../../../site/registry.ts";
import { GENERIC_SCREENS, HINDI_STARTER, homeScreen } from "../../../site/screens.tsx";
import { AboutWidget, AskWidget, FaqWidget, greeting, HighlightsWidget, PhotosWidget, shortName, TodayWidget, YourPageWidget } from "../../../site/widgets.tsx";
import "./site.css";

const home: Screen = {
  ...homeScreen,
  widgets: [
    AskWidget({ title: "Who is the class for?", desc: (x) => (x.phone ? "Say who it's for and when you're free. The answer opens in the chat." : "Say who it's for and when you're free, in your own words. Answers appear on the right.") }),
    TodayWidget(),
    AboutWidget(),
    FaqWidget(),
    PhotosWidget({ title: "In the studio" }),
    HighlightsWidget(),
    YourPageWidget({ desc: "Classes, attendance and fees, in one private link." }),
  ],
};

/** Their classes: each batch, when it runs and who teaches it. */
function MyClasses(me: MeData) {
  const page = me.page as MeDance & MePage;
  const s = page.student;
  if (!s) return null;
  return (
    <Widget id="classes" hue="a" span={6} rows={2} icon="music" title={s.minor ? `${s.first}'s classes` : "Your classes"} meta={s.status_label}>
      <ul className="bills">
        {s.batches.map((b) => (
          <li key={b.id} className="bill inner">
            <div className="bill__what">
              <p className="bill__name">{b.name}</p>
              <p className="bill__sub">{[b.when_label, b.instructor].filter(Boolean).join(", ")}</p>
            </div>
          </li>
        ))}
      </ul>
      {page.next && <p className="w__fine">Next class: {page.next.label}</p>}
    </Widget>
  );
}

const meWidgets = [MyClasses, MeBillsWidget(), MeLinkInfoWidget()];

export const danceSite: SiteProduct = {
  id: "dance",
  screens: [home, ...GENERIC_SCREENS.filter((s) => s.path !== "")],
  hours: (s) => (s.dance ? labelHours(s.dance.hours, s.dance.open, s.dance.hours_text, s.today) : null),
  art: ["dancer"],
  callback: "callback",
  assistant: (x) => ({
    sub: `Answers from ${shortName(x)}'s timetable and fees`,
    hello: [`${greeting(x.site.now)}. Tell me who the class is for and when you're free, and I'll find a batch with free places. The first class is free.`, "I'll put you through to the studio whenever you like."],
    starters: [...x.site.suggestions.slice(0, 3).map((s, i) => ({ ask: s, icon: (["child", "cal", "music"] as const)[i] ?? "spark", hue: (["a", "b", "c"] as const)[i] })), { ...HINDI_STARTER, hue: "d" as const }],
    promises: [[`Uses only ${shortName(x)}'s own timetable and fees`, "shield"], ["Free places shown live from the timetable", "check"], ["Hands you to a person whenever you ask", "person"]],
  }),
  me: {
    body: (me: MeData) => <MeGrid x={me} widgets={meWidgets} />,
    about: ["Your classes and the next one", "Attendance and make-up classes", "Your fees, paid and due"],
  },
};
