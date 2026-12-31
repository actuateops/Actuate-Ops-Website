// Studio OS's palette: the fill and text colour of every status colour, the
// strip and title shade of every stage (board group) colour, the priority
// cells, the surfaces from the design brief and the avatar colours. Every
// text colour here passes WCAG AA (4.5:1) on what it sits on; the unit test
// in test/studio/ui.test.ts checks each pair with contrast() below. The
// colour names come from vocab.ts, which records store.
import type { GroupColour, Priority, StatusColour } from "./vocab.ts";

/** Dark text for light fills, and the board's body text. */
export const INK = "#323338";
export const WHITE = "#ffffff";

/** The surfaces (section 11 of the brief). */
export const SURFACE = {
  bg: "#f6f7fb",
  card: "#ffffff",
  border: "#d0d4e4",
  grid: "#e6e9ef",
  text: INK,
  secondary: "#676879",
  hover: "#f5f6f8",
  selected: "#e5f0ff",
} as const;

/** A filled cell: its background and the text on it. */
export interface Fill {
  fill: string;
  text: string;
}

/** Status cells: deeper shades with white text, or dark text on the light ones. */
export const STATUS_FILLS: Record<StatusColour, Fill> = {
  grey: { fill: "#c4c4c4", text: INK },
  orange: { fill: "#fdab3d", text: INK },
  red: { fill: "#c9304a", text: WHITE },
  purple: { fill: "#7c3aed", text: WHITE },
  blue: { fill: "#0062cc", text: WHITE },
  green: { fill: "#00854d", text: WHITE },
  dark: { fill: "#4b5563", text: WHITE },
};

/** A stage's colours: the bright strip down the group's left, and the darker shade its title is written in (on white). */
export interface GroupShade {
  strip: string;
  title: string;
}

export const GROUP_SHADES: Record<GroupColour, GroupShade> = {
  blue: { strip: "#579bfc", title: "#1d5fc4" },
  purple: { strip: "#a25ddc", title: "#7a33b8" },
  green: { strip: "#00c875", title: "#007a47" },
  orange: { strip: "#fdab3d", title: "#a35c00" },
  red: { strip: "#e2445c", title: "#c21e3a" },
  teal: { strip: "#00a9c8", title: "#00708a" },
  pink: { strip: "#e44bb0", title: "#b3237f" },
  navy: { strip: "#225091", title: "#225091" },
  brown: { strip: "#9d6b4f", title: "#7f5236" },
  grey: { strip: "#9aa0a6", title: "#5f6670" },
};

/** Priority cells. Low's blue is light, so its text is near-black (#323338 only reaches 4.50:1 on it). Critical also shows a warning icon. */
export const PRIORITY_FILLS: Record<Priority, Fill> = {
  low: { fill: "#579bfc", text: "#1f2023" },
  medium: { fill: "#5559df", text: WHITE },
  high: { fill: "#401694", text: WHITE },
  critical: { fill: "#333333", text: WHITE },
};

/** Avatar backgrounds (white initials), picked from a person's name by avatarColour(). */
export const AVATAR_COLOURS: readonly string[] = ["#1d5fc4", "#7a33b8", "#007a47", "#a35c00", "#c21e3a", "#00708a", "#b3237f", "#225091", "#7f5236", "#5f6670"];

/** "#0062cc" (or "#06c") as [r, g, b] from 0 to 255. */
export function rgbOf(hex: string): [number, number, number] {
  let h = hex.trim().replace(/^#/, "");
  if (h.length === 3) h = [...h].map((c) => c + c).join("");
  if (!/^[0-9a-f]{6}$/i.test(h)) throw new Error(`Not a colour: ${hex}`);
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** WCAG relative luminance, from 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  const [r, g, b] = rgbOf(hex).map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two colours, from 1 to 21. AA body text needs 4.5. */
export function contrast(a: string, b: string): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
