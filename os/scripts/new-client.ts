// Sets up a new client's install of Dental OS, CA OS or Event OS: their own
// Worker, database and file store, carrying their name and colour.
//
//   node scripts/new-client.ts <name> --product=<dental|ca|events|obgyn|dance|jewellery> --brand="Smileline Dental" --owner=ananya@smileline.in
//     [--colour=#0f766e] [--url=https://app.smileline.in] [--mail-from=no-reply@smileline.in] [--local] [--force]
//
// Without --local it changes nothing: it prints the config it would write and
// the steps to go live. With --local it writes clients/<name>/wrangler.jsonc
// and a local-only .dev.vars, so the install runs on this machine:
//
//   OS_CLIENT=<name> npm run dev
//
// It never creates anything on Cloudflare. The go-live steps it prints
// (database, file store, secrets, deploy) are run by hand once the client
// has signed up. DEPLOY.md has the detail.

import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PRODUCTS, type ProductId } from "../shared/products.ts";

const root = fileURLToPath(new URL("..", import.meta.url).href);
const args = process.argv.slice(2);
const opt = (key: string): string | undefined => {
  const hit = args.find((a) => a.startsWith(`--${key}=`));
  return hit === undefined ? undefined : hit.slice(key.length + 3).trim();
};
const has = (key: string) => args.includes(`--${key}`);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const name = (args.find((a) => !a.startsWith("--")) ?? "").trim();
const productId = (opt("product") ?? "") as ProductId;
const def = PRODUCTS[productId];
const brand = (opt("brand") ?? "").replace(/\s+/g, " ");
const owner = (opt("owner") ?? "").toLowerCase();
const colour = (opt("colour") ?? opt("color") ?? def?.demo.colour ?? "").toLowerCase();
const url = (opt("url") ?? "").replace(/\/+$/, "");
const urlOk = /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}$/i.test(url);
// Sign-in codes come from the client's own domain when there is one.
const mailFrom = (opt("mail-from") ?? (urlOk ? `no-reply@${new URL(url).hostname.replace(/^(app|www)\./, "")}` : "")).toLowerCase();
const local = has("local");
const force = has("force");

const problems: string[] = [];
if (!/^[a-z][a-z0-9-]{1,38}[a-z0-9]$/.test(name)) problems.push("Give the install a short name in lower case, like smileline or rao-dental (letters, numbers and hyphens).");
else if (name.startsWith("demo-")) problems.push(`Names starting "demo-" are kept for Actuate Ops' own demos.`);
if (!def) problems.push(`Pick the product with --product=, one of: ${Object.keys(PRODUCTS).join(", ")}.`);
if (brand.length < 2 || brand.length > 60) problems.push(`Give the client's name as they want it shown, with --brand="Smileline Dental" (up to 60 characters).`);
if (!EMAIL.test(owner)) problems.push("Give the owner's email with --owner=name@example.in. They're the first person who can sign in.");
if (!/^#[0-9a-f]{6}$/.test(colour)) problems.push("Give the brand colour as a hex code, like --colour=#0f766e.");
if (url && !urlOk) problems.push("Give the web address as https://app.example.in, with nothing after the domain.");
if (mailFrom && !EMAIL.test(mailFrom)) problems.push("Give the address sign-in codes come from as --mail-from=no-reply@example.in.");
const folder = join(root, "clients", name);
if (!problems.length && existsSync(folder) && local && !force) problems.push(`clients/${name} already exists. Add --force to write over it.`);

if (problems.length) {
  console.error(`Can't set up "${name || "?"}" yet:\n${problems.map((p) => `  - ${p}`).join("\n")}\n`);
  console.error(`For example:\n  node scripts/new-client.ts smileline --product=dental --brand="Smileline Dental" --owner=ananya@smileline.in --local`);
  process.exit(1);
}

const worker = `os-${name}`;
const today = new Date().toISOString().slice(0, 10);
// A placeholder that reads as one, unique per install so local databases
// never mix. `wrangler d1 create` gives the real id.
const placeholderId = `00000000-0000-4000-8000-${createHash("sha256").update(name).digest("hex").slice(0, 12)}`;
const j = JSON.stringify;
const vars: [string, string][] = [
  ["PRODUCT", productId],
  ["TZ", "Asia/Kolkata"],
  ["AI_LIVE", "0"],
  ["BRAND_NAME", brand],
  ["BRAND_COLOUR", colour],
  ["OWNER_EMAIL", owner],
  ...(mailFrom ? ([["MAIL_FROM", mailFrom]] as [string, string][]) : []),
  ...(url ? ([["PUBLIC_URL", url]] as [string, string][]) : []),
];
const missing = [
  ...(mailFrom ? [] : [`    // "MAIL_FROM": "no-reply@their-domain.in" (needed to email sign-in codes)`]),
  ...(url ? [] : [`    // "PUBLIC_URL": "https://app.their-domain.in" (the address public links use)`]),
];

const config = `{
  "$schema": "../../node_modules/wrangler/config-schema.json",
  // ${brand}: ${def!.name} for ${owner}. Made with new-client on ${today}.
  // This Worker, database and file store belong to this client alone.
  "name": ${j(worker)},
  "main": "../../worker/index.ts",
  "compatibility_date": "2026-11-01",
  "assets": {
    "not_found_handling": "single-page-application",
    "run_worker_first": ["/api/*"]
  },
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": ${j(worker)},
      // Placeholder for running on this machine. Replace it with the id from
      // \`npx wrangler d1 create ${worker}\` before the first deploy.
      "database_id": ${j(placeholderId)},
      "migrations_dir": "../../migrations"
    }
  ],
  "r2_buckets": [{ "binding": "FILES", "bucket_name": ${j(`${worker}-files`)} }],
  // Sign-in codes, from one address only.
  "send_email": [${mailFrom ? `{ "name": "MAIL", "allowed_sender_addresses": [${j(mailFrom)}] }` : `{ "name": "MAIL" }`}],
  "vars": {
${vars.map(([k, v]) => `    ${j(k)}: ${j(v)}`).join(",\n")}${missing.length ? `\n${missing.join("\n")}` : ""}
  },
  // Hourly: reminders, recalls and other scheduled work (worker/jobs.ts).
  "triggers": { "crons": ["7 * * * *"] },
  "observability": { "enabled": true }
}
`;

const devVars = `# Local only (git-ignored). On Cloudflare, secrets are set with \`wrangler secret put\`.
# Signs public links (invoices, passes, portals). Never reuse it on Cloudflare.
LINK_SECRET=${randomBytes(32).toString("hex")}
# Apply database migrations on the first request.
AUTO_MIGRATE=1
# On localhost, show sign-in codes on screen, as email isn't set up locally.
DEV_SHOW_CODES=1
`;

const cfg = `clients/${name}/wrangler.jsonc`;
const steps = `
To go live (these create resources on Cloudflare, so run them once the client has signed up):
  1. npx wrangler d1 create ${worker}
     Put the database_id it prints into ${cfg}.
  2. npx wrangler r2 bucket create ${worker}-files
  3. npx wrangler d1 migrations apply DB --remote --config ${cfg}
  4. OS_CLIENT=${name} npm run build && npx wrangler deploy
  5. openssl rand -hex 32 | npx wrangler secret put LINK_SECRET --name ${worker}
  6. Email: onboard ${mailFrom ? mailFrom.split("@")[1] : "the sending domain"} in Email Sending${mailFrom ? "" : ", then set MAIL_FROM"}. Until then nobody can sign in.
  7. Their address: add ${url ? new URL(url).hostname : "a custom domain"} to the Worker${url ? "" : ", then set PUBLIC_URL"}.
  DEPLOY.md covers deploy-on-push, WhatsApp and AI.`;

if (!local) {
  console.log(`Dry run: nothing written. Add --local to write these files.\n\n--- ${cfg}\n${config}\n--- clients/${name}/.dev.vars (local only, git-ignored)\n${devVars.replace(/^LINK_SECRET=.*$/m, "LINK_SECRET=<made fresh when written>")}${steps}`);
  process.exit(0);
}

mkdirSync(folder, { recursive: true });
writeFileSync(join(folder, "wrangler.jsonc"), config);
writeFileSync(join(folder, ".dev.vars"), devVars);
console.log(`Written:
  ${cfg}
  clients/${name}/.dev.vars (local only, git-ignored)

Run it on this machine:
  OS_CLIENT=${name} npm run dev
  Then sign in as ${owner}. On localhost the code shows on screen, and set-up asks for the rest.
${steps}`);
