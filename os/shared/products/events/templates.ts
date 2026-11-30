// Event OS's messages: every one it sends, per language, with {placeholders}.
// The client edits the wording in Settings. Messages that start a
// conversation must also be approved by Meta as templates named os_<key>.

import { T, type Template } from "../kit.ts";

export const EVENTS_TEMPLATES: Template[] = [
  T("enquiry_ack", "Enquiry reply", {
    en: "Hi {name}, thank you for reaching out to {company}. {details}We'd love to help. Could you share the date, city and roughly how many guests?",
    hi: "नमस्ते {name}, {company} से संपर्क करने के लिए धन्यवाद। {details}हम ज़रूर मदद करेंगे। कृपया तारीख़, शहर और मेहमानों की लगभग संख्या बताएँ।",
  }),
  T("enquiry_known", "Enquiry reply (details known)", { en: "Hi {name}, thank you for reaching out to {company} about your {event} on {date}. One of our planners will call you today to talk it through." }),
  T("rsvp_invite", "RSVP invitation", { en: "Namaste {name}. You're invited to {event} on {date} at {venue}. Please reply YES or NO, and how many of you are coming. Your pass: {link}" }, true),
  T("rsvp_yes", "RSVP: coming", { en: "Wonderful, {name}. We've noted {pax} for {event}. Your entry pass: {link}", hi: "बहुत बढ़िया {name}। {event} के लिए {pax} लोगों का नाम लिख लिया है। आपका पास: {link}" }),
  T("rsvp_no", "RSVP: not coming", { en: "Thank you for letting us know, {name}. You'll be missed at {event}." }),
  T("rsvp_maybe", "RSVP: maybe", { en: "Thank you, {name}. We've noted you as a maybe for {event}. Just reply YES when you know." }),
  T("bill", "Invoice with payment link", { en: "Hi {name}, invoice {number} from {company} for {amount} is here: {link}" }, true),
  T("payment_reminder", "Payment milestone", { en: "Hi {name}, the next payment for {event} of {amount} is due on {date}. Pay here: {link}" }, true),
  T("proposal", "Proposal link", { en: "Hi {name}, here's our proposal for {event}: {link}. Happy to talk it through." }, true),
  T("handover", "A person will reply", { en: "Thank you, {name}. Someone from {company} will reply shortly." }),
  T("me_link", "Link to their own page", { en: "Hi {name}, here's your event page from {company}, with your dates, payments and RSVPs: {link} The link works for 30 days." }, true),
];
