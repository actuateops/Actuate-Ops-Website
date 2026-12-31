// The portal app's link to its API (/api/public/studio/portal/...), and
// what every portal page knows: where the portal starts (/p/studio, or
// /p/studio/preview/<contactId> for View as client), the preview's contact
// and the signed-in contact's details from GET /me. In a preview every call
// carries X-Studio-Preview, and the server answers read-only.
import { createContext, useContext } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "../../../lib/api.ts";
import type { GroupColour, StatusColour } from "../../../../shared/products/studio/vocab.ts";
export const PORTAL_API = "/public/studio/portal";
export interface PortalMe {
  contact: { id: string; name: string; first_name: string; title: string; can_approve: boolean };
  client: { id: string; name: string; welcome: string };
  brand: { name: string; short: string; colour: string; logo: boolean; powered: boolean };
  agency: { name: string; phone: string; email: string; website: string };
  people: { id: string; name: string; title: string }[];
  manager: string | null;
  team: string[];
  modules: string[] | null;
  days: { link: number; session: number };
  preview: null | { by: string; refused: string | null };
}
export interface ProjectCard {
  id: string;
  name: string;
  service: string;
  service_label: string;
  status: string;
  status_label: string;
  status_colour: StatusColour;
  progress: number;
  start: string | null;
  due: string | null;
  due_label: string;
  stage: { name: string; colour: GroupColour } | null;
  next: { title: string; due: string | null; due_label: string } | null;
  shared: number;
  done: number;
  waiting_on_you: number;
}
export interface PortalItem {
  id: string;
  title: string;
  status: string;
  status_label: string;
  status_colour: StatusColour;
  description: string;
  start: string | null;
  due: string | null;
  due_label: string;
  done: boolean;
  done_on: string | null;
  owner: string | null;
  waiting_on_you: boolean;
}
export interface ProjectDetail extends ProjectCard {
  summary: string;
  lead: string | null;
  billing_label: string;
  stages: { id: string; name: string; colour: GroupColour; items: PortalItem[] }[];
}
export interface NeedsYou {
  id: string;
  kind: string;
  title: string;
  detail: string;
  project: string;
  due: string | null;
  due_label: string;
  action: { label: string; to: string };
}
export interface HomeUpdate {
  id: string;
  at: string;
  title: string;
  text: string;
  project: string;
  to: string;
}
export interface PortalHome {
  today: string;
  needs_you: NeedsYou[];
  projects: ProjectCard[];
  updates: HomeUpdate[];
}
export interface PortalCtx {
  /** Where the portal's pages start: /p/studio, or /p/studio/preview/<contactId>. */
  base: string;
  /** The contact being previewed (View as client), or null. */
  preview: string | null;
  me: PortalMe;
}
export const PortalContext = createContext<PortalCtx | null>(null);
/** The portal's place and the signed-in contact (inside the portal's shell). */
export function usePortal(): PortalCtx {
  const p = useContext(PortalContext);
  if (!p) throw new Error("usePortal() is only for pages inside the portal.");
  return p;
}
/** A portal path for this portal: "/p/studio/projects/x" becomes the preview's own path in a preview. */
export const portalPath = (base: string, to: string) => (to.startsWith("/p/studio") ? `${base}${to.slice("/p/studio".length)}` : to);
const headers = (preview: string | null): Record<string, string> => (preview ? { "x-studio-preview": preview } : {});
export const portalGet = <T>(path: string, preview: string | null) => api<T>(`${PORTAL_API}${path}`, { headers: headers(preview) });
export const portalPost = <T>(path: string, json: unknown, preview: string | null = null) => api<T>(`${PORTAL_API}${path}`, { method: "POST", json, headers: headers(preview) });
/** A portal GET, cached per contact (and per preview). */
export function usePortalQuery<T>(path: string, preview: string | null, enabled = true) {
  return useQuery<T, ApiError>({ queryKey: ["portal", preview ?? "me", path], queryFn: () => portalGet<T>(path, preview), retry: false, staleTime: 30_000, enabled });
}
/** In a page: a GET for the signed-in contact (or the preview's). */
export function usePortalData<T>(path: string) {
  const { preview } = usePortal();
  return usePortalQuery<T>(path, preview);
}
/** A change from a portal page; previews refuse it on the server too. */
export function usePortalAction<A, R>(path: string, after?: (r: R) => void) {
  const { preview } = usePortal();
  const qc = useQueryClient();
  return useMutation<R, ApiError, A>({
    mutationFn: (a: A) => portalPost<R>(path, a, preview),
    onSuccess: async (r) => {
      await qc.invalidateQueries({ queryKey: ["portal"] });
      after?.(r);
    },
  });
}
/** A 401 from the portal: signed out, or the link stopped. */
export const isSignedOut = (e: unknown) => e instanceof ApiError && e.status === 401;
