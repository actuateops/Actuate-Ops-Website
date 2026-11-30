// The website's look: the client's brand colour (brand.colour) and the
// theme the owner chose (site.theme: Colour or black and white). A preview
// at /site can try others with ?theme=mono and ?brand=4f46e5 (the Demo
// controls set these on demo installs), and ?clean hides the controls for
// screenshots. The shell puts the result on the .site root as --brand and
// data-theme; site.css derives every other colour from --brand.

export const HEX = /^#[0-9a-f]{6}$/i;

export type Theme = "colour" | "mono";

/**
 * White or near-black, whichever reads better on a colour (WCAG relative
 * luminance), the same rule as the CSS. site.css uses it where the browser
 * can't work out relative colours.
 */
export function inkOn(hex: string): string {
  const c = HEX.test(hex) ? hex : "#0f766e";
  const lin = (i: number) => {
    const v = parseInt(c.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const lum = 0.2126 * lin(1) + 0.7152 * lin(3) + 0.0722 * lin(5);
  return lum < 0.179 ? "#ffffff" : "#0b0b0b";
}

export interface Look {
  theme: Theme;
  /** #rrggbb */
  brand: string;
  /** Hide the Demo controls and the board's roll (for screenshots). */
  clean: boolean;
}

/** The look for this page: a preview's choices from the address, else the site's own. */
export function lookOf(own: { theme: Theme; brand: string }, search: URLSearchParams, preview: boolean): Look {
  const t = search.get("theme");
  const b = search.get("brand");
  return {
    theme: preview && (t === "mono" || t === "colour") ? t : own.theme === "mono" ? "mono" : "colour",
    brand: preview && b && HEX.test(`#${b}`) ? `#${b.toLowerCase()}` : HEX.test(own.brand) ? own.brand.toLowerCase() : "#0f766e",
    clean: search.has("clean"),
  };
}

/** The address params a preview carries from screen to screen. */
export const LOOK_PARAMS = ["theme", "brand", "clean"] as const;

export function keepLook(search: URLSearchParams): string {
  const q = new URLSearchParams();
  for (const k of LOOK_PARAMS) if (search.has(k)) q.set(k, search.get(k) ?? "");
  const s = q.toString().replace(/=(?=&|$)/g, "");
  return s ? `?${s}` : "";
}
