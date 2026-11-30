// The screens and menu every site gets unless its product gives its own:
// Home, Visit us, About, Questions and Your page, built from the generic
// widgets. Products reuse them (GENERIC_SCREENS, homeHead, the widgets)
// and add theirs. Also what the assistant says on a site that leaves it out.

import { formatDate } from "../../shared/dates.ts";
import { Icon } from "./icons.tsx";
import type { AssistantCopy, NavItem, Screen, ScreenHead, SiteData, Starter } from "./registry.ts";
import { AboutWidget, AskWidget, FaqWidget, FindUsWidget, greeting, HighlightsWidget, HoursWidget, MeLinkWidget, PhotosWidget, QuestionsWidget, shortName, SocialsWidget, TodayWidget, WhatsOnItWidget, YourPageWidget } from "./widgets.tsx";

/** The home screen's head: the date and whether it's open now, a greeting, and the owner's headline. */
export function homeHead(x: SiteData): ScreenHead {
  const s = x.product.hours(x.site)?.status[0];
  const date = formatDate(x.site.today, { weekday: true, noYear: true, long: true });
  return {
    kicker: (
      <>
        <span>{date}</span>
        {s && (
          <>
            <span className="sep" aria-hidden="true" />
            <span className={s.open ? "live" : "closed"}>{[s.now, s.more?.replace(/^\w/, (c) => c.toLowerCase())].filter(Boolean).join(", ")}</span>
          </>
        )}
      </>
    ),
    title: greeting(x.site.now),
    lede: x.site.site.headline || undefined,
  };
}

/** The browser tab on the home screen: the brand and its place. */
export const homeTitle = (x: SiteData) => [x.site.brand.name, x.product.place(x.site)].filter(Boolean).join(", ");

export const GENERIC_NAV: NavItem[] = [
  { id: "home", label: "Home", icon: "home", to: "" },
  { id: "ask", label: "Ask", icon: "chat", ask: true },
  { id: "visit", label: "Visit us", icon: "pin", to: "visit" },
  { id: "about", label: "About", icon: "heart", to: "about" },
  { id: "questions", label: "Questions", icon: "list", to: "questions" },
  { id: "me", label: "Your page", icon: "user", to: "your-page" },
];

export const GENERIC_TABS = ["home", "ask", "visit", "me"];

export const homeScreen: Screen = {
  path: "",
  nav: "home",
  title: homeTitle,
  head: homeHead,
  widgets: [AskWidget(), TodayWidget(), AboutWidget(), FaqWidget(), PhotosWidget(), HighlightsWidget(), YourPageWidget()],
};

export const visitScreen: Screen = {
  path: "visit",
  nav: "visit",
  grid: "flow",
  title: () => "Visit us",
  head: (x) => ({ title: "Visit us", lede: x.site.contact.address || undefined }),
  widgets: [HoursWidget({ span: 6, rows: 2 }), FindUsWidget({ span: 6, hue: "d", rows: 1 }), PhotosWidget({ span: 6, rows: 1, count: 2, id: "visit-photos" })],
};

export const aboutScreen: Screen = {
  path: "about",
  nav: "about",
  grid: "flow",
  title: (x) => `About ${shortName(x)}`,
  head: (x) => ({ title: `About ${shortName(x)}`, lede: x.site.site.intro || undefined }),
  widgets: [AboutWidget({ full: true, span: 7, rows: 2, id: "about-full" }), PhotosWidget({ span: 5, rows: 2, count: 4, title: "Photos", id: "about-photos" }), HighlightsWidget({ span: 7, link: false, id: "about-highlights" }), SocialsWidget({ span: 5 })],
};

export const questionsScreen: Screen = {
  path: "questions",
  nav: "questions",
  grid: "flow",
  title: () => "Questions and answers",
  head: (x) => ({ title: "Questions and answers", lede: `From ${shortName(x)}. For anything else, ask the assistant.` }),
  widgets: [QuestionsWidget()],
};

export const yourPageScreen: Screen = {
  path: "your-page",
  nav: "me",
  grid: "flow",
  title: () => "Your page",
  head: () => ({
    kicker: (
      <>
        <Icon name="lock" className="i--xs" />
        <span>Private, from a link on WhatsApp</span>
      </>
    ),
    title: "Your own page",
    lede: "Your records with us on one page, opened from a link we send to your WhatsApp.",
  }),
  widgets: [MeLinkWidget(), WhatsOnItWidget()],
};

export const GENERIC_SCREENS: Screen[] = [homeScreen, visitScreen, aboutScreen, questionsScreen, yourPageScreen];

/** A screen for an address the site doesn't have. */
export const notFoundScreen: Screen = {
  path: "*",
  nav: "",
  grid: "flow",
  title: () => "Page not found",
  head: () => ({ title: "This page isn't here", lede: "The address may have changed. Start from the home screen, or ask the assistant." }),
  widgets: [],
};

/** Hindi as a starter: switches the conversation, and the mic, to Hindi. */
export const HINDI_STARTER: Starter = { ask: "हिंदी में बात करें", desc: "Talk in Hindi", icon: "globe", lang: "hi", hindi: true };

/** What the assistant says and offers when the product leaves it out. */
export function genericCopy(x: SiteData): AssistantCopy {
  const short = shortName(x);
  const icons = ["spark", "clock", "tag"] as const;
  return {
    sub: `Answers from ${short}'s own information`,
    hello: [`${greeting(x.site.now)}. Ask me about ${short}: when we're open, where to find us, or what we do.`, "I answer only from what's written here, and I'll put you through to a person whenever you like."],
    starters: [...x.site.suggestions.slice(0, 3).map((s, i): Starter => ({ ask: s, icon: icons[i] ?? "spark" })), HINDI_STARTER],
    promises: [`Uses only ${short}'s own information`, ["Tells you when it can't answer", "info"], "Hands you to a person whenever you ask"],
    placeholder: "Ask anything",
  };
}

/** On someone's own page: answers from their records only. */
export function meCopy(x: SiteData, firstName: string, suggestions: string[]): AssistantCopy {
  const short = shortName(x);
  return {
    sub: `Answers from your records at ${short}`,
    hello: [`Hello ${firstName}. Ask me about anything on this page, in your own words.`, "I answer only from your own records here, and I'll put you through to a person whenever you like."],
    starters: suggestions.slice(0, 4).map((s, i): Starter => ({ ask: s, icon: (["cal", "bill", "doc", "spark"] as const)[i] ?? "spark" })),
    promises: [["Only your own records, nobody else's", "lock"], ["Opened from the link sent to your WhatsApp", "wa"], "Hands you to a person whenever you ask"],
    placeholder: "Ask about your own records",
  };
}
