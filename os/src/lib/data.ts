// Data hooks over TanStack Query. After any change the app refetches what's
// on screen, so counts, lists and dashboards never disagree.

import { useMutation, useQuery, useQueryClient, type UseQueryOptions } from "@tanstack/react-query";
import type { Rec } from "../../shared/schema.ts";
import type { ListResult, UserRow } from "../../shared/api.ts";
import type { RoleDef } from "../../shared/products.ts";
import { api, del, patch, post, qs } from "./api.ts";

export type Params = Record<string, string | number | boolean | null | undefined | string[]>;

export function useApi<T>(path: string | null, o: Omit<UseQueryOptions<T>, "queryKey" | "queryFn"> = {}) {
  return useQuery<T>({ queryKey: ["api", path], queryFn: () => api<T>(path!), enabled: path !== null && (o.enabled ?? true), ...o });
}

export function useList<T = Record<string, unknown>>(entity: string, params: Params = {}, enabled = true) {
  return useQuery<ListResult<T>>({ queryKey: ["api", `/r/${entity}${qs(params)}`], queryFn: () => api<ListResult<T>>(`/r/${entity}${qs(params)}`), enabled });
}

export function useRec<T = Record<string, unknown>>(entity: string, id: string | null | undefined) {
  return useQuery<Rec<T>>({ queryKey: ["api", `/r/${entity}/${id}`], queryFn: () => api<Rec<T>>(`/r/${entity}/${id}`), enabled: !!id });
}

/** Refetch everything on screen after a change. */
export function useRefresh() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["api"] });
}

/** A call that changes something, then refreshes. */
export function useAction<A, R = unknown>(fn: (a: A) => Promise<R>) {
  const refresh = useRefresh();
  return useMutation<R, Error, A>({ mutationFn: fn, onSuccess: () => void refresh() });
}

export function useSaveRec<T = Record<string, unknown>>(entity: string) {
  return useAction<{ id?: string | null; data: Record<string, unknown> }, Rec<T>>(({ id, data }) => (id ? patch<Rec<T>>(`/r/${entity}/${id}`, data) : post<Rec<T>>(`/r/${entity}`, data)));
}

export function useDeleteRec(entity: string) {
  return useAction<string, { ok: boolean }>((id) => del(`/r/${entity}/${id}`));
}

export function useTeam() {
  return useApi<{ users: UserRow[]; roles: RoleDef[] }>("/admin/team", { staleTime: 60_000 });
}

/** A name for a staff id, from the team list. */
export function useUserName() {
  const team = useTeam();
  return (id: string | null | undefined) => (id ? (team.data?.users.find((u) => u.id === id)?.name ?? "") : "");
}
