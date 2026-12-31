// DRAFT COPY: written by the agent, for the owner to correct.
//
// The questions owners ask, split by page. Several answers carry over from the
// old site's FAQ (data/home.ts, live until the redesign), reworded for the
// IT firm. British English, sentence case, no em dashes, no exclamation
// marks, "we" voice. No prices, numbers, clients or guarantees.

export interface Faq {
  q: string;
  a: string;
}

/** On /how: the questions about the work itself. */
export const HOW_FAQ: Faq[] = [
  {
    q: "What does it cost?",
    a: "It depends on what we build. The Sprint ends with a plan that has dates and costs, so you know the price before you commit to the build.",
  },
  {
    q: "How long does a project take?",
    a: "The Sprint takes about two weeks. A pilot usually takes about four more, depending on its size. The plan from the Sprint gives you the dates.",
  },
  {
    q: "Can you take over a website or app we already have?",
    a: "Yes. We start by checking what you have: how it is built, how fast and safe it is, and what is worth keeping. Then we tell you honestly whether to improve it or rebuild it.",
  },
  {
    q: "Do we have to change our software?",
    a: "Not unless you want to. We usually build on what you already use, such as your accounting software, Google Sheets, WhatsApp Business or your CRM, and make those tools work together.",
  },
  {
    q: "Which AI do you use?",
    a: "Whichever fits each task. We test models on your own work, use cheaper ones where they are good enough, and you are never tied to one provider.",
  },
  {
    q: "What happens when the AI gets something wrong?",
    a: "We build for that. Uncertain or risky cases go to a person, every step is logged, and each mistake feeds the next round of fixes.",
  },
];

/** On /about: the questions about trust. */
export const ABOUT_FAQ: Faq[] = [
  {
    q: "Do you only do AI projects?",
    a: "No. Most of our work is websites, apps, marketing, design, dashboards and care. We use AI to do that work faster, and we build AI agents where they are the right answer.",
  },
  {
    q: "Will AI replace my team?",
    a: "No. It takes the copying, chasing and retyping off their plate. People keep the decisions and approve anything that matters.",
  },
  {
    q: "What about our data?",
    a: "It stays in your systems wherever possible. We agree up front what each system may read, what it may change and what it must never touch.",
  },
  {
    q: "Do you work outside Bengaluru?",
    a: "Yes. We sit with teams in person around Bengaluru and work remotely with everyone else.",
  },
];

/** Shared words for any FAQ block. */
export const FAQ_UI = {
  eyebrow: "Questions",
  howTitle: "What owners ask about the work.",
  aboutTitle: "What owners ask before they trust us.",
};
