// Applies database migrations to an install's local database: the one the
// dev server uses.
//
//   node scripts/migrate-local.ts [name]     (default: $OS_CLIENT, else demo-dental)
//
// Demos and new local installs also migrate themselves on the first request
// (AUTO_MIGRATE), so this is for checking a new migration before it ships.
// Real installs are migrated on Cloudflare by the deploy command (DEPLOY.md).

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url).href);
const name = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? process.env.OS_CLIENT ?? "demo-dental";
if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) {
  console.error(`"${name}" isn't an install name. Use the folder name under clients/, like demo-dental.`);
  process.exit(1);
}
const config = `clients/${name}/wrangler.jsonc`;
if (!existsSync(join(root, config))) {
  console.error(`There's no ${config}. Make one with: node scripts/new-client.ts ${name} --product=… --brand=… --owner=… --local`);
  process.exit(1);
}

// Same folder as the dev server's persistState in vite.config.ts.
const r = spawnSync("npx", ["wrangler", "d1", "migrations", "apply", "DB", "--local", "--config", config, "--persist-to", ".wrangler/state"], { cwd: root, stdio: "inherit" });
process.exit(r.status ?? 1);
