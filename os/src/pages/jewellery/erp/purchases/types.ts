// What /api/jewellery/purchases/ returns (worker/products/jewellery/erp/purchases/views.ts makes it).
import type { Rec, Tone } from "../../../../../shared/schema.ts";

export interface MetalAmount {
  purity: string;
  label: string;
  weight: number;
  weight_label: string;
}
export interface PurchaseLine {
  id: string;
  desc: string;
  category: string;
  purity: string;
  gross: number | null;
  net: number | null;
  rate: number | null;
  making: number | null;
  stones: number | null;
  amount: number;
  tag: string;
}
export interface PayEntry {
  id: string;
  date: string;
  amount: number;
  mode: string;
  reference: string;
}
export interface MetalEntry {
  id: string;
  date: string;
  purity: string;
  weight: number;
  note: string;
}
export type PurchaseKind = "bullion" | "finished" | "stones" | "other";
export interface Purchase {
  number: string;
  supplier_id: string;
  supplier_name: string;
  bill_no: string;
  date: string;
  kind: PurchaseKind;
  branch_id: string;
  lines: PurchaseLine[];
  subtotal: number;
  tax: number;
  total: number;
  paid: number;
  payments: PayEntry[] | null;
  metal_given: MetalEntry[] | null;
  due: string;
  notes: string;
  status: string;
}
export interface Supplier {
  name: string;
  kind: string;
  contact: string;
  phone: string;
  email: string;
  gstin: string;
  pan: string;
  address: string;
  terms_days: number | null;
  notes: string;
}
export interface PurchaseRow {
  id: string;
  number: string;
  supplier_id: string;
  supplier_name: string;
  bill_no: string;
  date: string;
  date_label: string;
  kind: PurchaseKind;
  kind_label: string;
  items_label: string;
  subtotal: number;
  tax: number;
  total: number;
  paid: number;
  owed: number;
  metal_owed: MetalAmount[];
  due: string;
  due_label: string;
  overdue: boolean;
  days_late: number;
  status: string;
  status_label: string;
  tone: Tone;
  store: string | null;
}
export interface Stores {
  on: boolean;
  items: { id: string; name: string; main: boolean }[];
}
export interface PurchaseList {
  today: string;
  items: PurchaseRow[];
  totals: { count: number; total: number; paid: number; owed: number };
  stats: { owed: number; owed_bills: number; owed_suppliers: number; due_week: number; due_week_bills: number; overdue: number; overdue_bills: number; bought_month: number; bought_month_bills: number; drafts: number; metal_owed: MetalAmount[] };
  months: string[];
  suppliers: { id: string; name: string }[];
  stores: Stores;
}
export interface GstState {
  ok: boolean;
  missing: boolean;
  problem: string | null;
  state: string | null;
}
export interface SupplierRow {
  id: string;
  name: string;
  kind: string;
  kind_label: string;
  contact: string;
  phone: string;
  gstin: string;
  gst: GstState;
  terms_days: number;
  owed: number;
  metal_owed: MetalAmount[];
  open_bills: number;
  overdue_bills: number;
  next_due: string;
  next_due_label: string;
  last_purchase: string;
  last_purchase_label: string;
  bills: number;
}
export interface SupplierList {
  items: SupplierRow[];
  totals: { owed: number; metal_owed: MetalAmount[] };
}
export interface StatementLine {
  id: string;
  date: string;
  date_label: string;
  kind: "bill" | "payment";
  what: string;
  purchase_id: string;
  debit: number;
  credit: number;
  balance: number;
}
export interface SupplierPageData {
  supplier: Rec<Supplier>;
  row: SupplierRow;
  balance: { owed: number; metal: MetalAmount[]; overdue: number };
  purchases: PurchaseRow[];
  payments: { id: string; date: string; date_label: string; amount: number; mode: string; mode_label: string; reference: string; by: string; purchase_id: string; number: string }[];
  metal: { id: string; date: string; date_label: string; kind: "taken" | "given"; purity: string; label: string; weight: number; weight_label: string; purchase_id: string; number: string; note: string }[];
  statement: { from: string; to: string; opening: number; lines: StatementLine[]; bought: number; paid: number; closing: number };
  today: string;
}
export interface PageLine extends PurchaseLine {
  category_label: string;
  purity_label: string;
  metal_value: number;
  metal_terms: boolean;
  piece: { id: string; status: string } | null;
}
export interface PurchasePageData {
  purchase: Rec<Purchase>;
  row: PurchaseRow;
  supplier: { id: string; name: string; phone: string; gstin: string; gst: GstState; terms_days: number; kind_label: string } | null;
  store: { id: string; name: string } | null;
  stores: Stores;
  lines: PageLine[];
  gst: { rate: number; same_state: boolean; split: { cgst: number; sgst: number; igst: number }; claimable: boolean; state: string | null };
  owed: number;
  metal_owed: MetalAmount[];
  metal_taken: MetalAmount[];
  payments: (PayEntry & { date_label: string; mode_label: string; by_name: string })[];
  metal_given: (MetalEntry & { label: string; weight_label: string; date_label: string; by_name: string })[];
  cancel_block: string | null;
  today: string;
}
export interface Quote {
  lines: { id: string; amount: number }[];
  subtotal: number;
  tax: number;
  total: number;
  gst_rate: number;
  problem: string | null;
}
