// Dance OS's website types: the week's timetable with free places, fees
// with the sibling discount, the choreography estimate, the show
// countdown, the assistant's cards (finding a class and booking a free
// trial in the chat) and a student's own page. Every card type and action
// kind starts with "dance_", so it can't meet another product's.
//
// Dates are YYYY-MM-DD in the studio's time zone, times HH:MM, money whole
// paise beside a label people read.

import type { InvoiceItem, Money, SiteAction } from "../../site.ts";
import type { Weekday } from "../../dates.ts";

declare module "../../site.ts" {
  interface SiteContent {
    /** Dance OS only: what to wear and bring, and the studio's rules (make-ups, fees, punctuality). */
    dance?: SiteDanceContent;
  }
  interface LeadKinds {
    callback: true;
    studio_hire: true;
    choreography: true;
  }
  interface SiteActionKinds {
    /** The free trial form: the visitor adds their name, mobile and (for a child) the child's name and age, then POST /api/public/site/trial. */
    dance_trial: { kind: "dance_trial"; label: string; sessions: DanceTrialPick[]; for_child: boolean; ages: number[] };
    /** The choreography enquiry form (name, mobile), then POST /api/public/site/choreo with these facts. */
    dance_choreo: { kind: "dance_choreo"; label: string; facts: DanceChoreoFacts };
    /** On a student's own page: "can't come" to this class, POST /api/public/me/:token/excuse. */
    dance_excuse: { kind: "dance_excuse"; label: string; batch_id: string; date: string };
    /** On a student's own page: book this make-up class, POST /api/public/me/:token/makeup. */
    dance_makeup: { kind: "dance_makeup"; label: string; credit_id: string; batch_id: string; date: string };
  }
  interface SiteCards {
    dance_classes: DanceClassesCard;
    dance_trial: DanceTrialCard;
    dance_fees: DanceFeesCard;
    dance_choreo: DanceChoreoCard;
    dance_week: DanceWeekCard;
    dance_batch: DanceBatchCard;
    dance_show: DanceShowCard;
    dance_hours: DanceHoursCard;
    dance_notes: DanceNotesCard;
    dance_sessions: DanceSessionsCard;
    dance_attendance: DanceAttendanceCard;
    dance_credits: DanceCreditsCard;
  }
  interface SiteBlocks {
    dance: SiteDance;
  }
  interface MePages {
    dance: MeDance;
  }
}

/** What the owner writes for the site (Settings → Website). */
export interface SiteDanceContent {
  /** "What to wear and bring", one line each. */
  wear: string[];
  /** "Good to know": make-ups, fees, punctuality, photos at shows... */
  rules: string[];
}

// ---------- Pieces ----------

/** One class on one date. */
export interface DanceSessionItem {
  batch_id: string;
  batch: string;
  date: string;
  start: string;
  end: string;
  /** "Mon 30 Nov, 4:30 pm" (or "Today, 7 pm"). */
  label: string;
  time_label: string;
  instructor: string;
  room: string;
  ages_label: string;
  /** Places left on that date (after trials and make-ups booked). */
  free: number;
  /** "on", "changed" (another instructor or time), "cancelled" or "holiday". */
  status: string;
  /** The holiday, the reason it's cancelled, or what changed. */
  note: string;
}

export interface DanceBatchSummary {
  id: string;
  name: string;
  style: string;
  style_label: string;
  level: string;
  level_label: string;
  /** "6 to 9 years", "7 and up", "Adults". */
  ages_label: string;
  age_min: number | null;
  age_max: number | null;
  days: Weekday[];
  /** "Mon and Wed". */
  days_label: string;
  /** "Mon and Wed, 4:30 to 5:30 pm" or "Tue and Thu 7 to 8 pm, and Sat 10 to 11:30 am". */
  when_label: string;
  /** "Mon, Wed 4:30 pm". */
  short_label: string;
  slots: { day: Weekday; start: string; end: string; label: string }[];
  instructor: { name: string; first: string; styles_label: string };
  room: { name: string; about: string };
  capacity: number;
  /** Places free in the batch (capacity less its students). */
  free: number;
  /** "3 places left", "1 place left", "Full". */
  free_label: string;
  fee: { plan: string; amount: number; label: string } | null;
  /** The next class with a free place: where a free trial goes. */
  next: DanceSessionItem | null;
  /** Free trials can be booked online. */
  trial: boolean;
  about: string;
}

export interface DancePlanItem {
  id: string;
  name: string;
  kind: string;
  amount: number;
  /** "₹3,000 a month", "₹4,000 for 10 classes, valid 3 months", "Free". */
  label: string;
  about: string;
}

export interface DanceShowSummary {
  name: string;
  kind: string;
  kind_label: string;
  date: string;
  /** "Sunday 14 March 2027". */
  date_label: string;
  time_label: string;
  venue: string;
  days_to_go: number;
  /** "Rehearsals on Sundays from February." */
  rehearsals_label: string;
  next_rehearsal: { date: string; label: string; place: string } | null;
  costume_fee: Money | null;
  about: string;
}

export interface DanceChoreoFacts {
  kind: "sangeet" | "first_dance" | "wedding" | "other";
  dancers: number | null;
  songs: number | null;
  sessions: number | null;
  /** YYYY-MM-DD, when they said a date. */
  date: string | null;
  /** Weeks until the event, when they said that instead. */
  weeks: number | null;
  venue: string | null;
  location: "home" | "studio" | "venue" | null;
  message: string;
}

export interface DanceChoreoEstimate {
  kind: string;
  kind_label: string;
  package: { id: string; name: string; songs: number; sessions: number; price: Money; about: string };
  dancers: number | null;
  songs: number;
  sessions: number;
  extra_songs: number;
  extra_sessions: number;
  lines: { label: string; amount: Money }[];
  total: Money;
  date: string | null;
  date_label: string;
  weeks: number | null;
  /** "Six sessions in three weeks is two a week, the last one a full run-through." */
  pace: string;
  location: string | null;
  notes: string[];
}

/** One child (or adult) in a family's fee quote. */
export interface DanceQuoteLine {
  /** "Your 7-year-old", "You". */
  label: string;
  age: number | null;
  plan: string;
  /** The batch it's priced on ("Bollywood kids"), or "" when no batch fits. */
  batch: string;
  /** No style was asked for, so it's priced on the batch with the most dancers their age. */
  likely: boolean;
  price: Money;
  discount: Money | null;
  amount: Money;
}

export interface DanceQuote {
  lines: DanceQuoteLine[];
  monthly: Money;
  registration: Money;
  registration_note: string;
  first_free: boolean;
}

/** What a trial form books: one class on one date. */
export interface DanceTrialPick {
  batch_id: string;
  date: string;
  start: string;
  label: string;
}

// ---------- Cards ----------

export interface DanceClassesCard {
  type: "dance_classes";
  title: string;
  /** What was asked, as understood: "For a 7-year-old, Bollywood, on weekdays". */
  query: { ages: number[]; adult: boolean; style: string | null; style_label: string; days: "weekdays" | "weekends" | null; after: string | null; label: string };
  items: DanceBatchSummary[];
  /** Close but not quite: "Weekends only", "From age 8". */
  also: { batch: DanceBatchSummary; why: string }[];
  /** Free trial choices for the first batch. */
  sessions: DanceSessionItem[];
  actions: SiteAction[];
}

export interface DanceTrialCard {
  type: "dance_trial";
  /** "ask": the form to fill in; "booked": it's booked and confirmed on WhatsApp. */
  state: "ask" | "booked";
  title: string;
  sessions: DanceSessionItem[];
  /** For a child: the form asks for the parent's name and the child's name and age. */
  for_child: boolean;
  ages: number[];
  text: string;
  actions: SiteAction[];
}

export interface DanceFeesCard {
  type: "dance_fees";
  title: string;
  plans: DancePlanItem[];
  quote: DanceQuote | null;
  sibling_pct: number;
  /** "Fees are due by the 5th." */
  due_label: string;
  note: string;
  actions: SiteAction[];
}

export interface DanceChoreoCard {
  type: "dance_choreo";
  title: string;
  estimate: DanceChoreoEstimate;
  packages: { id: string; name: string; price: Money; about: string }[];
  actions: SiteAction[];
}

export interface DanceWeekCard {
  type: "dance_week";
  title: string;
  from: string;
  to: string;
  today: string;
  days: { date: string; label: string; weekday: Weekday; holiday: string | null; sessions: DanceSessionItem[] }[];
}

export interface DanceBatchCard {
  type: "dance_batch";
  batch: DanceBatchSummary;
  instructor: { name: string; styles_label: string; bio: string };
  sessions: DanceSessionItem[];
  actions: SiteAction[];
}

export interface DanceShowCard {
  type: "dance_show";
  show: DanceShowSummary;
  actions: SiteAction[];
}

export interface DanceHoursCard {
  type: "dance_hours";
  open: { open_now: boolean; label: string };
  hours: { day: Weekday; name: string; label: string; closed: boolean }[];
  holidays: { date: string; end: string; label: string; name: string }[];
  text: string;
}

export interface DanceNotesCard {
  type: "dance_notes";
  title: string;
  items: string[];
}

/** Someone's own classes (their page). */
export interface DanceSessionsCard {
  type: "dance_sessions";
  title: string;
  items: (DanceSessionItem & { mark: string | null })[];
  actions: SiteAction[];
}

export interface DanceAttendanceCard {
  type: "dance_attendance";
  title: string;
  attendance: MeDance["attendance"];
}

export interface DanceCreditsCard {
  type: "dance_credits";
  title: string;
  credits: MeDance["credits"];
  text: string;
}

// ---------- GET /api/public/site: the "dance" block ----------

export interface SiteDance {
  open: { open_now: boolean; label: string; until: string | null; next: string | null };
  hours: { day: Weekday; name: string; label: string; closed: boolean }[];
  hours_text: string;
  /** This week, Monday to Sunday: each batch with its days (done, later today, on, cancelled, holiday). */
  week: {
    from: string;
    to: string;
    today: string;
    days: { date: string; weekday: Weekday; label: string; holiday: string | null }[];
    classes: { batch_id: string; name: string; ages_label: string; time_label: string; days: { date: string; state: "off" | "on" | "done" | "later" | "now" | "cancelled" | "holiday" }[] }[];
  };
  batches: DanceBatchSummary[];
  /** The next classes with free places, soonest first. */
  next: DanceSessionItem[];
  plans: DancePlanItem[];
  sibling_pct: number;
  first_free: boolean;
  registration: { amount: number; label: string; note: string };
  due_day: number;
  due_label: string;
  instructors: { name: string; first: string; initials: string; styles_label: string; bio: string; batches: string[] }[];
  show: DanceShowSummary | null;
  holidays: { date: string; end: string; label: string; name: string }[];
  choreo: { packages: { id: string; name: string; kind: string; songs: number; sessions: number; price: Money; about: string }[]; extra_song: Money; extra_session: Money; note: string };
  hire: { rooms: { name: string; about: string; rate: Money }[]; note: string };
  /** The make-up rule in words. */
  makeup: string;
  styles: { id: string; label: string }[];
  /** For the finder: "6".."17" and "adult". */
  ages: { value: string; label: string }[];
  wear: string[];
  rules: string[];
}

// ---------- GET /api/public/me/:token: a student's own page ----------

export interface MeDance {
  product: "dance";
  /** Who the page greets: the parent or guardian for a child. */
  first_name: string;
  student: { name: string; first: string; age: number | null; minor: boolean; status: string; status_label: string; batches: { id: string; name: string; when_label: string; instructor: string }[] };
  next: DanceSessionItem | null;
  /** The next classes, with any absence already noted ("excused") or make-up booked. */
  upcoming: (DanceSessionItem & { mark: string | null })[];
  attendance: {
    month: string;
    month_label: string;
    present: number;
    missed: number;
    excused: number;
    makeups: number;
    total: number;
    /** Present (or made up) out of the classes marked, 0 to 1; null before any. */
    rate: number | null;
    items: { date: string; date_label: string; batch: string; status: string; status_label: string }[];
  };
  invoices: InvoiceItem[];
  balance: Money;
  /** Missed classes that can still be made up, with the classes that would do. */
  credits: { id: string; missed: string; missed_label: string; batch: string; until: string; until_label: string; options: DanceSessionItem[] }[];
  makeups: { id: string; date: string; label: string; batch: string; status: string; status_label: string }[];
  shows: { name: string; date: string; date_label: string; venue: string; days_to_go: number; items: { name: string; costume_fee: Money; billed: boolean; paid: boolean }[]; costume_total: Money; next_rehearsal: { date: string; label: string; place: string } | null }[];
  notes: { date: string; date_label: string; batch: string; text: string; by: string }[];
  exams: { style: string; board: string; grade: string; date: string; date_label: string; status: string; status_label: string }[];
  pack: { left: number; until: string; until_label: string } | null;
}

/** POST /api/public/site/trial */
export interface DanceTrialRequest {
  name: string;
  phone: string;
  trials: { batch_id: string; date: string; child_name?: string; age?: number }[];
  /** Honeypot: people leave it empty. */
  website?: string;
}
