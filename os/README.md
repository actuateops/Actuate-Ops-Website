# Suvriti OS

White-label platforms that Suvriti sets up for a client and runs under the client's own name:

- **Dental OS**, for a dental clinic: calendar by dentist and chair, a booking page, patients with medical alerts, the dental chart, treatment plans, prescriptions, billing with UPI, lab orders, stock, WhatsApp reminders and recalls, and reports.
- **CA OS**, for a CA firm: clients with PAN, GSTINs and services, the compliance calendar, work with partner sign-off, documents and upload links, GST month-end (checks, GSTR-2B match, Tally export), notices, the DSC register, fee billing, a client portal, and reports.
- **Event OS**, for an event company: enquiries, proposals the customer accepts online, events with functions and run sheets, vendors and payouts, guests with WhatsApp RSVPs and QR passes, check-in at the door, money per event, and reports.

One codebase runs all three. Each client gets their own install: a Worker, a D1 database and an R2 file store, carrying their name, logo and colour. `PRODUCT` picks the product, and the owner can switch optional modules off in Settings. Going live is in [DEPLOY.md](DEPLOY.md).

## Run the demos

```sh
npm install
npm run dev:dental   # http://localhost:5181  Smileline Dental, Jayanagar, Bengaluru
npm run dev:ca       # http://localhost:5182  Mehra Rao & Associates, Ahmedabad
npm run dev:events   # http://localhost:5183  Utsav Weddings & Events, Jaipur
```

Each demo is a made-up business. You sign in with one click as any role, and it fills itself with sample data on the first visit each day. Before a meeting, Settings → Demo puts a prospect's name and colour on it; the same page resets it.

| Product | Roles |
|---|---|
| Dental OS | Owner, Dentist, Front desk, Assistant |
| CA OS | Partner, Manager, Staff, Article assistant |
| Event OS | Owner, Event manager, Coordinator |

## What's real and what's simulated

- **AI is off** (`AI_LIVE=0`). Plain rules in `shared/understand.ts` read messages, bills and notices instead, and every AI step falls back to them. Turning AI on is in DEPLOY.md.
- **WhatsApp is simulated** until a client's number is connected. Messages, drafts and approvals all go through the real pipeline, and the WhatsApp page has a simulator for writing in as a patient, client or guest.
- **Email**: demos skip it, as sign-in is one click. A real install emails a six-digit sign-in code, which needs Email Sending (DEPLOY.md).
- **Payments**: UPI links and QR codes pay the client's own UPI ID. There's no gateway, so someone on the team records each payment.
- Nothing files returns or sends anything to the government.

## Layout

| Folder | What's in it |
|---|---|
| `shared/` | Rules used by both the Worker and the app: products and roles, entities, GST and GSTIN checks, slots, compliance due dates, the GSTR-2B match, invoices, Tally XML, UPI links, message templates, rule-based reading |
| `worker/` | The Hono API: sign-in, records, billing, inbox and approval queue, scheduled jobs, public pages, a module per product, and the demo data (`worker/seed/`) |
| `src/` | The React app: shell, UI kit, shared pages, public pages (invoice, proposal, pass, portal, prescription, booking, enquiry) and product pages |
| `migrations/` | The D1 schema |
| `clients/<name>/` | One install's `wrangler.jsonc` (plus a git-ignored `.dev.vars` for local secrets) |
| `test/` | API tests against an in-memory D1 and R2, and unit tests of the rules |
| `scripts/` | `new-client`, `migrate-local` and `shoot` |

## Commands

| Command | What it does |
|---|---|
| `npm run check` | Type-checks the app, the Worker and the scripts |
| `npm test` | Runs the tests |
| `OS_CLIENT=<name> npm run build` | Builds one install into `dist/<name>/` |
| `npm run new-client -- <name> --product=… --brand=… --owner=…` | Prints a new install's config; add `--local` to write it. Never touches Cloudflare |
| `npm run db:migrate -- <name>` | Applies migrations to an install's local database |
| `npm run shoot -- dental --phone` | Screenshots every page of a running demo into `shots/`, and reports errors, failed API calls and sideways scrolling |
| `npm run shoot -- install http://localhost:<port> --email=<owner>` | The same for a new local install, signed in as its owner |
