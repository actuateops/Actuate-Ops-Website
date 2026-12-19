# actuateops.com

The Actuate Ops studio website, in the "Dina" look: a precise, bright instrument
with a pale pixel grid, glass cards, one orange accent, Archivo (wide) for
type and Geist Mono for small labels.

## How the site is organised

A short home page, then one page per question a visitor brings ("chapters",
`src/data/chapters.ts`). Until December 2026 everything was one long page;
old links to its sections (`/#talk`, `/#how`…) are sent on to the page they
moved to by the home page (`src/lib/moved.ts`).

| Page | Sections (components) | Its one job |
| --- | --- | --- |
| Home `/` | `Hero` with three ways in ("doors"), `Edge`, `Inbox`, `ChapterCards`, `Closing` | What this is, why it works, the sorting game, then where to go next |
| Who we help `/for` | Industry cards (`IndustryCards`), `Fits`, `Worth` | "Do you understand my kind of business, and what's it worth?" Each industry has its own page, `/for/<slug>` |
| How we work `/how` | `Process`, `Ways`, `Deliverables`, `Faq` (questions about the work) | The six steps, the Sprint and the 30-day pilot, what you keep |
| Products `/products` | White-label (what it means), our method, then the products: Jewellery OS (`/products/jewellery`) | "Can you set up a whole system for us?" Every word is in `src/data/products.ts`; screenshots from the os/ demo are in `public/images/products/jewellery/`, each labelled as the demo with made-up data |
| Work `/work` (was `/examples`, redirected in `public/_redirects`) | `CaseFeature` (the Ledger Locker case study, `/work/ledger-locker`), `Examples` (the sample projects), the X-ray (`XRayNote` while `XRAY_LIVE_ON_SITE` is `false` in `src/data/site.ts`, `XRay` once it's on) | Four illustrative projects (`src/content/examples/`), each with its own page |
| About us `/about` | `About`, `Faq` (questions about trust) | Lokesh (CEO), Neelesh (CTO) and Twinkle (CMO), with portraits in `public/images/` |
| Talk to us `/talk` | `TalkSteps`, `Talk` | What happens after you write, then the form: four required fields (name, email, business, task), the rest optional (`POST /api/apply`), saved in D1 and emailed to you |

Wayfinding, on every page (`src/components/shell/`, `src/styles/shell.css`):

- The header (`ChapterHeader`) never hides. Home and each chapter are in the
  menu, the current one marked; "Talk to us" is always on the right; a thin
  line along its bottom fills as you read down the page. On phones it shows
  the page you're on and opens a menu that says what each chapter holds.
- Chapter pages open with a breadcrumb, "Chapter 02 of 06" and a section bar
  (`PageHead`). The bar marks the section you're reading and fills as you read
  it (`src/scripts/wayfinding.ts`).
- Each section sits on its own numbered surface (`Room`), and every chapter
  ends with a "Next chapter" card (`NextChapter`), so there's always one
  obvious next step: Home → Who we help → How we work → Products → Work →
  About us → Talk to us.
- Pages change with a cross-document view transition: a chapter card's title
  grows into the next page's heading and the header stays put. Browsers
  without view transitions just load the page; reduced motion turns it off.

The one main action everywhere is "Talk to us" (`/talk`, `CONTACT` in
`src/data/site.ts`). WhatsApp (`BRAND.whatsapp`, `WHATSAPP` and
`whatsappHref()` in the same file) is the second way in: inline links in
Talk, About, the closing band, the footer and the phone menu, plus a quiet
floating button (`WhatsAppFloat`, just the icon on phones) that steps away
wherever WhatsApp is already on screen (anything marked `data-wa-hide`).
Every link opens WhatsApp with a first message the visitor edits before
sending; industry pages and the calculator start it with their context.
Messages started elsewhere reach the form as `/talk?task=…`, which
`scripts/apply.ts` puts in the task field and then removes from the address.

## Industry pages

`/for` lists them; `/for/<slug>` is one per industry (`src/pages/for/`), with
every word in `src/data/industries.ts`: clinics, distributors and traders,
CA and accounting firms, online brands, manufacturers, real estate. Each has
three typical workflows split into software, AI and a person, what always
stays with a person, the tools we usually find, the calculator with tasks
that fit, the illustrative example where there is one, how we start, and
its own questions. Add an industry by adding an entry; the pages, the links
and the sitemap follow.

The calculator's assumptions are shown on the page and live in
`src/lib/worth.ts`: time is how many a month × minutes each, an hour costs
the monthly cost ÷ 176, and half to three quarters of the time could come
back. Running costs and our price are left out.

All words live in `src/data/site.ts`, `src/data/home.ts`,
`src/data/chapters.ts`, `src/data/industries.ts` and `src/data/products.ts`. Style: British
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

Email alerts aren't sent locally: without `RESEND_API_KEY` in `.dev.vars` they
wait, and the log says so. To run the hourly job (clean-up and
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
                  # add --full to save every screen, --reduced for reduced motion,
                  # --pages=/how,/talk for just those pages)
npm run flow      # the whole visitor path against `npm run preview`: inbox,
                  # old links moving on, X-ray note, application, the row in
                  # local D1 and its email alert
npm run evals     # X-ray quality on 25 cases against the live model (see DEPLOY.md)
```

## How it fits together

- `src/pages/`: home, `how`, `for/` (industries), `products/`, `work/`, `about`,
  `talk`, privacy, 404, `sitemap.xml`, `robots.txt`.
- `src/components/`: one component per section; `HeroArt.astro` is the
  decorative hero (`aria-hidden`). `shell/` is the frame every page shares
  (header, page head, rooms, chapter cards, next chapter); `pages/` holds
  the bodies of the industry and example pages. `WhatsAppLink`,
  `WhatsAppFloat` and `WhatsAppGlyph` are the WhatsApp pieces.
- `src/scripts/`: browser code. `hero.ts` + `hero-scene.ts` (hero motion),
  `inbox.ts`, `process.ts`, `worth.ts`, `xray.ts`, `apply.ts`, `turnstile.ts`
  (loaded only when a form is used), `whatsapp.ts`, `reveal.ts`,
  `wayfinding.ts` (the section bar).
- `src/lib/`: shared logic. `inbox.ts` (the sorting game), `worth.ts` (the
  calculator's sums and wording), `xray.ts` (schema, checks, samples, eval
  scoring), `apply.ts` (form rules), `contrast.ts`.
- `src/styles/`: `tokens.css` (colours, checked by `test/palette.test.ts`),
  `base.css`, `hero.css`, `sections.css`, `whatsapp.css`, `worth.css`,
  `industry.css`, `products.css` (the Products pages), `shell.css` (the
  shared frame and page transitions).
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
