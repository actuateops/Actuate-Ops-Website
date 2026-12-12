# actuateops.com

The Actuate Ops studio website, in the "Dina" look: a precise, bright instrument
with a pale pixel grid, glass cards, one orange accent, Archivo (wide) for
type and Geist Mono for small labels.

## The home page, top to bottom

| Section | Component | What it does |
| --- | --- | --- |
| Hero | `Hero`, `HeroArt` | Headline, the live agent composition (grid shimmer, flowing line, tilting cards, rising chips) and a pause-motion button |
| The edge | `Edge` | The stance: plain software first, a person approves, your tools, every step on the record |
| Is it for you? | `Fits` | Typical workflows by department, then links to the industry pages |
| Try it | `Inbox` | Visitors sort a sample morning's messages into software, AI or a person, then see the payoff |
| Examples | `Examples` | Four illustrative projects (`src/content/examples/`), each with its own page |
| How it works | `Process` | Scroll story: audit, decide, build, test, deploy, loop, with a pinned artefact per step and an autonomy slider |
| What you get | `Deliverables` | The five documents, and one result explained for a board and for engineers (tabs) |
| What's it worth? | `Worth` | A sentence with three numbers to change (how many a month, minutes each, what the person costs) and an estimate of the hours and money that could come back; "Send these numbers" fills the form, "WhatsApp them" opens WhatsApp with them |
| Ways to work | `Ways` | The two-week Sprint, then the 30-day pilot; week tabs show what each week adds to the build |
| About | `About` | The founder, an illustrated portrait (`public/images/founder.webp`) and direct contact |
| X-ray | `XRay` | "Coming soon" with a worked example while `XRAY_LIVE_ON_SITE` is `false` in `src/data/site.ts`; set it to `true` to show the live form (`POST /api/xray`) |
| Questions | `Faq` | FAQ |
| Talk to us | `Talk` | Four required fields (name, email, business, task); phone, city, team size and more are optional (`POST /api/apply`). Each message is saved in D1 and emailed to you. WhatsApp beside it for people who'd rather message |
| Closing | `Closing` | Last call to action: the form, WhatsApp, the examples |

The one main action everywhere is "Talk to us" (`/#talk`, `CONTACT` in
`src/data/site.ts`). WhatsApp (`BRAND.whatsapp`, `WHATSAPP` and
`whatsappHref()` in the same file) is the second way in: inline links in
Talk, About, the closing band, the footer and the phone menu, plus a quiet
floating button (`WhatsAppFloat`) that steps away wherever WhatsApp is
already on screen (anything marked `data-wa-hide`). Every link opens
WhatsApp with a first message the visitor edits before sending; industry
pages and the calculator start it with their context. Messages started
elsewhere reach the form as `/?task=…#talk`, which `scripts/apply.ts` puts in
the task field and then removes from the address.

## Industry pages

`/for` lists them; `/for/<slug>` is one per industry (`src/pages/for/`), with
every word in `src/data/industries.ts`: clinics, distributors and traders,
CA and accounting firms, online brands, manufacturers, real estate. Each has
three typical workflows split into software, AI and a person, what always
stays with a person, the tools we usually find, the calculator with tasks
that fit, the illustrative example where there is one, how we start, and
its own questions. Add an industry by adding an entry; the pages, the home
page links and the sitemap follow.

The calculator's assumptions are shown on the page and live in
`src/lib/worth.ts`: time is how many a month × minutes each, an hour costs
the monthly cost ÷ 176, and half to three quarters of the time could come
back. Running costs and our price are left out.

All words live in `src/data/site.ts` and `src/data/home.ts`. Style: British
English, sentence case, no em dashes or exclamation marks, calm and plain.
Sample figures say "Sample"; examples say "Example" and stay out of search.

## Run it

```bash
npm install
npm run db:migrate:local   # once: tables for the local D1 copy
npm run dev                # pages with hot reload, http://localhost:4321 (no API)
npm run preview            # build, then pages + API through the Worker, http://localhost:8787
```

Local secrets live in `.dev.vars` (git-ignored): `SITE_SECRET`,
`TURNSTILE_SECRET` (Cloudflare's always-pass test secret), `XRAY_LIVE`,
`DEV_BYPASS` and `NOTIFY_TO`. With `XRAY_LIVE="0"` the X-ray returns labelled
samples and never calls a model.

Email alerts aren't sent locally. `wrangler dev` stands in for the
`send_email` binding: it prints each alert (from, to, subject) and saves the
text to a file whose path it prints. To run the hourly job (clean-up and
alert retries) by hand, start `npx wrangler dev --test-scheduled` and open
`http://localhost:8787/cdn-cgi/handler/scheduled`. Live setup is step 9 in
`DEPLOY.md`.

## Checks

```bash
npm test          # unit tests: inbox rules, X-ray checks, application checks, Worker
                  # handlers against real SQLite with the migrations, contrast
npm run build     # astro check + Worker type check + build
npm run checks    # after build: size budgets, one h1, heading order, links and
                  # anchors, house style, example pages noindexed, CSP present
npm run shoot     # headless Chrome at desktop and phone size (needs a server;
                  # add --full to save every screen, --reduced for reduced motion)
npm run flow      # the whole visitor path against `npm run preview`: inbox,
                  # X-ray, application, the row in local D1 and its email alert
npm run evals     # X-ray quality on 25 cases against the live model (see DEPLOY.md)
```

## How it fits together

- `src/pages/`: home, `for/` (industries), `examples/[slug]`, privacy, 404,
  `sitemap.xml`, `robots.txt`.
- `src/components/`: one component per section; `HeroArt.astro` is the
  decorative hero (`aria-hidden`). `WhatsAppLink`, `WhatsAppFloat` and
  `WhatsAppGlyph` are the WhatsApp pieces.
- `src/scripts/`: browser code. `hero.ts` + `hero-scene.ts` (hero motion),
  `inbox.ts`, `process.ts`, `worth.ts`, `xray.ts`, `apply.ts`, `turnstile.ts`
  (loaded only when a form is used), `whatsapp.ts`, `reveal.ts`.
- `src/lib/`: shared logic. `inbox.ts` (the sorting game), `worth.ts` (the
  calculator's sums and wording), `xray.ts` (schema, checks, samples, eval
  scoring), `apply.ts` (form rules), `contrast.ts`.
- `src/styles/`: `tokens.css` (colours, checked by `test/palette.test.ts`),
  `base.css`, `hero.css`, `sections.css`, `whatsapp.css`, `worth.css`,
  `industry.css`.
- `worker/`: `index.ts` (routes, hourly cron), `xray.ts` (Workers AI in JSON
  mode, checked answers, one retry, labelled sample fallback, daily cap),
  `apply.ts`, `notify.ts` (the email alert: plain text, Reply-To the
  visitor, sent after the response, retried hourly for 14 days if it didn't
  go), `lib/guards.ts` (origin, Turnstile, hashed rate limits).
- `migrations/`: D1 schema. `evals/`: X-ray test cases and runner.
- Content-Security-Policy: `astro.config.mjs` (`security.csp`), plus
  `frame-ancestors` and other headers in `public/_headers`.
- Fonts are self-hosted (SIL OFL, licences in `public/fonts/`), Latin only.

Motion respects reduced-motion settings everywhere, and every section reads
without JavaScript (the inbox shows its sorted answer; the forms say they
need JavaScript).
