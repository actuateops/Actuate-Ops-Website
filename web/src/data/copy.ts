// All visible text for the home page lives here, separate from presentation.
//
// Style: British English, sentence case, no em dashes, no exclamation marks.

export const BRAND = {
  name: "Suvriti",
  tagline: "AI built into how your business already works",
  description:
    "Suvriti rebuilds small and mid-size businesses for the AI age. We sit with your team, find the few places AI really belongs, and build it into the tools you already use. A person approves anything that matters.",
};

/** Placeholder until the booking page exists; points at the section that explains it. */
export const BOOKING_URL = "/#book";

export const NAV = [
  { href: "/#how", label: "How it works" },
  { href: "/#examples", label: "Examples" },
  { href: "/#xray", label: "X-ray a workflow" },
];

export const HEADLINE = {
  eyebrow: "AI-first rebuilds for small and mid-size businesses",
  lead: "Your business, rebuilt for the ",
  /** Highlighted words. */
  em: "AI age",
  tail: ".",
};

export const HERO = {
  lede: "We sit with your team, find the few places AI really belongs, and build it into the tools you already use. A person approves anything that matters.",
  primary: { href: "/#xray", label: "X-ray a workflow" },
  secondary: { href: "/#sprint", label: "Apply for a founding sprint" },
  stat: {
    value: "3",
    of: "10",
    caption: "steps in a sample workflow need AI. The rest is plain software and your yes.",
  },
  where: "In person around Bengaluru, remote anywhere",
};
