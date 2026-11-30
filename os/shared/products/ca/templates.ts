// CA OS's messages: every one it sends, per language, with {placeholders}.
// The client edits the wording in Settings. Messages that start a
// conversation must also be approved by Meta as templates named os_<key>.

import { T, type Template } from "../kit.ts";

export const CA_TEMPLATES: Template[] = [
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
];
