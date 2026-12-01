// OB/GYN OS's website (registered in src/site/products.ts), from the
// approved mocks (os/mocks/app/obgyn-*.html):
// - Home: How can we help? (the ask, with the labour room's line and a
//   call link), Next free by doctor, Due date (POST /api/public/site/
//   due-date: week, due date, trimester, what's next), Doctors, Today with
//   the labour room, Scans and tests (a tap explains one) and Your page.
//   Phones get quick actions and the doctors as cards (home.tsx).
// - Pregnancy for visitors: the last period or the due date in, the week,
//   due date and the clinic's schedule with dates out, each step bookable,
//   the next step's free times and the packages; Scans and tests with
//   prices and the clinic's plain-words notes; Doctors (screens.tsx); Book
//   on the clinic core (book.tsx).
// - The assistant's cards: dates, danger signs (call now, nothing else),
//   the PCPNDT answer, which doctor, prices, packages, plain words, reports
//   and vaccines (cards.tsx), with the clinic core's slots, booking, visits
//   and prescriptions.
// - Her page (/p/me/<token>, me.tsx): nothing before her date of birth is
//   checked; then her pregnancy week by week, her dates, what's next with
//   real free times, the discreet reminder, her next visit (change or
//   cancel with the key), reports, vaccines, bills and prescriptions.
// Rules: nothing ever records, infers or tells the baby's sex (the API's
// PCPNDT line shows wherever scans are offered); danger signs get "call
// now"; reminders give when and where only; medical words come only from
// the API. The Website settings editor is editor.tsx.

import type { MeObgyn } from "../../../../shared/products/obgyn/site.ts";
import type { MePage, SiteAnswer } from "../../../../shared/site.ts";
import { post } from "../../../lib/api.ts";
import { clinicHours, clinicSite, NextFreeWidget } from "../../../site/clinic/index.tsx";
import { Icon } from "../../../site/icons.tsx";
import type { NavItem, Screen, SiteData, SiteProduct } from "../../../site/registry.ts";
import { GENERIC_SCREENS, HINDI_STARTER, homeScreen } from "../../../site/screens.tsx";
import { AskWidget, greeting, shortName, TodayWidget, YourPageWidget } from "../../../site/widgets.tsx";
import { bookScreen } from "./book.tsx";
import { OBGYN_CARDS } from "./cards.tsx";
import { DoctorsWidget, DueDateWidget, PhoneDoctors, QuickActions, ScansTestsWidget } from "./home.tsx";
import { ObgynMe } from "./me.tsx";
import { doctorShort } from "./parts.tsx";
import { doctorsScreen, pregnancyScreen, scansScreen } from "./screens.tsx";
import "./site.css";

const Ask = AskWidget({
  title: "How can we help?",
  examples: (x) => x.site.suggestions.filter((s) => !/when is my baby due/i.test(s)).slice(0, 4),
  note: (x) =>
    x.site.obgyn?.labour_room ? (
      <>
        <Icon name="alert" />
        <span>
          <b>{x.site.obgyn.labour_room.text}</b> {x.site.contact.call && <a href={x.site.contact.call}>Call {x.site.contact.phone_label}</a>}
        </span>
      </>
    ) : null,
});

const who = (x: SiteData, id: string) => x.site.obgyn?.doctors.find((d) => d.id === id);
const nextFree = (count: number) =>
  NextFreeWidget({
    slots: (x) => x.site.obgyn?.board ?? [],
    live: "By doctor, live from the diary",
    who: (s, x) => (
      <>
        <b>{s.dentist}</b>
        <span>{doctorShort(who(x, s.provider_id))}</span>
      </>
    ),
    more: { label: "More times", to: "book" },
    count,
  });

const YOUR_PAGE = "Your week, next visit, reports, prescriptions and bills. Private: it opens from your WhatsApp link, with your date of birth.";
const YourPage = YourPageWidget({ desc: YOUR_PAGE });

const home: Screen = {
  ...homeScreen,
  widgets: [Ask, nextFree(3), DueDateWidget(), DoctorsWidget(), TodayWidget({ span: 4 }), ScansTestsWidget({ rows: 2 }), YourPageWidget({ desc: YOUR_PAGE, rows: 2 })],
  phoneWidgets: [Ask, DueDateWidget({ span: 12 }), nextFree(3), QuickActions, PhoneDoctors, ScansTestsWidget({ span: 12 }), TodayWidget({ span: 12 }), YourPage],
};

const nav: NavItem[] = [
  { id: "home", label: "Home", icon: "home", to: "" },
  { id: "ask", label: "Ask", icon: "chat", ask: true },
  { id: "pregnancy", label: "Pregnancy", icon: "sprout", to: "pregnancy" },
  { id: "book", label: "Book", icon: "cal", to: "book" },
  { id: "scans", label: "Scans and tests", icon: "scan", to: "scans" },
  { id: "doctors", label: "Doctors", icon: "stethoscope", to: "doctors" },
  { id: "me", label: "Your page", icon: "user", to: "your-page" },
];

export const obgynSite: SiteProduct = {
  id: "obgyn",
  cores: [clinicSite],
  nav,
  tabs: ["home", "ask", "pregnancy", "me"],
  screens: [home, pregnancyScreen, bookScreen, scansScreen, doctorsScreen, ...GENERIC_SCREENS.filter((s) => s.path !== "")],
  hours: (s) => {
    const o = s.obgyn;
    if (!o) return null;
    const h = clinicHours(o.hours, o.open, o.hours_text, s.today);
    return { ...h, status: [...h.status, { open: true, now: "Labour room", more: o.labour_room.label }] };
  },
  art: ["clinic"],
  callback: "callback",
  cards: OBGYN_CARDS,
  assistant: (x) => ({
    sub: `Answers from ${shortName(x)}'s diary, prices and notes`,
    hello: [`${greeting(x.site.now)}. I can work out your due date and week, tell you what's next in the clinic's schedule, and book a visit or a scan.`, "I'm not a doctor, so I won't diagnose anything. If something sounds urgent, I'll ask you to call: the labour room is open 24 hours."],
    starters: [
      { ask: "When is my baby due?", desc: "Your week and due date, from your last period", icon: "sprout", hue: "a" },
      { ask: "Which doctor do I need?", desc: "Tell me what's going on; I'll suggest who to see", icon: "stethoscope", hue: "e" },
      { ask: "Book a scan", desc: "Real free times from the diary", icon: "scan", hue: "c" },
      { ...HINDI_STARTER, hue: "d" },
    ],
    promises: [
      [`Uses only ${shortName(x)}'s own diary and prices`, "shield"],
      ["Suggests the right doctor, and never diagnoses", "stethoscope"],
      ["Never discusses the baby's sex, by law", "lock"],
      ["Danger signs get one answer: call now", "phone"],
      ["Hands you to a person whenever you ask", "person"],
    ],
  }),
  me: {
    body: ObgynMe,
    about: ["Your pregnancy week by week, with what's next", "Your next visit, and changing or cancelling it", "Your reports, vaccines, bills and prescriptions", "It opens only with your date of birth"],
    // Her questions and cancellations go with the key her date of birth gave.
    ask: (me, message) =>
      me.state.key
        ? post<SiteAnswer>(`/public/me/${encodeURIComponent(me.token)}/obgyn/ask`, { key: me.state.key, message })
        : Promise.resolve({ reply: "Open your page with your date of birth first. Then I can answer from your own records.", cards: [], suggestions: [] }),
    // Never the shared clinic cancel: it refuses while her page is locked.
    cancel: async (me, id, reason) => {
      const r = await post<{ ok: true; reply: string }>(`/public/me/${encodeURIComponent(me.token)}/obgyn/appointments/${encodeURIComponent(id)}/cancel`, { key: me.state.key ?? "", reason });
      const p = await post<MePage>(`/public/me/${encodeURIComponent(me.token)}/obgyn/page`, { key: me.state.key ?? "" }).catch(() => null);
      if (p) me.setPage(p);
      return r;
    },
    assistant: (me) => ((me.page as MeObgyn).locked ? { starters: [], hello: [`Hello ${me.page.first_name}. Open your page with your date of birth, and I'll answer from your own records.`] } : { sub: "Answers from your visits and the clinic's notes", placeholder: "Ask about your pregnancy or visits" }),
  },
};
