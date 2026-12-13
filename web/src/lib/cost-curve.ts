// The case study's cost curve: relative running cost per business, with no
// real prices. Fixed costs are shared by every business; usage grows with
// each one. The smallest setup is 100.
//
//   index(n) = ((fixed / n) + usage) / ((fixed / n0) + usage) * 100

export interface CurveModel {
  fixedUnits: number;
  usageUnitsPerBusiness: number;
  normalizeAtBusinesses: number;
}

const perBusiness = (m: CurveModel, n: number) => m.fixedUnits / n + m.usageUnitsPerBusiness;

/** Relative running cost per business at n businesses (smallest setup = 100). */
export function costIndex(m: CurveModel, n: number): number {
  if (!(n > 0)) throw new Error("The number of businesses must be above zero");
  return (perBusiness(m, n) / perBusiness(m, m.normalizeAtBusinesses)) * 100;
}

/** The fixed part of one business's running cost at n businesses, from 0 to 1. */
export function fixedShare(m: CurveModel, n: number): number {
  return m.fixedUnits / n / perBusiness(m, n);
}

/** Rounded the way the page shows it: one decimal, no trailing ".0" (100, 44.4, 12). */
export const showIndex = (v: number) => String(Math.round(v * 10) / 10);
