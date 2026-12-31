// DRAFT COPY: written by the agent, for the owner to correct.
//
// Words for the six service pages (/services/website-design, /mobile-apps,
// /seo, /aeo, /digital-marketing, /dashboards). Each page belongs to one
// service in services.ts and reuses its name, line, "what it is", "what you
// get" and AI text, so the group page and the service page agree. Everything
// else here is new draft copy.
//
// Style: British English, sentence case, no em dashes, no exclamation marks,
// "we" voice. No prices, numbers, clients, results or guarantees. The only
// durations are the site's own stages (Sprint about two weeks, pilot weeks 3
// to 6). Where nothing can be promised, the page says so.
import type { StopId } from "./site.ts";
import type { Faq } from "./faq.ts";
import { group, type GroupId, type Service } from "./services.ts";

export type ServicePageId = "website-design" | "mobile-apps" | "seo" | "aeo" | "digital-marketing" | "dashboards";

export interface ServicePage {
  /** The page's path: /services/<id>. */
  id: ServicePageId;
  group: GroupId;
  /** The service's id in services.ts (its anchor on the group page). */
  service: string;
  /** Short name: the last breadcrumb item. */
  short: string;
  /** Used in "Read more about <linkName>" on the group page. */
  linkName: string;
  meta: { title: string; description: string };
  intro: { title: string; lede: string };
  /** "What is …?": `answer` is the direct answer (40 to 60 words), then one short paragraph. */
  what: { title: string; answer: string; more: string };
  /** Four signs you need it. */
  who: { title: string; lede: string; cards: { title: string; text: string }[] };
  /** Deliverables: the service's `get` from services.ts plus `extra`, and an honest note beside them. */
  get: { title: string; lede: string; extra: string[]; note: { title: string; text: string } };
  /** What happens for this service at each stage. */
  stages: { title: string; lede: string; sprint: string; pilot: string; partner: string };
  ai: { lede: string; helps: string[]; decides: string[] };
  faq: Faq[];
  /** Two or three related service pages or group pages. */
  related: { href: string; name: string; text: string; icon: StopId }[];
}

/** Small UI words shared by every service page. */
export const SP_UI = {
  onPageLabel: "On this page",
  start: "Start here",
  next: "Next",
  back: "Back to the building",
  onPage: {
    what: "What it is",
    who: "Who it's for",
    get: "What you get",
    stages: "How it runs",
    ai: "AI and people",
    questions: "Questions",
    related: "Related",
  },
  eyebrows: {
    what: "The short answer",
    who: "Who it's for",
    get: "What you get",
    stages: "How it runs",
    ai: "AI and people",
    questions: "Questions",
    related: "Related",
  },
  aiTitle: "How AI helps, and where a person decides",
  aiHelps: "Where AI helps",
  aiDecides: "Where a person decides",
  questionsTitle: (short: string) => `Questions about ${short}`,
  relatedTitle: "Related services",
  relatedLede: "Work that often goes with this, in the same building or next door.",
  stagesMore: "See how we work",
  included: "What's included",
};

export const SERVICE_PAGES: ServicePage[] = [
  {
    id: "website-design",
    group: "build",
    service: "websites",
    short: "Website design",
    linkName: "website design",
    meta: {
      title: "Website design and development for small businesses · Actuate Ops",
      description:
        "We plan, design and build fast, accessible websites for small and growing businesses, with an easy way to edit them. AI drafts; our people decide what ships.",
    },
    intro: {
      title: "Website design and development for small and growing businesses",
      lede: "We plan, design and build your business website, then put it live on your own domain. It is fast, works for everyone and is easy for your team to update.",
    },
    what: {
      title: "What is website design and development?",
      answer:
        "Website design and development is planning, designing and building your business website, then putting it live on your own domain. We build fast, accessible sites with a simple way for your team to change words and pictures without calling us.",
      more: "Design is how the site looks and how people find their way around it. Development is the building: the code, the hosting and the tools you use to edit it. Accessible means the site works for people using screen readers, keyboards or large text, which also makes it easier for search engines to read.",
    },
    who: {
      title: "Signs a new website would help.",
      lede: "If one or more of these sounds familiar, it is worth a conversation.",
      cards: [
        { title: "It is slow or awkward on a phone", text: "Many visitors arrive on a phone. If pages load slowly or the text is tiny, they leave before they read anything." },
        { title: "Every small change needs a developer", text: "Changing a price, a photo or your opening hours should be something your team can do themselves." },
        { title: "It no longer matches your business", text: "Your services, prices or look have moved on, and the site still shows how things used to be." },
        { title: "You don't have a proper site yet", text: "You rely on social media pages or a directory listing, and want a place of your own that you control." },
      ],
    },
    get: {
      title: "A website you can run yourselves.",
      lede: "Everything here is part of the plan we agree in the Sprint, before the build starts.",
      extra: ["A short walkthrough so your team can edit the site with confidence"],
      note: {
        title: "What we can promise",
        text: "A site built to the plan you approved, tested on phones and desktops and checked against WCAG, the international accessibility standard. We can't promise how many people will visit. That depends on search, marketing and your market, which is why the search basics are included and SEO is there if you want more.",
      },
    },
    stages: {
      title: "How a website project runs.",
      lede: "The same three stages as every project we do. Each one ends with something you can see before you decide on the next.",
      sprint: "We learn about your business and your customers, map the pages and agree the plan. You click through a first version of the key pages before the build starts.",
      pilot: "We design and build the site with your real words and pictures, test it on phones and desktops, then put it live on your domain once you approve it.",
      partner: "If you want ongoing help, we host and look after the site, make small changes when you ask and review how it is doing each month.",
    },
    ai: {
      lede: "AI makes the first version ready sooner. People decide what goes live.",
      helps: [
        "AI drafts page layouts and first-pass copy from your notes, so a first version is ready sooner.",
        "AI writes test cases that check pages, forms and links on phones and desktops.",
      ],
      decides: [
        "Our designers choose the direction, and you approve the designs.",
        "Our engineers review the code before anything goes live.",
        "You approve every page before it is published.",
      ],
    },
    faq: [
      {
        q: "How long does it take to build a website?",
        a: "It depends on the size of the site. The Sprint takes about two weeks and ends with a plan that has dates. The build happens in the pilot, which usually runs from about week 3 to week 6.",
      },
      {
        q: "How much does a website cost?",
        a: "It depends on what the site needs. The Sprint ends with a plan that has dates and costs, so you know the price before you commit to the build.",
      },
      {
        q: "Can we update the website ourselves?",
        a: "Yes. We set up a simple way for your team to edit pages, posts and images, and show you how it works before we hand it over.",
      },
      {
        q: "Can you redesign our existing website?",
        a: "Yes. We start by checking what you have: how fast and safe it is, and what is worth keeping. Then we tell you honestly whether to improve it or rebuild it.",
      },
      {
        q: "Will my new website show up on Google?",
        a: "We set up the search basics: titles, descriptions, a sitemap and analytics. Nobody can promise a ranking. If search matters to you, our SEO service does the ongoing work that makes a good ranking more likely.",
      },
    ],
    related: [
      { href: "/services/mobile-apps", name: "Mobile apps", text: "Native iOS and Android apps, from first sketch to the app stores.", icon: "build" },
      { href: "/services/seo", name: "SEO", text: "Rank on Google for what your customers actually search.", icon: "grow" },
      { href: "/services/design", name: "Design atelier", text: "Brand identity, UI and UX design, graphics and video.", icon: "design" },
    ],
  },
  {
    id: "mobile-apps",
    group: "build",
    service: "mobile-apps",
    short: "Mobile apps",
    linkName: "mobile apps",
    meta: {
      title: "Mobile app development for iPhone and Android · Actuate Ops",
      description:
        "We design, build and publish native iPhone and Android apps, from first sketch to the App Store and Google Play, and keep them working as phones change.",
    },
    intro: {
      title: "Mobile app development for iPhone and Android",
      lede: "We take your app from first sketch to the App Store and Google Play, then keep it working as phones and store rules change.",
    },
    what: {
      title: "What is mobile app development?",
      answer:
        "Mobile app development is designing, building and publishing an app for iPhone and Android phones. We take it from first sketch to the App Store and Google Play, and keep it working as phones and store rules change. It covers the screens people see, the systems behind them and the store listings.",
      more: "We build native apps. Native means each app is made with the phone's own tools, Apple's for iPhone and Google's for Android, rather than a website squeezed into an app. That makes it quicker to use and lets it work with the camera, notifications and sign-in the way people expect.",
    },
    who: {
      title: "Signs an app would help.",
      lede: "An app is not always the answer. These are the cases where it usually is.",
      cards: [
        { title: "Customers come back often", text: "They book, order or check something regularly, and an app on their home screen saves them steps each time." },
        { title: "Your team works away from a desk", text: "Staff in the field, on the shop floor or on the road need a simple tool on their phone." },
        { title: "You need the phone's own features", text: "Notifications, the camera, location or working without a signal are easier in an app than on a website." },
        { title: "Your current app has fallen behind", text: "It crashes, looks dated or keeps failing the stores' new rules, and you need someone to take it over." },
      ],
    },
    get: {
      title: "An app in both stores, and a plan for what comes next.",
      lede: "Everything here is part of the plan we agree in the Sprint, before the build starts.",
      extra: ["Testing on real iPhone and Android phones before each release"],
      note: {
        title: "What we can promise",
        text: "An app built to the plan you approved, tested on real phones and submitted to both stores with everything they ask for. Apple and Google decide when an app is approved, so we can't promise the day it appears in the stores. We handle their feedback and resubmit when they ask for changes.",
      },
    },
    stages: {
      title: "How an app project runs.",
      lede: "The same three stages as every project we do. Each one ends with something you can see before you decide on the next.",
      sprint: "We map what the app must do for each kind of user, sketch the screens and give you a clickable prototype to try on your own phone before we build.",
      pilot: "We build the first version and try it with a small group of your customers or staff, fix what they find, then submit it to the stores.",
      partner: "We publish updates, keep the app working with new phone versions and store rules, and plan the next features with you.",
    },
    ai: {
      lede: "AI takes the repetitive work. Engineers make the decisions that keep the app safe.",
      helps: [
        "AI speeds up repetitive code and screen variants.",
        "AI drafts test scripts that run through the main tasks before each release.",
      ],
      decides: [
        "Our engineers make the structure and security decisions.",
        "We test on real phones before each release.",
        "You approve each release before it goes to the stores.",
      ],
    },
    faq: [
      {
        q: "Should I build an app or a website?",
        a: "If people visit once in a while, a good mobile-friendly website is usually enough. An app makes sense when people come back often or need phone features such as notifications or the camera. We tell you honestly which fits during the Sprint.",
      },
      {
        q: "Do you build for both iPhone and Android?",
        a: "Yes. We build native apps for both, so each one feels right on its own phone.",
      },
      {
        q: "How long does it take to build an app?",
        a: "It depends on what the app does. The Sprint takes about two weeks and ends with a plan that has dates and costs. Review by Apple and Google adds time that neither we nor you control.",
      },
      {
        q: "Do you publish the app to the App Store and Google Play?",
        a: "Yes. We prepare the store listings and screenshots, submit the app and deal with the stores' feedback. We recommend publishing under your own developer accounts, so the app stays yours.",
      },
      {
        q: "Can you take over an app we already have?",
        a: "Yes. We start by checking the code, how it is built and how safe it is. Then we tell you honestly whether to improve it or rebuild it.",
      },
    ],
    related: [
      { href: "/services/website-design", name: "Website design and development", text: "Fast, accessible websites that are easy for you to update.", icon: "build" },
      { href: "/services/design#ui-ux", name: "UI and UX design", text: "Screens that are clear on the first visit.", icon: "design" },
      { href: "/services/care", name: "Care depot", text: "We keep it running, safe and up to date.", icon: "care" },
    ],
  },
  {
    id: "seo",
    group: "grow",
    service: "seo",
    short: "SEO",
    linkName: "SEO",
    meta: {
      title: "SEO services for small businesses · Actuate Ops",
      description:
        "SEO for small businesses: technical fixes, keyword research and pages built around what your customers search. AI researches; a person checks every change.",
    },
    intro: {
      title: "SEO for small and growing businesses",
      lede: "We help your website appear in Google results for the things your customers search for. Nobody can promise a ranking; we do the work that makes it likely and show you what changed.",
    },
    what: {
      title: "What is SEO?",
      answer:
        "SEO (search engine optimisation) is the work that helps your website appear in Google results for the things your customers search for. It covers the site's technical health, the words on each page and the links that point to it.",
      more: "Technical health means Google can reach, read and load your pages quickly. The words matter because Google matches pages to what people type. Links from other trusted sites tell Google that people find you useful. SEO is steady work, not a one-off fix.",
    },
    who: {
      title: "Signs SEO would help.",
      lede: "If one or more of these sounds familiar, it is worth a conversation.",
      cards: [
        { title: "Customers can't find you on Google", text: "When people search for what you sell, your competitors show up and you don't." },
        { title: "Visits, but few enquiries", text: "People arrive from the wrong searches, or the pages don't answer what they came for." },
        { title: "Every visitor comes from ads", text: "Visits stop when the ad spend stops, and you want visitors that don't depend on it." },
        { title: "The site was built without search in mind", text: "Pages have no proper titles, load slowly or say little about what you do and where." },
      ],
    },
    get: {
      title: "Steady work on the things Google looks at.",
      lede: "We agree the first list of fixes and pages in the Sprint, then work through it in order of likely value.",
      extra: ["A tidy-up of your Google Business Profile, if local customers matter to you"],
      note: {
        title: "What nobody can promise",
        text: "Nobody can promise a ranking on Google. Google decides the order of results and changes how it works often. We do the work that makes a good ranking likely, and each month we show you what changed: which searches you appear for, and the visits and enquiries that came from search.",
      },
    },
    stages: {
      title: "How SEO work runs.",
      lede: "The same three stages as every project we do. Each one ends with something you can see before you decide on the next.",
      sprint: "We check your site's technical health, research what your customers search and agree a short list of fixes and new pages, in order of likely value.",
      pilot: "We make the first fixes and page changes, set up tracking and watch how Google responds before we do more.",
      partner: "Each month we add or improve pages, keep the site healthy and send a plain report of what changed and what we plan next.",
    },
    ai: {
      lede: "AI does the research and the first drafts. A person checks every change before it goes live.",
      helps: [
        "AI researches keywords and groups searches by what people want.",
        "AI drafts page titles, descriptions and page changes for a person to edit.",
        "AI checks the site regularly for broken links and slow pages.",
      ],
      decides: [
        "A person checks every change against your business and your voice before it goes live.",
        "You agree which topics and pages we work on.",
      ],
    },
    faq: [
      {
        q: "How long does SEO take to work?",
        a: "Usually months rather than weeks. Technical fixes can help sooner, but new pages take time for Google to find and trust. We show you what changed every month, so you can see the direction early.",
      },
      {
        q: "Can you guarantee a first page ranking?",
        a: "No. Nobody can, because Google decides the order of results. We do the work that makes a good ranking likely and report honestly on what changed.",
      },
      {
        q: "What is the difference between SEO and AEO?",
        a: "SEO helps your pages appear in Google's list of results. AEO (answer engine optimisation) helps AI assistants such as ChatGPT, Gemini and Google's AI answers understand your business and mention it. Much of the work overlaps: a healthy site, clear pages and correct facts help both.",
      },
      {
        q: "Do I need a new website for SEO?",
        a: "Not usually. We start with the site you have and fix what holds it back. If it can't be fixed at a sensible cost, we tell you and explain why.",
      },
      {
        q: "What do the monthly reports show?",
        a: "Which searches your site appears for, the visits and enquiries that came from search, what we changed that month and what we plan next, in plain words.",
      },
    ],
    related: [
      { href: "/services/aeo", name: "AEO", text: "Get named in ChatGPT, Gemini and Google's AI answers.", icon: "grow" },
      { href: "/services/digital-marketing", name: "Digital marketing", text: "Ads, social media, email and WhatsApp campaigns.", icon: "grow" },
      { href: "/services/website-design", name: "Website design and development", text: "Fast, accessible websites that are easy for you to update.", icon: "build" },
    ],
  },
  {
    id: "aeo",
    group: "grow",
    service: "aeo",
    short: "AEO",
    linkName: "AEO",
    meta: {
      title: "AEO: get your business named in AI answers · Actuate Ops",
      description:
        "AEO (answer engine optimisation) helps ChatGPT, Gemini and Google's AI answers understand your business and mention it correctly. A person checks every fact.",
    },
    intro: {
      title: "AEO: help AI assistants understand and name your business",
      lede: "People now ask AI assistants which business to choose, as well as searching Google. We make your business easy for them to understand and mention, with every fact checked by a person.",
    },
    what: {
      title: "What is AEO?",
      answer:
        "AEO (answer engine optimisation) is making your business easy for AI assistants such as ChatGPT, Gemini and Google's AI answers to understand and mention. It means clear answers on your pages, structured data, and the same facts about you everywhere online.",
      more: "An answer engine is any tool that replies with an answer instead of a list of links. Structured data, often called schema, is a small piece of hidden code on your pages that states your facts, such as your name, address, services and opening hours, in a form machines read reliably. Assistants draw on many sources, so the same facts on your listings and profiles matter too.",
    },
    who: {
      title: "Signs AEO would help.",
      lede: "Try asking an assistant about a business like yours. If one of these happens, it is worth a conversation.",
      cards: [
        { title: "Assistants don't mention you", text: "When you ask ChatGPT or Gemini for a business like yours nearby, others are named and you are not." },
        { title: "They get your details wrong", text: "An assistant gives an old address, the wrong hours or services you don't offer." },
        { title: "Your pages don't answer questions", text: "The questions customers ask most are answered nowhere, or buried in long text." },
        { title: "Your details differ across the web", text: "Your name, address or phone number is written differently on your site, maps and directories." },
      ],
    },
    get: {
      title: "Clear, correct facts wherever assistants look.",
      lede: "We agree the first list of fixes in the Sprint, starting with what the assistants get wrong today.",
      extra: ["Advice on the answers worth adding next, based on what customers ask"],
      note: {
        title: "What nobody can promise",
        text: "Nobody can promise that an AI assistant will mention your business. Each assistant decides its own answers, and they change often. We make your facts clear, correct and consistent, which makes a correct mention more likely, and we show you what the assistants said before and after our work.",
      },
    },
    stages: {
      title: "How AEO work runs.",
      lede: "The same three stages as every project we do. Each one ends with something you can see before you decide on the next.",
      sprint: "We ask the main assistants the questions your customers ask, record what they say about you and agree the fixes that matter most.",
      pilot: "We add clear answers and structured data to your key pages, correct your listings, then ask the assistants again and compare.",
      partner: "We keep checking the assistants' answers on a regular schedule, fix wrong facts and add answers to new questions.",
    },
    ai: {
      lede: "AI does the asking and the first drafts. A person checks that every fact is true.",
      helps: [
        "AI asks the assistants many customer questions and records the answers.",
        "AI drafts question and answer content for your pages.",
      ],
      decides: [
        "A person makes sure every claim is true and every fact about you is correct.",
        "You approve new content before it is published.",
      ],
    },
    faq: [
      {
        q: "What is the difference between SEO and AEO?",
        a: "SEO helps your pages appear in Google's list of results. AEO helps AI assistants understand your business and mention it in their answers. Both rest on the same base, a healthy site, clear pages and correct facts, so we usually do them together.",
      },
      {
        q: "Can you guarantee ChatGPT will recommend my business?",
        a: "No. Nobody controls what an AI assistant says. We make your facts clear and consistent so a correct mention is more likely, and we show you what changed.",
      },
      {
        q: "What is schema, or structured data?",
        a: "A small piece of code on your pages that states your facts, such as your name, address, services and opening hours, in a form machines read reliably. Visitors don't see it; search engines and assistants do.",
      },
      {
        q: "How do you know what the assistants say about us?",
        a: "We ask them the questions your customers would ask, on a regular schedule, and keep a record of the answers. That shows what changed after our work.",
      },
      {
        q: "Do I need SEO as well as AEO?",
        a: "They work best together. Assistants often draw on the same pages that rank on Google, so a healthy, clear site helps both.",
      },
    ],
    related: [
      { href: "/services/seo", name: "SEO", text: "Rank on Google for what your customers actually search.", icon: "grow" },
      { href: "/services/grow#content", name: "Content and copywriting", text: "Pages, posts and guides in your voice.", icon: "grow" },
      { href: "/services/grow#local-listings", name: "Local listings", text: "Google Business Profile, maps and reviews in order.", icon: "grow" },
    ],
  },
  {
    id: "digital-marketing",
    group: "grow",
    service: "digital-marketing",
    short: "Digital marketing",
    linkName: "digital marketing",
    meta: {
      title: "Digital marketing for small businesses · Actuate Ops",
      description:
        "Ads, social media, email and WhatsApp campaigns planned around one clear goal, with tracking that shows what each campaign brought in. You approve the spend.",
    },
    intro: {
      title: "Digital marketing for small and growing businesses",
      lede: "We plan, run and track campaigns on ads, social media, email and WhatsApp, each one built around a clear goal such as enquiries or bookings.",
    },
    what: {
      title: "What is digital marketing?",
      answer:
        "Digital marketing is reaching customers through online ads, social media, email and WhatsApp. We plan each campaign around one clear goal, such as enquiries or bookings, run it and show you what it brought in. You agree the spend and approve every campaign before it runs.",
      more: "Paid ads put you in front of people who are searching or scrolling right now. Email and WhatsApp reach people who already know you, such as past customers. Tracking links each enquiry to the campaign behind it, so money goes to what works and stops going to what doesn't.",
    },
    who: {
      title: "Signs digital marketing would help.",
      lede: "If one or more of these sounds familiar, it is worth a conversation.",
      cards: [
        { title: "You post, but nothing comes of it", text: "Social posts go out, but you can't tell whether any of them bring in customers." },
        { title: "Ads cost money with no clear return", text: "You pay for Google or social ads and nobody can say what they brought in." },
        { title: "Past customers never hear from you", text: "You have a list of customers but no regular, useful way to stay in touch." },
        { title: "You need enquiries while search grows", text: "SEO takes time to build, and you want a steadier flow of enquiries in the meantime." },
      ],
    },
    get: {
      title: "Campaigns with a goal, and proof of what they did.",
      lede: "We agree the goal, the channels and the spend with you before anything runs.",
      extra: ["Ad copy and visuals in your brand style, approved by you"],
      note: {
        title: "What we can promise",
        text: "We can't promise a number of enquiries or sales. Results depend on your market, your offer and your budget. We promise clear goals, honest tracking and a monthly review that shows what each campaign brought in, so you decide where the money goes.",
      },
    },
    stages: {
      title: "How a marketing campaign runs.",
      lede: "The same three stages as every project we do. Each one ends with something you can see before you decide on the next.",
      sprint: "We agree the goal, the audience and the channels, set up tracking and plan the first campaign with you.",
      pilot: "We run the first campaign on a spend you are comfortable with, watch what it brings in and change what isn't working.",
      partner: "We run campaigns month by month, move spend towards what works and review the results with you every month.",
    },
    ai: {
      lede: "AI drafts and watches. A person agrees the spend and the message with you.",
      helps: [
        "AI drafts ad versions and suggests audiences and send times.",
        "AI flags campaigns that are not working, so a person can act early.",
      ],
      decides: [
        "A person agrees the spend and the message with you.",
        "You approve each campaign before it runs.",
      ],
    },
    faq: [
      {
        q: "How much should I spend on ads?",
        a: "It depends on your goal and your market. We suggest starting with a spend you are comfortable with, measuring what it brings in, then deciding whether to change it.",
      },
      {
        q: "Which channels should we use?",
        a: "The ones your customers already use. We look at who your customers are and where they spend their time, and start with a few channels rather than all of them.",
      },
      {
        q: "How do we know if a campaign worked?",
        a: "We set up tracking before a campaign starts, so each enquiry is linked to the campaign behind it. The monthly review shows what each one brought in, in plain words.",
      },
      {
        q: "Can you run WhatsApp campaigns?",
        a: "Yes, to customers who have agreed to hear from you. We follow WhatsApp's business messaging rules, so messages stay welcome and your account stays in good standing.",
      },
      {
        q: "Is digital marketing better than SEO?",
        a: "They do different jobs. Ads bring visits soon but stop when the spend stops. SEO builds over time and keeps working. Often the answer is some of each, and we help you choose the mix.",
      },
    ],
    related: [
      { href: "/services/seo", name: "SEO", text: "Rank on Google for what your customers actually search.", icon: "grow" },
      { href: "/services/aeo", name: "AEO", text: "Get named in ChatGPT, Gemini and Google's AI answers.", icon: "grow" },
      { href: "/services/dashboards", name: "Dashboards and reports", text: "Sales, stock, cash and customers, updated every day.", icon: "data" },
    ],
  },
  {
    id: "dashboards",
    group: "data",
    service: "dashboards",
    short: "Dashboards",
    linkName: "dashboards and reports",
    meta: {
      title: "Business dashboards and reports · Actuate Ops",
      description:
        "One screen for the numbers you run on: sales, stock, cash and customers, pulled from your own systems and updated daily, with unusual numbers explained.",
    },
    intro: {
      title: "Business dashboards and reports on one screen",
      lede: "We bring your sales, stock, cash and customer numbers from your own systems onto one screen, updated every day, with a plain explanation of each number.",
    },
    what: {
      title: "What is a business dashboard?",
      answer:
        "A business dashboard is one screen showing the numbers you run on, such as sales, stock, cash and customers, pulled from your own systems and updated every day. Reports are the same numbers sent to you on a schedule, by email or WhatsApp.",
      more: "Most businesses already have these numbers, spread across accounting software, spreadsheets, a shop system and a payment app. A dashboard gathers them in one place, so nobody copies figures by hand and everyone looks at the same numbers.",
    },
    who: {
      title: "Signs a dashboard would help.",
      lede: "If one or more of these sounds familiar, it is worth a conversation.",
      cards: [
        { title: "Your numbers live in many places", text: "Sales in one tool, stock in a spreadsheet and cash in your accounting software." },
        { title: "Reports are put together by hand", text: "Someone copies figures every week or month just to answer simple questions." },
        { title: "You find problems too late", text: "A stock shortage or a slow month shows up after it has already cost you." },
        { title: "People quote different figures", text: "Two people answer the same question with two different numbers." },
      ],
    },
    get: {
      title: "The numbers you run on, in one place.",
      lede: "We agree the questions and the numbers in the Sprint, before we connect anything.",
      extra: ["Access set so each person sees the numbers they need"],
      note: {
        title: "What we can promise",
        text: "Every number on the screen comes from your own systems, with a written definition of how it is worked out. Where your data has gaps or errors, we show them rather than hide them. The dashboard shows what is happening; the decisions stay with you.",
      },
    },
    stages: {
      title: "How a dashboard project runs.",
      lede: "The same three stages as every project we do. Each one ends with something you can see before you decide on the next.",
      sprint: "We list the questions your numbers should answer, find where each number lives and show you a clickable first version of the dashboard.",
      pilot: "We connect your real systems, check the numbers against your own records and switch on the daily updates.",
      partner: "We keep the connections working, add numbers when you need them and review the dashboard with you each month.",
    },
    ai: {
      lede: "AI points out what looks unusual. You decide what it means and what to do.",
      helps: [
        "AI spots unusual numbers and explains them in plain words.",
        "AI helps match fields between your systems when we connect them.",
      ],
      decides: [
        "You decide what counts as unusual and what to do about it.",
        "A person checks the numbers against your own records before the dashboard goes live.",
      ],
    },
    faq: [
      {
        q: "What can a business dashboard show?",
        a: "Any number your systems already hold, such as sales, stock, cash, orders and customers. We start with the questions you ask most often and add more over time.",
      },
      {
        q: "Which systems can you connect?",
        a: "Most tools that let you export or share data, such as accounting software, spreadsheets, shop and payment systems and your website. In the Sprint we check each of yours and tell you plainly if one can't be connected.",
      },
      {
        q: "How up to date are the numbers?",
        a: "They update every day. Some numbers can update more often if your systems allow it.",
      },
      {
        q: "Can I see the dashboard on my phone?",
        a: "Yes. It works on phone and desktop, and we can send summaries by email or WhatsApp on a schedule.",
      },
      {
        q: "Is our data safe?",
        a: "It stays in your systems wherever possible. We agree up front what the dashboard may read and who can see each number.",
      },
    ],
    related: [
      { href: "/services/data#integrations", name: "Integrations", text: "Connect the tools you already use so data is typed once.", icon: "data" },
      { href: "/services/data#data-migration", name: "Data clean-up and migration", text: "Move from spreadsheets and old software without losing history.", icon: "data" },
      { href: "/services/digital-marketing", name: "Digital marketing", text: "Ads, social media, email and WhatsApp campaigns.", icon: "grow" },
    ],
  },
];

const byId = new Map(SERVICE_PAGES.map((p) => [p.id, p]));

export function servicePage(id: ServicePageId): ServicePage {
  const p = byId.get(id);
  if (!p) throw new Error(`Unknown service page: ${id}`);
  return p;
}

/** The service in services.ts this page belongs to (throws on a mismatch). */
export function serviceOf(p: ServicePage): Service {
  const s = group(p.group).items.find((i) => i.id === p.service);
  if (!s) throw new Error(`Service page ${p.id}: no service ${p.service} in group ${p.group}`);
  return s;
}

/** The service page for a service on a group page, if it has one (service ids are unique across groups). */
export function pageForService(serviceId: string): ServicePage | undefined {
  return SERVICE_PAGES.find((p) => p.service === serviceId);
}
