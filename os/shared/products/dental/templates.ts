// Dental OS's messages: every one it sends, per language, with {placeholders}.
// The client edits the wording in Settings. Messages that start a
// conversation must also be approved by Meta as templates named os_<key>.

import { T, type Template } from "../kit.ts";

export const DENTAL_TEMPLATES: Template[] = [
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
];
