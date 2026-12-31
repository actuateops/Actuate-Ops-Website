// The base demo for Studio OS: the agency's team (Neelesh Jain, owner;
// Riya Sharma, account manager; Kabir Rao, team member), made-up business
// details for bills, and four made-up clients (Saffron Table, Indigo Loom,
// Brightpath Learning and Greenleaf Organics) with their contacts and one
// to three projects each. Every project has stages and items; between them
// the items are in every status, some overdue and some due this week, some
// shown to the client and some internal. Every date is relative to today,
// and records keep the same ids across resets. Features' own demo data
// runs after this (features.ts).
import { addDays } from "../../../shared/dates.ts";
import { gstinCheckChar } from "../../../shared/gst.ts";
import type { GroupColour, Priority, Service } from "../../../shared/products/studio/vocab.ts";
import { setSetting } from "../../db.ts";
import { todayOf } from "../../context.ts";
import type { Env } from "../../env.ts";
import { Batch, seedUsers, stamp } from "../../seed/kit.ts";
import { newPortalKey, progressOf, type ClientStatus, type ItemStatus, type ProjectStatus } from "./core.ts";
/** The demo team's user ids (seedUsers gives u_demo_<role>). */
export const DEMO_TEAM = { owner: "u_demo_owner", manager: "u_demo_manager", member: "u_demo_member" } as const;
type Who = keyof typeof DEMO_TEAM;
interface ItemSpec {
  t: string;
  s: ItemStatus;
  /** Days from today. */
  start: number;
  due: number;
  who?: Who;
  p?: Priority;
  show?: boolean;
  d?: string;
  note?: string;
}
interface StageSpec {
  name: string;
  colour: GroupColour;
  items: ItemSpec[];
  hidden?: boolean;
}
interface ProjectSpec {
  key: string;
  name: string;
  service: Service;
  billing: "one_time" | "monthly";
  status: ProjectStatus;
  start: number;
  /** Days from today; none for a monthly retainer that carries on. */
  due?: number;
  /** Rupees (a month, for a retainer). */
  fee: number;
  lead: Who;
  summary: string;
  note?: string;
  stages: StageSpec[];
}
interface ContactSpec {
  name: string;
  title: string;
  approve: boolean;
  portal: boolean;
  notify: "email" | "whatsapp" | "none";
  digest?: "instant" | "daily";
  /** Without one, the contact has no email address. */
  email?: boolean;
}
interface ClientSpec {
  key: string;
  name: string;
  domain: string;
  status: ClientStatus;
  industry: string;
  city: string;
  state: string;
  address: string;
  colour: GroupColour;
  manager: Who;
  welcome: string;
  notes: string;
  contacts: ContactSpec[];
  projects: ProjectSpec[];
}
const CLIENTS: ClientSpec[] = [
  {
    key: "saffron",
    name: "Saffron Table",
    domain: "saffrontable",
    status: "active",
    industry: "Restaurant group",
    city: "Pune",
    state: "27",
    address: "Koregaon Park, Pune 411001",
    colour: "orange",
    manager: "manager",
    welcome: "Welcome, Saffron Table team. Here you can follow the new website, local search and social media work, approve designs and send us what we need.",
    notes: "Four outlets. Aditi approves everything customer-facing; Rohan handles day-to-day marketing.",
    contacts: [
      { name: "Aditi Kulkarni", title: "Founder", approve: true, portal: true, notify: "email" },
      { name: "Rohan Deshpande", title: "Marketing manager", approve: false, portal: true, notify: "whatsapp", digest: "daily" },
      { name: "Meera Joshi", title: "Accounts", approve: false, portal: false, notify: "email" },
    ],
    projects: [
      {
        key: "web",
        name: "Website rebuild",
        service: "website",
        billing: "one_time",
        status: "active",
        start: -28,
        due: 24,
        fee: 180_000,
        lead: "manager",
        summary: "A new website for all four outlets, with menus, table bookings and private dining enquiries, built to load fast on phones.",
        note: "The booking provider is slow to reply: chase them every Monday.",
        stages: [
          {
            name: "Kick-off",
            colour: "blue",
            items: [
              { t: "Kick-off call and goals", s: "done", start: -28, due: -27, who: "manager", show: true, d: "Goals agreed: more direct bookings and fewer phone calls about menus and timings." },
              { t: "Sitemap and page list", s: "done", start: -27, due: -24, who: "manager", show: true },
            ],
          },
          {
            name: "Content check",
            colour: "purple",
            items: [
              { t: "Menus and opening hours for each outlet", s: "waiting_client", start: -20, due: -3, who: "member", p: "high", show: true, d: "We need the current menus and opening hours for all four outlets to build their pages." },
              { t: "Photo shoot shortlist", s: "done", start: -21, due: -15, who: "member", show: true },
            ],
          },
          {
            name: "Design",
            colour: "green",
            items: [
              { t: "Home page design", s: "review", start: -14, due: 1, who: "owner", p: "high", show: true, d: "The first design of the home page, ready for your comments." },
              { t: "Menu page design", s: "working", start: -7, due: 4, who: "member", show: true },
              { t: "Table booking flow", s: "stuck", start: -10, due: -2, who: "member", p: "critical", note: "Waiting for the booking provider's developer documentation." },
            ],
          },
          {
            name: "Build and test",
            colour: "orange",
            items: [
              { t: "Build the page templates", s: "not_started", start: 5, due: 15, who: "member" },
              { t: "Connect table bookings", s: "not_started", start: 8, due: 16, who: "member", p: "high" },
              { t: "Speed and accessibility checks", s: "not_started", start: 16, due: 19, who: "owner", show: true },
            ],
          },
          {
            name: "Launch",
            colour: "red",
            items: [
              { t: "Go-live checklist", s: "not_started", start: 20, due: 23, who: "manager" },
              { t: "Point the domain to the new site", s: "not_started", start: 23, due: 24, who: "owner", show: true, d: "We switch the domain on launch day. The old site stays up until then." },
            ],
          },
        ],
      },
      {
        key: "seo",
        name: "Local SEO",
        service: "seo",
        billing: "monthly",
        status: "active",
        start: -60,
        fee: 35_000,
        lead: "member",
        summary: "Monthly local search work for all four outlets: Google Business Profiles, location pages and reviews.",
        stages: [
          {
            name: "Set-up",
            colour: "navy",
            items: [
              { t: "Verify all four Google Business Profiles", s: "waiting_client", start: -12, due: -1, who: "member", p: "high", show: true, d: "Each outlet's manager needs to accept our invitation to manage its profile." },
              { t: "Fix duplicate map listings", s: "working", start: -6, due: 2, who: "member" },
            ],
          },
          {
            name: "This month",
            colour: "green",
            items: [
              { t: "Location pages for the two newest outlets", s: "review", start: -8, due: 3, who: "member", show: true, d: "Draft pages for the two newest outlets, with directions, timings and parking." },
              { t: "Monthly keyword ranking check", s: "done", start: -5, due: -4, who: "member", show: true },
              { t: "Reply to new Google reviews", s: "working", start: -3, due: 5, who: "manager", p: "low" },
            ],
          },
          {
            name: "Reporting",
            colour: "teal",
            items: [{ t: "Monthly SEO report", s: "not_started", start: 6, due: 8, who: "manager", show: true }],
          },
        ],
      },
      {
        key: "social",
        name: "Social media and ads",
        service: "marketing",
        billing: "monthly",
        status: "active",
        start: -45,
        fee: 60_000,
        lead: "manager",
        summary: "Instagram content, Meta ads for weekend brunch and private dining, and a monthly results report.",
        stages: [
          {
            name: "Content calendar",
            colour: "pink",
            items: [
              { t: "Next month's content calendar", s: "review", start: -4, due: 2, who: "manager", show: true, d: "Twelve posts and four reels, planned around the outlets' events." },
              { t: "Weekend brunch reel", s: "working", start: -2, due: 3, who: "member", show: true },
              { t: "Chef's table carousel", s: "not_started", start: 3, due: 9, who: "member" },
            ],
          },
          {
            name: "Ads",
            colour: "orange",
            items: [
              { t: "Private dining lead ads", s: "working", start: -10, due: 6, who: "manager", p: "high", note: "Cost per lead went up this week. Test a shorter form." },
              { t: "Approve the festive weekend ad budget", s: "waiting_client", start: -5, due: 0, who: "manager", p: "high", show: true, d: "Please confirm the budget for the festive weekend so we can schedule the campaign." },
            ],
          },
          {
            name: "Reporting",
            colour: "teal",
            items: [{ t: "Last month's results report", s: "done", start: -9, due: -7, who: "manager", show: true }],
          },
        ],
      },
    ],
  },
  {
    key: "indigo",
    name: "Indigo Loom",
    domain: "indigoloom",
    status: "onboarding",
    industry: "Handloom fashion label",
    city: "Jaipur",
    state: "08",
    address: "C-Scheme, Jaipur 302001",
    colour: "purple",
    manager: "owner",
    welcome: "Welcome, Indigo Loom team. Your new brand identity and online store come together here, step by step, with everything waiting for your approval.",
    notes: "Kavya decides on all design work. Arjun prefers a phone call to messages.",
    contacts: [
      { name: "Kavya Rathore", title: "Founder and creative director", approve: true, portal: true, notify: "whatsapp" },
      { name: "Arjun Mehta", title: "Operations lead", approve: false, portal: false, notify: "none" },
    ],
    projects: [
      {
        key: "brand",
        name: "Brand identity refresh",
        service: "branding",
        billing: "one_time",
        status: "active",
        start: -18,
        due: 30,
        fee: 120_000,
        lead: "owner",
        summary: "A refreshed logo, colours and type that reflect the label's hand-woven craft, with simple brand guidelines.",
        stages: [
          {
            name: "Discovery",
            colour: "blue",
            items: [
              { t: "Brand questionnaire", s: "done", start: -18, due: -15, who: "owner", show: true },
              { t: "Mood boards", s: "done", start: -14, due: -9, who: "member", show: true },
            ],
          },
          {
            name: "Concepts",
            colour: "purple",
            items: [
              { t: "Logo concepts, first round", s: "review", start: -8, due: 2, who: "owner", p: "high", show: true, d: "Three logo directions, ready for your feedback." },
              { t: "Colour palette from natural dyes", s: "working", start: -5, due: 4, who: "member", show: true },
            ],
          },
          {
            name: "Refinement",
            colour: "pink",
            items: [
              { t: "Typography pairing", s: "not_started", start: 3, due: 10, who: "member" },
              { t: "Swing tag and label designs", s: "not_started", start: 8, due: 18, who: "member", p: "low" },
            ],
          },
          {
            name: "Guidelines",
            colour: "navy",
            items: [
              { t: "Brand guidelines document", s: "not_started", start: 18, due: 28, who: "owner", show: true },
              { t: "Hand-over of logo files", s: "not_started", start: 28, due: 30, who: "member", show: true },
            ],
          },
        ],
      },
      {
        key: "store",
        name: "Online store website",
        service: "website",
        billing: "one_time",
        status: "planning",
        start: 7,
        due: 75,
        fee: 240_000,
        lead: "manager",
        summary: "An online store for the new collection, with size guides, care instructions and secure payments.",
        note: "Starts once the brand colours are approved.",
        stages: [
          {
            name: "Kick-off",
            colour: "blue",
            items: [
              { t: "Product list for the new collection", s: "waiting_client", start: -6, due: 1, who: "member", show: true, d: "Please share the product list for the new collection so we can plan the photo shoot." },
              { t: "Kick-off workshop", s: "not_started", start: 7, due: 7, who: "manager", show: true },
            ],
          },
          {
            name: "Content check",
            colour: "purple",
            items: [{ t: "Size guide and care instructions", s: "not_started", start: 10, due: 20, who: "member", show: true }],
          },
          {
            name: "Design",
            colour: "green",
            items: [{ t: "Store home and product page designs", s: "not_started", start: 20, due: 38, who: "owner" }],
          },
        ],
      },
    ],
  },
  {
    key: "brightpath",
    name: "Brightpath Learning",
    domain: "brightpathlearning",
    status: "active",
    industry: "Coaching institute",
    city: "Bengaluru",
    state: "29",
    address: "Jayanagar 4th Block, Bengaluru 560011",
    colour: "blue",
    manager: "manager",
    welcome: "Welcome, Brightpath team. Follow your CRM set-up and AI OS rollout here, and send us what we need to keep them moving.",
    notes: "Admissions season peaks next quarter: the CRM must be live before then.",
    contacts: [
      { name: "Suresh Iyer", title: "Director", approve: true, portal: true, notify: "email", digest: "daily" },
      { name: "Lakshmi Narayan", title: "Head of admissions", approve: true, portal: true, notify: "email" },
      { name: "Farhan Khan", title: "IT administrator", approve: false, portal: false, notify: "whatsapp" },
    ],
    projects: [
      {
        key: "crm",
        name: "CRM set-up for admissions",
        service: "crm",
        billing: "one_time",
        status: "active",
        start: -35,
        due: 14,
        fee: 90_000,
        lead: "manager",
        summary: "One place for every admissions enquiry, from the first call to enrolment, with follow-up reminders for counsellors.",
        stages: [
          {
            name: "Discovery",
            colour: "blue",
            items: [
              { t: "Map the admissions process", s: "done", start: -35, due: -30, who: "manager", show: true },
              { t: "Agree lead stages and fields", s: "done", start: -30, due: -25, who: "manager", show: true },
            ],
          },
          {
            name: "Set-up",
            colour: "green",
            items: [
              { t: "Set up pipelines and fields", s: "done", start: -24, due: -14, who: "member" },
              { t: "Capture WhatsApp enquiries", s: "working", start: -10, due: 3, who: "member", p: "high", show: true },
              { t: "Follow-up reminder rules", s: "review", start: -6, due: 1, who: "manager", show: true, d: "Counsellors get a reminder when an enquiry has had no reply for a day." },
            ],
          },
          {
            name: "Data import",
            colour: "orange",
            items: [
              { t: "Last year's enquiries as a spreadsheet", s: "waiting_client", start: -15, due: -5, who: "manager", p: "high", show: true, d: "We need last year's enquiries as a spreadsheet to bring them into the CRM." },
              { t: "Remove duplicate leads", s: "stuck", start: -4, due: -1, who: "member", note: "Phone numbers are stored in three formats. Agree a cleaning rule with Farhan." },
            ],
          },
          {
            name: "Training",
            colour: "teal",
            items: [
              { t: "Counsellor training session", s: "not_started", start: 8, due: 10, who: "manager", show: true },
              { t: "Admin hand-over", s: "not_started", start: 12, due: 14, who: "owner", show: true },
            ],
          },
        ],
      },
      {
        key: "aios",
        name: "AI OS rollout",
        service: "ai_os",
        billing: "monthly",
        status: "waiting",
        start: -10,
        fee: 75_000,
        lead: "owner",
        summary: "An AI assistant that drafts replies to admissions enquiries for counsellors to approve, brought in one step at a time.",
        note: "Start shadow mode only after the CRM import is done.",
        stages: [
          {
            name: "Audit",
            colour: "blue",
            items: [
              { t: "Audit of enquiry replies", s: "done", start: -10, due: -6, who: "owner", show: true },
              { t: "Three months of past enquiries", s: "waiting_client", start: -6, due: 2, who: "owner", p: "high", show: true, d: "Please export the last three months of enquiries and replies so we can test answers against them." },
            ],
          },
          {
            name: "Test on past work",
            colour: "purple",
            items: [{ t: "Test draft answers on past enquiries", s: "not_started", start: 3, due: 12, who: "owner" }],
          },
          {
            name: "Shadow mode",
            colour: "orange",
            items: [{ t: "Shadow mode: drafts checked, none sent", s: "not_started", start: 13, due: 27, who: "owner", show: true }],
          },
          {
            name: "Assisted",
            colour: "green",
            items: [{ t: "Assisted mode: counsellors approve each reply", s: "not_started", start: 28, due: 42, who: "manager", show: true }],
          },
          {
            name: "Live",
            colour: "navy",
            items: [{ t: "Go live for routine questions", s: "not_started", start: 43, due: 45, who: "owner", p: "high", show: true }],
          },
        ],
      },
    ],
  },
  {
    key: "greenleaf",
    name: "Greenleaf Organics",
    domain: "greenleaforganics",
    status: "paused",
    industry: "Organic grocery delivery",
    city: "Hyderabad",
    state: "36",
    address: "Madhapur, Hyderabad 500081",
    colour: "green",
    manager: "owner",
    welcome: "Welcome, Greenleaf team. Your marketing is paused while the new app is built; this is where we'll plan the restart together.",
    notes: "Retainer paused until their new delivery app is live. Check in at the start of next month.",
    contacts: [
      { name: "Pooja Reddy", title: "Co-founder", approve: true, portal: true, notify: "email" },
      { name: "Vikram Rao", title: "Growth lead", approve: false, portal: false, notify: "whatsapp", digest: "daily", email: false },
    ],
    projects: [
      {
        key: "ads",
        name: "Performance marketing",
        service: "marketing",
        billing: "monthly",
        status: "on_hold",
        start: -90,
        fee: 50_000,
        lead: "manager",
        summary: "Meta and Google ads for new subscribers in Hyderabad, paused while the delivery app is rebuilt.",
        note: "Their developers still have to add conversion tracking to the new app.",
        stages: [
          {
            name: "Set-up",
            colour: "navy",
            hidden: true,
            items: [
              { t: "Ad accounts and tracking", s: "done", start: -90, due: -84, who: "member" },
              { t: "Audience lists", s: "done", start: -84, due: -80, who: "member" },
            ],
          },
          {
            name: "Campaigns",
            colour: "orange",
            items: [
              { t: "Weekly vegetable box campaign", s: "done", start: -80, due: -40, who: "manager", show: true },
              { t: "Conversion tracking in the new app", s: "stuck", start: -20, due: -8, who: "member", p: "high", note: "Waiting on their developers to add the tracking code." },
              { t: "Approve the restart budget", s: "waiting_client", start: -7, due: 5, who: "manager", show: true, d: "Please approve the monthly ad budget for the restart once the new app is live." },
            ],
          },
          {
            name: "Reporting",
            colour: "teal",
            items: [{ t: "Last campaign's results", s: "done", start: -40, due: -38, who: "manager", show: true }],
          },
        ],
      },
      {
        key: "festive",
        name: "Festive season campaign",
        service: "marketing",
        billing: "one_time",
        status: "done",
        start: -150,
        due: -100,
        fee: 45_000,
        lead: "manager",
        summary: "A festive gift hamper campaign on Instagram and WhatsApp.",
        stages: [
          { name: "Plan", colour: "blue", items: [{ t: "Campaign plan and budget", s: "done", start: -150, due: -145, who: "manager", show: true }] },
          {
            name: "Run",
            colour: "orange",
            items: [
              { t: "Hamper launch posts", s: "done", start: -140, due: -120, who: "member", show: true },
              { t: "WhatsApp broadcast to past customers", s: "done", start: -125, due: -118, who: "manager" },
            ],
          },
          { name: "Wrap-up", colour: "teal", items: [{ t: "Results and learnings", s: "done", start: -105, due: -100, who: "manager", show: true }] },
        ],
      },
    ],
  },
];
const P = (rupees: number) => Math.round(rupees * 100);
const slug = (name: string) => name.split(" ")[0]!.toLowerCase();
/** A GSTIN in the right format with a working check digit, for a made-up business (its PAN is all zeros). */
const fakeGstin = (state: string, letter: string) => {
  const first = `${state}AAAF${letter}0000A1Z`;
  return first + gstinCheckChar(first);
};
export async function seedStudio(env: Env): Promise<void> {
  const today = todayOf(env);
  const d = (n: number) => addDays(today, n);
  await seedUsers(env.DB, [
    { role: "owner", name: "Neelesh Jain", email: "neelesh@actuateops.example", phone: "+919000030081" },
    { role: "manager", name: "Riya Sharma", email: "riya@actuateops.example", phone: "+919000030082" },
    { role: "member", name: "Kabir Rao", email: "kabir@actuateops.example", phone: "+919000030083" },
  ]);
  await setSetting(env.DB, "business", {
    legal_name: "Actuate Ops (demo)",
    phone: "+919000030080",
    email: "hello@actuateops.example",
    address: "Demo office, 12 Example Road, Indiranagar, Bengaluru 560038",
    city: "Bengaluru",
    gstin: fakeGstin("29", "A"),
    upi: "actuate.demo@examplebank",
    website: "",
    review_link: "",
  });
  const b = new Batch();
  let phone = 1;
  for (const c of CLIENTS) {
    const clientId = `cli_demo_${c.key}`;
    const created = stamp(d(Math.min(...c.projects.map((p) => p.start)) - 7));
    const contacts = c.contacts.map((x) => ({ ...x, phone: `+9190000300${String(phone++).padStart(2, "0")}`, mail: x.email === false ? "" : `${slug(x.name)}@${c.domain}.example` }));
    b.add(
      "client",
      {
        name: c.name,
        status: c.status,
        industry: c.industry,
        city: c.city,
        website: `https://${c.domain}.example`,
        manager: DEMO_TEAM[c.manager],
        colour: c.colour,
        email: `accounts@${c.domain}.example`,
        phone: contacts[0]!.phone,
        gstin: fakeGstin(c.state, c.name[0]!),
        address: c.address,
        portal_welcome: c.welcome,
        notes: c.notes,
      },
      { id: clientId, at: created },
    );
    for (const [i, x] of contacts.entries()) {
      b.add(
        "contact",
        { client_id: clientId, client_name: c.name, name: x.name, title: x.title, email: x.mail, phone: x.phone, can_approve: x.approve, portal: x.portal, notify: x.notify, digest: x.digest ?? "instant", status: "active", portal_key: newPortalKey(), last_seen: "" },
        { id: `con_demo_${c.key}_${i + 1}`, at: created },
      );
    }
    for (const p of c.projects) {
      const projectId = `pro_demo_${c.key}_${p.key}`;
      const items = p.stages.flatMap((s) => s.items);
      b.add(
        "project",
        {
          client_id: clientId,
          client_name: c.name,
          name: p.name,
          service: p.service,
          billing: p.billing,
          status: p.status,
          start: d(p.start),
          due: p.due === undefined ? "" : d(p.due),
          fee: P(p.fee),
          lead: DEMO_TEAM[p.lead],
          summary: p.summary,
          internal_note: p.note ?? "",
          progress: progressOf(items.map((i) => ({ status: i.s }))),
          playbook: "",
          last_invoiced: "",
        },
        { id: projectId, at: stamp(d(p.start - 2)) },
      );
      for (const [si, s] of p.stages.entries()) {
        const stageId = `sta_demo_${c.key}_${p.key}_${si + 1}`;
        b.add("stage", { project_id: projectId, name: s.name, colour: s.colour, order: si, client_visible: !s.hidden }, { id: stageId, at: stamp(d(p.start - 2)) });
        for (const [ii, it] of s.items.entries()) {
          b.add(
            "item",
            {
              project_id: projectId,
              project_name: p.name,
              stage_id: stageId,
              title: it.t,
              status: it.s,
              priority: it.p ?? "medium",
              owner: it.who ? DEMO_TEAM[it.who] : "",
              start: d(it.start),
              due: d(it.due),
              show_client: it.show === true,
              description: it.d ?? "",
              internal_note: it.note ?? "",
              order: ii,
              done_at: it.s === "done" ? stamp(d(it.due), "17:30") : "",
            },
            { id: `ite_demo_${c.key}_${p.key}_${si + 1}_${ii + 1}`, at: stamp(d(Math.min(it.start, 0) - 1)) },
          );
        }
      }
    }
  }
  await b.save(env.DB);
}
