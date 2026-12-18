// Purchases' demo data, made after the studio's own (and the stores'): five
// suppliers (a bullion dealer in Secunderabad, manufacturers in Mumbai's
// Zaveri Bazaar and near Charminar, a stone dealer in Jaipur's Johari Bazaar
// and a refiner in Cherlapally) and thirteen purchases over the last two
// months, in every status. They go through the module's own steps, so
// finished jewellery arrives as NEW pieces with the next tags and cost
// prices, bullion adds to the metal in hand, and balances add up: one
// bullion bill on metal terms is partly settled in metal, and one bill from
// the Charminar manufacturer is overdue. Nothing the studio's seed made is
// changed. Deterministic: the same suppliers, bills and amounts every reset.
import type { Me } from "../../../../../shared/api.ts";
import { addDays } from "../../../../../shared/dates.ts";
import { gstinCheckChar } from "../../../../../shared/gst.ts";
import { createRec } from "../../../../db.ts";
import { todayOf } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import { rng } from "../../../../seed/kit.ts";
import { rateAt } from "../../seed.ts";
import { cancelPurchase, giveMetal, payPurchase, receivePurchase, refreshSupplierMetal, saveDraft } from "./actions.ts";
import type { Purchase, Supplier } from "./core.ts";
import { storesOf } from "./views.ts";

const P = (rupees: number) => Math.round(rupees * 100);
const G = (g: number) => Math.round(g * 1000);
const gstin = (state: string, pan: string) => `${state}${pan}1Z${gstinCheckChar(`${state}${pan}1Z`)}`;

const SUPPLIERS: Record<string, Omit<Supplier, "metal">> = {
  bullion: { name: "Sri Venkateswara Bullion", kind: "bullion", contact: "Srinivas Gupta", phone: "+919000008101", email: "orders@svbullion.example", gstin: gstin("36", "AAGFS4127L"), pan: "AAGFS4127L", address: "14-2-118, General Bazaar, Secunderabad 500003", terms_days: 7, notes: "Bars from 10 g to 1 kg, with the refinery's assay card. Unfixed metal on metal terms for regular buyers." },
  mumbai: { name: "Mehta Gold Ornaments", kind: "manufacturer", contact: "Ketan Mehta", phone: "+919000008102", email: "ketan@mehtagold.example", gstin: gstin("27", "AAJFM6243Q"), pan: "AAJFM6243Q", address: "Shop 21, 2nd floor, Dhanji Street, Zaveri Bazaar, Mumbai 400003", terms_days: 15, notes: "22K bangles, chains and light necklaces. Hallmarked before dispatch; sends by insured courier." },
  charminar: { name: "Nizam Jewel Manufacturers", kind: "manufacturer", contact: "Syed Afzal", phone: "+919000008103", email: "", gstin: gstin("36", "AAXFN3019D"), pan: "AAXFN3019D", address: "22-6-412, Pathergatti, near Charminar, Hyderabad 500002", terms_days: 30, notes: "Polki, guttapusalu and pearl work. Bills weight by weight, making a gram." },
  stones: { name: "Rathore Gems", kind: "stones", contact: "Vikram Rathore", phone: "+919000008104", email: "sales@rathoregems.example", gstin: gstin("08", "AAPFR7752H"), pan: "AAPFR7752H", address: "Haldiyon ka Rasta, Johari Bazaar, Jaipur 302003", terms_days: 45, notes: "Rubies, emeralds, Basra-type pearls and small diamonds, in lots." },
  refiner: { name: "Deccan Refinery and Assay", kind: "refiner", contact: "Ramesh Chary", phone: "+919000008105", email: "desk@deccanrefinery.example", gstin: gstin("36", "AADCD5508B"), pan: "AADCD5508B", address: "Plot 44, Phase 2, IDA Cherlapally, Hyderabad 500051", terms_days: 7, notes: "Refines old gold, assays it and sells 22K and 18K casting grain." },
};

interface Line {
  desc: string;
  category?: string;
  purity?: string;
  gross?: number;
  net?: number;
  rate?: number;
  making?: number;
  stones?: number;
  amount?: number;
}
interface Spec {
  key: string;
  supplier: keyof typeof SUPPLIERS;
  days: number;
  bill: string;
  kind: Purchase["kind"];
  lines: Line[];
  gst_rate?: number;
  notes?: string;
  /** Left as a draft, or cancelled. */
  draft?: boolean;
  cancel?: string;
  /** Days from today, amount (or "rest"), how. */
  pays?: [number, number | "rest", string, string][];
  metal?: [number, string, number, string][];
}

export async function seedPurchases(env: Env): Promise<void> {
  const r = rng(20_261_218);
  const today = todayOf(env);
  const d = (n: number) => addDays(today, n);
  const by: Me = { id: "u_demo_accounts", name: "", email: "", role: "accounts", link_id: null };
  const stores = await storesOf(env);
  const store = stores.on ? (stores.items.find((s) => s.main) ?? stores.items[0])!.id : "";
  const sup: Record<string, string> = {};
  for (const [k, s] of Object.entries(SUPPLIERS)) sup[k] = (await createRec(env.DB, "supplier", { ...s, metal: {} }, { user: by.id, today, quiet: true })).id;

  // Wholesale rates: the bullion dealer a little under the studio's board, manufacturers' metal rate a little more under.
  const k24 = (n: number) => rateAt(n).k24 - P(15);
  const k22 = (n: number) => rateAt(n).k22 - P(25);
  const k18 = (n: number) => rateAt(n).k18 - P(20);
  /** A finished 22K piece: metal at the manufacturer's rate on the net weight, making a gram, and stones. */
  const piece = (n: number, desc: string, category: string, gross: number, net: number, makingPerGram: number, stones = 0): Line => ({ desc, category, purity: "k22", gross: G(gross), net: G(net), rate: k22(n), making: Math.round((G(net) * P(makingPerGram)) / 1000), stones: P(stones) });
  const billNo = (prefix: string) => `${prefix}/${r.int(1100, 1999)}`;

  const SPECS: Spec[] = [
    { key: "b1", supplier: "bullion", days: -56, bill: billNo("SVB"), kind: "bullion", lines: [{ desc: "24K gold bar, 100 g, 999.9", purity: "k24", gross: G(100), net: G(100), rate: k24(-56) }], pays: [[-55, "rest", "bank", "RTGS UTIBR52026111804"]] },
    {
      key: "m1",
      supplier: "mumbai",
      days: -50,
      bill: billNo("MGO"),
      kind: "finished",
      lines: [piece(-50, "Kolkata-work bangles, pair", "bangle", 32.4, 32.4, 380), piece(-50, "Antique Lakshmi haram", "necklace", 48.2, 46.9, 520, 8500), piece(-50, "Daily-wear jhumkas", "earrings", 9.8, 9.8, 450), piece(-50, "Rope chain, 20 inch", "chain", 18.6, 18.6, 300)],
      pays: [
        [-45, 700_000, "bank", "NEFT N338260045112"],
        [-36, "rest", "bank", "NEFT N338260047390"],
      ],
    },
    { key: "s1", supplier: "stones", days: -45, bill: billNo("RG"), kind: "stones", lines: [{ desc: "Basra-type pearls, 2 strands", amount: P(38_000) }, { desc: "Rubies, 24 pieces, 3 mm", amount: P(21_600) }, { desc: "Emerald drops, 6 pieces", amount: P(27_000) }], pays: [[-30, "rest", "bank", "NEFT N338260051207"]] },
    { key: "s0", supplier: "stones", days: -31, bill: billNo("RG"), kind: "stones", lines: [{ desc: "Rubies, 24 pieces, 3 mm", amount: P(21_600) }], cancel: "Entered twice: it's the same lot as the earlier bill." },
    {
      key: "b2",
      supplier: "bullion",
      days: -38,
      bill: billNo("SVB"),
      kind: "bullion",
      notes: "Unfixed: 200 g to be returned as fine gold.",
      lines: [{ desc: "24K gold bars, 2 × 100 g, on metal terms", purity: "k24", gross: G(200), net: G(200) }],
      metal: [[-20, "k24", G(50), "Fine gold from refined old gold"]],
    },
    {
      key: "c1",
      supplier: "charminar",
      days: -34,
      bill: billNo("NJM"),
      kind: "finished",
      lines: [piece(-34, "Polki choker", "necklace", 52.3, 44.1, 650, 46_000), piece(-34, "Guttapusalu earrings", "earrings", 14.6, 12.9, 600, 9_500), piece(-34, "Pearl mala with gold balls", "necklace", 22.8, 15.2, 480, 12_000)],
      pays: [[-20, 300_000, "bank", "RTGS UTIBR52026112011"]],
    },
    {
      key: "r1",
      supplier: "refiner",
      days: -28,
      bill: billNo("DRA"),
      kind: "bullion",
      lines: [
        { desc: "22K casting grain", purity: "k22", gross: G(150), net: G(150), rate: k22(-28) },
        { desc: "18K casting grain", purity: "k18", gross: G(60), net: G(60), rate: k18(-28) },
      ],
      pays: [[-26, "rest", "bank", "RTGS UTIBR52026112318"]],
    },
    { key: "r2", supplier: "refiner", days: -21, bill: billNo("DRA"), kind: "other", gst_rate: 5, lines: [{ desc: "Refining and assay of old gold, 312 g", amount: P(4_800) }], pays: [[-21, "rest", "cash", ""]] },
    { key: "m2", supplier: "mumbai", days: -14, bill: billNo("MGO"), kind: "finished", lines: [piece(-14, "Plain gold kada", "bangle", 24.5, 24.5, 350), piece(-14, "Nakshi pendant", "pendant", 6.4, 6.4, 550), piece(-14, "Ladies' ring with CZ", "ring", 4.1, 3.9, 600, 450), piece(-14, "Kids' kadas, pair", "bangle", 8.2, 8.2, 400), piece(-14, "Box chain, 18 inch", "chain", 12.3, 12.3, 320)] },
    { key: "s2", supplier: "stones", days: -10, bill: billNo("RG"), kind: "stones", lines: [{ desc: "Diamonds, 0.02 ct, 40 pieces, VS GH", amount: P(52_000) }, { desc: "CZ, assorted, 200 pieces", amount: P(3_400) }], pays: [[-5, 25_000, "upi", "UPI 433812906155"]] },
    { key: "b3", supplier: "bullion", days: -6, bill: billNo("SVB"), kind: "bullion", lines: [{ desc: "24K gold bar, 50 g, 999.9", purity: "k24", gross: G(50), net: G(50), rate: k24(-6) }] },
    { key: "m3", supplier: "mumbai", days: -3, bill: billNo("MGO"), kind: "finished", draft: true, notes: "Waiting for the hallmark cards before receiving.", lines: [piece(-3, "Bridal choker set", "necklace", 64.0, 60.8, 560, 14_000), piece(-3, "Matching jhumkas", "earrings", 19.5, 18.2, 520, 5_200)] },
    { key: "c2", supplier: "charminar", days: -1, bill: billNo("NJM"), kind: "finished", lines: [piece(-1, "Kundan maang tikka", "other", 11.2, 9.6, 700, 6_500), piece(-1, "Chandbalis with rubies", "earrings", 18.4, 16.7, 620, 11_000)], pays: [[-1, 100_000, "bank", "IMPS 433901118274"]] },
  ];

  for (const sp of SPECS) {
    const draft = await saveDraft(env, null, { supplier_id: sup[sp.supplier], bill_no: sp.bill, date: d(sp.days), kind: sp.kind, branch_id: store, lines: sp.lines, notes: sp.notes ?? "", gst_rate: sp.gst_rate }, by);
    if (sp.draft) continue;
    if (sp.cancel) {
      await cancelPurchase(env, draft.id, sp.cancel, by);
      continue;
    }
    let p = (await receivePurchase(env, draft.id, by)).purchase;
    for (const [n, amount, mode, reference] of sp.pays ?? []) {
      const owed = p.data.total - p.data.paid;
      p = (await payPurchase(env, p.id, { amount: amount === "rest" ? owed : P(amount), mode, reference, date: d(n) }, by)).purchase;
    }
    for (const [n, purity, weight, note] of sp.metal ?? []) p = await giveMetal(env, p.id, { purity, weight, date: d(n), note }, by);
  }
  for (const id of Object.values(sup)) await refreshSupplierMetal(env, id, by.id);
}
