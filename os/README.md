# Actuate Ops platform

White-label platforms that Actuate Ops sets up for a client and runs under the client's own name:

- **Dental OS**, for a dental clinic: calendar by dentist and chair, a booking page, patients with medical alerts, the dental chart, treatment plans, prescriptions, billing with UPI, lab orders, stock, WhatsApp reminders and recalls, and reports.
- **CA OS**, for a CA firm: clients with PAN, GSTINs and services, the compliance calendar, work with partner sign-off, documents and upload links, GST month-end (checks, GSTR-2B match, Tally export), notices, the DSC register, fee billing, a client portal, and reports.
- **Event OS**, for an event company: enquiries, proposals the customer accepts online, events with functions and run sheets, vendors and payouts, guests with WhatsApp RSVPs and QR passes, check-in at the door, money per event, and reports.
- **OB/GYN OS**, for a women's health and maternity clinic, on the same clinic core as Dental OS: pregnancies on the clinic's own schedule with due dates and antenatal visits, scans with the PCPNDT Form F register and monthly report, labs and vaccines, the maternity home's beds, discreet WhatsApp reminders, and a page for each patient behind a date-of-birth check. Nothing records or tells the baby's sex.
- **Dance OS**, for a dance studio: the weekly timetable, a phone-first roll call with make-up credits, students and their guardians, monthly fee runs with the sibling discount, free trials, instructors' pay, shows and costumes, sangeet choreography, private lessons and studio hire, and grade exams.
- **Jewellery OS**, for a jewellery design studio: today's rates and one price calculator, the catalogue and stock by purity, custom orders from brief to delivery with design approval online, repairs, craftsmen's metal accounts, old gold exchange, savings plans, and bills with the PAN and cash checks. Modules a business switches on as it grows: an online shop (cart, checkout, test or Razorpay payments, delivery or store pickup, returns), stores and transfers, purchases and suppliers, barcode tags and stock checks, accounts and GST (day book, cash close, metal ledger, GST summary), campaigns and loyalty points, and catalogue writing.

One codebase runs all six. Each client gets their own install: a Worker, a D1 database and an R2 file store, carrying their name, logo and colour. `PRODUCT` picks the product, and the owner can switch optional modules off in Settings. Going live is in [DEPLOY.md](DEPLOY.md).

## Run the demos

```sh
npm install
npm run dev:dental   # http://localhost:5181  Smileline Dental, Jayanagar, Bengaluru
npm run dev:ca       # http://localhost:5182  Mehra Rao & Associates, Ahmedabad
npm run dev:events   # http://localhost:5183  Utsav Weddings & Events, Jaipur
npm run dev:obgyn    # http://localhost:5184  Janani Women's Clinic, Kothrud, Pune
npm run dev:dance    # http://localhost:5185  Laya Dance Studio, Bandra West, Mumbai
npm run dev:jewellery  # http://localhost:5186  Kanak Jewellery Studio, Banjara Hills, Hyderabad
```

Each demo is a made-up business. You sign in with one click as any role, and it fills itself with sample data on the first visit each day. Before a meeting, Settings → Demo puts a prospect's name and colour on it; the same page resets it.

| Product | Roles |
|---|---|
| Dental OS | Owner, Dentist, Front desk, Assistant |
| CA OS | Partner, Manager, Staff, Article assistant |
| Event OS | Owner, Event manager, Coordinator |
| OB/GYN OS | Owner, Doctor, Nurse, Front desk |
| Dance OS | Owner, Instructor, Front desk |
| Jewellery OS | Owner, Sales, Craftsman, Accounts |

## The client's website

Every install also serves the client's own website: a tablet-style app with the assistant always beside it, answering from the client's own diary, prices and notes. On a demo it's at `/site` (http://localhost:5181/site to http://localhost:5186/site); on the client's domain it's at `/` once Settings → Website has that domain. Customers get their own private page at `/p/me/<token>`, from a link sent to their WhatsApp. OB/GYN OS opens it only after a date-of-birth check.

- `?theme=mono` shows it in black and white, `?brand=<hex>` tries another brand colour, and `?clean` hides the demo bar. Under 700 px wide it's the phone layout, with a tab bar.
- The owner edits the words, photos, questions and the product's own fields in Settings → Website.
- The shared parts are in `src/site/` (shell, themes, widgets, the assistant, cards, the clinic core, customer pages). Each product's website is in `src/pages/<id>/site/`, and its live data and assistant are in `worker/products/<id>/site.ts` (the assistant for Dental OS, CA OS and Event OS is in `worker/ask.ts`).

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

## Adding a product

A product is a set of folders, one per layer, and a line in each registry. Shared code never names a product: it asks the registry for the install's own parts, and a product that leaves one out gets a safe default (a person answers its WhatsApp, it has no jobs, its website block is empty).

| File | What it provides |
|---|---|
| `shared/products/<id>/index.ts` | The pack: modules, roles, menu, demo brand, the business noun, capabilities, its records (`entities.ts`), WhatsApp templates (`templates.ts`), AI workflows, website lead kinds and website types (`site.ts`) |
| `worker/products/<id>/index.ts` | The server side: its API at `/api/<id>/`, settings, demo seed, scheduled jobs, the WhatsApp pipeline, record hooks, search, and the website's live data and assistant |
| `src/pages/<id>/product.tsx` | The app side: its pages, Settings tabs, the set-up step, imports and exports, help, simulator examples and billing words |
| `src/pages/<id>/site/index.tsx` | Its website: home and screens, the assistant's cards and actions, and the customer's page; `editor.tsx` beside it adds its fields to Settings → Website |
| `scripts/shoot/<id>.ts` | Its demo port, sign-in role, pages to screenshot and a record finder |
| `clients/demo-<id>/wrangler.jsonc` | Its demo install, plus a `dev:<id>` script in `package.json` |

Register it in `shared/products/index.ts`, `worker/products/index.ts`, `src/products.ts`, `src/site/products.ts` and `scripts/shoot/index.ts`. `test/products.test.ts` checks that every registered product boots, signs in as every role and keeps to its own API.

A product with the `clinic` capability (Dental OS, OB/GYN OS) runs on the clinic core: patients, doctors, rooms, services, the calendar, free slots, the booking page, prescriptions, consent forms, reminders and recalls (`worker/clinic.ts`, `worker/clinic-site.ts`, `shared/clinic/`, `src/pages/clinic/`), in the product's own words: dentist and chair, or doctor and room.
