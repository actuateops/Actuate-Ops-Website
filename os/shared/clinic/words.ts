// The clinic core's words. Dental OS and OB/GYN OS run on the same
// patients, calendar, booking and reminders; each names the people, places
// and work in its own terms (a dentist in a chair doing a treatment, a
// doctor in a room giving a service). The core's records are written in
// Dental's words, so a clinic product other than Dental renames them with
// clinicLabels(), and the pages, messages and booking page read the words
// from the product's definition (ProductDef.clinic).

import type { EntityWords } from "../products/kit.ts";

export interface ClinicWords {
  /** Who sees patients: "dentist", "doctor". Also the placeholder for their name in the product's messages ({dentist}, {doctor}). */
  provider: string;
  providers: string;
  /** Where a patient is seen: "chair", "room". */
  room: string;
  rooms: string;
  /** What's booked and billed: "treatment", "service". */
  service: string;
  services: string;
  /** The button that takes a waiting patient in: "Into the chair", "Call in". */
  callIn: string;
  /** After a patient's name: "is in the chair", "is with the doctor". */
  isIn: string;
  /** After a length of time: "45 min in the chair", "45 min with the doctor". */
  inRoom: string;
  /**
   * False for a product that doesn't use the core's check-up recalls (a
   * patient's "Recall due", set from a service's recall months when a visit
   * is done): the patients list and a patient's page then leave it out.
   * OB/GYN OS sends its own screening recalls. Without it, Dental's: shown.
   */
  checkupRecalls?: boolean;
  /** Sentences in the clinic's pages that need more than a word changed. Without them, Dental's (src/pages/clinic/kit.tsx). */
  text?: Partial<ClinicText>;
}

export interface ClinicText {
  /** Settings: the recall switch. */
  recalls: string;
  /** Settings: the line under the list of providers. */
  providersAbout: string;
  /** Settings: the line under the price list. */
  servicesAbout: string;
  /** The patients page's line under its title. */
  patientsAbout: string;
}

/** Dental OS's words: what the clinic core says unless a product gives its own. */
export const DENTAL_WORDS: ClinicWords = {
  provider: "dentist",
  providers: "dentists",
  room: "chair",
  rooms: "chairs",
  service: "treatment",
  services: "treatments",
  callIn: "Into the chair",
  isIn: "is in the chair",
  inRoom: "in the chair",
};

/** "dentist" → "Dentist". */
export const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

/**
 * The clinic core's records in a product's own words: who sees patients,
 * where and what they do, and the status while a patient is with them.
 * Add the product's own options (specialties, service categories) with
 * `extra`, which wins over what's worked out here.
 */
export function clinicLabels(w: ClinicWords, o: { inRoomStatus: string; serviceTime: string; priceList: string }, extra: Record<string, EntityWords> = {}): Record<string, EntityWords> {
  const P = cap(w.provider);
  const R = cap(w.room);
  const S = cap(w.service);
  const base: Record<string, EntityWords> = {
    provider: { label: P, plural: cap(w.providers) },
    chair: { label: R, plural: cap(w.rooms) },
    treatment: { label: S, plural: o.priceList, fields: { name: { label: S }, duration: { label: o.serviceTime } } },
    appointment: { fields: { provider_id: { label: P }, chair_id: { label: R }, treatment_id: { label: S } }, statuses: { in_chair: o.inRoomStatus } },
    prescription: { fields: { provider_id: { label: P } } },
  };
  for (const [name, more] of Object.entries(extra)) {
    const cur = base[name] ?? {};
    const fields = { ...cur.fields };
    for (const [k, f] of Object.entries(more.fields ?? {})) fields[k] = { ...fields[k], ...f };
    base[name] = { ...cur, ...more, fields, statuses: { ...cur.statuses, ...more.statuses } };
  }
  return base;
}
