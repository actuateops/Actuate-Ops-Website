// What one of Jewellery OS's ERP modules adds on the server (erp/index.ts
// lists them, worker/products/jewellery/index.ts mounts them). Each module
// lives in its own file and owns its routes, jobs, record hooks, settings
// and demo data, so modules can grow without touching each other.
import type { Hono } from "hono";
import type { AppEnv } from "../../../context.ts";
import type { Env } from "../../../env.ts";
import type { Hooks } from "../../../hooks.ts";
import type { JobDef, SettingDef } from "../../../products.ts";

export interface ErpModule {
  /** The module's id in the pack (shared/products/jewellery/index.ts): "shop", "branches"... */
  id: string;
  /** Its back-office API, mounted at /api/jewellery/<id>/. Every route checks the module and role with need()/can(). */
  api?: Hono<AppEnv>;
  /** Public website routes, mounted under /api/public/site/ (paths start /jewellery/<id>/). */
  site?: Hono<AppEnv>;
  /** Customer page routes, mounted under /api/public/me/ (paths start /:token/jewellery/<id>/). */
  me?: Hono<AppEnv>;
  /** Public routes under /api/public/ (paths start /jewellery/<id>/): payment gateway callbacks, printable pages. */
  public?: Hono<AppEnv>;
  jobs?: JobDef[];
  /** Rules for generic writes (/api/r/<entity>) to its own records. */
  hooks?: Record<string, Hooks>;
  settings?: SettingDef[];
  /** Demo data, run after the studio's own seed (customers, pieces, bills exist). Must be deterministic. */
  seed?: (env: Env) => Promise<void>;
}
