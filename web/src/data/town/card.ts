// DRAFT COPY: written by the agent, for the owner to correct.
//
// The team's contact cards (/card/<id>): the page people reach by scanning a
// person's QR code when they meet them, and the contact file
// (/card/<id>.vcf) its Save contact button opens. The details here feed both,
// so change them only here. The pages are noindex and left out of the sitemap.
//
// Each QR code (public/card/<id>-qr.svg) points at cardUrl(id). It is made
// once and must never change, as printed copies rely on it; see
// scripts/make-card-qr.ts. Adding a person: add them to CARDS, add their
// .vcf entry to public/_headers, then make their QR and images.
// British English, sentence case, no em dashes, no exclamation marks.
export interface CardPerson {
  /** The address: /card/<id>. Never change it once a QR is out. */
  id: string;
  first: string;
  last: string;
  /** The short title for the contact file (CEO, CTO, CMO). */
  title: string;
  /** "his" or "her", for the lines that describe the card. */
  pronoun: "his" | "her";
  /** Personal mobile, also their WhatsApp: as shown, and in the form tel: and wa.me links use. */
  phone: { display: string; digits: string };
  email: string;
  city: string;
  country: string;
  /** The About page portrait. */
  photo: { src: string; size: number };
}
export const ORG = { name: "Actuate Ops", website: "https://actuateops.com" };
// Order: as on the About page.
export const CARDS: CardPerson[] = [
  {
    id: "lokesh",
    first: "Lokesh",
    last: "Jain",
    title: "CEO",
    pronoun: "his",
    phone: { display: "+1 (650) 245-9778", digits: "16502459778" },
    email: "lokesh@actuateops.com",
    city: "San Francisco",
    country: "USA",
    photo: { src: "/images/lokesh.webp", size: 676 },
  },
  {
    id: "neelesh",
    first: "Neelesh",
    last: "Jain",
    title: "CTO",
    pronoun: "his",
    phone: { display: "+91 78929 10231", digits: "917892910231" },
    email: "neelesh@actuateops.com",
    city: "Bengaluru",
    country: "India",
    photo: { src: "/images/neelesh.webp", size: 272 },
  },
  {
    id: "twinkle",
    first: "Twinkle",
    last: "Jain",
    title: "CMO",
    pronoun: "her",
    phone: { display: "+91 78928 78026", digits: "917892878026" },
    email: "twinkle@actuateops.com",
    city: "Bengaluru",
    country: "India",
    photo: { src: "/images/twinkle.webp", size: 560 },
  },
];
export const cardPath = (id: string) => `/card/${id}`;
/** What the QR code opens. `src=qr` tells scans apart from other visits. */
export const cardUrl = (id: string) => `${ORG.website}${cardPath(id)}?src=qr`;
/** What the Share this card button sends. */
export const cardShareUrl = (id: string) => `${ORG.website}${cardPath(id)}?src=share`;
/** The contact file. Its Content-Type and file name are set in public/_headers. */
export const cardFile = (id: string) => `${cardPath(id)}.vcf`;
/** The QR code (SVG) and the phone image of it (made by scripts/make-card-qr.ts). */
export const cardQr = (id: string) => `${cardPath(id)}-qr.svg`;
export const cardImage = (id: string) => `${cardPath(id)}-card.png`;
/** One person by id (throws on a typo so pages fail at build time). */
export function card(id: string): CardPerson {
  const p = CARDS.find((c) => c.id === id);
  if (!p) throw new Error(`Unknown card: ${id}`);
  return p;
}
/** All the words on one person's card. */
export function cardWords(p: CardPerson) {
  const name = `${p.first} ${p.last}`;
  const role = `${p.title}, ${ORG.name}`;
  const address = `actuateops.com${cardPath(p.id)}`;
  const them = p.pronoun === "his" ? "him" : "her";
  return {
    name,
    meta: {
      title: `${name}, ${p.title} · ${ORG.name}`,
      description: `${name}, ${p.title} of ${ORG.name}. Save ${p.pronoun} contact to your phone, or call, WhatsApp or email ${them}.`,
      crumb: name,
    },
    eyebrow: "Contact card",
    role,
    line: `IT services, built with AI · ${p.city}, ${p.country}`,
    photoAlt: `Portrait of ${name}.`,
    phoneLabel: "Phone",
    emailLabel: "Email",
    save: "Save contact",
    saveNote: `Adds ${p.first} to your phone's contacts with ${p.pronoun} number, email and photo. Your phone asks before it saves.`,
    call: "Call",
    whatsapp: "WhatsApp",
    email: "Email",
    actionsNote: "Call and WhatsApp go to the same number. WhatsApp opens with a short hello you can change before sending.",
    whatsappText: `Hi ${p.first}, it was good to meet you.`,
    emailSubject: "Good to meet you",
    more: "See what Actuate Ops does",
    /** The words on the phone image made by scripts/make-card-qr.ts. */
    image: { scan: "Scan to save my contact", address },
    share: {
      id: "share",
      eyebrow: "In person",
      title: "Share this card",
      text: "Show this code to someone. They point their phone camera at it and tap the link to open this card.",
      qrAlt: `QR code that opens ${name}'s contact card.`,
      /** Shown only when the browser can share or copy (needs JavaScript). */
      button: "Share this card",
      buttonNote: "Opens your phone's share menu with the link to this card, for WhatsApp, Messages, AirDrop or email. Where there is no share menu, it copies the link.",
      shareTitle: `${name}, ${ORG.name}`,
      shareText: `${name}, ${p.title} of ${ORG.name}. Save ${p.pronoun} contact here:`,
      copied: "Link copied. Paste it into a message or email.",
      copyFailed: `Couldn't copy the link. It is ${address}.`,
      image: "Save the QR image",
      imageNote: "Opens the image with this code. On a phone, press and hold it, then save it to your photos.",
    },
  };
}
