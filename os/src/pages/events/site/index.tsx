// Event OS's website (registered in src/site/products.ts). For now the
// basic site every product starts with: the shared screens and widgets,
// with the company's address and contacts in place of opening hours (its
// live block has none), and the customer's events and payments on their
// page. Still to build here, from the approved mocks
// (os/mocks/app/events-home.html): the one-line plan, the date check on the
// booked calendar, the budget builder, idea themes, the portfolio, the
// enquiry form, and "Your event" with RSVPs and the proposal.

import type { MeEvents, MePage } from "../../../../shared/site.ts";
import { BillRow } from "../../../site/cards/shared.tsx";
import { Tag, Widget } from "../../../site/kit.tsx";
import { MeContactWidget, MeGrid, MeLinkInfoWidget } from "../../../site/me/widgets.tsx";
import type { MeData, Screen, SiteProduct } from "../../../site/registry.ts";
import { GENERIC_SCREENS, HINDI_STARTER, homeScreen } from "../../../site/screens.tsx";
import { AboutWidget, AskWidget, FaqWidget, FindUsWidget, greeting, HighlightsWidget, PhotosWidget, shortName, YourPageWidget } from "../../../site/widgets.tsx";
import "./site.css";

const home: Screen = {
  ...homeScreen,
  widgets: [
    AskWidget({ title: "Tell us about your event", desc: (x) => (x.phone ? "One line is enough. The answer opens in the chat." : "One line is enough. Answers appear on the right.") }),
    FindUsWidget(),
    AboutWidget(),
    FaqWidget(),
    PhotosWidget({ title: "Past events" }),
    HighlightsWidget(),
    YourPageWidget({ desc: "Your event's functions, payments and RSVPs, in one private link." }),
  ],
};

/** Each of their events: when, where, where it stands, and its payments. */
function MyEvents(me: MeData) {
  const page = me.page as MeEvents & MePage;
  if (!page.events?.length) return null;
  return (
    <>
      {page.events.map((e) => (
        <Widget key={e.id} id={`event-${e.id}`} hue="a" span={6} rows={2} icon="heart" title={e.name} meta={e.dates_label} desc={[e.type_label, e.venue || e.city].filter(Boolean).join(", ")}>
          <p className="w__fine">
            <Tag tone="accent">{e.status_label}</Tag> {e.due.amount > 0 ? `${e.due.label} still to pay.` : "Nothing due right now."}
          </p>
          {e.payments.length > 0 && (
            <ul className="bills">
              {e.payments.slice(0, 4).map((p, i) => (
                <BillRow key={`${p.number}-${i}`} item={p} />
              ))}
            </ul>
          )}
        </Widget>
      ))}
    </>
  );
}

const meWidgets = [MyEvents, MeLinkInfoWidget(), MeContactWidget()];

export const eventsSite: SiteProduct = {
  id: "events",
  screens: [home, ...GENERIC_SCREENS.filter((s) => s.path !== "")],
  art: ["haveli", "garden", "palace"],
  assistant: (x) => ({
    sub: `Answers from ${shortName(x)}'s calendar and prices`,
    hello: [`${greeting(x.site.now)}. Tell me the occasion, the date and roughly how many guests, and I'll check the date and sketch a first plan from our own prices.`, "A planner checks every proposal before it reaches you, and I'll put you through to one whenever you like."],
    starters: [...x.site.suggestions.slice(0, 3).map((s, i) => ({ ask: s, icon: (["list", "cal", "wallet"] as const)[i] ?? "spark", hue: (["a", "b", "c"] as const)[i] })), { ...HINDI_STARTER, hue: "d" as const }],
    promises: [[`Uses only ${shortName(x)}'s own calendar and prices`, "shield"], ["A planner checks every proposal", "check"], ["Hands you to a person whenever you ask", "person"]],
  }),
  me: {
    body: (me: MeData) => <MeGrid x={me} widgets={meWidgets} />,
    about: ["Your event's functions and dates", "Your payments, made and due", "Who's said yes"],
  },
};
