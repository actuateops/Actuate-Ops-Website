// The request context: which product this install runs, who is signed in,
// and which modules are on. Every route checks access through `need`.

import type { Context } from "hono";
import type { Me } from "../shared/api.ts";
import { accessTo, isAdmin, productOf, type Access, type ProductDef } from "../shared/products.ts";
import { localNow } from "../shared/dates.ts";
import type { Env } from "./env.ts";
import { HttpError } from "./http.ts";

export type AppEnv = {
  Bindings: Env;
  Variables: {
    user: Me | null;
    product: ProductDef;
    enabled: string[] | null;
  };
};

export type Ctx = Context<AppEnv>;

export const tzOf = (env: Env) => env.TZ || "Asia/Kolkata";
export const todayOf = (env: Env) => localNow(tzOf(env)).date;
export const nowOf = (env: Env) => localNow(tzOf(env));
export const isDemo = (env: Env) => env.DEMO === "1";
export const product = (env: Env) => productOf(env.PRODUCT);

/** The signed-in person, or a 401. */
export function me(c: Ctx): Me {
  const u = c.get("user");
  if (!u) throw new HttpError(401, "You're signed out. Sign in again to carry on.");
  return u;
}

/** Throws unless the signed-in person's role may do this in this module. */
export function need(c: Ctx, module: string, level: Access = "view"): Me {
  const u = me(c);
  const a = accessTo(c.get("product"), u.role, module, c.get("enabled"));
  if (!a) throw new HttpError(403, "Your role can't open this. Ask your admin if you need it.");
  if (level === "edit" && a !== "edit") throw new HttpError(403, "Your role can see this but not change it.");
  return u;
}

export function needAdmin(c: Ctx): Me {
  const u = me(c);
  if (!isAdmin(c.get("product"), u.role)) throw new HttpError(403, "Only an admin can change this.");
  return u;
}

export const can = (c: Ctx, module: string, level: Access = "view") => {
  const u = c.get("user");
  if (!u) return false;
  const a = accessTo(c.get("product"), u.role, module, c.get("enabled"));
  return level === "view" ? a !== null : a === "edit";
};
