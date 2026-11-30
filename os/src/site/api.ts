// The website's calls to the Worker: worker/website.ts and the products'
// own routes under /api/public/site/ and /api/public/me/. All public: no
// sign-in, rate limited by address on the Worker. Products' calls go
// through post() and get() from src/lib/api.ts the same way, and their
// answers through useAssistant().run so they appear in the conversation.

import { useQuery } from "@tanstack/react-query";
import type { AskContext, AskResponse, LeadKind, MeLinkResponse, MePage, SiteAnswer, SiteResponse } from "../../shared/site.ts";
import { api, ApiError, post } from "../lib/api.ts";

export const SITE_KEY = ["site", "content"] as const;
export const meKey = (token: string) => ["site", "me", token] as const;

/** Not worth retrying: switched off, unknown, expired, refused. */
const final = (e: unknown) => e instanceof ApiError && [400, 401, 403, 404, 409, 410, 429].includes(e.status);

/** GET /api/public/site: content, brand, contact and the live block. Refreshed every minute so free times and "open now" stay true. */
export function useSiteQuery() {
  return useQuery({
    queryKey: SITE_KEY,
    queryFn: () => api<SiteResponse>("/public/site"),
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    retry: (n, e) => n < 2 && !final(e),
  });
}

/** GET /api/public/me/<token>: someone's own page. 404 for a wrong link, 410 once it has expired. */
export function useMeQuery(token: string) {
  return useQuery({
    queryKey: meKey(token),
    queryFn: () => api<MePage>(`/public/me/${encodeURIComponent(token)}`),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: (n, e) => n < 1 && !final(e),
  });
}

/** Whether this is a demo install (for the Demo controls). Only asked away from the site's own address. */
export function useDemoQuery(enabled: boolean) {
  return useQuery({
    queryKey: ["site", "demo"],
    queryFn: () => api<{ demo: boolean }>("/boot").then((b) => b.demo === true),
    enabled,
    staleTime: Infinity,
    retry: false,
  });
}

/** One turn of the assistant. `context` is what the last answer sent back. */
export const askSite = (message: string, context: AskContext | undefined) => post<AskResponse>("/public/site/ask", { message, ...(context ? { context } : {}) });

/** A question about someone's own records, from their page. */
export const askOwn = (token: string, message: string) => post<SiteAnswer>(`/public/me/${encodeURIComponent(token)}/ask`, { message });

/** A person to call back: the lead form's request. `website` is the honeypot: people leave it empty. */
export const sendLead = (b: { kind: LeadKind; name: string; phone: string; message: string; details?: Record<string, string | number | boolean | null>; website?: string }) =>
  post<SiteAnswer & { ok: true }>("/public/site/lead", b);

/** "Get my page": a link to their own page on WhatsApp. The same answer for any number; demos also return the link. */
export const requestMeLink = (phone: string, website = "") => post<MeLinkResponse>("/public/me/link", { phone, website });

export { ApiError };

/** What to tell someone when a call fails, in plain words. */
export function problem(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 429) return "That's a lot of questions in a short time. Wait a few minutes and try again, or message us on WhatsApp.";
    if (e.status === 0) return "Can't reach us right now. Check your connection and try again.";
    return e.message;
  }
  return "Something went wrong. Try again in a moment.";
}
