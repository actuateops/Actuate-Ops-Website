// What /api/jewellery/ledger/ sends back, as the Accounts page reads it.
import type { DayBookEntry, DayBookTotals, MetalKind } from "../../../../../shared/products/jewellery/ledger.ts";

export interface StoreOpt {
  id: string;
  name: string;
  code: string;
  main: boolean;
  status?: string;
}

export interface DayBookRow extends DayBookEntry {
  running: number;
  date_label: string;
  mode_label: string;
  store_name: string;
}

export interface DayBookData {
  from: string;
  to: string;
  store: string;
  kind: string;
  today: string;
  totals: DayBookTotals;
  days: { date: string; in: number; out: number }[];
  items: DayBookRow[];
  trimmed: boolean;
  stores: StoreOpt[] | null;
  kinds: { value: string; label: string }[];
}

export interface CloseRow {
  id: string;
  date: string;
  date_label: string;
  store: string;
  store_name: string;
  opening: number;
  cash_in: number;
  cash_out: number;
  expected: number;
  counted: number;
  difference: number;
  alert: boolean;
  closed_by: string;
  closed_at: string;
  note: string;
  paid_out_recorded: number | null;
  paid_out_other: number | null;
}

export interface CloseData {
  date: string;
  date_label: string;
  today: string;
  store: string;
  store_name: string;
  cash_in: number;
  paid_out_recorded: number;
  takings: { mode: string; label: string; amount: number }[];
  cash_lines: DayBookEntry[];
  suggested_opening: number;
  suggested_from: { date: string; date_label: string } | null;
  close: CloseRow | null;
  recent: CloseRow[];
  recent_stats: { days: number; alerts: number; net: number };
  stores: StoreOpt[] | null;
  can_close: boolean;
}

export interface MetalLine {
  kind: MetalKind;
  label: string;
  weight: number;
  weight_label: string;
}

export interface MetalRowView {
  purity: string;
  label: string;
  metal: string;
  opening: number;
  in: number;
  out: number;
  closing: number;
  closing_fine: number;
  old_gold_fine: number;
  opening_label: string;
  in_label: string;
  out_label: string;
  closing_label: string;
  closing_fine_label: string;
  in_lines: MetalLine[];
  out_lines: MetalLine[];
}

export interface MetalData {
  from: string;
  to: string;
  today: string;
  rows: MetalRowView[];
  fine: { opening: number; closing: number; old_gold: number; opening_label: string; closing_label: string; old_gold_label: string };
  wastage: { rows: { purity: string; label: string; allowed: number; short: number; allowed_label: string; short_label: string }[]; allowed_fine: number; short_fine: number; allowed_fine_label: string; short_fine_label: string };
  craftsmen: { craftsman_id: string; name: string; open: number; purities: { purity: string; label: string; out: number; short: number; total: number; total_label: string }[]; fine_gold: number; fine_gold_label: string }[];
  suppliers: { supplier_id: string; name: string; metal: { purity: string; label: string; weight: number; weight_label: string }[] }[];
  parts: { purchases: boolean; oldgold: boolean; craftsmen: boolean; billing: boolean; catalogue: boolean };
}

export interface TaxSums {
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  tax: number;
  count: number;
}

export interface GstData {
  month: string;
  month_label: string;
  to: string;
  partial: boolean;
  outward: { hsn: { hsn: string; label: string; rate: number; taxable: number; cgst: number; sgst: number; igst: number; tax: number; bills: number }[]; totals: TaxSums; b2b: TaxSums; b2c: TaxSums; cancelled: number };
  refunds: { items: { id: string; date: string; date_label: string; order_id: string; number: string; name: string; amount: number; taxable: number; tax: number; reference: string }[]; amount: number; taxable: number; tax: number };
  inward: { by_rate: { rate: number; count: number; taxable: number; cgst: number; sgst: number; igst: number; tax: number; not_claimable: number }[]; count: number; taxable: number; tax: number; not_claimable: number; no_gstin: number };
  net: { output: number; input: number; payable: number };
  parts: { billing: boolean; shop: boolean; purchases: boolean };
}
