# Deploying actuateops.com

Status (12 Dec 2026): local only, by choice. Nothing is created on Cloudflare
yet: no Worker, no D1 database, no Turnstile site, no AI Gateway, no build
trigger, no Email Routing. The name is confirmed as "Actuate Ops" and
actuateops.com is registered at Hostinger (DNS moves to Cloudflare when we
go live).

Local development does open one connection to Cloudflare: Workers AI
bindings always run remotely, so `wrangler dev` starts a remote session for
the `AI` binding on the logged-in account. It makes no AI calls unless
`XRAY_LIVE="1"` in `.dev.vars`.

## How it will run

- Cloudflare Worker `actuateops-web` with static assets from `dist/`
  (`wrangler.jsonc`). Pages are served without running code; the Worker
  handles `/api/xray` and `/api/apply` only.
- D1 database `actuateops-web`: applications (kept 12 months), hashed rate-limit
  buckets (2 hours), X-ray run logs without visitor text (90 days), and a
  daily X-ray counter. An hourly cron deletes old rows.
- Email alerts (`worker/notify.ts`): each application is emailed to your
  inbox through the `send_email` binding `NOTIFY`, in plain text, with
  Reply-To set to the visitor. Free, because the recipient is a verified
  address in Email Routing. The form never waits on it or fails because of
  it; alerts that didn't go out are retried by the hourly cron for 14 days.
- Deploy on push: Cloudflare Workers Builds (Cloudflare's GitHub integration)
  watches `main`. No GitHub Actions and no secrets in the repository.
  - Root directory: repository root
  - Build command: `cd web && npm install && npm run build`
  - Deploy command: `cd web && npx wrangler d1 migrations apply DB --remote && npx wrangler deploy`
    (migrations run on every deploy, before the new code goes live)
  - Watch paths: `web/*`
  - A commit that fails `npm run build` (type checks included) doesn't
    deploy; the live site keeps its last good version.

## Going live, step by step

1. **GitHub**: create a repository for this folder and push `main`.
2. **D1**: `npx wrangler d1 create actuateops-web`, then put the printed
   `database_id` into `wrangler.jsonc` (it's a placeholder now). The first
   deploy applies `migrations/` in order: `0001_initial.sql` (tables),
   `0002_contact_phone.sql` (the optional phone field) and
   `0003_alert_sent.sql` (when each message was emailed to you).
3. **Turnstile**: create a widget for the site's hostnames in the Cloudflare
   dashboard. Then:
   - set the site key as `PUBLIC_TURNSTILE_SITEKEY` in the Workers Builds
     build variables (it's baked into the pages)
   - `npx wrangler secret put TURNSTILE_SECRET`
4. **Rate-limit key**: `npx wrangler secret put SITE_SECRET` with a long
   random value.
5. **X-ray model**: after running the evals (below) and choosing a model, set
   `XRAY_LIVE` to `"1"` under `vars` in `wrangler.jsonc`, and set
   `XRAY_LIVE_ON_SITE` to `true` in `src/data/site.ts` so the page shows the
   form instead of "Coming soon". Optional: create an
   AI Gateway with request and response bodies not logged, and set its id as
   `XRAY_GATEWAY`. Over Workers AI's free daily allowance this needs the
   Workers Paid plan. `XRAY_DAILY_CAP` (40) limits model calls per day; after
   that, visitors see a labelled sample.
6. **Workers Builds**: Workers & Pages, then Create, then Import a
   repository. Use the settings above.
7. **Check** the workers.dev address. It's kept out of search results by
   `public/_headers`. If forms should work there, add it to
   `ALLOWED_ORIGINS`.
8. **Domain**: register actuateops.com. Cloudflare Registrar sells .com at cost
   and puts the domain straight onto the account. Add it to the Worker under
   Domains & Routes, redirect www to the bare domain, and add it to the
   Turnstile widget.
9. **Email**, in Compute, then Email Service, then Email Routing, on
   actuateops.com:
   - Turn on Email Routing. It adds the MX, SPF and DKIM records it needs.
   - Destination addresses: add your personal inbox, then open the link in
     the verification email Cloudflare sends to it.
   - Routing rules: `info@actuateops.com` to that inbox. Add `hello@` the same
     way if you want it too.
   - Alerts: `npx wrangler secret put NOTIFY_TO` with that same personal
     address. The `NOTIFY` binding and `NOTIFY_FROM` (`website@actuateops.com`,
     any address on the domain works) are already in `wrangler.jsonc`.
   - Test: send a message through the form. The email comes from "Actuate Ops
     website", and pressing reply answers the visitor. If it lands in spam,
     mark it "Not spam" once.
   - Messages that arrived before this was set up are emailed by the next
     hourly run, if they're less than 14 days old.
   - Then change `BRAND.email` in `src/data/site.ts` to `info@actuateops.com`
     (the footer, About, Talk to us and the privacy page all read it) and
     push.
   - Replying as info@ from your personal inbox (Gmail's "Send mail as")
     needs an outgoing mail server. Email Routing only receives; Cloudflare
     Email Sending's SMTP (Workers Paid) or another mail provider can send.

## Reading messages

Every message is emailed to you once step 9 is done. They're also in D1, with
`notified_at` showing when each was emailed (empty means not yet):

```bash
npx wrangler d1 execute DB --remote --command "SELECT created_at, name, business, email, notified_at FROM applications ORDER BY created_at DESC LIMIT 20"
```

## X-ray evals

Before switching the model on, measure it:

1. In `.dev.vars` set `XRAY_LIVE="1"` and `DEV_BYPASS="1"` (the bypass only
   works on localhost).
2. `npm run preview`, then in another terminal `npm run evals`.
3. Read `evals/report.md`: pass count, failures by cause, timing. Each run
   makes about 25 to 50 Workers AI calls. Set both values back to `"0"`
   afterwards.

## Rolling back

Cloudflare dashboard, then Workers & Pages, then actuateops-web, then
Deployments: promote an earlier version. D1 Time Travel restores the
database to any minute in the last 30 days.

## Manual deploy (only if a push can't be used)

`npm run deploy` builds and replaces the live site. Ask first.
