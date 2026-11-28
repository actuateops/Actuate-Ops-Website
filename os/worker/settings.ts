// Install-wide settings with their defaults: brand, business details,
// modules and the public address links are built on.

import type { Brand, Business } from "../shared/api.ts";
import { getSetting } from "./db.ts";
import { isDemo, product } from "./context.ts";
import type { Env } from "./env.ts";

export const DEFAULT_BUSINESS: Business = { legal_name: "", phone: "", email: "", address: "", city: "", gstin: "", upi: "", website: "", review_link: "" };

export function defaultBrand(env: Env): Brand {
  const p = product(env);
  const demo = isDemo(env);
  return {
    name: env.BRAND_NAME || (demo ? p.demo.name : p.name),
    short: env.BRAND_NAME ? env.BRAND_NAME.split(/\s+/)[0]! : demo ? p.demo.short : p.name,
    colour: /^#[0-9a-f]{6}$/i.test(env.BRAND_COLOUR ?? "") ? env.BRAND_COLOUR!.toLowerCase() : demo ? p.demo.colour : "#0f766e",
    logo: null,
    tagline: "",
    powered: false,
  };
}

export const brandOf = (env: Env) => getSetting<Brand>(env.DB, "brand", defaultBrand(env));
export const businessOf = (env: Env) => getSetting<Business>(env.DB, "business", DEFAULT_BUSINESS);
export const modulesOf = (env: Env) => getSetting<string[] | null>(env.DB, "modules", null);

/** The address public links start with: PUBLIC_URL, else the one the app was last opened at. */
export async function originOf(env: Env): Promise<string> {
  if (env.PUBLIC_URL) return env.PUBLIC_URL.replace(/\/+$/, "");
  return getSetting<string>(env.DB, "origin", "http://localhost:5180");
}

export const firstName = (name: string | null | undefined) => {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  const w = /^(dr\.?|mr\.?|mrs\.?|ms\.?|shri|smt\.?|ca)$/i.test(words[0] ?? "") && words.length > 1 ? words[1]! : (words[0] ?? "");
  return w || "there";
};
