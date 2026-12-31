// DRAFT COPY: written by the agent, for the owner to correct.
//
// Words for /about. The leaders' backgrounds carry over from the old site
// (data/home.ts ABOUT, live until the redesign, facts given by the owner);
// the "At Actuate Ops..." lines were agent-written there too and are
// adjusted here for the IT firm. British English, sentence case, no em
// dashes, no exclamation marks, "we" voice.
import { ABOUT as HOME_ABOUT } from "./home.ts";

export const ABOUT_META = {
  title: "About us: the people you work with · Actuate Ops",
  description:
    "Actuate Ops is a small IT firm led by Lokesh Jain (CEO), Neelesh Jain (CTO) and Twinkle Jain (CMO). The people who plan your project are the people who build it and answer your messages.",
  crumb: "About house",
};

export const ABOUT_INTRO = {
  eyebrow: "About us",
  title: HOME_ABOUT.title,
  lede: "A small team: one on the business, one on the build, one on getting the word out. No account managers in between: the people who plan your project are the people who build it and answer your messages.",
  onPageLabel: "On this page",
  onPage: [
    { label: "The team", href: "#team" },
    { label: "What we bring", href: "#bring" },
    { label: "Questions", href: "#questions" },
  ],
};

export interface Leader {
  name: string;
  initials: string;
  role: string;
  tagline: string;
  photo: string;
  alt: string;
  body: string[];
  link?: { href: string; label: string };
  /** Their contact card, /card/<id> (data/town/card.ts). */
  card: string;
}

export const TEAM = {
  id: "team",
  eyebrow: "The team",
  title: "The three people you will work with.",
  leaders: [
    {
      name: "Lokesh Jain",
      initials: "LJ",
      role: "CEO",
      tagline: "Partner at ZS · data, analytics and AI for pharma",
      photo: "/images/lokesh.webp",
      card: "lokesh",
      alt: "Portrait of Lokesh Jain.",
      body: [
        "Lokesh is a Partner at ZS, the global consulting firm, where he leads data, analytics and technology programmes for pharma and life sciences companies. His work spans cloud analytics, data warehousing and AI-driven analytics, delivered at enterprise scale and held to enterprise standards.",
        "At Actuate Ops he owns the outcome. He decides what we take on, agrees with you up front what success looks like, and holds us to it.",
      ],
    },
    {
      name: "Neelesh Jain",
      initials: "NJ",
      role: "CTO",
      tagline: "Forward deployed engineer · Amadeus, SAP",
      photo: "/images/neelesh.webp",
      card: "neelesh",
      alt: "Portrait of Neelesh Jain.",
      body: [
        "Neelesh has spent more than twelve years building enterprise software inside Amadeus and SAP, two of the companies the travel and business worlds run on. Today he leads AI workflow adoption for 20+ designers across France and India, and is PMI-certified in applying generative AI to project delivery.",
        "At Actuate Ops he designs and builds every system, from websites and apps to AI agents. He sits with your team, finds the details nobody wrote down, and makes sure a person approves anything that matters.",
      ],
    },
    {
      name: "Twinkle Jain",
      initials: "TJ",
      role: "CMO",
      tagline: "Chief Marketing Officer · 10+ years in IT",
      photo: "/images/twinkle.webp",
      card: "twinkle",
      alt: "Portrait of Twinkle Jain.",
      body: [
        "Twinkle has spent more than a decade in the IT industry, working alongside delivery teams and the clients they serve. She has seen how technology gets explained, bought and adopted, and why good work so often goes unnoticed.",
        "At Actuate Ops she leads marketing. She turns what we build into stories owners recognise, and makes sure the businesses we can help hear about us in plain language, not jargon.",
      ],
    },
  ] as Leader[],
  linkNote: "(opens in a new tab)",
  /** DRAFT COPY (agent-written): the link under each leader to their contact card. */
  cardLink: (first: string) => `Open ${first}'s contact card`,
};

/** Three facts: an even row of three, never one alone. */
export const BRING = {
  id: "bring",
  eyebrow: "What we bring",
  title: "Enterprise habits, at your size.",
  lede: "You get the delivery habits of large software companies, without the layers that usually come with them.",
  facts: [
    { value: "Business + build", label: "a CEO from global consulting, a CTO who builds and a CMO who tells the story" },
    { value: "Enterprise-grade", label: "delivery habits from ZS, Amadeus and SAP, scaled to your size" },
    { value: "Bengaluru", label: "in person nearby, remote anywhere" },
  ],
};

/** Labels on the next cues (same words as /ai-os). */
export const ABOUT_NEXT = {
  start: "Start here", // DRAFT
  next: "Next", // DRAFT
  stop: "Next stop", // DRAFT
};
