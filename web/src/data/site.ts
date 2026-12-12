// Site-wide words: brand, navigation, contact.
//
// Style for every word on the site: British English, sentence case, no em
// dashes, no exclamation marks, calm and plain. Sample figures say "Sample".

export const BRAND = {
  name: "Actuate Ops",
  /** One line on the name, shown in the About section and the footer. */
  meaning: "Actuate Ops puts the right AI to work in the way your business runs day to day.",
  tagline: "The right AI, in the right places",
  description:
    "Actuate Ops brings AI into small and mid-size businesses the careful way. We sit with your team, find the few places AI really belongs, and build it into the tools you already use. A person approves anything that matters.",
  where: "In person around Bengaluru, remote anywhere",
  email: "suvriti.com@gmail.com",
  city: "Bengaluru, India",
  /** WhatsApp Business: the number as shown, and in the form wa.me links use. */
  whatsapp: { display: "+91 78929 10231", digits: "917892910231" },
};

/**
 * WhatsApp: a second way to start the conversation, next to the form. Every
 * link opens WhatsApp with a first message the visitor can edit before sending.
 */
export const WHATSAPP = {
  label: "WhatsApp us",
  text: "Hi Actuate Ops, I'd like to talk about a workflow in my business.",
  note: "Opens WhatsApp with a first message written for you. Add a line about the task and send.",
};

/** A wa.me link that opens a chat with a message ready to edit. */
export const whatsappHref = (text: string = WHATSAPP.text) =>
  `https://wa.me/${BRAND.whatsapp.digits}?text=${encodeURIComponent(text)}`;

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
