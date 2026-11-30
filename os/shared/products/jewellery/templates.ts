// Jewellery OS's messages: every one it sends, per language, with
// {placeholders}. The client edits the wording in Settings. Messages that
// start a conversation (marked) must also be approved by Meta as templates
// named os_<key>. Shared code sends "handover", "bill" and "me_link".
// {studio} is the studio's name.

import { T, type Template } from "../kit.ts";

export const JEWELLERY_TEMPLATES: Template[] = [
  T("handover", "A person will reply", { en: "Thank you, {name}. Someone from {studio} will reply shortly.", hi: "धन्यवाद {name}। {studio} से कोई जल्द ही जवाब देगा।" }),
  T("rates_today", "Today's rates", {
    en: "Today's rates at {studio}, a gram: {rates}. The studio sets them each morning.",
    hi: "{studio} में आज का भाव, एक ग्राम का: {rates}। भाव हर सुबह तय होता है।",
  }),
  T("rates_pending", "Today's rates aren't set yet", {
    en: "Good morning, {name}. Today's rates aren't set yet. Someone from {studio} will send them shortly.",
    hi: "नमस्ते {name}। आज का भाव अभी तय नहीं हुआ है। {studio} से कोई जल्द ही भेजेगा।",
  }),
  T("price_quote", "A price at today's rate", {
    en: "{intro}: {lines}, and GST of {gst}. About {total}. The final price depends on the exact weight and design.{range}",
    hi: "{intro}: {lines}, और जीएसटी {gst}। लगभग {total}। आख़िरी क़ीमत असली वज़न और डिज़ाइन पर निर्भर करेगी।{range}",
  }),
  T("price_ask", "Asking for the weight and purity", {
    en: "Happy to price it, {name}. Tell us the weight and the purity, for example \"10 g 22K chain\", and we'll work it out at today's rate.",
    hi: "ज़रूर {name}। वज़न और कैरेट बताइए, जैसे \"10 ग्राम 22 कैरेट चेन\", हम आज के भाव से क़ीमत बता देंगे।",
  }),
  T("order_status", "Where an order is", {
    en: "Hi {name}, your {title} ({number}) is at the {stage} stage{since}. It's due on {due}.{next}",
    hi: "नमस्ते {name}, आपका {title} ({number}) अभी {stage} के चरण में है{since}। यह {due} तक तैयार होगा।{next}",
  }),
  T("order_ready_now", "An order is ready (they asked)", {
    en: "Hi {name}, yes: your {title} ({number}) is ready to collect. We're open {hours}.{balance}",
    hi: "नमस्ते {name}, जी हाँ: आपका {title} ({number}) तैयार है, आकर ले जाइए। हम {hours} खुले हैं।{balance}",
  }),
  T("repair_status", "Where a repair is", {
    en: "Hi {name}, your {item} ({number}) {status}.",
    hi: "नमस्ते {name}, आपका {item} ({number}) {status}।",
  }),
  T("design_ack", "A design enquiry", {
    en: "Thank you, {name}. {studio} can design and make pieces like this.{seen} To start a brief, tell us {ask}. Or book a design consultation, in the studio or on a video call.",
    hi: "धन्यवाद {name}। {studio} ऐसे गहने डिज़ाइन करके बनाता है।{seen} शुरू करने के लिए {ask} बताइए। या डिज़ाइन पर बात करने के लिए समय बुक कीजिए, स्टूडियो में या वीडियो कॉल पर।",
  }),
  T("consult_offer", "Offer two consultation times", {
    en: "Hi {name}, {host} can meet you {where} on {day} at {t1} or {t2}. Which suits you? Reply 1 or 2.",
    hi: "नमस्ते {name}, आप {host} से {day} को {t1} या {t2} बजे मिल सकते हैं ({where})। कौन-सा समय ठीक है? 1 या 2 लिखें।",
  }),
  T("consult_offer_one", "Offer one consultation time", {
    en: "Hi {name}, {host} can meet you {where} on {day} at {t1}. Shall we book it? Reply YES, or tell us a time that suits you better.",
    hi: "नमस्ते {name}, आप {host} से {day} को {t1} बजे मिल सकते हैं ({where})। बुक कर दें? YES लिखें, या कोई और समय बताएँ।",
  }),
  T("consult_none", "No consultation time free", {
    en: "Sorry {name}, there's no consultation time free{when}. Someone from {studio} will message you with the nearest times.",
    hi: "माफ़ कीजिए {name}, {when} कोई समय ख़ाली नहीं है। {studio} से कोई आपको पास के समय भेजेगा।",
  }),
  T(
    "consult_booked",
    "Consultation booked",
    {
      en: "Done, {name}. Your design consultation with {host} is on {day} at {time}, {where}. Bring photos of anything you like. {studio}, {address}.",
      hi: "हो गया, {name}। {host} के साथ आपकी डिज़ाइन पर बात {day} को {time} बजे है, {where}। जो डिज़ाइन पसंद हों, उनकी फ़ोटो साथ लाइए। {studio}, {address}।",
    },
    true,
  ),
  T("oldgold_info", "How old gold exchange works", {
    en: "We test old gold free, in front of you. It's valued at today's rate for the purity it tests at, less {deduction}% for melting: today that's about {g22} a gram for 22K and {g18} for 18K.{estimate} Bring it in, {open}.",
    hi: "हम पुराना सोना आपके सामने मुफ़्त में जाँचते हैं। जाँच में जो कैरेट निकले, उस कैरेट के आज के भाव से क़ीमत लगती है, पिघलाने के {deduction}% कम करके: आज 22 कैरेट का लगभग {g22} और 18 कैरेट का {g18} एक ग्राम।{estimate} {open} लेकर आइए।",
  }),
  T("ring_help", "Ring size help", {
    en: "Two easy ways at home: measure across the inside of a ring that fits you, in millimetres, or wrap a strip of paper round your finger, mark where it meets and measure the length. Send us the number and we'll tell you the size. In the studio we measure it free.{match}",
    hi: "घर पर दो आसान तरीक़े: जो अंगूठी ठीक आती हो, उसके अंदर की चौड़ाई मिलीमीटर में नापें, या उंगली पर काग़ज़ की पट्टी लपेटकर जहाँ मिले वहाँ निशान लगाएँ और लंबाई नापें। नाप भेजिए, हम साइज़ बता देंगे। स्टूडियो में नाप मुफ़्त है।{match}",
  }),
  T("hallmark_info", "Hallmarks and HUID", {
    en: "Every gold piece from {studio} carries a BIS hallmark with a six-character HUID. To check one, open the BIS CARE app, choose Verify HUID and type the code: it shows the purity and the hallmarking centre.",
    hi: "{studio} के हर सोने के गहने पर BIS हॉलमार्क और छह अक्षरों का HUID होता है। जाँचने के लिए BIS CARE ऐप खोलें, Verify HUID चुनें और कोड लिखें: उसमें कैरेट और हॉलमार्किंग सेंटर दिखेगा।",
  }),
  T("hours_info", "Opening hours and address", {
    en: "{studio} is open {hours}. We're at {address}. Design consultations are by appointment, in the studio or on a video call.",
    hi: "{studio} {hours} खुला रहता है। पता: {address}। डिज़ाइन पर बात अपॉइंटमेंट से होती है, स्टूडियो में या वीडियो कॉल पर।",
  }),
  T("rules_info", "PAN and cash on large bills", {
    en: "Bills above {pan_limit} need your PAN, or Form 60 if you don't have one. And we can't take {cash_limit} or more in cash on one bill: pay the rest by UPI, card or bank transfer.",
    hi: "{pan_limit} से ज़्यादा के बिल पर आपका पैन चाहिए, या पैन न हो तो फ़ॉर्म 60। एक बिल पर {cash_limit} या उससे ज़्यादा नक़द नहीं ले सकते: बाक़ी UPI, कार्ड या बैंक ट्रांसफ़र से दें।",
  }),
  T("repair_info", "How repairs work", {
    en: "Repairs and resizing take {days}. Bring the piece in, {open}: we weigh it in front of you and tell you the price before we start.",
    hi: "मरम्मत और साइज़ ठीक करने में {days} लगते हैं। गहना {open} लेकर आइए: हम आपके सामने तौलते हैं और शुरू करने से पहले क़ीमत बताते हैं।",
  }),
  T(
    "design_ready",
    "Design ready for approval",
    {
      en: "Hi {name}, the design for your {title} ({number}) is ready. See it and approve it, or ask for changes, here: {link}",
      hi: "नमस्ते {name}, आपके {title} ({number}) का डिज़ाइन तैयार है। यहाँ देखकर मंज़ूरी दें, या बदलाव बताएँ: {link}",
    },
    true,
  ),
  T(
    "order_ready",
    "Order ready to collect",
    {
      en: "Hi {name}, your {title} ({number}) is ready to collect from {studio}. We're open {hours}.{balance}",
      hi: "नमस्ते {name}, आपका {title} ({number}) {studio} में तैयार है, आकर ले जाइए। हम {hours} खुले हैं।{balance}",
    },
    true,
  ),
  T(
    "repair_ready",
    "Repair ready to collect",
    {
      en: "Hi {name}, your {item} ({number}) is ready to collect from {studio}.{price} We're open {hours}.",
      hi: "नमस्ते {name}, आपका {item} ({number}) {studio} में तैयार है, आकर ले जाइए।{price} हम {hours} खुले हैं।",
    },
    true,
  ),
  T("ready_reminder", "Still waiting to be collected", { en: "Hi {name}, a reminder that your {what} is ready to collect from {studio}. We're open {hours}." }, true),
  T(
    "advance_received",
    "Advance received",
    {
      en: "Thank you, {name}. We've received {amount} towards your {title} ({number}).{rate}",
      hi: "धन्यवाद {name}। आपके {title} ({number}) के लिए {amount} मिल गए हैं।{rate}",
    },
    true,
  ),
  T(
    "instalment_due",
    "Savings plan instalment due",
    {
      en: "Hi {name}, instalment {n} of {months} on your {scheme} plan at {studio}, {amount}, is due on {date}. Pay at the studio, or by UPI to {upi}.",
      hi: "नमस्ते {name}, {studio} की {scheme} योजना की {months} में से {n}वीं किस्त, {amount}, {date} को देनी है। स्टूडियो में दें, या UPI से {upi} पर।",
    },
    true,
  ),
  T("greeting_birthday", "Birthday greeting", { en: "Happy birthday, {name}. Warm wishes from all of us at {studio}.", hi: "जन्मदिन की बहुत-बहुत शुभकामनाएँ, {name}। {studio} की ओर से ढेरों बधाई।" }, true),
  T("greeting_anniversary", "Anniversary greeting", { en: "Happy anniversary, {name}. Warm wishes from all of us at {studio}.", hi: "शादी की सालगिरह मुबारक हो, {name}। {studio} की ओर से ढेरों शुभकामनाएँ।" }, true),
  T("bill", "Invoice with payment link", { en: "Hi {name}, invoice {number} from {studio} for {amount} is here: {link}", hi: "नमस्ते {name}, {studio} का बिल {number}, {amount}, यहाँ है: {link}" }, true),
  T(
    "me_link",
    "Link to their own page",
    {
      en: "Hi {name}, here's your page at {studio}, with your orders, repairs, plan and bills: {link} The link works for 30 days.",
      hi: "नमस्ते {name}, {studio} में आपका पेज, जिसमें आपके ऑर्डर, मरम्मत, योजना और बिल हैं: {link} यह लिंक 30 दिन तक चलेगा।",
    },
    true,
  ),
];
