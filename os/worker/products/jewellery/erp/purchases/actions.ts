// The steps on a purchase: saving a draft (lines checked and totals worked
// out here), receiving it (finished jewellery becomes catalogue pieces with
// the next tag numbers and their cost prices; bullion adds to the metal in
// hand; stones are recorded), paying the supplier (never more than is owed,
// with a warning on large cash payments), giving metal against a bill, and
// cancelling. Every step keeps the supplier's metal balance up to date.
import type { Me } from "../../../../../shared/api.ts";
import { checkGstin, isValidPan, normaliseInvoiceNo } from "../../../../../shared/gst.ts";
import { money } from "../../../../../shared/format.ts";
import { optionLabel } from "../../../../../shared/schema.ts";
import { PAY_MODES } from "../../../../../shared/entities/common.ts";
import { grams, isPurity, purityOf } from "../../../../../shared/products/jewellery/pricing.ts";
import { createRec, deleteRec, getRec, listAll, mustGet, updateRec } from "../../../../db.ts";
import { todayOf } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import { bad, HttpError, nowIso } from "../../../../http.ts";
import { modulesOf } from "../../../../settings.ts";
import { settingsOf, type Piece } from "../../core.ts";
import { addMetal, CASH_EXPENSE_LIMIT, cleanLines, dueFor, gstRateFor, isDay, isPurchaseKind, isReceived, metalGivenOf, metalOwedOn, owedOn, paymentsOf, savedGstRate, statusOf, SUPPLIER_PAY_MODES, totalsOf, type MetalEntry, type P, type PayEntry, type Purchase, type Supplier } from "./core.ts";

export const moduleOn = async (env: Env, id: string) => {
  const on = await modulesOf(env);
  return !on || on.includes(id);
};

const short = () => crypto.randomUUID().replace(/-/g, "").slice(0, 12);

// ---------- Suppliers ----------

/** A supplier's GSTIN and PAN, checked and tidied (the PAN comes from the GSTIN when it's missing). */
export function cleanSupplierIds(data: Record<string, unknown>): Record<string, unknown> {
  const out = { ...data };
  if (typeof out.gstin === "string") {
    const g = out.gstin.trim().toUpperCase();
    out.gstin = g;
    if (g) {
      const c = checkGstin(g);
      if (!c.ok) throw bad(`GSTIN: ${c.problem}`, "gstin");
      if (!out.pan || (typeof out.pan === "string" && !out.pan.trim())) out.pan = c.pan;
    }
  }
  if (typeof out.pan === "string") {
    const p = out.pan.trim().toUpperCase();
    out.pan = p;
    if (p && !isValidPan(p)) throw bad("PAN should be 10 characters: five letters, four numbers, a letter.", "pan");
  }
  return out;
}

/** Recounts what the studio owes a supplier in metal, from their bills, and saves it on the supplier. */
export async function refreshSupplierMetal(env: Env, supplierId: string, by: string | null): Promise<void> {
  const bills = await listAll<Purchase>(env.DB, "purchase", { ref: supplierId });
  const metal = bills.reduce((m, b) => addMetal(m, metalOwedOn(b.data)), {});
  const cur = await getRec<Supplier>(env.DB, supplierId, "supplier");
  if (!cur || JSON.stringify(cur.data.metal ?? {}) === JSON.stringify(metal)) return;
  await updateRec(env.DB, "supplier", supplierId, { metal }, { user: by, quiet: true });
}

// ---------- Drafts ----------

export interface DraftInput {
  supplier_id?: unknown;
  bill_no?: unknown;
  date?: unknown;
  kind?: unknown;
  branch_id?: unknown;
  lines?: unknown;
  notes?: unknown;
  gst_rate?: unknown;
}

/** The store a purchase is received at: only when Stores is on and it exists. */
async function storeOf(env: Env, v: unknown): Promise<string> {
  if (typeof v !== "string" || !v) return "";
  if (!(await moduleOn(env, "branches"))) return "";
  const b = await getRec(env.DB, v, "branch");
  if (!b) throw bad("That store doesn't exist.", "branch_id");
  return b.id;
}

/** Makes a draft purchase, or changes one (only while it's a draft). Totals are always worked out here. */
export async function saveDraft(env: Env, id: string | null, b: DraftInput, u: Me): Promise<P> {
  const today = todayOf(env);
  const cur = id ? await mustGet<Purchase>(env.DB, id, "purchase") : null;
  if (cur && cur.data.status !== "draft") throw new HttpError(409, "This purchase has been received, so its items can't change. Cancel it and enter it again if it's wrong.");
  const sup = await mustGet<Supplier>(env.DB, String(b.supplier_id ?? cur?.data.supplier_id ?? ""), "supplier").catch(() => {
    throw bad("Choose the supplier.", "supplier_id");
  });
  const kind = b.kind ?? cur?.data.kind ?? "finished";
  if (!isPurchaseKind(kind)) throw bad("Choose what was bought.", "kind");
  const date = b.date ?? cur?.data.date ?? today;
  if (!isDay(date)) throw bad("Enter the bill's date.", "date");
  if (date > today) throw bad("The bill's date can't be after today.", "date");
  const billNo = String(b.bill_no ?? cur?.data.bill_no ?? "").trim().slice(0, 40);
  if (billNo) {
    const same = (await listAll<Purchase>(env.DB, "purchase", { ref: sup.id, notStatus: ["cancelled"] })).find((x) => x.id !== id && x.data.bill_no && normaliseInvoiceNo(x.data.bill_no) === normaliseInvoiceNo(billNo));
    if (same) throw new HttpError(409, `${sup.data.name}'s bill ${billNo} is already entered, on ${same.data.number}.`, "bill_no");
  }
  const s = await settingsOf(env);
  const rate = gstRateFor(kind, s, b.gst_rate ?? (cur && cur.data.kind === "other" ? savedGstRate(cur.data, s) : undefined));
  const { lines } = cleanLines(kind, b.lines ?? cur?.data.lines, true, cur?.data.lines ?? []);
  const data = {
    supplier_id: sup.id,
    supplier_name: sup.data.name,
    bill_no: billNo,
    date,
    kind,
    branch_id: await storeOf(env, b.branch_id ?? cur?.data.branch_id),
    lines,
    ...totalsOf(lines, rate),
    paid: 0,
    payments: [],
    metal_given: [],
    due: dueFor(date, sup.data),
    notes: String(b.notes ?? cur?.data.notes ?? "").slice(0, 2000),
    status: "draft",
  };
  return cur ? updateRec<Purchase>(env.DB, "purchase", cur.id, data, { user: u.id, today }) : createRec<Purchase>(env.DB, "purchase", data, { user: u.id, today });
}

// ---------- Receiving ----------

/**
 * Receives a draft: each finished jewellery line becomes a piece in stock
 * (the next tag number, its weights, the store) with its cost price; the
 * line keeps the tag given. Bullion adds to the metal in hand, which is
 * worked out from the received bills. Stones are recorded only.
 */
export async function receivePurchase(env: Env, id: string, u: Me): Promise<{ purchase: P; pieces: { id: string; tag: string; name: string }[] }> {
  const p = await mustGet<Purchase>(env.DB, id, "purchase");
  if (p.data.status !== "draft") throw new HttpError(409, p.data.status === "cancelled" ? "This purchase was cancelled." : "This purchase has already been received.");
  const sup = await mustGet<Supplier>(env.DB, p.data.supplier_id, "supplier");
  // Check every line again before anything is made, so a bad line can't leave half the stock in.
  const { lines } = cleanLines(p.data.kind, p.data.lines, true, p.data.lines);
  const s = await settingsOf(env);
  const totals = totalsOf(lines, savedGstRate(p.data, s));
  const branch = await storeOf(env, p.data.branch_id).catch(() => "");
  const today = todayOf(env);
  const made: { id: string; tag: string; name: string }[] = [];
  if (p.data.kind === "finished") {
    for (const l of lines) {
      const gross = l.gross ?? 0;
      const net = l.net ?? gross;
      const piece = await createRec<Piece>(
        env.DB,
        "piece",
        {
          tag: "",
          name: l.desc,
          category: l.category || "other",
          style: "studio",
          purity: l.purity,
          gross,
          stone_weight: gross - net,
          net,
          making_kind: "default",
          stones: [],
          hallmarked: isPurity(l.purity) && purityOf(l.purity).metal === "gold",
          description: "",
          location: "showcase",
          location_note: "",
          // Off the website until someone adds photos and a description.
          on_site: false,
          purchase_id: p.id,
          branch_id: branch,
          status: "in_stock",
        },
        { user: u.id, today },
      );
      l.tag = piece.data.tag;
      made.push({ id: piece.id, tag: piece.data.tag, name: piece.data.name });
      await createRec(env.DB, "cost", { piece_id: piece.id, tag: piece.data.tag, amount: l.amount, supplier: sup.data.name, date: p.data.date, notes: `Bought on ${p.data.number}${p.data.bill_no ? `, their bill ${p.data.bill_no}` : ""}` }, { user: u.id, today });
    }
  }
  const next: Purchase = { ...p.data, lines, ...totals, branch_id: branch, due: dueFor(p.data.date, sup.data), status: "received" };
  const purchase = await updateRec<Purchase>(env.DB, "purchase", p.id, { lines: next.lines, subtotal: next.subtotal, tax: next.tax, total: next.total, branch_id: branch, due: next.due, status: statusOf(next) }, { user: u.id });
  await refreshSupplierMetal(env, sup.id, u.id);
  return { purchase, pieces: made };
}

// ---------- Paying ----------

export interface PayInput {
  amount?: unknown;
  mode?: unknown;
  reference?: unknown;
  date?: unknown;
}

function cleanPay(env: Env, b: PayInput): { amount: number; mode: string; reference: string; date: string } {
  const amount = Number(b.amount);
  if (!(Number.isInteger(amount) && amount > 0)) throw bad("Enter the amount paid.", "amount");
  const mode = String(b.mode ?? "");
  if (!SUPPLIER_PAY_MODES.includes(mode)) throw bad("Choose how it was paid.", "mode");
  const today = todayOf(env);
  const date = b.date === undefined || b.date === null || b.date === "" ? today : b.date;
  if (!isDay(date)) throw bad("Enter the date it was paid.", "date");
  if (date > today) throw bad("The payment's date can't be after today.", "date");
  return { amount, mode, reference: String(b.reference ?? "").trim().slice(0, 60), date };
}

/** Cash already paid to a supplier on a day, across their bills. */
async function cashOnDay(env: Env, supplierId: string, date: string): Promise<number> {
  const bills = await listAll<Purchase>(env.DB, "purchase", { ref: supplierId, status: ["received", "part_paid", "paid"] });
  return bills.reduce((sum, b) => sum + paymentsOf(b.data).filter((x) => x.mode === "cash" && x.date === date).reduce((s, x) => s + x.amount, 0), 0);
}

/** The warning on a cash payment that takes the day's cash to one supplier above ₹10,000. Payments aren't blocked: it's the owner's call. */
export function cashWarning(already: number, amount: number, name: string): string | null {
  if (already + amount <= CASH_EXPENSE_LIMIT) return null;
  return `That's ${money(already + amount)} in cash to ${name} in one day. Cash payments above ${money(CASH_EXPENSE_LIMIT)} to one supplier in a day usually can't be claimed as a business expense (Income Tax Act, section 40A(3)). Pay by bank transfer, UPI or cheque next time.`;
}

async function addPayment(env: Env, p: P, pay: { amount: number; mode: string; reference: string; date: string }, u: Me): Promise<P> {
  const entry: PayEntry = { id: short(), ...pay, by: u.id, at: nowIso() };
  const payments = [...paymentsOf(p.data), entry];
  const paid = payments.reduce((s, x) => s + x.amount, 0);
  const next = { ...p.data, payments, paid };
  return updateRec<Purchase>(env.DB, "purchase", p.id, { payments, paid, status: statusOf(next) }, { user: u.id });
}

/** A payment against one bill. */
export async function payPurchase(env: Env, id: string, b: PayInput, u: Me): Promise<{ purchase: P; warning: string | null }> {
  const p = await mustGet<Purchase>(env.DB, id, "purchase");
  if (!isReceived(p.data)) throw new HttpError(409, p.data.status === "draft" ? "Receive the purchase before paying it." : "This purchase was cancelled.");
  const pay = cleanPay(env, b);
  const owed = owedOn(p.data);
  if (owed <= 0) throw new HttpError(409, "Nothing is owed on this bill.", "amount");
  if (pay.amount > owed) throw new HttpError(409, `That's more than is owed on this bill: ${money(owed)}.`, "amount");
  const warning = pay.mode === "cash" ? cashWarning(await cashOnDay(env, p.data.supplier_id, pay.date), pay.amount, p.data.supplier_name) : null;
  const purchase = await addPayment(env, p, pay, u);
  await refreshSupplierMetal(env, p.data.supplier_id, u.id);
  return { purchase, warning };
}

/** A payment to a supplier, put against their oldest bills first. */
export async function paySupplier(env: Env, supplierId: string, b: PayInput, u: Me): Promise<{ purchases: { id: string; number: string; amount: number }[]; warning: string | null }> {
  const sup = await mustGet<Supplier>(env.DB, supplierId, "supplier");
  const pay = cleanPay(env, b);
  const open = (await listAll<Purchase>(env.DB, "purchase", { ref: sup.id, status: ["received", "part_paid"], sort: "day" })).filter((x) => owedOn(x.data) > 0).sort((a, z) => (a.data.due || a.data.date).localeCompare(z.data.due || z.data.date) || a.data.date.localeCompare(z.data.date));
  const owed = open.reduce((s, x) => s + owedOn(x.data), 0);
  if (owed <= 0) throw new HttpError(409, `Nothing is owed to ${sup.data.name}.`, "amount");
  if (pay.amount > owed) throw new HttpError(409, `That's more than is owed to ${sup.data.name}: ${money(owed)}.`, "amount");
  const warning = pay.mode === "cash" ? cashWarning(await cashOnDay(env, sup.id, pay.date), pay.amount, sup.data.name) : null;
  let left = pay.amount;
  const out: { id: string; number: string; amount: number }[] = [];
  for (const p of open) {
    if (left <= 0) break;
    const part = Math.min(left, owedOn(p.data));
    await addPayment(env, p, { ...pay, amount: part }, u);
    out.push({ id: p.id, number: p.data.number, amount: part });
    left -= part;
  }
  return { purchases: out, warning };
}

// ---------- Metal against a bill ----------

/** Fine metal given to the supplier against a bill on metal terms: never more than the bill still owes of that purity. */
export async function giveMetal(env: Env, id: string, b: { purity?: unknown; weight?: unknown; date?: unknown; note?: unknown }, u: Me): Promise<P> {
  const p = await mustGet<Purchase>(env.DB, id, "purchase");
  if (!isReceived(p.data)) throw new HttpError(409, p.data.status === "draft" ? "Receive the purchase first." : "This purchase was cancelled.");
  if (!isPurity(b.purity)) throw bad("Choose the metal given.", "purity");
  const weight = Number(b.weight);
  if (!(Number.isInteger(weight) && weight > 0 && weight <= 100_000_000)) throw bad("Enter the weight given in whole milligrams (10.250 g is 10250).", "weight");
  const today = todayOf(env);
  const date = b.date === undefined || b.date === null || b.date === "" ? today : b.date;
  if (!isDay(date) || date > today) throw bad("Enter the date it was given, not after today.", "date");
  const owed = metalOwedOn(p.data)[b.purity] ?? 0;
  const label = purityOf(b.purity).label;
  if (owed <= 0) throw new HttpError(409, `This bill doesn't owe any ${label} metal.`, "purity");
  if (weight > owed) throw new HttpError(409, `That's more than this bill owes in ${label}: ${grams(owed)}.`, "weight");
  const entry: MetalEntry = { id: short(), date, purity: b.purity, weight, note: String(b.note ?? "").trim().slice(0, 200), by: u.id, at: nowIso() };
  const metal_given = [...metalGivenOf(p.data), entry];
  const next = { ...p.data, metal_given };
  const out = await updateRec<Purchase>(env.DB, "purchase", p.id, { metal_given, status: statusOf(next) }, { user: u.id });
  await refreshSupplierMetal(env, p.data.supplier_id, u.id);
  return out;
}

// ---------- Cancelling ----------

/** Why a received purchase can't be cancelled, or null when it can. */
export async function cancelBlock(env: Env, p: P): Promise<string | null> {
  if (p.data.status === "cancelled") return "It's already cancelled.";
  if (p.data.status === "draft") return null;
  if (paymentsOf(p.data).length) return `${money(p.data.paid)} has been paid on it. Settle that with ${p.data.supplier_name} first.`;
  if (metalGivenOf(p.data).length) return `Metal has been given to ${p.data.supplier_name} against it.`;
  const pieces = await listAll<Piece & { branch_id?: string; purchase_id?: string }>(env.DB, "piece", { match: { purchase_id: p.id } });
  const sold = pieces.find((x) => x.data.status === "sold");
  if (sold) return `${sold.data.tag} has been sold.`;
  const held = pieces.find((x) => x.data.status === "reserved");
  if (held) return `${held.data.tag} is reserved for a customer.`;
  const moved = pieces.find((x) => (x.data.branch_id ?? "") !== (p.data.branch_id ?? "") || !["showcase", "locker"].includes(x.data.location));
  if (moved) return `${moved.data.tag} has been moved since it came in.`;
  if (pieces.length) {
    const ids = new Set(pieces.map((x) => x.id));
    const transfers = await listAll<{ pieces: { piece_id: string }[] | null }>(env.DB, "transfer", { notStatus: ["cancelled"] });
    const sent = transfers.find((t) => (t.data.pieces ?? []).some((x) => ids.has(x.piece_id)));
    if (sent) return "One of its pieces has been sent to another store.";
  }
  return null;
}

/** Cancels a draft, or a received purchase whose pieces are all still as they came in: those pieces and their cost prices are removed. */
export async function cancelPurchase(env: Env, id: string, reason: string, u: Me): Promise<{ purchase: P; removed: number }> {
  const p = await mustGet<Purchase>(env.DB, id, "purchase");
  const block = await cancelBlock(env, p);
  if (block) throw new HttpError(409, `This purchase can't be cancelled: ${block}`);
  let removed = 0;
  if (p.data.status !== "draft") {
    const pieces = await listAll(env.DB, "piece", { match: { purchase_id: p.id } });
    const costs = pieces.length ? await listAll(env.DB, "cost", { parents: pieces.map((x) => x.id) }) : [];
    for (const c of costs) await deleteRec(env.DB, "cost", c.id, { user: u.id });
    for (const x of pieces) await deleteRec(env.DB, "piece", x.id, { user: u.id });
    removed = pieces.length;
  }
  const note = reason.trim().slice(0, 300);
  const purchase = await updateRec<Purchase>(env.DB, "purchase", p.id, { status: "cancelled", notes: note ? [p.data.notes, `Cancelled: ${note}`].filter(Boolean).join("\n").slice(0, 2000) : p.data.notes }, { user: u.id });
  await refreshSupplierMetal(env, p.data.supplier_id, u.id);
  return { purchase, removed };
}

export const payModeLabel = (m: string) => optionLabel(PAY_MODES, m);
