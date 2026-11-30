// What scripts/shoot.ts needs to know about one product's demo: where it
// runs, who signs in, which pages to visit and how to find records to open.

export interface ShootProduct {
  id: string;
  /** The demo's dev server port (npm run dev:<id>). */
  port: number;
  /** The role the one-click demo sign-in uses unless --role= says otherwise. */
  role: string;
  /** [name, path]; {key} in a path is filled from what `find` returns. */
  pages: [string, string][];
  /** A script run inside the signed-in page that resolves to { key: value } for the paths. */
  find?: string;
  /** What set-up's "Import" link opens on a new local install of this product. */
  importEntity: string;
}

/** Pages every product has, for products still being built. */
export const BASIC_PAGES: [string, string][] = [
  ["today", "/"],
  ["queue", "/queue"],
  ["inbox", "/messages"],
  ["billing", "/billing"],
  ["settings", "/settings"],
];
