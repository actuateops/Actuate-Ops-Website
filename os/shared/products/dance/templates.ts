// Dance OS's messages: every one it sends, per language, with
// {placeholders}. The client edits the wording in Settings. Messages that
// start a conversation (marked) must also be approved by Meta as templates
// named os_<key>. Shared code sends "handover", "bill" and "me_link".
// {studio} is the studio's name. For a child, {name} is the parent or
// guardian the message goes to, and {learner} the child.

import { T, type Template } from "../kit.ts";

export const DANCE_TEMPLATES: Template[] = [
  T("handover", "A person will reply", { en: "Thanks, {name}. Someone from {studio} will reply shortly.", hi: "धन्यवाद {name}। {studio} से कोई जल्द ही जवाब देगा।" }),
  T("bill", "Invoice with payment link", { en: "Hi {name}, your invoice {number} from {studio} for {amount} is here: {link}", hi: "नमस्ते {name}, {studio} का {amount} का बिल {number} यहाँ है: {link}" }, true),
  T("me_link", "Link to their own page", { en: "Hi {name}, here's the page for {client} at {studio}: the next class, attendance, fees and make-up classes. {link} The link works for 30 days.", hi: "नमस्ते {name}, {studio} में {client} का पेज: अगली क्लास, हाज़िरी, फ़ीस और मेक-अप क्लास। {link} यह लिंक 30 दिन चलेगा।" }, true),

  // Replies on WhatsApp
  T("classes", "Classes that fit", { en: "Hi {name}. {classes} The first class is free. {offer}", hi: "नमस्ते {name}। {classes} पहली क्लास मुफ़्त है। {offer}" }),
  T("no_fit", "Nothing on the timetable fits", { en: "Thanks, {name}. Nothing on our timetable fits that yet. Someone from {studio} will suggest the nearest batch shortly.", hi: "धन्यवाद {name}। अभी हमारे टाइमटेबल में ऐसी कोई क्लास नहीं है। {studio} से कोई जल्द ही सबसे नज़दीकी बैच बताएगा।" }),
  T("trial_ask", "Who the trial is for", { en: "Happy to book a free trial, {name}. Who is it for, how old are they, and which style would they like?", hi: "ज़रूर {name}, मुफ़्त ट्रायल बुक कर देते हैं। क्लास किसके लिए है, उम्र क्या है और कौन सा डांस सीखना है?" }),
  T("trial_names", "The names for a trial", { en: "Lovely: {session}. {ask}", hi: "बढ़िया: {session}। {ask}" }),
  T("trial_booked", "Free trial booked", { en: "Booked: {whose} free trial of {batch} on {day} at {time}, with {instructor}, at {studio}, {address}. Wear comfortable clothes, bring a water bottle, and please come 10 minutes early.", hi: "बुक हो गया: {batch} की मुफ़्त ट्रायल क्लास, {day} को {time}, {instructor} के साथ, {studio}, {address}। आरामदायक कपड़े पहनें, पानी की बोतल लाएँ और 10 मिनट पहले आएँ।" }, true),
  T("excused", "An absence noted, with make-ups", { en: "Thanks for letting us know, {name}. {wish}We've marked {whose} {batch} class {day} as missed with notice. {makeup}", hi: "बताने के लिए धन्यवाद {name}। {wish}{day} की {batch} क्लास में छुट्टी लिख दी है। {makeup}" }),
  T("no_class_day", "No class that day", { en: "Thanks, {name}. {learner} doesn't have a class {day}. The next one is {next}. Someone from {studio} will check with you.", hi: "धन्यवाद {name}। {day} {learner} की कोई क्लास नहीं है। अगली क्लास {next} है। {studio} से कोई आपसे बात करेगा।" }),
  T("makeup_offer", "Make-up classes on offer", { en: "Hi {name}. {credits} {options}", hi: "नमस्ते {name}। {credits} {options}" }),
  T("makeup_booked", "Make-up class booked", { en: "Done: {whose} make-up class is {batch} on {day} at {time}, with {instructor}. See you then.", hi: "हो गया: मेक-अप क्लास {batch}, {day} को {time}, {instructor} के साथ।" }),
  T("fees_due", "What a family owes", { en: "Hi {name}. {lines}", hi: "नमस्ते {name}। {lines}" }),
  T("fees_clear", "Nothing due", { en: "Hi {name}, nothing is due for {learners} right now. Thank you.", hi: "नमस्ते {name}, अभी {learners} की कोई फ़ीस बाक़ी नहीं है। धन्यवाद।" }),
  T("fees_plans", "Fees for a new family", { en: "Hi {name}. Our fees: {plans}. A brother or sister gets {sibling} off. Registration is {registration}. Fees are due by the {due} of each month, and the first class is free. {quote}", hi: "नमस्ते {name}। हमारी फ़ीस: {plans}। भाई या बहन को {sibling} की छूट मिलती है। रजिस्ट्रेशन {registration} है। फ़ीस हर महीने की {due} तारीख़ तक देनी होती है, और पहली क्लास मुफ़्त है। {quote}" }),
  T("timings", "Class timings", { en: "Hi {name}. {classes} {hours}", hi: "नमस्ते {name}। {classes} {hours}" }),
  T("holidays", "Holidays and opening hours", { en: "Hi {name}. {holidays} {hours}", hi: "नमस्ते {name}। {holidays} {hours}" }),
  T("sangeet", "Choreography enquiry with an estimate", { en: "Thank you, {name}. {facts} {package} {extras}That comes to about {total}. {owner} will call you to confirm the dates and the details.", hi: "धन्यवाद {name}। {facts} {package} {extras}कुल लगभग {total}। {owner} तारीख़ें और बाक़ी बातें तय करने के लिए आपको फ़ोन करेंगी।" }),
  T("hire", "Studio hire enquiry", { en: "Thank you, {name}. Studio hire is {rates}. Someone from {studio} will confirm the time with you shortly.", hi: "धन्यवाद {name}। स्टूडियो किराया {rates} है। {studio} से कोई जल्द ही समय पक्का करेगा।" }),
  T("wear", "What to wear and bring", { en: "Hi {name}. {wear}", hi: "नमस्ते {name}। {wear}" }),
  T("show_info", "About the show", { en: "Hi {name}. {show}", hi: "नमस्ते {name}। {show}" }),

  // Scheduled and sent by the team
  T("fee_invoice", "Monthly fees", { en: "Hi {name}, {whose} fees for {month} at {studio} are {amount}, due by {due}. Pay by UPI here: {link}", hi: "नमस्ते {name}, {studio} में {month} की फ़ीस {amount} है, {due} तक। UPI से यहाँ भरें: {link}" }, true),
  T("fee_reminder", "Fee reminder", { en: "Hi {name}, a gentle reminder that {whose} fees of {amount} for {month} were due on {due}. Pay by UPI here: {link}. If you've paid already, thank you, and please ignore this.", hi: "नमस्ते {name}, {month} की {amount} फ़ीस {due} तक देनी थी। UPI से यहाँ भरें: {link}। अगर भर दी है तो धन्यवाद, इस संदेश को अनदेखा करें।" }, true),
  T("trial_reminder", "Free trial tomorrow", { en: "Hi {name}, a reminder of {whose} free trial of {batch} tomorrow, {day} at {time}, at {studio}, {address}. Comfortable clothes, a water bottle, and please come 10 minutes early. Reply here if you can't make it.", hi: "नमस्ते {name}, कल {day} को {time} {batch} की मुफ़्त ट्रायल क्लास है, {studio}, {address}। आरामदायक कपड़े, पानी की बोतल, और 10 मिनट पहले आएँ।" }, true),
  T("trial_follow_up", "After a free trial", { en: "Hi {name}, thank you for coming to {batch} at {studio}. We'd love {learner} to join. {fee} Reply here and we'll keep a place.", hi: "नमस्ते {name}, {studio} की {batch} क्लास में आने के लिए धन्यवाद। हमें ख़ुशी होगी अगर {learner} क्लास जॉइन करें। {fee} जवाब दें, हम जगह रख लेंगे।" }, true),
  T("trial_missed", "A missed free trial", { en: "Hi {name}, we missed {learner} at the free trial of {batch} at {studio}. Would another day suit? Reply here and we'll book it.", hi: "नमस्ते {name}, {studio} की {batch} ट्रायल क्लास में {learner} नहीं आ पाए। क्या कोई और दिन ठीक रहेगा? जवाब दें, हम बुक कर देंगे।" }, true),
  T("class_cancelled", "A class is cancelled", { en: "Hi {name}, {batch} on {day} at {time} is cancelled{reason}. {makeup}", hi: "नमस्ते {name}, {day} को {time} की {batch} क्लास रद्द है{reason}। {makeup}" }, true),
  T("class_changed", "A class changes", { en: "Hi {name}, a change to {batch} on {day}: {change}.", hi: "नमस्ते {name}, {day} की {batch} क्लास में बदलाव: {change}।" }, true),
  T("holiday_notice", "Closed for a holiday", { en: "Hi {name}, {studio} is closed on {day} for {holiday}, so there's no {batch} class. {makeup}", hi: "नमस्ते {name}, {day} को {holiday} के लिए {studio} बंद है, इसलिए {batch} क्लास नहीं होगी। {makeup}" }, true),
  T("birthday", "Birthday wishes", { en: "Hi {name}, happy birthday to {learner} from everyone at {studio}. Have a wonderful year of dancing.", hi: "नमस्ते {name}, {studio} की ओर से {learner} को जन्मदिन की बहुत शुभकामनाएँ।" }, true),
  T("rehearsal", "Rehearsal tomorrow", { en: "Hi {name}, a reminder: {learner} has a rehearsal for {show} tomorrow, {day}, {time} at {place}{items}. Please bring water and practice clothes.", hi: "नमस्ते {name}, कल {day} को {time} {place} में {show} की रिहर्सल है{items}। पानी और प्रैक्टिस के कपड़े लाएँ।" }, true),
  T("choreo_session", "Choreography session tomorrow", { en: "Hi {name}, a reminder of your {kind} session tomorrow, {day} at {time}, {place}, with {instructor}.", hi: "नमस्ते {name}, कल {day} को {time} आपका {kind} सेशन है, {place}, {instructor} के साथ।" }, true),
  T("pack_expiring", "A class pack is running out", { en: "Hi {name}, {whose} class pack at {studio} has {left} left and is valid until {until}. Reply here to renew it.", hi: "नमस्ते {name}, {studio} के क्लास पैक में {left} बाक़ी हैं और यह {until} तक है। रिन्यू करने के लिए जवाब दें।" }, true),
  T("choreo_quote", "Choreography quote", { en: "Hi {name}, here's our quote for {what}: {lines}. Total {total}. An advance of {advance} confirms the dates.", hi: "नमस्ते {name}, {what} के लिए हमारा क़ोट: {lines}। कुल {total}। {advance} एडवांस से तारीख़ें पक्की होंगी।" }, true),
];
