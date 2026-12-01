// Event OS's own screens, each a calm, fuller version of its home widget:
// Plan, Dates, Budget, Ideas and Portfolio.

import type { PackagesCard } from "../../../../shared/products/events/site.ts";
import { useAssistant } from "../../../site/assistant/context.tsx";
import { Icon } from "../../../site/icons.tsx";
import { Btn, KV, Steps, Widget } from "../../../site/kit.tsx";
import type { Screen, ScreenProps } from "../../../site/registry.ts";
import { shortName } from "../../../site/widgets.tsx";
import { BudgetWidget, DatesWidget, IdeasWidget, PlanWidget, PortfolioWidget } from "./widgets.tsx";

/** How a plan becomes a proposal, step by step. */
function HowItWorks(x: ScreenProps) {
  return (
    <Widget id="how" hue="b" span={5} icon="route" title="From one line to a proposal" desc={`Everything comes from ${shortName(x)}'s own calendar and price list.`}>
      <Steps
        label="From one line to a proposal"
        items={[
          { icon: "spark", when: "You", what: "Tell us the occasion, city, guests and budget" },
          { icon: "list", when: "Straight away", what: "A first plan and how the budget splits" },
          { icon: "phone", when: "Today", what: "A planner calls to talk it through" },
          { icon: "doc", when: "Then", what: "A proposal, checked by a planner" },
        ]}
      />
    </Widget>
  );
}

/** What holding a date means. */
function HoldNote(x: ScreenProps) {
  const a = useAssistant();
  return (
    <Widget
      id="hold"
      hue="d"
      span={4}
      icon="info"
      title="Holding a date"
      desc={`Pick a free day and ask us to hold it. A planner from ${shortName(x)} calls you to talk it through; the date is held once they confirm it.`}
      foot={
        <Btn size="sm" icon="spark" onClick={() => a.ask("Which dates are free?")}>
          Ask which dates are free
        </Btn>
      }
    >
      {(x.site.events?.cities.length ?? 0) > 0 && (
        <p className="w__fine">
          <Icon name="pin" className="i--xs" /> We plan events in {x.site.events!.cities.join(", ")}.
        </p>
      )}
    </Widget>
  );
}

/** The price list the budget comes from. */
function Prices(x: ScreenProps) {
  const groups: PackagesCard["groups"] = x.site.events?.packages ?? [];
  if (!groups.length) return null;
  return (
    <Widget id="prices" hue="plain" span={5} icon="tag" title="Our prices" desc="Before GST. A proposal adds it, with nothing hidden.">
      <div className="price-groups">
        {groups.map((g) => (
          <div key={g.section} className="price-group">
            <p className="price-group__k mono">{g.label}</p>
            <KV items={g.items.map((i) => [i.name, i.price_label])} />
          </div>
        ))}
      </div>
    </Widget>
  );
}

export const EVENTS_SCREENS: Screen[] = [
  {
    path: "plan",
    nav: "plan",
    grid: "flow",
    title: () => "Your plan",
    head: (x) => ({ title: "Your plan", lede: `From one line: the functions, how the budget splits and a first estimate from ${shortName(x)}'s own prices.` }),
    widgets: [PlanWidget({ id: "plan-full", span: 7, rows: 1, full: true }), HowItWorks],
    assistant: () => ({ placeholder: "Wedding in Jaipur in February, 300 guests" }),
  },
  {
    path: "dates",
    nav: "dates",
    grid: "flow",
    title: () => "Is your date free?",
    head: () => ({ title: "Is your date free?", lede: "Our calendar for the next 12 months. Crossed-out days are booked." }),
    widgets: [DatesWidget({ id: "dates-full", span: 8, rows: 1, months: 2 }), HoldNote],
  },
  {
    path: "budget",
    nav: "budget",
    grid: "flow",
    title: () => "Budget builder",
    head: () => ({ title: "Budget builder", lede: "Move the guests, the dinner price and the décor, and see what it usually costs, from our own price list." }),
    widgets: [BudgetWidget({ id: "budget-full", span: 7, rows: 1, full: true }), Prices],
  },
  {
    path: "ideas",
    nav: "ideas",
    grid: "flow",
    title: () => "Ideas",
    head: () => ({ title: "Ideas", lede: "Looks we know how to build: each with its colours and décor. Describe yours and we'll find the closest." }),
    widgets: [IdeasWidget({ id: "ideas-full", span: 7, rows: 1, full: true, count: 99 }), PortfolioWidget({ id: "ideas-folio", span: 5, count: 2 })],
  },
  {
    path: "portfolio",
    nav: "portfolio",
    grid: "flow",
    title: () => "Portfolio",
    head: (x) => ({ title: "Portfolio", lede: `Events ${shortName(x)} has planned, chosen by us to show.` }),
    widgets: [PortfolioWidget({ id: "portfolio-full", span: 12, full: true, count: 99 })],
  },
];
