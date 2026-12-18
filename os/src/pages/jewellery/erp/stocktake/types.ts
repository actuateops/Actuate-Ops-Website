// What /api/jewellery/stocktake/ returns (worker/products/jewellery/erp/stocktake/views.ts).
import type { Option } from "../../../../../shared/schema.ts";

export interface StoreLite {
  id: string;
  name: string;
  code: string;
  main: boolean;
  status: string;
}

export interface Counts {
  expected: number;
  seen: number;
  missing: number;
  extra: number;
}

export interface CheckRow {
  id: string;
  number: string;
  date: string;
  date_label: string;
  store: StoreLite | null;
  scope: string;
  scope_label: string;
  include_out: boolean;
  status: "open" | "closed" | "cancelled";
  status_label: string;
  started_by: string;
  closed_label: string;
  counts: Counts;
}

export interface ChecksList {
  open: CheckRow[];
  past: CheckRow[];
  can_start: boolean;
  stores: (StoreLite & { counting: boolean })[] | null;
  main_id: string;
  counting_without_store: boolean;
  categories: Option[];
}

export interface MissingRow {
  piece_id: string;
  tag: string;
  name: string;
  category: string;
  category_label: string;
  purity_label: string;
  net_label: string;
  place: string;
  touched: string;
}

export interface ExtraRow {
  n: number;
  code: string;
  piece_id: string;
  tag: string;
  name: string;
  category_label: string;
  purity_label: string;
  net_label: string;
  why: string;
  why_text: string;
  at_label: string;
  by: string;
}

export interface RecentScan {
  n: number;
  kind: "found" | "extra";
  tag: string;
  name: string;
  detail: string;
  at_label: string;
  by: string;
}

export interface CheckDetail {
  check: CheckRow;
  note: string;
  by_category: { category: string; label: string; expected: number; seen: number; missing: number }[];
  missing: MissingRow[];
  extra: ExtraRow[];
  recent: RecentScan[];
  last_scan: { tag: string; name: string } | null;
  finished_by: string;
  can_scan: boolean;
  can_finish: boolean;
  can_cancel: boolean;
  message?: string;
}

export interface ScanResult {
  result: "found" | "already" | "extra";
  expected: boolean;
  code: string;
  piece: { id: string; tag: string; name: string; category_label: string; purity_label: string; net_label: string; huid: string } | null;
  why: string | null;
  message: string;
}

export interface TagPiece {
  id: string;
  tag: string;
  name: string;
  category: string;
  category_label: string;
  purity: string;
  purity_label: string;
  gross: number;
  gross_label: string;
  net: number;
  net_label: string;
  huid: string;
  store: StoreLite | null;
  added: string;
}

export interface TagsData {
  items: TagPiece[];
  not_found: { code: string; why: string }[];
  stores: StoreLite[] | null;
  categories: Option[];
}

/** Why a scan wasn't expected, in a few words for a badge. */
export const WHY_SHORT: Record<string, string> = {
  sold: "Sold",
  other_store: "Another store's",
  on_the_way: "On a transfer",
  out_of_scope: "Not in this check",
  recorded_out: "Recorded as out",
  added_later: "Added after the start",
  not_found: "No such tag",
};
