// The Suvriti palette (the "Dina" look): a precise, bright instrument with one
// orange accent. This is the single source of the colours; Base.astro turns it
// into CSS custom properties and test/palette.test.ts checks the contrast.

export interface Palette {
  /** Page background, and the browser chrome colour. */
  bg: string;
  /** Second background tone for panels and bands. */
  bg2: string;
  /** Raised cards. */
  surface: string;
  /** Headlines. */
  ink: string;
  /** Running text. */
  body: string;
  /** Labels and secondary text. Still meets 4.5:1 on bg. */
  muted: string;
  /** Fill colour for highlights. */
  accent: string;
  /** Text on an accent fill. */
  onAccent: string;
  /** Accent used as text (links, emphasis). Meets 4.5:1 on bg. */
  accentText: string;
  /** Borders of controls (inputs, outlined buttons). Meets 3:1 on bg. */
  control: string;
  /** Focus ring. Meets 3:1 on bg. */
  ring: string;
}

export const PALETTE: Palette = {
  bg: "#eeeeeb",
  bg2: "#f6f6f4",
  surface: "#ffffff",
  ink: "#121212",
  body: "#3a3a38",
  muted: "#5c5c59",
  accent: "#ff5b1f",
  onAccent: "#121212",
  accentText: "#b83a0b",
  control: "#858581",
  ring: "#b83a0b",
};

/** `:root{--bg:…;--on-accent:…}` for the page head. */
export function paletteCss(p: Palette = PALETTE): string {
  const kebab = (k: string) => k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  const vars = Object.entries(p)
    .map(([k, v]) => `--${kebab(k)}:${v};`)
    .join("");
  return `:root{color-scheme:light;${vars}}`;
}
