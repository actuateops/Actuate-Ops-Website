// Brand facts shared by every page: name, where we work, email, WhatsApp.
// The town site re-exports these from data/town/site.ts.
//
// Style for every word on the site: British English, sentence case, no em
// dashes, no exclamation marks, calm and plain. Sample figures say "Sample".
export const BRAND = {
  name: "Actuate Ops",
  where: "In person around Bengaluru, remote anywhere",
  email: "info@actuateops.com",
  /** WhatsApp Business: the number as shown, and in the form wa.me links use. */
  whatsapp: { display: "+91 78929 10231", digits: "917892910231" },
};
/**
 * WhatsApp: a second way to start the conversation, next to the form. Every
 * link opens WhatsApp with a first message the visitor can edit before sending.
 */
export const WHATSAPP = {
  label: "WhatsApp us",
  text: "Hi Actuate Ops, I'd like to talk about a project for my business.",
  note: "Opens WhatsApp with a first message written for you. Add a line about what you need and send.",
};
/** A wa.me link that opens a chat with a message ready to edit. */
export const whatsappHref = (text: string = WHATSAPP.text) =>
  `https://wa.me/${BRAND.whatsapp.digits}?text=${encodeURIComponent(text)}`;
