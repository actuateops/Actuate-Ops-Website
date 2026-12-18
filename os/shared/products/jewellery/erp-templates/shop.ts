// WhatsApp messages of Jewellery OS's "shop" module, in the same form as
// ../templates.ts (keys unique across the product; mark the ones that start
// a conversation, which need Meta approval as os_<key>).
//
// Buyers on the website haven't written to the studio on WhatsApp, so every
// one of these can start a conversation and is marked as such. They go
// through the "shop" workflow (worker/queue.ts sendBatch): sent straight
// away "Within limits", drafted for a person to approve when "Assisted".
// {studio} is the studio's name, {name} the buyer's first name, {number}
// the order's number and {link} its page on the website.
import { T, type Template } from "../../kit.ts";

export const SHOP_TEMPLATES: Template[] = [
  T(
    "shop_paid",
    "Online order paid",
    {
      en: "Thank you, {name}. Your order {number} from {studio} is paid: {total}. {next} Follow it here: {link}",
      hi: "धन्यवाद {name}। {studio} से आपका ऑर्डर {number} का भुगतान हो गया है: {total}। {next} यहाँ देखें: {link}",
    },
    true,
  ),
  T(
    "shop_packed",
    "Online order packed",
    {
      en: "Hi {name}, your order {number} is checked and packed with its bill. {next}",
      hi: "नमस्ते {name}, आपका ऑर्डर {number} जाँचकर बिल के साथ पैक हो गया है। {next}",
    },
    true,
  ),
  T(
    "shop_shipped",
    "Online order shipped",
    {
      en: "Hi {name}, your order {number} is on its way, fully insured, with {courier}. Tracking number {awb}. {tracking} It needs a signature on delivery.",
      hi: "नमस्ते {name}, आपका ऑर्डर {number} {courier} से भेज दिया गया है, पूरे बीमे के साथ। ट्रैकिंग नंबर {awb}। {tracking} डिलीवरी पर हस्ताक्षर ज़रूरी है।",
    },
    true,
  ),
  T(
    "shop_ready",
    "Online order ready to collect",
    {
      en: "Hi {name}, your order {number} is ready to collect from {store}, {address}. We're open {hours}. Please bring a photo ID.",
      hi: "नमस्ते {name}, आपका ऑर्डर {number} {store}, {address} से लेने के लिए तैयार है। हम {hours} खुले हैं। कृपया फ़ोटो पहचान पत्र साथ लाएँ।",
    },
    true,
  ),
  T(
    "shop_delivered",
    "Online order delivered",
    {
      en: "Hi {name}, your order {number} has been delivered. {returns} Thank you for choosing {studio}.",
      hi: "नमस्ते {name}, आपका ऑर्डर {number} पहुँच गया है। {returns} {studio} चुनने के लिए धन्यवाद।",
    },
    true,
  ),
  T(
    "shop_collected",
    "Online order collected",
    {
      en: "Thank you, {name}. You've collected your order {number}. {returns}",
      hi: "धन्यवाद {name}। आपने अपना ऑर्डर {number} ले लिया है। {returns}",
    },
    true,
  ),
  T(
    "shop_cancelled",
    "Online order cancelled",
    {
      en: "Hi {name}, your order {number} from {studio} is cancelled. {money}",
      hi: "नमस्ते {name}, {studio} से आपका ऑर्डर {number} रद्द हो गया है। {money}",
    },
    true,
  ),
  T(
    "shop_refunded",
    "Online order refunded",
    {
      en: "Hi {name}, we've refunded {amount} for your order {number} (reference {reference}). It can take 5 to 7 working days to reach your account.",
      hi: "नमस्ते {name}, आपके ऑर्डर {number} के {amount} वापस कर दिए गए हैं (रेफ़रेंस {reference})। आपके खाते में आने में 5 से 7 कामकाजी दिन लग सकते हैं।",
    },
    true,
  ),
  T(
    "shop_return_asked",
    "Return or exchange asked for",
    {
      en: "Thank you, {name}. We have your request to {what} from order {number}. Someone from {studio} will reply within a day, before you send anything back.",
      hi: "धन्यवाद {name}। ऑर्डर {number} के लिए आपका अनुरोध ({what}) मिल गया है। कुछ भी वापस भेजने से पहले {studio} से कोई एक दिन में जवाब देगा।",
    },
    true,
  ),
  T(
    "shop_return_approved",
    "Return or exchange approved",
    {
      en: "Hi {name}, your request on order {number} is approved. {note} Please bring or send the pieces back with their box and bill.",
      hi: "नमस्ते {name}, ऑर्डर {number} पर आपका अनुरोध मान लिया गया है। {note} कृपया गहने डिब्बे और बिल के साथ वापस लाएँ या भेजें।",
    },
    true,
  ),
  T(
    "shop_return_declined",
    "Return or exchange declined",
    {
      en: "Hi {name}, we're sorry, we can't take back the pieces from order {number}. {note} Call us if you'd like to talk it over.",
      hi: "नमस्ते {name}, क्षमा करें, हम ऑर्डर {number} के गहने वापस नहीं ले सकते। {note} बात करनी हो तो हमें फ़ोन करें।",
    },
    true,
  ),
  T(
    "shop_return_received",
    "Returned pieces received",
    {
      en: "Hi {name}, the pieces from order {number} are back with us and checked. {next}",
      hi: "नमस्ते {name}, ऑर्डर {number} के गहने हमें मिल गए हैं और जाँच लिए गए हैं। {next}",
    },
    true,
  ),
  T(
    "shop_return_refunded",
    "Return refunded",
    {
      en: "Hi {name}, we've refunded {amount} for the pieces you returned from order {number} (reference {reference}). It can take 5 to 7 working days to reach your account.",
      hi: "नमस्ते {name}, ऑर्डर {number} से लौटाए गहनों के {amount} वापस कर दिए गए हैं (रेफ़रेंस {reference})। आपके खाते में आने में 5 से 7 कामकाजी दिन लग सकते हैं।",
    },
    true,
  ),
  T(
    "shop_exchanged",
    "Exchange done",
    {
      en: "Hi {name}, your exchange on order {number} is done. {note} Thank you for choosing {studio}.",
      hi: "नमस्ते {name}, ऑर्डर {number} पर आपका बदलाव हो गया है। {note} {studio} चुनने के लिए धन्यवाद।",
    },
    true,
  ),
];
