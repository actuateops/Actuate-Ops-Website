// OB/GYN OS's website content: plain-words notes on its scans, tests and
// visits, the questions every clinic starts with, and the line about the
// baby's sex and the law. The owner rewrites all of it in Settings →
// Website. It's sample content for the clinic's doctors to check: it says
// what happens, never what anyone has, and leaves advice to the doctors.

import type { Brand, Business } from "../../../shared/api.ts";
import type { SiteContent } from "../../../shared/site.ts";
import type { ObgynExplain } from "../../../shared/products/obgyn/site.ts";
import type { ServiceWord } from "../../../shared/products/obgyn/read.ts";

/** What each note is about (its key), and its name in the editor. */
export const EXPLAIN_KEYS: Record<string, string> = {
  visit: "Antenatal visits",
  dating: "Dating scan",
  nt: "NT scan",
  anomaly: "Anomaly scan",
  growth: "Growth scan with Doppler",
  pelvic: "Pelvic ultrasound",
  follicle: "Follicle monitoring",
  blood: "Pregnancy blood tests",
  gtt: "Glucose tolerance test",
  pap: "Pap smear",
  hpv: "HPV test",
  tdap: "Tdap vaccine",
  hpv_vaccine: "HPV vaccine",
  postnatal: "Postnatal check",
  package: "Pregnancy care package",
  delivery: "Delivery",
  caesarean: "Caesarean",
  laparoscopy: "Diagnostic laparoscopy",
};

/** The note a service word asks about. */
export const EXPLAIN_OF: Partial<Record<ServiceWord, string>> = {
  visit: "visit",
  dating: "dating",
  nt: "nt",
  anomaly: "anomaly",
  growth: "growth",
  pelvic: "pelvic",
  follicle: "follicle",
  blood: "blood",
  gtt: "gtt",
  pap: "pap",
  hpv: "hpv",
  tdap: "tdap",
  hpv_vaccine: "hpv_vaccine",
  postnatal: "postnatal",
  package: "package",
  delivery: "delivery",
  laparoscopy: "laparoscopy",
};

/** Scans in pregnancy: their notes carry the line about the baby's sex and the law. */
export const PREGNANCY_SCAN_KEYS = ["dating", "nt", "anomaly", "growth"];

export const LAW_LINE = "One thing no scan here will tell you is the baby's sex. Indian law, the PCPNDT Act, doesn't allow anyone to find it out or share it before birth. Everything else about how your baby is growing, the doctors will gladly go through with you.";
export const LAW_LINE_HI = "कानून (PCPNDT Act) के अनुसार जन्म से पहले बच्चे का लिंग जाँचना या बताना मना है। बाक़ी सब कुछ डॉक्टर ख़ुशी से समझाएँगे।";

export const OBGYN_EXPLAIN: ObgynExplain[] = [
  { key: "visit", title: "Antenatal visits", text: "At each antenatal visit the doctor checks your weight, blood pressure and urine, measures your bump, listens to your baby's heartbeat and goes through what comes next. Bring your reports and any questions.", hi: "हर विज़िट में डॉक्टर वज़न, ब्लड प्रेशर और पेशाब की जाँच करते हैं, पेट नापते हैं, बच्चे की धड़कन सुनते हैं और आगे क्या है, बताते हैं।" },
  { key: "dating", title: "Dating scan", text: "The dating scan is the first ultrasound, at 6 to 10 weeks, usually with your first visit. It checks that the pregnancy is in the womb, looks for the heartbeat and confirms how many weeks along you are. Early on it's often done with a thin probe inside the vagina, which gives a clearer picture. It may feel a little uncomfortable, but it doesn't hurt.", hi: "डेटिंग स्कैन पहला अल्ट्रासाउंड है, 6 से 10 हफ़्तों में। इसमें देखा जाता है कि गर्भ बच्चेदानी में है, धड़कन देखी जाती है और हफ़्ते पक्के किए जाते हैं।" },
  { key: "nt", title: "NT scan", text: "The NT scan is an ultrasound at 11 to 14 weeks. It measures a small fluid space at the back of the baby's neck (the nuchal translucency) and, with a blood test, shows whether more tests might help. It's done over the tummy and doesn't hurt.", hi: "एनटी स्कैन 11 से 14 हफ़्तों में होने वाला अल्ट्रासाउंड है। इसमें बच्चे की गर्दन के पीछे के पानी को नापा जाता है, और ख़ून की जाँच के साथ पता चलता है कि आगे और जाँच की ज़रूरत है या नहीं।" },
  { key: "anomaly", title: "Anomaly scan", text: "The anomaly scan is a detailed ultrasound between 18 and 22 weeks. The radiologist checks how your baby is growing: the head and brain, face, spine, heart, tummy, kidneys, arms and legs, and looks at the placenta and the fluid around the baby. You lie down, gel goes on your tummy and the probe moves over it. It doesn't hurt. If anything needs a closer look, your doctor goes through it with you.", hi: "एनॉमली स्कैन 18 से 22 हफ़्तों के बीच होने वाला एक विस्तृत अल्ट्रासाउंड है। इसमें देखा जाता है कि बच्चा कैसे बढ़ रहा है: सिर, दिमाग़, चेहरा, रीढ़, दिल, पेट, गुर्दे, हाथ और पैर। इसमें दर्द नहीं होता।" },
  { key: "growth", title: "Growth scan with Doppler", text: "The growth scan, at 32 to 34 weeks, checks the baby's size and position and the fluid around the baby. With Doppler it also looks at the blood flow to the baby through the cord. It's done over the tummy and doesn't hurt.", hi: "ग्रोथ स्कैन 32 से 34 हफ़्तों में होता है। इसमें बच्चे का आकार, उसकी स्थिति और आसपास का पानी देखा जाता है, और डॉप्लर से नाल में ख़ून का बहाव।" },
  { key: "pelvic", title: "Pelvic ultrasound", text: "A pelvic ultrasound looks at the womb and the ovaries, for example for period problems or pain. It's done over the tummy with a full bladder, or with a thin probe inside the vagina for a clearer picture. It takes about 15 minutes.", hi: "पेल्विक अल्ट्रासाउंड में बच्चेदानी और अंडाशय देखे जाते हैं, जैसे पीरियड की परेशानी या दर्द में।" },
  { key: "follicle", title: "Follicle monitoring", text: "Follicle monitoring is a series of short ultrasounds through one cycle, usually every two or three days from about day 9, to watch the eggs grow and see when you're likely to ovulate. The price covers the whole cycle.", hi: "फ़ॉलिकल मॉनिटरिंग में एक चक्र के दौरान कुछ छोटे अल्ट्रासाउंड होते हैं, ताकि अंडे के बढ़ने और ओव्यूलेशन का समय देखा जा सके।" },
  { key: "blood", title: "Pregnancy blood tests", text: "The pregnancy blood tests are taken at the first visit, from one sample: your blood group, haemoglobin, blood sugar and thyroid, and the infection checks every pregnancy has. Your doctor goes through the results with you.", hi: "गर्भावस्था की ख़ून की जाँच पहली विज़िट पर एक ही सैंपल से होती है: ब्लड ग्रुप, हीमोग्लोबिन, शुगर, थायरॉइड और ज़रूरी संक्रमण की जाँच।" },
  { key: "gtt", title: "Glucose tolerance test", text: "The glucose tolerance test checks how your body handles sugar in pregnancy. You have a sugary drink, and blood is taken afterwards. It's done between 24 and 28 weeks and takes about two hours, so bring something to read.", hi: "ग्लूकोज़ टॉलरेंस टेस्ट से पता चलता है कि गर्भावस्था में शरीर शुगर को कैसे संभाल रहा है। मीठा पेय पीने के बाद ख़ून लिया जाता है। यह 24 से 28 हफ़्तों में होता है।" },
  { key: "pap", title: "Pap smear", text: "A Pap smear takes a few cells from the cervix with a small soft brush, to look for early changes before they become a problem. It takes a few minutes and may feel a little uncomfortable. An HPV test can often be done from the same sample.", hi: "पैप स्मीयर में एक छोटे नरम ब्रश से गर्भाशय-ग्रीवा की कुछ कोशिकाएँ ली जाती हैं, ताकि शुरुआती बदलाव समय पर दिख जाएँ। इसमें कुछ ही मिनट लगते हैं।" },
  { key: "hpv", title: "HPV test", text: "The HPV test looks for the types of human papillomavirus that can cause changes in the cervix. It's taken the same way as a Pap smear, often at the same visit.", hi: "एचपीवी टेस्ट में उस वायरस की जाँच होती है जो गर्भाशय-ग्रीवा में बदलाव ला सकता है। यह पैप स्मीयर की तरह ही, अक्सर उसी विज़िट में होता है।" },
  { key: "tdap", title: "Tdap vaccine", text: "The Tdap vaccine protects your baby against whooping cough in the first months, before they're old enough for their own vaccines. It's one injection in the arm, given between 27 and 36 weeks of pregnancy.", hi: "टीडैप का टीका बच्चे को पहले महीनों में काली खाँसी से बचाता है। यह गर्भावस्था के 27 से 36 हफ़्तों के बीच बाँह में एक इंजेक्शन है।" },
  { key: "hpv_vaccine", title: "HPV vaccine", text: "The HPV vaccine protects against the types of human papillomavirus that cause most cervical cancers. It's given as two or three injections months apart; the doctor tells you how many you need.", hi: "एचपीवी टीका उन वायरस से बचाता है जिनसे ज़्यादातर सर्वाइकल कैंसर होते हैं। यह कुछ महीनों के अंतर पर दो या तीन इंजेक्शन में दिया जाता है।" },
  { key: "postnatal", title: "Postnatal check", text: "The postnatal check is about six weeks after the birth: how you're healing and feeling, your blood pressure, and any questions about feeding, stitches or contraception.", hi: "डिलीवरी के लगभग छह हफ़्ते बाद की जाँच: आप कैसे ठीक हो रही हैं, कैसा महसूस कर रही हैं, ब्लड प्रेशर, और दूध पिलाने या टाँकों के बारे में सवाल।" },
  { key: "package", title: "Pregnancy care package", text: "The pregnancy care package covers every antenatal visit, from your first one to the delivery. Scans, tests and the delivery itself are charged separately.", hi: "प्रेग्नेंसी केयर पैकेज में पहली विज़िट से डिलीवरी तक की हर विज़िट शामिल है। स्कैन, जाँच और डिलीवरी का ख़र्च अलग है।" },
  { key: "delivery", title: "Delivery", text: "A delivery package covers the labour room, the delivery and your stay in a ward bed for the days it says. A private room costs extra for each day. Deliveries are cashless with most insurers: the desk checks your policy for you.", hi: "डिलीवरी पैकेज में लेबर रूम, डिलीवरी और वार्ड बेड पर रहना शामिल है। प्राइवेट रूम का ख़र्च हर दिन अलग से है।" },
  { key: "caesarean", title: "Caesarean", text: "A caesarean is an operation to deliver the baby through a cut in the tummy and the womb, when you and your doctor decide it's the safer way. The package includes the operation and a ward bed for the days of the stay.", hi: "सिज़ेरियन एक ऑपरेशन है जिसमें पेट और बच्चेदानी में चीरा लगाकर बच्चे का जन्म होता है, जब आप और डॉक्टर तय करें कि यही सुरक्षित है।" },
  { key: "laparoscopy", title: "Diagnostic laparoscopy", text: "A diagnostic laparoscopy is keyhole surgery under anaesthesia: the doctor looks inside the tummy with a thin camera through a small cut near the navel. It starts with a consultation, where the doctor explains why and what happens on the day.", hi: "डायग्नोस्टिक लैप्रोस्कोपी बेहोशी में की जाने वाली दूरबीन सर्जरी है, जिसमें नाभि के पास छोटे चीरे से अंदर देखा जाता है। इसकी शुरुआत कंसल्टेशन से होती है।" },
];

const area = (b: Business) => b.city || "";

/** The site's content before the owner writes any. */
export function obgynDefaults(_env: unknown, base: SiteContent, brand: Brand, business: Business): SiteContent {
  const city = area(business);
  return {
    ...base,
    headline: city ? `Women's health and maternity care in ${city}` : "Women's health and maternity care",
    intro: `Work out your due date and week, see what comes next in ${brand.name}'s schedule, and book a visit or a scan at a real free time. Anything that sounds urgent: call us, the labour room is open 24 hours.`,
    about: `${brand.name} looks after women through pregnancy and birth, and through every stage of life. The prices on this site are the clinic's own, and the free times come straight from its diary.`,
    highlights: ["Your due date and week, worked out from your last period", "The clinic's schedule, step by step", "Free times from the clinic's own diary", "Labour room open 24 hours", "Reminders that never say why you're coming"],
    faqs: [
      { q: "How do I book?", a: "Ask the assistant on this page or pick a free time. You'll get a confirmation on WhatsApp that says only the time and place." },
      { q: "Can I change or cancel my appointment?", a: "Yes. Open your page from the link we send on WhatsApp, or reply MOVE to your confirmation." },
      { q: "Is the labour room open at night?", a: "Yes. The labour room and emergencies are open 24 hours, every day. Call before you come if you can." },
      { q: "Is delivery cashless with insurance?", a: "With most insurers, yes. Tell the desk who you're insured with and they'll check your policy for you." },
      { q: "Will a scan tell me the baby's sex?", a: "No. Indian law, the PCPNDT Act, doesn't allow anyone to find out or tell a baby's sex before birth, and no one at the clinic will." },
    ],
    seo_description: `${brand.name}${city ? `, ${city}` : ""}: pregnancy care, scans, deliveries and gynaecology. Work out your due date and book online.`,
    obgyn_explain: OBGYN_EXPLAIN,
  };
}
