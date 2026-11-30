// The clinic core's website types: free times, opening hours, a booking
// that went through, and a patient's own visits and prescriptions. Any
// clinic product's site and customer page can use them.

import type { Contact, SiteAction } from "../site.ts";

declare module "../site.ts" {
  interface SiteActionKinds {
    /** POST /api/public/booking with these values plus the visitor's name and phone. */
    book: { kind: "book"; label: string; treatment_id: string; start: string; provider_id: string };
    /** Customer area: POST /api/public/me/:token/appointments/:id/cancel. */
    cancel: { kind: "cancel"; label: string; appointment_id: string };
  }
  interface SiteCards {
    slots: SlotsCard;
    hours: HoursCard;
    booked: BookedCard;
    visits: VisitsCard;
    prescriptions: PrescriptionsCard;
  }
}

/** A free appointment time. */
export interface SlotOption {
  start: string;
  end: string;
  date: string;
  time: string;
  /** "Today at 5:30 pm", "Tomorrow at 11 am", "Mon 30 Nov at 6 pm". */
  label: string;
  /** "Today", "Tomorrow", "Mon 30 Nov". */
  day_label: string;
  /** "5:30 pm". */
  time_label: string;
  provider_id: string;
  dentist: string;
  treatment_id: string;
}

export interface DayCount {
  date: string;
  /** "Mon 30". */
  label: string;
  weekday: string;
  free: number;
  closed: boolean;
}

export interface SlotsCard {
  type: "slots";
  title: string;
  treatment: { id: string; name: string; duration: number; duration_label: string; price: number; price_label: string };
  /** The day asked about, if any. */
  day: string | null;
  day_label: string;
  dentist: { id: string; name: string } | null;
  slots: SlotOption[];
  /** Why the times are on another day, or "" when they're the ones asked for. */
  note: string;
  /** The next days with space, when the day asked for has none. */
  days: DayCount[];
  actions: SiteAction[];
}

export interface HoursDay {
  day: string;
  name: string;
  sessions: { from: string; to: string; label: string }[];
  closed: boolean;
}

export interface HoursCard {
  type: "hours";
  open_now: boolean;
  /** "Open now until 2 pm", "Closed now. Opens Monday at 10 am". */
  label: string;
  days: HoursDay[];
  text: string;
  contact: Contact;
  actions: SiteAction[];
}

export interface BookedCard {
  type: "booked";
  start: string;
  end: string;
  /** "Fri 4 Dec at 11 am". */
  when: string;
  dentist: string;
  treatment: string;
  address: string;
  maps: string;
  /** For "add to calendar". */
  calendar: { title: string; start: string; end: string; location: string };
  text: string;
}

export interface VisitItem {
  id: string;
  start: string;
  end: string;
  /** "Fri 4 Dec at 11 am". */
  label: string;
  dentist: string;
  treatment: string;
  status: string;
  status_label: string;
  can_cancel: boolean;
}

export interface VisitsCard {
  type: "visits";
  title: string;
  items: VisitItem[];
  actions: SiteAction[];
}

export interface PrescriptionsCard {
  type: "prescriptions";
  items: { date: string; date_label: string; dentist: string; medicines: number; link: string | null }[];
  note: string;
}

export interface CancelRequest {
  reason?: string;
}
