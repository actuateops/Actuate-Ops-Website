// What one Studio OS feature adds on the server (features.ts lists them,
// index.ts joins them, as Jewellery OS joins its ERP modules). Each feature
// lives in features/<id>/ and owns its routes, demo data, jobs, record
// hooks, settings, search and reply actions, so features can be built side
// by side without touching each other.
import type { Hono } from "hono";
import type { AppEnv } from "../../context.ts";
import type { Env } from "../../env.ts";
import type { FileRow } from "../../files.ts";
import type { Hooks } from "../../hooks.ts";
import type { ActionFn, JobDef, SettingDef } from "../../products.ts";
import type { PortalSession } from "./portal/session.ts";
/**
 * Something a client contact should do, for the portal's "Needs you" list
 * (approve a design, answer a request, give access...). Built by product
 * code; the portal passes on only these fields.
 */
export interface NeedsYouItem {
  /** Unique across features: "<kind>:<record id>". */
  id: string;
  /** What kind of thing it is, in a word the portal can show: "Approval", "Request". */
  kind: string;
  title: string;
  /** One line on what to do or why. */
  detail?: string;
  /** The project it's on, by name. */
  project?: string;
  /** YYYY-MM-DD, when it's needed by. */
  due?: string | null;
  /** The button: what it does, and the portal path it opens ("/p/studio/..."). */
  action: { label: string; to: string };
}
/** Something that happened that the client may see, for the portal home's "Recent updates". */
export interface HomeUpdate {
  id: string;
  /** ISO time it happened. */
  at: string;
  title: string;
  text?: string;
  project?: string;
  /** The portal path it opens. */
  to?: string;
}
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
  /** The portal's "Needs you": what this feature asks of the signed-in contact (their client's records only). */
  needsYou?: (env: Env, session: PortalSession) => Promise<NeedsYouItem[]>;
  /** The portal home's "Recent updates" from this feature (shared things only). */
  homeUpdates?: (env: Env, session: PortalSession) => Promise<HomeUpdate[]>;
  /**
   * Whether a stored file belongs to something of this feature's that the
   * contact may see (a shared asset, a sent version...). The portal serves
   * a file at /api/public/studio/portal/files/:id only when one feature says yes.
   */
  portalFile?: (env: Env, session: PortalSession, file: FileRow) => Promise<boolean>;
}
