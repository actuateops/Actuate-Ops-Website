// What one Studio OS feature adds on the server (features.ts lists them,
// index.ts joins them, as Jewellery OS joins its ERP modules). Each feature
// lives in features/<id>/ and owns its routes, demo data, jobs, record
// hooks, settings, search and reply actions, so features can be built side
// by side without touching each other.
import type { Hono } from "hono";
import type { AppEnv } from "../../context.ts";
import type { Env } from "../../env.ts";
import type { Hooks } from "../../hooks.ts";
import type { ActionFn, JobDef, SettingDef } from "../../products.ts";
export interface StudioFeature {
  /** The feature's id: "projects", "threads"... (a module id in the pack, or a part of one). */
  id: string;
  /** Team API, mounted at /api/studio/<id>/. Every route checks the module and role with need()/can(). */
  api?: Hono<AppEnv>;
  /** Portal API, mounted at /api/public/studio/portal/<id>/. Plain routes only (no middleware): call portalSession(c) in each. */
  portal?: Hono<AppEnv>;
  /** Demo data, run in list order after the base seed. Must be deterministic. */
  seed?: (env: Env) => Promise<void>;
  jobs?: JobDef[];
  /** Rules for generic writes (/api/r/<entity>) to its own records. */
  hooks?: Record<string, Hooks>;
  settings?: SettingDef[];
  /** Record kinds global search looks in, in order. */
  search?: string[];
  /** What an approved reply does when it's sent, by the action's type. */
  actions?: Record<string, ActionFn>;
}
