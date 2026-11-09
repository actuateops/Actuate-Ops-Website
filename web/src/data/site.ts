// Site-wide words: brand, navigation, contact.
//
// Style for every word on the site: British English, sentence case, no em
// dashes, no exclamation marks, calm and plain. Sample figures say "Sample".

export const BRAND = {
  name: "Suvriti",
  tagline: "AI built into how your business already works",
  description:
    "Suvriti rebuilds small and mid-size businesses for the AI age. We sit with your team, find the few places AI really belongs, and build it into the tools you already use. A person approves anything that matters.",
  where: "In person around Bengaluru, remote anywhere",
};

export const NAV = [
  { href: "/#how", label: "How it works" },
  { href: "/#engage", label: "Engagement" },
  { href: "/#examples", label: "Examples" },
  { href: "/#xray", label: "X-ray a workflow" },
];

/** There's no booking page yet: "Book a call" opens the form, which offers a call. */
export const CONTACT = { href: "/#apply", label: "Book a call" };
