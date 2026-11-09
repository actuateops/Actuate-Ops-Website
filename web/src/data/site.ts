// Site-wide words: brand, navigation, contact.
//
// Style for every word on the site: British English, sentence case, no em
// dashes, no exclamation marks, calm and plain. Sample figures say "Sample".

export const BRAND = {
  name: "Suvriti",
  /** Sanskrit: su (good) + vritti (way of working). */
  meaning: "Suvriti means “a good way of working”.",
  tagline: "The right AI, in the right places",
  description:
    "Suvriti brings AI into small and mid-size businesses the careful way. We sit with your team, find the few places AI really belongs, and build it into the tools you already use. A person approves anything that matters.",
  where: "In person around Bengaluru, remote anywhere",
  email: "suvriti.com@gmail.com",
  city: "Bengaluru, India",
};

export const NAV = [
  { href: "/#how", label: "How it works" },
  { href: "/#ways", label: "Ways to work" },
  { href: "/#examples", label: "Examples" },
  { href: "/#about", label: "About" },
];

/** The one main action everywhere: a short message to start a conversation. */
export const CONTACT = { href: "/#talk", label: "Talk to us" };

/**
 * The workflow X-ray is built (worker/xray.ts) but not live yet. While this
 * is false the section shows a finished example and "Coming soon" instead of
 * the form. Set it to true once the model is chosen and switched on.
 */
export const XRAY_LIVE_ON_SITE = false;
