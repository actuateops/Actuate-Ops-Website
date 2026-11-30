// OB/GYN OS's messages: every one it sends, per language, with
// {placeholders}. The client edits the wording in Settings. Messages that
// start a conversation (marked) must also be approved by Meta as templates
// named os_<key>. The clinic core sends "booked", "cancelled", "reminder",
// "recall", "review" and "rx"; shared code sends "handover", "bill" and
// "me_link". {doctor} is the doctor's name, {clinic} the clinic's.
//
// Discretion: a message that starts a conversation can be read by anyone
// who picks up her phone, so it never names a test, a scan, a pregnancy or
// a condition. It says when and where, or that her page has something new.

import { T, type Template } from "../kit.ts";

export const OBGYN_TEMPLATES: Template[] = [
  // Replies, inside a conversation she started.
  T("offer", "Offer two times", {
    en: "Hi {name}, {doctor} has {day} at {t1} or {t2}. Which suits you? Reply 1 or 2.",
    hi: "नमस्ते {name}, {doctor} के पास {day} को {t1} या {t2} बजे समय है। आपके लिए कौन-सा ठीक है? 1 या 2 लिखें।",
  }),
  T("offer_one", "Offer one time", {
    en: "Hi {name}, {doctor} is free on {day} at {t1}. Shall we book it? Reply YES, or tell us a time that suits you better.",
    hi: "नमस्ते {name}, {doctor} {day} को {t1} बजे खाली हैं। क्या यह समय बुक कर दें? YES लिखें, या कोई और समय बताएँ।",
  }),
  T("offer_other", "Offer times on another day", {
    en: "Hi {name}, {why} The nearest times with {doctor} are {day} at {t1} or {t2}. Which suits you? Reply 1 or 2.",
    hi: "नमस्ते {name}, {why} {doctor} के साथ सबसे नज़दीकी समय {day} को {t1} या {t2} बजे है। 1 या 2 लिखें।",
  }),
  T("none_free", "No time free", {
    en: "Sorry {name}, we couldn't find a free time{when}. The front desk will message you with the nearest options.",
    hi: "माफ़ कीजिए {name}, {when} कोई समय खाली नहीं मिला। हमारी टीम आपको जल्द ही दूसरे विकल्प भेजेगी।",
  }),
  T("thanks", "Confirmation thanks", { en: "Thank you, {name}. See you on {day} at {time}.", hi: "धन्यवाद {name}। {day} को {time} बजे मिलते हैं।" }),
  T("info", "Opening hours and address", {
    en: "Hi {name}, {clinic} is open {hours}. The labour room is open 24 hours for emergencies. We're at {address}. Reply with a day and time if you'd like an appointment.",
    hi: "नमस्ते {name}, {clinic} का समय: {hours}। इमरजेंसी के लिए लेबर रूम 24 घंटे खुला है। पता: {address}। अपॉइंटमेंट चाहिए तो दिन और समय लिखें।",
  }),
  T("danger", "Danger signs: call now", {
    en: "{name}, please call us now on {phone}. This needs a doctor straight away, not a message. The labour room is open 24 hours: if you can't get through, come straight in, or call 108 for an ambulance.",
    hi: "{name}, कृपया अभी {phone} पर फ़ोन करें। इसके लिए तुरंत डॉक्टर से बात ज़रूरी है, संदेश से नहीं। लेबर रूम 24 घंटे खुला है: फ़ोन न लगे तो सीधे आ जाइए, या एम्बुलेंस के लिए 108 पर फ़ोन करें।",
  }),
  T("pcpndt", "The baby's sex: the law", {
    en: "{name}, that's the one thing nobody at {clinic} can help with: Indian law, the PCPNDT Act, doesn't allow anyone to find out or tell a baby's sex before birth. Everything else, gladly: how your baby is growing, what each scan checks and what comes next.",
    hi: "{name}, यह एक बात {clinic} में कोई नहीं बता सकता: भारत का क़ानून (PCPNDT Act) जन्म से पहले बच्चे का लिंग जाँचने या बताने की अनुमति नहीं देता। बाक़ी सब कुछ ख़ुशी से: बच्चा कैसे बढ़ रहा है, हर स्कैन में क्या देखा जाता है और आगे क्या है।",
  }),
  T("week", "Her week and due date", {
    en: "{name}, you're {weeks} today, and your due date is {due}. {next}",
    hi: "{name}, आज आप {weeks} की हैं, और आपकी डिलीवरी की तारीख़ {due} है। {next}",
  }),
  T("report_ready", "A report is ready", {
    en: "{name}, your {what} from {date} is ready. You can collect a copy from the desk, and {doctor} will go through it with you at your next visit.",
    hi: "{name}, {date} की आपकी {what} तैयार है। आप डेस्क से कॉपी ले सकती हैं, और अगली विज़िट पर {doctor} आपको समझा देंगे।",
  }),
  T("report_waiting", "A report isn't ready yet", {
    en: "{name}, your {what} from {date} isn't ready yet. The desk will message you as soon as it is.",
    hi: "{name}, {date} की आपकी {what} अभी तैयार नहीं है। तैयार होते ही डेस्क आपको बता देगी।",
  }),
  T("report_doctor", "A report the doctor goes through", {
    en: "{name}, {doctor} goes through this result with you in person. Someone from {clinic} will call you to fix a time.",
    hi: "{name}, यह रिपोर्ट {doctor} आपको ख़ुद समझाएँगे। {clinic} से कोई आपको समय तय करने के लिए फ़ोन करेगा।",
  }),
  T("clinical", "Sent to a doctor", {
    en: "Thank you, {name}. We've passed this to {doctor}, who will call you. If it's urgent, call us on {phone}: the labour room is open 24 hours.",
    hi: "धन्यवाद {name}। हमने यह {doctor} को भेज दिया है, वे आपको फ़ोन करेंगे। ज़रूरी हो तो {phone} पर फ़ोन करें: लेबर रूम 24 घंटे खुला है।",
  }),
  T("handover", "A person will reply", {
    en: "Thanks, {name}. Someone from {clinic} will reply shortly.",
    hi: "धन्यवाद {name}। {clinic} से कोई जल्द ही जवाब देगा।",
    mr: "धन्यवाद {name}. {clinic} मधून कोणीतरी लवकरच उत्तर देईल.",
  }),

  // Messages that start a conversation: templates on WhatsApp, and discreet.
  T(
    "booked",
    "Booking confirmed",
    {
      en: "Done, {name}. You're booked with {doctor} on {day} at {time}. {clinic}, {address}. Reply MOVE if you need to change it.",
      hi: "हो गया, {name}। {day} को {time} बजे {doctor} के साथ आपका समय तय है। {clinic}, {address}। बदलना हो तो MOVE लिखें।",
      mr: "झाले, {name}. {day} रोजी {time} वाजता {doctor} यांच्याकडे तुमची वेळ ठरली आहे. {clinic}, {address}. बदलायची असल्यास MOVE असे लिहा.",
    },
    true,
  ),
  T(
    "cancelled",
    "Appointment cancelled",
    {
      en: "Your appointment on {day} at {time} is cancelled, {name}. Message us whenever you'd like a new one.",
      hi: "{name}, {day} को {time} बजे का आपका समय रद्द कर दिया गया है। नया समय चाहिए तो हमें संदेश भेजें।",
      mr: "{name}, {day} रोजी {time} वाजताची तुमची वेळ रद्द झाली आहे. नवीन वेळ हवी असेल तेव्हा आम्हाला संदेश पाठवा.",
    },
    true,
  ),
  T(
    "reminder",
    "Day-before reminder",
    {
      en: "Hi {name}, your appointment with {doctor} at {clinic} is tomorrow, {day}, at {time}. Reply YES to confirm or MOVE to change it.",
      hi: "नमस्ते {name}, {clinic} में {doctor} के साथ आपका समय कल, {day} को {time} बजे है। पक्का करने के लिए YES या बदलने के लिए MOVE लिखें।",
      mr: "नमस्कार {name}, {clinic} येथे {doctor} यांच्याकडे तुमची वेळ उद्या, {day} रोजी {time} वाजता आहे. निश्चित करण्यासाठी YES किंवा बदलण्यासाठी MOVE असे उत्तर द्या.",
    },
    true,
  ),
  T(
    "recall",
    "Check-up recall",
    {
      en: "Hi {name}, it's time for your next check-up at {clinic}. Reply with a day that suits you and we'll find a time.",
      hi: "नमस्ते {name}, {clinic} में आपकी अगली जाँच का समय हो गया है। जो दिन ठीक लगे, लिखें, हम समय बता देंगे।",
      mr: "नमस्कार {name}, {clinic} येथे तुमच्या पुढच्या तपासणीची वेळ झाली आहे. तुम्हाला सोयीचा दिवस कळवा, आम्ही वेळ शोधून देऊ.",
    },
    true,
  ),
  T(
    "step_due",
    "Next appointment due (from the schedule)",
    {
      en: "Hi {name}, it's time to book your next appointment at {clinic}. Reply with a day that suits you, or call us on {phone}.",
      hi: "नमस्ते {name}, {clinic} में अपना अगला समय बुक करने का वक़्त हो गया है। जो दिन ठीक लगे, लिखें, या {phone} पर फ़ोन करें।",
      mr: "नमस्कार {name}, {clinic} येथे तुमची पुढची वेळ ठरवण्याची वेळ झाली आहे. तुम्हाला सोयीचा दिवस कळवा, किंवा {phone} वर फोन करा.",
    },
    true,
  ),
  T(
    "vaccine_due",
    "Vaccine due (from the schedule)",
    {
      en: "Hi {name}, you're due for a short appointment at {clinic} in the next few weeks. Reply with a day that suits you and we'll find a time.",
      hi: "नमस्ते {name}, अगले कुछ हफ़्तों में {clinic} में आपका एक छोटा-सा समय तय करना है। जो दिन ठीक लगे, लिखें, हम समय बता देंगे।",
      mr: "नमस्कार {name}, येत्या काही आठवड्यांत {clinic} येथे तुमची एक छोटी वेळ ठरवायची आहे. तुम्हाला सोयीचा दिवस कळवा, आम्ही वेळ शोधून देऊ.",
    },
    true,
  ),
  T(
    "postnatal_due",
    "Check-up after the birth",
    {
      en: "Hi {name}, it's time for your check-up with {doctor} at {clinic}. Reply with a day that suits you and we'll find a time.",
      hi: "नमस्ते {name}, {clinic} में {doctor} के साथ आपकी जाँच का समय हो गया है। जो दिन ठीक लगे, लिखें, हम समय बता देंगे।",
      mr: "नमस्कार {name}, {clinic} येथे {doctor} यांच्याकडे तुमच्या तपासणीची वेळ झाली आहे. तुम्हाला सोयीचा दिवस कळवा, आम्ही वेळ शोधून देऊ.",
    },
    true,
  ),
  T(
    "screening_due",
    "Screening recall",
    {
      en: "Hi {name}, it's time for your routine check-up at {clinic}. Reply with a day that suits you and we'll find a time.",
      hi: "नमस्ते {name}, {clinic} में आपकी नियमित जाँच का समय हो गया है। जो दिन ठीक लगे, लिखें, हम समय बता देंगे।",
      mr: "नमस्कार {name}, {clinic} येथे तुमच्या नेहमीच्या तपासणीची वेळ झाली आहे. तुम्हाला सोयीचा दिवस कळवा, आम्ही वेळ शोधून देऊ.",
    },
    true,
  ),
  T(
    "weekly_note",
    "Week-by-week note (she asked for them)",
    {
      en: "Hi {name}, this week's note from {clinic} is on your page: {link}",
      hi: "नमस्ते {name}, {clinic} की इस हफ़्ते की जानकारी आपके पेज पर है: {link}",
      mr: "नमस्कार {name}, {clinic} कडून या आठवड्याची माहिती तुमच्या पेजवर आहे: {link}",
    },
    true,
  ),
  T(
    "review",
    "Review request",
    { en: "Thank you for visiting {clinic} today, {name}. If you were happy with your care, a short review helps others find us: {link}", hi: "आज {clinic} आने के लिए धन्यवाद {name}। अगर आप हमारी सेवा से ख़ुश हैं, तो एक छोटा रिव्यू दूसरों की मदद करेगा: {link}" },
    true,
  ),
  T("bill", "Bill with payment link", { en: "Hi {name}, your bill from {clinic} for {amount} is here: {link}", hi: "नमस्ते {name}, {clinic} का {amount} का आपका बिल: {link}" }, true),
  T("rx", "Prescription link", { en: "Hi {name}, your prescription from {clinic}: {link}", hi: "नमस्ते {name}, {clinic} से आपका पर्चा: {link}" }, true),
  T(
    "me_link",
    "Link to their own page",
    {
      en: "Hi {name}, here's your page at {clinic}, with your visits, bills and prescriptions: {link} It opens with your date of birth, and the link works for 30 days.",
      hi: "नमस्ते {name}, {clinic} में आपका पेज, जिसमें आपकी विज़िट, बिल और पर्चे हैं: {link} यह आपकी जन्मतिथि से खुलता है, और लिंक 30 दिन तक चलेगा।",
      mr: "नमस्कार {name}, {clinic} येथील तुमचे पेज, तुमच्या भेटी, बिले आणि प्रिस्क्रिप्शनसह: {link} ते तुमच्या जन्मतारखेने उघडते, आणि हा लिंक 30 दिवस चालेल.",
    },
    true,
  ),
];

/** Words a message that starts a conversation must never contain (tests run every such template against it). */
export const INDISCREET = /\b(scans?|ultrasound|sonograph\w*|tests?|reports?|results?|pregnan\w*|baby|babies|deliver\w*|(?<!date of )birth|vaccin\w*|tdap|pap|hpv|smear|antenatal|postnatal|labour|caesarean|miscarriage|pcos|fertility|menopause|contracepti\w*|weeks? \d+|trimester)\b|स्कैन|गर्भ|प्रेग्नेंसी|डिलीवरी|टीका|वैक्सीन|रिपोर्ट|बच्चा|प्रसव/i;
