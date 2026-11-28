// Entity hooks: when a generic write (/api/r/...) needs the product's own
// rules, like clash checks for appointments or sign-off for filings.

import type { Me } from "../shared/api.ts";
import type { Rec } from "../shared/schema.ts";
import type { Env } from "./env.ts";

export interface Hooks {
  /** Replaces the generic create. */
  create?: (env: Env, data: Record<string, unknown>, u: Me) => Promise<Rec<unknown>>;
  /** Replaces the generic update. */
  update?: (env: Env, id: string, patch: Record<string, unknown>, u: Me) => Promise<Rec<unknown>>;
  /** Replaces the generic delete. */
  remove?: (env: Env, id: string, u: Me) => Promise<void>;
}
