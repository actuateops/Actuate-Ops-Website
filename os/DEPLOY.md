# Deploying an install

None of this has been run yet: there are no Cloudflare resources for the Actuate Ops platform. Steps marked **Cloudflare** create or change something on the account.

## Once, before the first client

- **Workers Paid** ($5 a month for the account). Real installs need it:
  - Email Sending only sends to any address (team members' sign-in codes) on Paid.
  - Free allows 10 ms of CPU and 50 D1 queries per request, which a demo's daily refill and the busier pages can pass.
  - Free allows 5 cron triggers per account, and each install has one.
  - On Free, once the account passes D1's daily row limits, every database in it stops answering until midnight UTC.
- **A sending domain** in Email Service (Compute → Email Service → Email Sending → Onboard domain). Cloudflare adds the DNS records. Use the client's own domain, or Actuate Ops' product domain until they have one.
- **The repo on GitHub**, for deploy on push. It has no remote yet.

## A new client

1. Make the config, then try it on this machine:

   ```sh
   npm run new-client -- smileline --product=dental --brand="Smileline Dental" --owner=ananya@smileline.in --url=https://app.smileline.in --local
   OS_CLIENT=smileline npm run dev
   ```

   This writes `clients/smileline/wrangler.jsonc`. Locally the sign-in code shows on screen.
2. **Cloudflare**: `npx wrangler d1 create os-smileline`, then put the `database_id` it prints into the config.
3. **Cloudflare**: `npx wrangler r2 bucket create os-smileline-files`
4. Commit `clients/smileline/wrangler.jsonc`. It holds no secrets.
5. **Cloudflare**: connect the Worker to the repo with Workers Builds, so every push to `main` deploys it:

   | Setting | Value |
   |---|---|
   | Worker name | `os-smileline` |
   | Root directory | `os` |
   | Build command | `OS_CLIENT=smileline npm run build` |
   | Deploy command | `npx wrangler d1 migrations apply DB --remote --config clients/smileline/wrangler.jsonc && npx wrangler deploy` |
   | Branch and watch paths | `main`, `os/**` |

   Migrations are applied before each deploy. By hand, it's the same build and deploy commands run in a row.
6. **Cloudflare**: the secret that signs public links (invoices, passes, portals, prescriptions). Without it those links stay switched off:

   ```sh
   openssl rand -hex 32 | npx wrangler secret put LINK_SECRET --name os-smileline
   ```

7. **Cloudflare**: add the address as a custom domain on the Worker, and set `PUBLIC_URL` to it.
8. Set `MAIL_FROM` to an address on the onboarded sending domain. Until then nobody can sign in.
9. The owner signs in with `OWNER_EMAIL`, works through the four set-up steps, imports their records from Excel and adds the team.

## Settings in `wrangler.jsonc` (`vars`)

| Name | What it does |
|---|---|
| `PRODUCT` | `dental`, `ca` or `events` |
| `BRAND_NAME`, `BRAND_COLOUR` | The name and colour until the owner sets their own in set-up |
| `OWNER_EMAIL` | The first person who can sign in |
| `MAIL_FROM` | The address sign-in codes come from |
| `PUBLIC_URL` | The address public links use. Without it, the last address the app was opened at |
| `TZ` | Defaults to `Asia/Kolkata` |
| `AI_LIVE` | `1` to call AI models (below) |
| `DEMO` | `1` on demos only: sample data, one-click sign-in, reset. Never on a client's install |
| `AUTO_MIGRATE` | `1` on demos and local installs: migrate on the first request |
| `DEV_SHOW_CODES` | `1` in a local `.dev.vars` only: sign-in codes on screen, on localhost only |

## WhatsApp

Until `WA_TOKEN` and `WA_PHONE_ID` are set, messages go to the built-in simulator. Once they're set, the simulator switches off.

- **Needs**: the client's number on the WhatsApp Business Platform (coexistence keeps their WhatsApp Business app working), through Actuate Ops as a Meta Tech Provider or through a partner (BSP).
- **Secrets**: `WA_TOKEN`, `WA_PHONE_ID`, `WA_APP_SECRET` (checks Meta's signature on every webhook call) and `WA_VERIFY_TOKEN`. `WA_GRAPH_VERSION` is optional (default `v23.0`).
- **Webhook**: `https://<address>/api/whatsapp/webhook`, with `WA_VERIFY_TOKEN` as the verify token, subscribed to `messages`.
- **Templates**: messages that start a conversation need Meta's approval, under these names:

  | Product | Templates |
  |---|---|
  | Dental OS | `os_reminder`, `os_recall`, `os_review`, `os_aftercare`, `os_bill`, `os_rx`, `os_booked`, `os_cancelled`, `os_me_link` |
  | CA OS | `os_docs_reminder`, `os_filed`, `os_bill`, `os_fee_reminder`, `os_me_link` |
  | Event OS | `os_rsvp_invite`, `os_bill`, `os_payment_reminder`, `os_proposal`, `os_me_link` |
  | OB/GYN OS | `os_booked`, `os_cancelled`, `os_reminder`, `os_recall`, `os_step_due`, `os_vaccine_due`, `os_postnatal_due`, `os_screening_due`, `os_weekly_note`, `os_review`, `os_bill`, `os_rx`, `os_me_link` |
  | Dance OS | `os_trial_booked`, `os_trial_reminder`, `os_trial_follow_up`, `os_trial_missed`, `os_fee_invoice`, `os_fee_reminder`, `os_class_cancelled`, `os_class_changed`, `os_holiday_notice`, `os_birthday`, `os_rehearsal`, `os_choreo_session`, `os_choreo_quote`, `os_pack_expiring`, `os_bill`, `os_me_link` |
  | Jewellery OS | `os_consult_booked`, `os_design_ready`, `os_order_ready`, `os_repair_ready`, `os_ready_reminder`, `os_advance_received`, `os_instalment_due`, `os_greeting_birthday`, `os_greeting_anniversary`, `os_bill`, `os_me_link`, `os_shop_paid`, `os_shop_packed`, `os_shop_shipped`, `os_shop_ready`, `os_shop_delivered`, `os_shop_collected`, `os_shop_cancelled`, `os_shop_refunded`, `os_shop_return_asked`, `os_shop_return_approved`, `os_shop_return_declined`, `os_shop_return_received`, `os_shop_return_refunded`, `os_shop_exchanged`, `os_transfer_sent`, `os_campaign`, `os_campaign_link` |

  OB/GYN OS's conversation starters never name a scan, test, pregnancy or condition, as the tests check, so a message on a shared phone gives nothing away.

  `os_booked` and `os_cancelled` go out when a patient books or cancels on the website or booking page, and `os_me_link` carries the link to a customer's own page. If `os_me_link` can't be sent, a follow-up goes to Needs a person.

  The wording is in Settings → Messages, and it has to match what Meta approved.

## Online payments (Jewellery OS's online shop)
Until `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are set, the shop takes payments on a built-in test step that says it's a test, and no money moves.
- **Needs**: the client's own Razorpay account (KYC in their business's name), with the website's policies (returns, shipping, grievance officer) filled in under Settings → Online shop.
- **Secrets**: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET`. They're set as Worker secrets, never typed into Settings.
- **Webhook**: `https://<address>/api/public/jewellery/shop/razorpay/webhook`, with `RAZORPAY_WEBHOOK_SECRET`, subscribed to `payment.captured`, `order.paid` and `payment.failed`.
- **Content-Security-Policy**: the app sets none today. If one is added, allow `https://checkout.razorpay.com` in `script-src` and `frame-src`, and `https://api.razorpay.com` and `https://lumberjack.razorpay.com` in `connect-src`.
- **Before going live**: GST on online bills is always CGST plus SGST; deliveries to another state should be IGST, which isn't worked out yet.

## The client's website

The `site` setting switches the site on (it's off on a new install) and holds its words, photos and FAQs. It's saved through `PUT /api/admin/settings/site`; its Settings page comes with the website's front end. The site and its customer area are served by the same Worker as the back office, so the site's address (`host` in the site's settings, e.g. `smileline.in`) has to be another custom domain on this Worker, with the back office at `PUBLIC_URL` (e.g. `app.smileline.in`). A front end on another server can't call it: posts from other sites are refused. Links to customers' own pages use the site's address once it's set.

## AI

AI is off by default, and plain rules do the reading. Switching it on costs Workers AI usage, so agree it with the client first:

1. Add `"ai": { "binding": "AI" }` to the install's `wrangler.jsonc` and set `AI_LIVE` to `"1"`.
2. Optional: `AI_MODEL` (default `@cf/meta/llama-3.3-70b-instruct-fp8-fast`), `AI_VISION_MODEL` (default `@cf/meta/llama-4-scout-17b-16e-instruct`) and `AI_GATEWAY` (an AI Gateway id, for logs and limits).

Each workflow starts in "assisted" mode, so a person approves before anything is sent. Settings → AI and WhatsApp changes that per workflow.

## Demos

Same steps, using `clients/demo-dental`, `demo-ca` or `demo-events`, which already set `DEMO=1` and `AUTO_MIGRATE=1`. Anyone with a demo's address can open it in one click. It holds only made-up data, but keep the address to people you show it to.

## Updates and backups

- A push to `main` rebuilds and redeploys every install that has a build trigger, migrations first. Keep migrations additive, as old and new code may briefly run side by side.
- D1 Time Travel restores a client's database to any minute in the last 30 days: `npx wrangler d1 time-travel restore os-smileline --timestamp=<time>`.
- Settings → Data downloads a full backup of an install, or one kind of record as a CSV file for Excel.
