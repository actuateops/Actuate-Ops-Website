// Message templates: every message the platform sends, per language, with
// {placeholders}. The client edits the wording in Settings. On real WhatsApp,
// messages that start a conversation (reminders, recalls, invitations) must
// also be approved by Meta as templates under the same names.

import type { Lang } from "./understand.ts";

export interface Template {
  key: string;
  label: string;
  /** Starts a conversation, so it needs a Meta-approved template on WhatsApp. */
  starts?: boolean;
  text: Partial<Record<Lang, string>> & { en: string };
}

const T = (key: string, label: string, text: Template["text"], starts = false): Template => ({ key, label, text, starts });

export const TEMPLATES: Record<string, Template[]> = {
  dental: [
    T("offer", "Offer two slots", {
      en: "Hi {name}, {dentist} has {day} at {t1} or {t2}. Which suits you? Reply 1 or 2.",
      hi: "नमस्ते {name}, {dentist} के पास {day} को {t1} या {t2} बजे समय है। आपके लिए कौन-सा ठीक है? 1 या 2 लिखें।",
      kn: "ನಮಸ್ಕಾರ {name}, {day} ರಂದು {dentist} ಅವರ ಬಳಿ {t1} ಅಥವಾ {t2} ಸಮಯ ಲಭ್ಯವಿದೆ. ನಿಮಗೆ ಯಾವುದು ಅನುಕೂಲ? 1 ಅಥವಾ 2 ಎಂದು ಉತ್ತರಿಸಿ.",
    }),
    // Starts a conversation when someone books on the website or the booking page.
    T(
      "booked",
      "Booking confirmed",
      {
        en: "Done, {name}. You're booked with {dentist} on {day} at {time}. {clinic}, {address}. Reply MOVE if you need to change it.",
        hi: "हो गया, {name}। {day} को {time} बजे {dentist} के साथ आपका समय तय है। {clinic}, {address}। बदलना हो तो MOVE लिखें।",
        kn: "ಆಯಿತು, {name}. {day} ರಂದು {time} ಕ್ಕೆ {dentist} ಅವರೊಂದಿಗೆ ನಿಮ್ಮ ಸಮಯ ನಿಗದಿಯಾಗಿದೆ. {clinic}, {address}. ಬದಲಾಯಿಸಬೇಕಾದರೆ MOVE ಎಂದು ಉತ್ತರಿಸಿ.",
      },
      true,
    ),
    // Starts a conversation when a patient cancels on their own page.
    T(
      "cancelled",
      "Appointment cancelled",
      {
        en: "Your appointment on {day} at {time} is cancelled, {name}. Message us whenever you'd like a new one.",
        hi: "{name}, {day} को {time} बजे का आपका समय रद्द कर दिया गया है। नया समय चाहिए तो हमें संदेश भेजें।",
        kn: "{name}, {day} ರಂದು {time} ಕ್ಕೆ ಇದ್ದ ನಿಮ್ಮ ಅಪಾಯಿಂಟ್ಮೆಂಟ್ ರದ್ದಾಗಿದೆ. ಹೊಸ ಸಮಯ ಬೇಕಾದಾಗ ನಮಗೆ ಸಂದೇಶ ಕಳುಹಿಸಿ.",
      },
      true,
    ),
    T("offer_one", "Offer one slot", {
      en: "Hi {name}, {dentist} is free on {day} at {t1}. Shall we book it? Reply YES, or tell us a time that suits you better.",
      hi: "नमस्ते {name}, {dentist} {day} को {t1} बजे खाली हैं। क्या यह समय बुक कर दें? YES लिखें, या कोई और समय बताएँ।",
      kn: "ನಮಸ್ಕಾರ {name}, {day} ರಂದು {t1} ಕ್ಕೆ {dentist} ಅವರು ಲಭ್ಯವಿದ್ದಾರೆ. ಬುಕ್ ಮಾಡಲೇ? YES ಎಂದು ಉತ್ತರಿಸಿ, ಅಥವಾ ನಿಮಗೆ ಅನುಕೂಲವಾದ ಸಮಯ ತಿಳಿಸಿ.",
    }),
    T("none_free", "No slot free", {
      en: "Sorry {name}, we couldn't find a free time{when}. Our front desk will message you with the nearest options.",
      hi: "माफ़ कीजिए {name}, {when} कोई समय खाली नहीं मिला। हमारी टीम आपको जल्द ही दूसरे विकल्प भेजेगी।",
    }),
    T("info", "Opening hours and address", {
      en: "Hi {name}, {clinic} is open {hours}. We're at {address}. Reply with a day and time if you'd like an appointment.",
    }),
    T("clinical", "Sent to a dentist", {
      en: "Thank you, {name}. We've passed this to {dentist}, who will call you shortly. If it's an emergency, please call {phone}.",
      hi: "धन्यवाद {name}। हमने यह {dentist} को भेज दिया है, वे जल्द ही आपको फ़ोन करेंगे। आपात स्थिति में {phone} पर कॉल करें।",
    }),
    T("handover", "A person will reply", {
      en: "Thanks, {name}. Someone from {clinic} will reply shortly.",
      hi: "धन्यवाद {name}। {clinic} से कोई जल्द ही जवाब देगा।",
      kn: "ಧನ್ಯವಾದ {name}. {clinic} ನಿಂದ ಯಾರಾದರೂ ಶೀಘ್ರದಲ್ಲೇ ಉತ್ತರಿಸುತ್ತಾರೆ.",
    }),
    T("thanks", "Confirmation thanks", { en: "Thank you, {name}. See you on {day} at {time}.", hi: "धन्यवाद {name}। {day} को {time} बजे मिलते हैं।" }),
    T(
      "reminder",
      "Day-before reminder",
      {
        en: "Hi {name}, a reminder of your appointment with {dentist} tomorrow, {day}, at {time} at {clinic}. Reply YES to confirm or MOVE to change it.",
        hi: "नमस्ते {name}, कल {day} को {time} बजे {clinic} में {dentist} के साथ आपका समय है। पक्का करने के लिए YES या बदलने के लिए MOVE लिखें।",
        kn: "ನಮಸ್ಕಾರ {name}, ನಾಳೆ {day} ರಂದು {time} ಕ್ಕೆ {clinic} ನಲ್ಲಿ {dentist} ಅವರೊಂದಿಗೆ ನಿಮ್ಮ ಅಪಾಯಿಂಟ್ಮೆಂಟ್ ಇದೆ. ಖಚಿತಪಡಿಸಲು YES, ಬದಲಾಯಿಸಲು MOVE ಎಂದು ಉತ್ತರಿಸಿ.",
      },
      true,
    ),
    T("recall", "Six-monthly recall", { en: "Hi {name}, it's been six months since your last check-up at {clinic}. Reply with a day that suits you and we'll find a time.", hi: "नमस्ते {name}, {clinic} में आपकी पिछली जाँच को छह महीने हो गए हैं। जो दिन ठीक लगे, लिखें, हम समय बता देंगे।" }, true),
    T("review", "Review request", { en: "Thank you for visiting {clinic} today, {name}. If you were happy with your care, a short review helps others find us: {link}", hi: "आज {clinic} आने के लिए धन्यवाद {name}। अगर आप हमारी सेवा से खुश हैं, तो एक छोटा रिव्यू दूसरों की मदद करेगा: {link}" }, true),
    T("aftercare", "Aftercare", { en: "Hi {name}, after today's {treatment}: avoid hot food for 2 hours and take medicines as prescribed. Message us if anything feels wrong." }, true),
    T("bill", "Bill with payment link", { en: "Hi {name}, your bill from {clinic} for {amount} is here: {link}" }, true),
    T("rx", "Prescription link", { en: "Hi {name}, your prescription from {clinic}: {link}" }, true),
    T(
      "me_link",
      "Link to their own page",
      {
        en: "Hi {name}, here's your page at {clinic}, with your visits, treatment plan, bills and prescriptions: {link} The link works for 30 days.",
        hi: "नमस्ते {name}, {clinic} में आपका पेज, जिसमें आपकी विज़िट, इलाज की योजना, बिल और पर्चे हैं: {link} यह लिंक 30 दिन तक चलेगा।",
      },
      true,
    ),
  ],
  ca: [
    T("docs_reminder", "Missing documents", {
      en: "Namaste {name}. For {period} we still need: {missing}. You can upload them here: {link}",
      hi: "नमस्ते {name}। {period} के लिए हमें अभी भी चाहिए: {missing}। आप यहाँ अपलोड कर सकते हैं: {link}",
      gu: "નમસ્તે {name}. {period} માટે અમને હજુ આ જોઈએ છે: {missing}. તમે અહીં અપલોડ કરી શકો છો: {link}",
    }, true),
    T("received", "Documents received", { en: "Thank you, {name}. We've received {count} file(s) for {period}.", hi: "धन्यवाद {name}। हमें {period} के लिए {count} फ़ाइल मिल गई हैं।", gu: "આભાર {name}. અમને {period} માટે {count} ફાઇલ મળી ગઈ છે." }),
    T("filed", "Return filed", { en: "Hi {name}, your {form} for {period} has been filed. Acknowledgement: {ack}." }, true),
    T("bill", "Invoice with payment link", { en: "Hi {name}, invoice {number} from {firm} for {amount} is here: {link}" }, true),
    T("fee_reminder", "Fee reminder", { en: "Hi {name}, a gentle reminder that invoice {number} for {amount} is due. You can pay here: {link}" }, true),
    T("handover", "A person will reply", { en: "Thank you, {name}. {firm} will get back to you shortly." }),
    T("me_link", "Link to their own page", { en: "Hi {name}, here's the page for {client} at {firm}, with what we still need, your due dates and your invoices: {link} The link works for 30 days.", hi: "नमस्ते {name}, {firm} में {client} का पेज, जिसमें बाक़ी दस्तावेज़, आपकी तारीख़ें और बिल हैं: {link} यह लिंक 30 दिन तक चलेगा।" }, true),
  ],
  events: [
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
  ],
};

/** Fills {placeholders}; missing ones become empty. Falls back to English. */
export function fill(text: string, vars: Record<string, string | number | null | undefined>): string {
  return text.replace(/\{(\w+)\}/g, (_, k: string) => (vars[k] === null || vars[k] === undefined ? "" : String(vars[k]))).replace(/\s{2,}/g, " ").trim();
}

export function render(product: string, key: string, lang: string, vars: Record<string, string | number | null | undefined>, overrides?: Record<string, Partial<Record<string, string>>>): string {
  const t = TEMPLATES[product]?.find((x) => x.key === key);
  if (!t) return "";
  const custom = overrides?.[key];
  const text = custom?.[lang] || t.text[lang as Lang] || custom?.en || t.text.en;
  return fill(text, vars);
}

const DAY: Record<string, string[]> = {
  hi: ["रविवार", "सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार"],
  kn: ["ಭಾನುವಾರ", "ಸೋಮವಾರ", "ಮಂಗಳವಾರ", "ಬುಧವಾರ", "ಗುರುವಾರ", "ಶುಕ್ರವಾರ", "ಶನಿವಾರ"],
};

/** A day name in the reply's language, with the date: "Thursday 3 Dec" or "गुरुवार 3 Dec". */
export function dayIn(lang: string, date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  const names = DAY[lang] ?? ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${names[d.getUTCDay()]} ${d.getUTCDate()} ${months[d.getUTCMonth()]}`;
}
