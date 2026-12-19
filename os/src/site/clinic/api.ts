// The clinic core's public calls (worker/clinic-site.ts), for every product
// on the clinic core (Dental OS, OB/GYN OS): what can be booked, a day's
// free times, the booking itself, and a patient cancelling a visit from
// their own page.

import { useQuery } from "@tanstack/react-query";
import type { BookedCard, VisitItem } from "../../../shared/site.ts";
import { api, post, qs } from "../../lib/api.ts";

/** GET /api/public/booking: the clinic's online services and its doctors (in the product's words: dentists, doctors). */
export interface BookingInfo {
  treatments: { id: string; name: string; duration: number; price: number; providers: string[] }[];
  dentists: { id: string; name: string; specialty: string }[];
  today: string;
}

export function useBookingInfo(enabled = true) {
  return useQuery({ queryKey: ["site", "booking"], queryFn: () => api<BookingInfo>("/public/booking"), staleTime: 5 * 60_000, enabled, retry: 1 });
}

/** GET /api/public/booking/slots: one day's free times for a service (with one provider, or any). */
export interface DaySlots {
  day: string;
  closed: boolean;
  dayName: string;
  slots: { start: string; provider_id: string; label: string }[];
}

export const slotsOn = (treatmentId: string, day: string, providerId?: string | null) => api<DaySlots>(`/public/booking/slots${qs({ treatment_id: treatmentId, day, dentist_id: providerId ?? "" })}`);

export interface BookRequest {
  name: string;
  phone: string;
  treatment_id: string;
  start: string;
  provider_id: string;
  note?: string;
  /** The honeypot. */
  website?: string;
}

export interface BookResponse {
  ok: true;
  when: string;
  dentist: string;
  treatment: string;
  address: string;
  card?: BookedCard;
}

/** POST /api/public/booking. 409 when the time was just taken (field "start"). */
export const bookSlot = (b: BookRequest) => post<BookResponse>("/public/booking", b);

/** POST /api/public/me/<token>/appointments/<id>/cancel: a patient cancels their own future visit; the front desk is told. */
export const cancelVisit = (token: string, id: string, reason: string) =>
  post<{ ok: true; reply: string; appointment: VisitItem }>(`/public/me/${encodeURIComponent(token)}/appointments/${encodeURIComponent(id)}/cancel`, { reason });
/** GET /api/public/me/<token>/appointments/<id>/times: free times on one day to move a visit to (same length, same dentist). */
export interface MoveTimes {
  day: string;
  closed: boolean;
  dayName: string;
  last_day: string;
  slots: { start: string; label: string }[];
}
export const moveTimes = (token: string, id: string, day: string) => api<MoveTimes>(`/public/me/${encodeURIComponent(token)}/appointments/${encodeURIComponent(id)}/times${qs({ day })}`);
/** POST /api/public/me/<token>/appointments/<id>/move: a patient moves their own visit; the front desk is told. 409 when the time was just taken. */
export const moveVisit = (token: string, id: string, start: string) =>
  post<{ ok: true; reply: string; appointment: VisitItem }>(`/public/me/${encodeURIComponent(token)}/appointments/${encodeURIComponent(id)}/move`, { start });
