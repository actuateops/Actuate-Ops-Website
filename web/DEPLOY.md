# Deploying actuateops.com

Status (31 Dec 2026): live since 12 Dec 2026 at actuateops.com and
www.actuateops.com (www redirects to the bare domain). The redesigned site
(the town map in the Paper cut look) is merged into `main` and goes live with
the next push. The site before the redesign is tagged `site-v1` in git.

## How it runs

- **Worker** `actuateops-web` (`wrangler.jsonc`) on the Actuate Ops Cloudflare
  account, with static assets from `dist/`. Pages are served without running
  code. The Worker runs only for `/api/*`:
  - `POST /api/apply`: the Talk to us form (`worker/apply.ts`).
  - `POST /api/xray`: an AI sketch of a workflow (`worker/xray.ts`). No page
    has used it since the redesign. It stays off: `XRAY_LIVE` is unset, so it
    makes no AI calls.
- **Redirects** for moved pages are in `public/_redirects` and run before any
  page is served: `/examples` to `/work`, and `/for` and `/products` (the old
  industry and product pages) to `/ai-os`.
- **Unknown addresses** get `src/pages/404.astro`, with a 404 status.
- **D1 database** `actuateops-web` (binding `DB`):
  - `applications`: form messages, kept 12 months.
  - `rate_limits`: hashed request counters, kept 2 hours.
  - `xray_runs`: X-ray run logs. It stays empty while the X-ray is off.
- **Hourly cron** (`17 * * * *`) deletes old rows and retries email alerts
  that didn't go out.
- **Email alerts** (`worker/notify.ts`): Resend emails each form message to
  `NOTIFY_TO` (info@actuateops.com, plus a backup copy to actuateops@gmail.com;
  several addresses are separated by commas) from `website@actuateops.com`, in plain
  text, with Reply-To set to the visitor. Resend's free plan covers 100
  emails a day and 3,000 a month. The form never waits on the email or fails
  because of it. Alerts that didn't go out are retried for 14 days.
- **Settings on Cloudflare** (never in the repository):
  - Worker secrets: `TURNSTILE_SECRET`, `SITE_SECRET` (the rate-limit key),
    `RESEND_API_KEY`, `NOTIFY_TO`.
  - Build variable: `PUBLIC_TURNSTILE_SITEKEY`. It is built into the pages;
    without it the site uses Cloudflare's test key.

## Deploy on push

Cloudflare Workers Builds watches `main` and deploys every push that changes
something under `web/`. There are no GitHub Actions.

- Root directory: the repository root
- Build command: `cd web && npm install && npm run build`
- Deploy command: `cd web && npx wrangler d1 migrations apply DB --remote && npx wrangler deploy`
  (migrations run before the new code goes live)
- Watch paths: `web/*`

A push that fails `npm run build` (type checks included) doesn't deploy, and
the live site keeps its last good version. Check whether a push deployed in the
Cloudflare dashboard: Workers & Pages, then actuateops-web, then Deployments.
A build usually finishes in about a minute.

## Before you push

Run these from `web/`:

1. `npm run check` (types), `npm test`, `npm run build`
2. `npm run budgets`: font and JavaScript size limits on the home page
3. `node scripts/check-pages.ts`: one h1 per page, no skipped heading
   levels, and every link and anchor resolves
4. Serve the build, then run the accessibility check:
   `python3 -m http.server 4399 --directory dist`, then `npm run a11y`
5. For changes to the form, redirects or the Worker, test on the local
   Cloudflare runtime. The Python server ignores `_redirects` and has no API.
   Port 8787 may be taken by another project, so this uses 8790:

   ```bash
   npm run db:migrate:local   # once
   npx wrangler dev --port 8790 \
     --var TURNSTILE_SECRET:1x0000000000000000000000000000000AA \
     --var SITE_SECRET:local-test --var NOTIFY_TO:test@example.com
   node scripts/flow.ts http://localhost:8790
   ```

   The flow test opens the town, follows an old link, carries a Try your AI
   OS sample into the form, sends it and reads the row back from the local
   database. Its last check (the email alert) fails locally unless
   `RESEND_API_KEY` is set, which is expected. The Turnstile secret above is
   Cloudflare's always-pass test key.

## After a deploy

1. Open actuateops.com in a browser and press Cmd+Shift+R to skip the cache.
   Shell checks of the live site can fail on networks that block new domains.
2. For changes to the form or email, send one test message through Talk to
   us and check that the alert reaches info@actuateops.com. Look in spam
   too: the domain is new. Then delete the test row (below).

## Reading messages

Every message is emailed to info@actuateops.com. Messages are also stored in
D1, where `notified_at` shows when each one was emailed (empty means not yet):

```bash
npx wrangler d1 execute DB --remote --command "SELECT created_at, name, business, email, notified_at FROM applications ORDER BY created_at DESC LIMIT 20"
```

## Rolling back

- **Quickest:** Cloudflare dashboard, then Workers & Pages, then
  actuateops-web, then Deployments, and promote an earlier version. This
  takes effect at once and leaves git unchanged.
- **In the code:** revert the commit on `main` and push. The site before the
  redesign is the tag `site-v1`.
- **Database:** D1 Time Travel restores the database to any minute in the
  last 30 days.

## How it was set up (done, for reference)

These steps were done in Dec 2026. Repeat them only to rebuild from scratch.

1. **GitHub:** repository `actuateops/Actuate-Ops-Website`.
2. **D1:** `npx wrangler d1 create actuateops-web`. The id is in
   `wrangler.jsonc`. Deploys apply `migrations/` in order.
3. **Turnstile:** a widget for actuateops.com and www.actuateops.com. Its site
   key is the build variable and its secret is a Worker secret (see above).
4. **Rate-limit key:** `npx wrangler secret put SITE_SECRET`, with a long
   random value.
5. **Workers Builds:** connected in the dashboard (Worker, then Settings,
   then Build, then Connect), with the settings above. The Cloudflare GitHub
   app must be allowed on the repository.
6. **Domain:** registered at Hostinger, with nameservers on Cloudflare.
   actuateops.com and www are Worker custom domains, and a redirect rule
   sends www to the bare domain (301, query kept). The workers.dev address is
   kept out of search results by `public/_headers`.
7. **Email:** mail for actuateops.com is hosted at Hostinger, not Cloudflare
   Email Routing.
   - The zone has Hostinger's MX, SPF (`include:_spf.mail.hostinger.com`),
     three DKIM CNAMEs (`hostingermail-a/b/c._domainkey`, DNS only) and DMARC
     (`p=none`).
   - The mailbox is neelesh@actuateops.com, with aliases info@ and support@.
   - Form alerts go through Resend, because Cloudflare Email Routing can't
     run while the MX records point to Hostinger. Resend's domain is
     `actuateops.com` (region Tokyo), with DNS-only records: TXT
     `resend._domainkey`, and CNAMEs `send` and `rsend` to Resend's `rmta.net`
     hosts. Keep "Enable receiving" off, because it would add MX records.
   - Tighten DMARC from `p=none` to `quarantine` once mail has been flowing
     for a few weeks.

## Manual deploy (only if a push can't be used)

`npm run deploy` builds and replaces the live site. Ask first.
