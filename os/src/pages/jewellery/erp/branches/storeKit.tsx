// Stores, for any Jewellery OS page that shows them: the list (only when
// the stores module is on for this role and there are at least two
// stores; otherwise pages look exactly as they did), the store picker
// remembered in this browser ("All stores" until one is chosen) and the
// small code a piece or bill shows its store with. Kept light: the
// catalogue, bills, reports and Today import it.
import { useEffect, useId, useState } from "react";
import { useCan } from "../../../../app/boot.tsx";
import { useApi } from "../../../../lib/data.ts";
import { Select } from "../../../../components/fields.tsx";
import "./branches.css";

export interface StoreLite {
  id: string;
  name: string;
  code: string;
  main: boolean;
  status: string;
}

export interface StoresInfo {
  /** Show stores: the module is on for this role and there are two stores or more. */
  on: boolean;
  /** Every store, the main one first. */
  stores: StoreLite[];
  /** Open stores, for choosing where something happens. */
  open: StoreLite[];
  main: StoreLite | null;
  byId: (id: string | null | undefined) => StoreLite | null;
  loading: boolean;
}

export function useStores(): StoresInfo {
  const can = useCan();
  const q = useApi<{ stores: StoreLite[]; main_id: string }>(can("branches") ? "/jewellery/branches/lite" : null, { staleTime: 60_000 });
  const stores = q.data?.stores ?? [];
  const main = stores.find((s) => s.main) ?? stores[0] ?? null;
  return {
    on: can("branches") && stores.length >= 2,
    stores,
    open: stores.filter((s) => s.status !== "closed"),
    main,
    byId: (id) => stores.find((s) => s.id === id) ?? null,
    loading: can("branches") && q.isLoading,
  };
}

const KEY = "jw.store";

/** The store this browser works at (localStorage), "" for all stores. Ignores a store that no longer exists. */
export function useStorePick(info: StoresInfo): [string, (id: string) => void] {
  const [value, setValue] = useState<string>(() => {
    try {
      return localStorage.getItem(KEY) ?? "";
    } catch {
      return "";
    }
  });
  const valid = info.on && info.stores.some((s) => s.id === value) ? value : "";
  useEffect(() => {
    const on = (e: StorageEvent) => e.key === KEY && setValue(e.newValue ?? "");
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, []);
  const set = (id: string) => {
    setValue(id);
    try {
      if (id) localStorage.setItem(KEY, id);
      else localStorage.removeItem(KEY);
    } catch {
      // Private browsing: the choice lasts for this page only.
    }
  };
  return [valid, set];
}

/** A store filter for a toolbar: "All stores" or one store, remembered in this browser. */
export function StoreFilter({ info, value, onChange, label = "Store" }: { info: StoresInfo; value: string; onChange: (id: string) => void; label?: string }) {
  const id = useId();
  if (!info.on) return null;
  return (
    <label className="jw-filter">
      <span className="sr-only">{label}</span>
      <Select id={`${id}-store`} value={value} options={info.stores.map((s) => ({ value: s.id, label: s.status === "closed" ? `${s.name} (closed)` : s.name }))} onChange={onChange} placeholder="All stores" />
    </label>
  );
}

/** A piece's or bill's store as its short code, with its name for screen readers and on hover. */
export function StoreCode({ store }: { store: StoreLite | null | undefined }) {
  if (!store) return null;
  return (
    <span className="jw-storecode" title={store.name}>
      <span aria-hidden="true">{store.code}</span>
      <span className="sr-only">{store.name}</span>
    </span>
  );
}
