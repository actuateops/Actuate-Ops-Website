// What the app knows before anything else: which product this install
// runs, the client's brand (its colour becomes the theme), and who's
// signed in. Access checks mirror the Worker's, so menus only show what a
// role can open.

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Boot } from "../../shared/api.ts";
import { setActiveProduct } from "../../shared/entities.ts";
import { accessTo, isAdmin, productOf, type Access, type ProductDef } from "../../shared/products.ts";
import { api } from "../lib/api.ts";
import { setUiProduct, uiOf, type UiInstalled } from "./registry.ts";

const Ctx = createContext<Boot | null>(null);

export const BOOT_KEY = ["api", "/boot"];

export function useBootQuery() {
  return useQuery({ queryKey: BOOT_KEY, queryFn: () => api<Boot>("/boot"), staleTime: 60_000, refetchInterval: (q) => (q.state.data?.demo && q.state.data.demoReady === false ? 1500 : false) });
}

export function BootProvider({ boot, children }: { boot: Boot; children: ReactNode }) {
  // From here on, entity() and linkTo() answer for this install's product.
  // Set while rendering, so the pages below see it on their first render.
  setActiveProduct(boot.product);
  setUiProduct(boot.product);
  useTheme(boot.brand.colour);
  useEffect(() => {
    document.title = boot.brand.name;
  }, [boot.brand.name]);
  return <Ctx.Provider value={boot}>{children}</Ctx.Provider>;
}

export function useBoot(): Boot {
  const b = useContext(Ctx);
  if (!b) throw new Error("useBoot outside BootProvider");
  return b;
}

export const useProduct = (): ProductDef => productOf(useBoot().product);

/** The install's entry in the app's registry: its pages, settings tabs, help, simulator examples and the rest. */
export const useUi = (): UiInstalled => uiOf(useBoot().product);

export function useCan() {
  const boot = useBoot();
  const p = productOf(boot.product);
  return (module: string, level: Access = "view") => {
    if (!boot.me) return false;
    const a = accessTo(p, boot.me.role, module, boot.modules);
    return level === "view" ? a !== null : a === "edit";
  };
}

export function useIsAdmin() {
  const boot = useBoot();
  return !!boot.me && isAdmin(productOf(boot.product), boot.me.role);
}

/** A brand colour as the app's accent, with a readable text colour on it. */
export function themeVars(hex: string): Record<string, string> {
  const c = /^#[0-9a-f]{6}$/i.test(hex) ? hex : "#0f766e";
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255) as [number, number, number];
  const lin = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  // White text when it reads better than near-black on this colour.
  const ink = (1.05 / (lum + 0.05) >= (lum + 0.05) / 0.06 ? "#ffffff" : "#0b1220");
  // Charts draw other lines beside the brand's: swap a default line colour
  // that's too close in hue to tell apart (indigo next to a blue or purple
  // brand, amber next to an orange one).
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  const hue = !d ? 0 : ((max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360;
  const sat = d / (1 - Math.abs(max + Math.min(r, g, b) - 1) || 1);
  const near = (h: number) => sat > 0.25 && Math.min(Math.abs(hue - h), 360 - Math.abs(hue - h)) < 45;
  return { "--brand": c, "--brand-ink": ink, "--chart-2": near(239) ? "#0d9488" : "#6366f1", "--chart-3": near(38) ? "#0d9488" : "#f59e0b" };
}

function useTheme(hex: string) {
  useEffect(() => {
    const vars = themeVars(hex);
    for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(k, v);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", vars["--brand"]!);
  }, [hex]);
}
