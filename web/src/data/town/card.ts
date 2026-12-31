// DRAFT COPY: written by the agent, for the owner to correct.
//
// Neelesh's contact card (/card/neelesh): the page people reach by scanning
// the QR code when they meet him, and the contact file (/card/neelesh.vcf)
// its Save contact button opens. The details here feed both, so change them
// only here. The page is noindex and left out of the sitemap.
//
// The QR code (public/card/neelesh-qr.svg) points at CARD_URL. It is made
// once and never changes; see scripts/make-card-qr.ts.
// British English, sentence case, no em dashes, no exclamation marks.
export const CARD_PATH = "/card/neelesh";
/** What the QR code opens. `src=qr` tells scans apart from other visits. */
export const CARD_URL = `https://actuateops.com${CARD_PATH}?src=qr`;
/** What the Share this card button sends. */
export const CARD_SHARE_URL = `https://actuateops.com${CARD_PATH}?src=share`;
/** The phone image of the QR (made by scripts/make-card-qr.ts). */
export const CARD_IMAGE = `${CARD_PATH}-card.png`;
export const CARD_PERSON = {
  first: "Neelesh",
  last: "Jain",
  title: "CTO",
  org: "Actuate Ops",
  /** His personal mobile: as shown, and in the form tel: and wa.me links use. */
  phone: { display: "+91 78929 10231", digits: "917892910231" },
  email: "neelesh@actuateops.com",
  website: "https://actuateops.com",
  city: "Bengaluru",
  country: "India",
  /** The About page portrait (272 px square). */
  photo: "/images/neelesh.webp",
};
/** The contact file. Its Content-Type and file name are set in public/_headers. */
export const CARD_FILE = { href: `${CARD_PATH}.vcf` };
export const CARD_META = {
  title: "Neelesh Jain, CTO · Actuate Ops",
  description: "Neelesh Jain, CTO of Actuate Ops. Save his contact to your phone, or call, WhatsApp or email him.",
  crumb: "Neelesh Jain",
};
export const CARD_WORDS = {
  eyebrow: "Contact card",
  role: "CTO, Actuate Ops",
  line: "IT services, built with AI · Bengaluru, India",
  photoAlt: "Portrait of Neelesh Jain.",
  phoneLabel: "Phone",
  emailLabel: "Email",
  save: "Save contact",
  saveNote: "Adds Neelesh to your phone's contacts with his number, email and photo. Your phone asks before it saves.",
  call: "Call",
  whatsapp: "WhatsApp",
  email: "Email",
  actionsNote: "Call and WhatsApp go to the same number. WhatsApp opens with a short hello you can change before sending.",
  whatsappText: "Hi Neelesh, it was good to meet you.",
  emailSubject: "Good to meet you",
  more: "See what Actuate Ops does",
  /** The words on the phone image made by scripts/make-card-qr.ts. */
  image: { scan: "Scan to save my contact", address: "actuateops.com/card/neelesh" },
  share: {
    id: "share",
    eyebrow: "In person",
    title: "Share this card",
    text: "Show this code to someone. They point their phone camera at it and tap the link to open this card.",
    qrAlt: "QR code that opens Neelesh Jain's contact card.",
    /** Shown only when the browser can share or copy (needs JavaScript). */
    button: "Share this card",
    buttonNote: "Opens your phone's share menu with the link to this card, for WhatsApp, Messages, AirDrop or email. Where there is no share menu, it copies the link.",
    shareTitle: "Neelesh Jain, Actuate Ops",
    shareText: "Neelesh Jain, CTO of Actuate Ops. Save his contact here:",
    copied: "Link copied. Paste it into a message or email.",
    copyFailed: "Couldn't copy the link. It is actuateops.com/card/neelesh.",
    image: "Save the QR image",
    imageNote: "Opens the image with this code. On a phone, press and hold it, then save it to your photos.",
  },
};
