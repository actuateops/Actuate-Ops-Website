// Code 128 barcodes (code set B) for the studio's tags: "TAG-0042", a
// HUID, any printable ASCII text. Pure and dependency-free, so the app (the
// tags page) and the tests share it.
//
// A symbol is three bars and three spaces, 11 modules wide in all. The
// barcode is: a quiet zone (10 modules), Start B, one symbol per
// character, the check symbol (the weighted sum of the values mod 103),
// the stop pattern (13 modules, with its final bar) and a quiet zone.

/** Bar and space widths of symbols 0 to 105 (values 103, 104, 105 are Start A, B and C), bar first. */
const WIDTHS =
  "212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232".split(
    " ",
  );
/** The stop pattern, with its final 2-module bar. */
const STOP = "2331112";
export const START_B = 104;
export const QUIET = 10;

/** One symbol's bar and space widths, bar first: 104 is [2, 1, 1, 2, 1, 4]. */
export function symbolWidths(value: number): number[] {
  if (value === 106) return [...STOP].map(Number);
  const w = WIDTHS[value];
  if (!w) throw new RangeError(`There's no Code 128 symbol ${value}.`);
  return [...w].map(Number);
}

/** Can this text go in a code set B barcode (printable ASCII, space to "~")? */
export const fitsCode128B = (text: string) => text.length > 0 && /^[\x20-\x7e]+$/.test(text);

/** Each character's value in code set B: its ASCII code less 32. */
export function valuesB(text: string): number[] {
  if (!fitsCode128B(text)) throw new RangeError("Code 128 B takes printable ASCII characters only.");
  return [...text].map((ch) => ch.charCodeAt(0) - 32);
}

/** The check symbol: the start value plus each value times its position (from 1), mod 103. */
export function checkSymbol(start: number, values: number[]): number {
  return values.reduce((sum, v, i) => sum + v * (i + 1), start) % 103;
}

export interface Code128 {
  text: string;
  /** Start B, the characters, the check symbol and the stop (106). */
  symbols: number[];
  check: number;
  /** Bar and space widths in modules, bar first, with no quiet zones. */
  widths: number[];
  /** Total width in modules, quiet zones included. */
  modules: number;
}

/** Encodes text in Code 128, code set B. */
export function code128B(text: string): Code128 {
  const values = valuesB(text);
  const check = checkSymbol(START_B, values);
  const symbols = [START_B, ...values, check, 106];
  const widths = symbols.flatMap(symbolWidths);
  return { text, symbols, check, widths, modules: widths.reduce((s, w) => s + w, 0) + 2 * QUIET };
}

/** The barcode as ones (bars) and zeros (spaces), without quiet zones: "11010010000..." starts every one. */
export function toBits(widths: number[]): string {
  return widths.map((w, i) => (i % 2 === 0 ? "1" : "0").repeat(w)).join("");
}

/**
 * An SVG path of the bars, in modules: x from the left quiet zone (bars
 * start at `QUIET`), y from 0 to `height`. Draw it in a viewBox
 * `0 0 ${modules} ${height}` with preserveAspectRatio="none" to stretch it
 * to the label's width in millimetres.
 */
export function barsPath(widths: number[], height = 1, quiet = QUIET): string {
  const out: string[] = [];
  let x = quiet;
  widths.forEach((w, i) => {
    if (i % 2 === 0) out.push(`M${x} 0h${w}v${height}h${-w}z`);
    x += w;
  });
  return out.join("");
}
