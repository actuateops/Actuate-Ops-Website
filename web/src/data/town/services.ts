// DRAFT COPY: written by the agent, for the owner to correct.
//
// Words for the services hub (/services) and the five group pages
// (/services/build, /grow, /design, /data, /care).
// From docs/redesign/mockups/shared/content.js, used as written: the hub's
// eyebrow, title and lede; each group's name, line and AI line; each
// service's name and line; the "How we work" stages; the Talk to us words.
// Written by the agent (draft): everything else (page titles and
// descriptions, group intros, each service's question, "what it is",
// "what you get" and "how AI helps", and the small UI labels).
//
// Style: British English, sentence case, no em dashes, no exclamation marks,
// "we" voice. No numbers, prices, clients, results or guarantees.
import type { Sheet, StopId } from "./site.ts";

export type GroupId = Extract<StopId, "build" | "grow" | "design" | "data" | "care">;

export interface Service {
  /** Anchor on the group page, e.g. /services/grow#seo */
  id: string;
  name: string;
  /** One line (content.js). */
  line: string;
  /** The question the "what it is" text answers (h3). */
  ask: string;
  /** What it is: one or two sentences that answer the question directly. */
  what: string;
  /** What you get: three to five concrete deliverables. */
  get: string[];
  /** How AI helps and where a person decides. */
  ai: string;
}

export interface Group {
  id: GroupId;
  /** Group name (content.js), e.g. "Grow". */
  name: string;
  line: string;
  /** The group's AI line (content.js). */
  ai: string;
  /** One or two sentences under the h1 on the group page. */
  intro: string;
  /** The second colour sheet, alternated with the building's own down the page. */
  alt: Sheet;
  meta: { title: string; description: string };
  items: Service[];
}

export const GROUPS: Group[] = [
  {
    id: "build",
    name: "Build",
    line: "Websites, stores and apps your customers enjoy using.",
    ai: "AI drafts layouts, copy and test cases. Our designers and engineers decide what ships.",
    intro:
      "We design and build websites, online stores, web apps and mobile apps for small and growing businesses. Each one is fast, accessible and easy for your team to run.",
    alt: "terracotta",
    meta: {
      title: "Website, online store and app development · Actuate Ops",
      description:
        "Actuate Ops designs and builds websites, online stores, web apps and mobile apps, in Bengaluru and remotely. AI drafts the routine work; our people decide what ships.",
    },
    items: [
      {
        id: "websites",
        name: "Website design and development",
        line: "Fast, accessible websites that are easy for you to update.",
        ask: "What is website design and development?",
        what:
          "Website design and development is planning, designing and building your business website, then putting it live on your own domain. We build fast, accessible sites with a simple way for your team to change words and pictures without calling us.",
        get: [
          "A page map and wireframes, agreed before design starts",
          "Page designs for phone and desktop",
          "A built and tested website on your own domain",
          "An easy way to edit pages, posts and images",
          "Search basics set up: titles, descriptions, sitemap and analytics",
        ],
        ai: "AI drafts page layouts, first-pass copy and test cases, so a first version is ready sooner. Our designers choose the direction and our engineers review the code before anything goes live.",
      },
      {
        id: "online-stores",
        name: "Online stores",
        line: "Catalogue, cart and payments, linked to your stock.",
        ask: "What does building an online store involve?",
        what:
          "An online store is a website where customers browse your products, pay and follow their orders. We set up the catalogue, cart, payments and delivery options, and link them to your stock so you only sell what you have.",
        get: [
          "A product catalogue with search and filters",
          "Cart and checkout with the payment provider you choose",
          "Stock linked to your shop or warehouse records",
          "Order emails and a simple screen to manage orders",
          "Training for your team on adding products and handling orders",
        ],
        ai: "AI helps write product descriptions and sort products into categories from your existing lists. A person checks prices, descriptions and payment settings before anything is published.",
      },
      {
        id: "web-apps",
        name: "Web apps and portals",
        line: "Customer portals, booking systems and internal tools.",
        ask: "What is a web app or portal?",
        what:
          "A web app is software that runs in the browser, such as a customer portal, a booking system or an internal tool for your team. We build it around how your business actually works, with sign-in and the right permissions for each kind of user.",
        get: [
          "A map of the tasks the app should handle",
          "A clickable prototype to try before we build",
          "The working app with sign-in and user roles",
          "Admin screens for your team",
          "Handover notes and a plan for the next features",
        ],
        ai: "AI drafts screens, sample data and automated tests from the task map. We decide the data structure and permissions ourselves, and you approve each release.",
      },
      {
        id: "mobile-apps",
        name: "Mobile apps",
        line: "Native iOS and Android apps, from first sketch to the app stores.",
        ask: "What does mobile app development include?",
        what:
          "Mobile app development is designing, building and publishing an app for iPhone and Android phones. We take it from first sketch to the App Store and Google Play, and keep it working as phones and store rules change.",
        get: [
          "Sketches and a clickable prototype",
          "Native apps for iOS and Android",
          "Sign-in, notifications and the features we agree",
          "Store listings, screenshots and submission",
          "A plan for updates once the app is live",
        ],
        ai: "AI speeds up repetitive code, screen variants and test scripts. Our engineers make the structure and security decisions, and test on real phones before each release.",
      },
    ],
  },
  {
    id: "grow",
    name: "Grow",
    line: "Get found, get chosen, get the enquiry.",
    ai: "AI researches keywords and drafts content every week. A person checks every word before it goes out.",
    intro:
      "We help customers find you on Google, in AI answers and on maps, then turn that attention into enquiries with marketing and clear writing.",
    alt: "sage",
    meta: {
      title: "SEO, AEO and digital marketing · Actuate Ops",
      description:
        "SEO, AEO, digital marketing, content and local listings from Actuate Ops. Help customers find you on Google, in AI answers and on maps, with a person checking every word.",
    },
    items: [
      {
        id: "seo",
        name: "SEO",
        line: "Rank on Google for what your customers actually search.",
        ask: "What is SEO?",
        what:
          "SEO (search engine optimisation) is the work that helps your website appear in Google results for the things your customers search for. It covers the site's technical health, the words on each page and the links that point to it.",
        get: [
          "A keyword map based on what your customers search",
          "Technical fixes: speed, structure, sitemap and broken links",
          "Page titles, descriptions and headings written for search",
          "New pages planned around real customer questions",
          "A monthly report in plain words",
        ],
        ai: "AI researches keywords, groups searches by what people want and drafts page changes. A person checks every change against your business and your voice before it goes live.",
      },
      {
        id: "aeo",
        name: "AEO",
        line: "Get named in ChatGPT, Gemini and Google's AI answers.",
        ask: "What is AEO?",
        what:
          "AEO (answer engine optimisation) is making your business easy for AI assistants such as ChatGPT, Gemini and Google's AI answers to understand and mention. It means clear answers on your pages, structured data, and the same facts about you everywhere online.",
        get: [
          "A check of how AI assistants describe your business today",
          "Clear question and answer content on your key pages",
          "Structured data (schema) so machines read your facts correctly",
          "Matching business details across listings and profiles",
          "Regular checks of what the assistants say, with fixes",
        ],
        ai: "AI asks the assistants many customer questions and drafts answers for your pages. A person makes sure every claim is true and every fact about you is correct.",
      },
      {
        id: "digital-marketing",
        name: "Digital marketing",
        line: "Ads, social media, email and WhatsApp campaigns.",
        ask: "What does digital marketing cover?",
        what:
          "Digital marketing is reaching customers through online ads, social media, email and WhatsApp. We plan each campaign around one clear goal, such as enquiries or bookings, run it and show you what it brought in.",
        get: [
          "A campaign plan with goals, audiences and channels",
          "Google and social media ads, set up and managed",
          "Email and WhatsApp campaigns to your own customer list",
          "Tracking that links each enquiry to the campaign behind it",
          "A monthly review of what worked and what to change",
        ],
        ai: "AI drafts ad versions, suggests audiences and send times, and flags campaigns that are not working. A person agrees the spend and the message with you, and approves each campaign before it runs.",
      },
      {
        id: "content",
        name: "Content and copywriting",
        line: "Pages, posts and guides in your voice.",
        ask: "What is content and copywriting?",
        what:
          "Content and copywriting is writing the words on your website, blog, social posts and guides. We write in your voice, answer the questions your customers ask and keep every fact accurate.",
        get: [
          "A short voice guide so everything sounds like you",
          "Website pages written or rewritten",
          "Blog posts and guides planned around real questions",
          "Social posts and newsletters",
          "An edit and fact check before anything is published",
        ],
        ai: "AI drafts outlines and first versions from your notes and past material. A person checks every word, every fact and the tone before anything goes out.",
      },
      {
        id: "local-listings",
        name: "Local listings",
        line: "Google Business Profile, maps and reviews in order.",
        ask: "What are local listings?",
        what:
          "Local listings are your business profiles on Google Maps, Google Business Profile and other directories people use to find nearby businesses. We set them up, keep your hours, photos and details correct, and help you reply to reviews.",
        get: [
          "Your Google Business Profile set up or tidied up",
          "The same name, address and phone number on every listing",
          "Photos, services and opening hours kept up to date",
          "Review replies drafted for you to approve",
          "Regular posts and updates on your profile",
        ],
        ai: "AI drafts review replies and profile posts, and spots listings with wrong details. You or our team approve each reply before it is posted.",
      },
    ],
  },
  {
    id: "design",
    name: "Design",
    line: "A look and feel people remember.",
    ai: "AI explores many directions quickly. You choose, we refine by hand.",
    intro:
      "We create the look of your business and the screens of your website and apps, so people recognise you and find their way on the first visit.",
    alt: "mustard",
    meta: {
      title: "Brand identity, UI and UX design, graphics and video · Actuate Ops",
      description:
        "Brand identity, UI and UX design, graphics and short videos from Actuate Ops. AI explores many directions quickly; you choose, and our designers refine by hand.",
    },
    items: [
      {
        id: "brand-identity",
        name: "Brand identity",
        line: "Logo, colours, type and a simple brand guide.",
        ask: "What is brand identity design?",
        what:
          "Brand identity design is creating the look people recognise as your business: the logo, colours, typefaces and the way they work together. We finish with a simple guide so anyone can use them correctly.",
        get: [
          "A short brief on your business, customers and competitors",
          "Logo directions, then one refined logo in every format you need",
          "A colour palette and typefaces",
          "Templates for everyday items such as social posts and letterheads",
          "A simple brand guide",
        ],
        ai: "AI helps us explore many directions quickly at the start. You choose the direction, and our designers refine the final logo and guide by hand.",
      },
      {
        id: "ui-ux",
        name: "UI and UX design",
        line: "Screens that are clear on the first visit.",
        ask: "What is UI and UX design?",
        what:
          "UX (user experience) design works out how people move through your website or app to get a task done. UI (user interface) design is how each screen looks. Together they make screens clear on the first visit.",
        get: [
          "User journeys for the main tasks",
          "Wireframes of the key screens",
          "Visual designs for phone and desktop",
          "A clickable prototype to test with people",
          "A design file and component list your developers can build from",
        ],
        ai: "AI generates screen variations and checks designs for contrast and consistency. A designer decides what works, and we try the important screens with people before anything is built.",
      },
      {
        id: "graphics-video",
        name: "Graphics and video",
        line: "Social posts, banners and short product videos.",
        ask: "What graphics and video work do you do?",
        what:
          "We make the everyday visuals a business needs: social media posts, banners, flyers and short product or explainer videos, all in your brand style.",
        get: [
          "Templates for social media posts and stories",
          "Banners for your website, ads and marketplaces",
          "Print items such as flyers and menus",
          "Short product and explainer videos",
          "Files sized correctly for every place you use them",
        ],
        ai: "AI helps with resizing, background clean-up, captions and first drafts of video scripts. A designer composes each piece, and you approve it before it is used.",
      },
    ],
  },
  {
    id: "data",
    name: "Data",
    line: "See your business on one screen.",
    ai: "AI spots unusual numbers and explains them in plain words.",
    intro:
      "We bring the numbers from your tools onto one screen, connect your tools so data is typed once, and move old records into new systems without losing history.",
    alt: "terracotta",
    meta: {
      title: "Dashboards, integrations and data migration · Actuate Ops",
      description:
        "Business dashboards and reports, software integrations, and data clean-up and migration from Actuate Ops. See your business on one screen, with numbers explained in plain words.",
    },
    items: [
      {
        id: "dashboards",
        name: "Dashboards and reports",
        line: "Sales, stock, cash and customers, updated every day.",
        ask: "What is a business dashboard?",
        what:
          "A business dashboard is one screen showing the numbers you run on, such as sales, stock, cash and customers, pulled from your own systems and updated every day. Reports are the same numbers sent to you on a schedule.",
        get: [
          "A list of the questions your numbers should answer",
          "A dashboard that works on phone and desktop",
          "Automatic daily updates from your systems",
          "Scheduled summaries by email or WhatsApp",
          "A clear definition of every number on the screen",
        ],
        ai: "AI spots unusual numbers and explains them in plain words. You decide what counts as unusual and what to do about it.",
      },
      {
        id: "integrations",
        name: "Integrations",
        line: "Connect the tools you already use so data is typed once.",
        ask: "What is a software integration?",
        what:
          "An integration connects tools you already use, such as your website, accounting software, customer records and spreadsheets, so data entered once appears everywhere it is needed.",
        get: [
          "A map of your tools and where data is typed twice",
          "Connections between your tools, built and tested",
          "Alerts if a connection stops working",
          "A simple log of what moved and when",
          "Notes that explain each connection",
        ],
        ai: "AI helps match fields between systems and drafts the connection code. An engineer reviews each connection and tests it on your real data before switching it on.",
      },
      {
        id: "data-migration",
        name: "Data clean-up and migration",
        line: "Move from spreadsheets and old software without losing history.",
        ask: "What is data clean-up and migration?",
        what:
          "Data migration is moving your records from spreadsheets or old software into a new system. Clean-up comes first: removing duplicates, fixing formats and filling gaps, so nothing is lost or muddled on the way.",
        get: [
          "A check of your current data and its problems",
          "Cleaned records, with duplicates merged",
          "A tested move into the new system",
          "Checks that totals and history match after the move",
          "A safe copy of the original data",
        ],
        ai: "AI finds likely duplicates, odd formats and missing values across large files. A person decides every merge or fix that changes your records.",
      },
    ],
  },
  {
    id: "care",
    name: "Care",
    line: "We keep it running, safe and up to date.",
    ai: "AI watches for problems around the clock and tells a person straight away.",
    intro:
      "Once your website or app is live, we host it, keep it updated and safe, back it up every day and stay a message away when you need a change.",
    alt: "pink",
    meta: {
      title: "Website hosting, security, backups and support · Actuate Ops",
      description:
        "Hosting and care, security and daily backups, and support from a named person at Actuate Ops. We keep your website and apps running, safe and up to date.",
    },
    items: [
      {
        id: "hosting",
        name: "Hosting and care",
        line: "Fast hosting, updates and monitoring, handled for you.",
        ask: "What are website hosting and care?",
        what:
          "Hosting is where your website or app runs on the internet. Care is the regular work that keeps it fast and working: updates, monitoring and small fixes, handled for you.",
        get: [
          "Fast, secure hosting, set up and managed",
          "Software updates applied and tested",
          "Monitoring for downtime and slow pages",
          "Small content changes and fixes",
          "A short monthly note on what we did",
        ],
        ai: "AI watches for errors and slowdowns around the clock and tells a person straight away. That person decides on the fix and applies it.",
      },
      {
        id: "security",
        name: "Security and backups",
        line: "Sign-in, permissions and daily backups done properly.",
        ask: "What do security and backups include?",
        what:
          "Security and backups protect your website, apps and data: safe sign-in, the right permissions for each person, regular security updates and daily backups you can restore from.",
        get: [
          "Safe sign-in, with two-step login where it matters",
          "Permissions set by role",
          "Daily backups kept in a separate place",
          "Restore tests, so we know the backups work",
          "Security updates applied promptly",
        ],
        ai: "AI scans activity logs for unusual sign-ins and known weaknesses, and alerts us. A person checks each alert and decides what to do.",
      },
      {
        id: "support",
        name: "Support",
        line: "A named person to message when something needs changing.",
        ask: "How does support work?",
        what:
          "Support means you have a named person to message when something needs changing or stops working. You reach them by email or WhatsApp, and they handle the request or bring in the right person.",
        get: [
          "A named contact who knows your setup",
          "Requests by email or WhatsApp",
          "A simple list of open requests and where each one stands",
          "Short guides and help for your team",
          "Advice when you plan something new",
        ],
        ai: "AI sorts incoming requests and drafts answers to common questions. Your named person reads each request and replies.",
      },
    ],
  },
];

const byId = new Map(GROUPS.map((g) => [g.id, g]));
export function group(id: GroupId): Group {
  const g = byId.get(id);
  if (!g) throw new Error(`Unknown service group: ${id}`);
  return g;
}

/** Where the "Next building" cue goes from each group (Build → Grow → Design → Data → Care → Your AI OS). */
export const NEXT_BUILDING: Record<GroupId, { href: string; name: string; icon: StopId }> = {
  build: { href: "/services/grow", name: "Growth tower", icon: "grow" },
  grow: { href: "/services/design", name: "Design atelier", icon: "design" },
  design: { href: "/services/data", name: "Data observatory", icon: "data" },
  data: { href: "/services/care", name: "Care depot", icon: "care" },
  care: { href: "/ai-os", name: "Your AI OS", icon: "aios" },
};

/** The services hub (/services). Eyebrow, title and lede from content.js. */
export const HUB = {
  meta: {
    title: "Services: websites, apps, marketing, design, data and care · Actuate Ops",
    description:
      "One team for websites, online stores, apps, SEO and AEO, marketing, design, dashboards, hosting and support. Based in Bengaluru, working remotely anywhere.",
  },
  eyebrow: "Services",
  title: "One team for everything digital.",
  lede: "AI does the first draft of the routine work, so our people spend their time on the decisions. You get more done, sooner, at a fair price.",
  buildings: {
    eyebrow: "Five buildings",
    title: "Pick a building to look inside.",
    lede: "Each building holds one kind of work. Open one to see every service in it, what you get and where a person decides.",
    enter: "Stops 01 to 05 · Services",
  },
  /** UI labels on the hub cards. */
  aiLabel: "Where AI helps",
  open: (name: string) => `Look inside the ${name}`,
  next: { href: "/ai-os", name: "Your AI OS", icon: "aios" as StopId },
};

/** Small UI labels on the group pages. */
export const LABELS = {
  services: "Services",
  inside: "You are inside the",
  jump: "In this building",
  aiLabel: "Where AI helps",
  progress: (n: number, of: number) => `Service ${n} of ${of}`,
  getTitle: "What you get",
  aiTitle: "How AI helps, and where a person decides",
  nextInside: "Next in this building",
  nextBuilding: "Next building",
  allServices: "All services",
  readMore: (name: string) => `Read more about ${name}`, // DRAFT
};

/** "How a project runs" strip. Lede and stages from content.js (how). */
export const HOW_STRIP = {
  id: "how-runs",
  eyebrow: "How we work",
  title: "How a project runs",
  lede: "The same three stages for a website, an app or your AI OS. Each stage earns the right to the next.",
  stages: [
    { number: "01", name: "Sprint", when: "Weeks 1 to 2", title: "We sit with your team and plan it." },
    { number: "02", name: "Pilot", when: "Weeks 3 to 6", title: "We build it and switch it on gently." },
    { number: "03", name: "Partner", when: "Ongoing", title: "We run it and keep improving it." },
  ],
  more: "See how we work",
  href: "/how",
};

/** The closing band. Words from content.js (talk). */
export const TALK_BAND = {
  id: "talk",
  eyebrow: "Talk to us",
  title: "Tell us what you want to build.",
  lede: "A short message is enough. We usually reply within two working days.",
  primary: { label: "Talk to us", href: "/talk" },
};

/** Who provides the services and where (JSON-LD). Matches the layout's ProfessionalService. */
export const AREA_SERVED = [{ "@type": "City", name: "Bengaluru" }, "Worldwide (remote)"];
