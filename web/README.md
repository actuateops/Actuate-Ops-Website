# suvriti.com

The Suvriti studio website, in the "Dina" look: a precise, bright instrument
with a pale pixel grid, glass cards, one orange accent, Archivo (wide) for
type and Geist Mono for small labels.

## The home page, top to bottom

| Section | Component | What it does |
| --- | --- | --- |
| Hero | `Hero`, `HeroArt` | Headline, the live agent composition (grid shimmer, flowing line, tilting cards, rising chips) and a pause-motion button |
| The edge | `Edge` | The stance: plain software first, a person approves, your tools, every step on the record |
| Is it for you? | `Fits` | Typical workflows by department |
| Try it | `Inbox` | Visitors sort a sample morning's messages into software, AI or a person, then see the payoff |
| Examples | `Examples` | Four illustrative projects (`src/content/examples/`), each with its own page |
| How it works | `Process` | Scroll story: audit, decide, build, test, deploy, loop, with a pinned artefact per step and an autonomy slider |
| What you get | `Deliverables` | The five documents, and one result explained for a board and for engineers (tabs) |
| Ways to work | `Ways` | The two-week Sprint, then the 30-day pilot; week tabs show what each week adds to the build |
| About | `About` | The founder, an illustrated portrait (`public/images/founder.webp`) and direct contact |
| X-ray | `XRay` | "Coming soon" with a worked example while `XRAY_LIVE_ON_SITE` is `false` in `src/data/site.ts`; set it to `true` to show the live form (`POST /api/xray`) |
| Questions | `Faq` | FAQ |
| Talk to us | `Talk` | Four required fields (name, email, business, task); phone, city, team size and more are optional (`POST /api/apply`) |
| Closing | `Closing` | Last call to action |

The one main action everywhere is "Talk to us" (`/#talk`, `CONTACT` in
`src/data/site.ts`).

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
`TURNSTILE_SECRET` (Cloudflare's always-pass test secret), `XRAY_LIVE` and
`DEV_BYPASS`. With `XRAY_LIVE="0"` the X-ray returns labelled samples and
never calls a model.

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
                  # X-ray, application, and the row in local D1
npm run evals     # X-ray quality on 25 cases against the live model (see DEPLOY.md)
```

## How it fits together

- `src/pages/`: home, `examples/[slug]`, privacy, 404, `sitemap.xml`, `robots.txt`.
- `src/components/`: one component per section; `HeroArt.astro` is the
  decorative hero (`aria-hidden`).
- `src/scripts/`: browser code. `hero.ts` + `hero-scene.ts` (hero motion),
  `inbox.ts`, `process.ts`, `xray.ts`, `apply.ts`, `turnstile.ts` (loaded only
  when a form is used), `reveal.ts`.
- `src/lib/`: shared, tested logic. `inbox.ts` (the sorting game),
  `xray.ts` (schema, checks, samples, eval scoring), `apply.ts` (form rules),
  `contrast.ts`.
- `src/styles/`: `tokens.css` (colours, checked by `test/palette.test.ts`),
  `base.css`, `hero.css`, `sections.css`.
- `worker/`: `index.ts` (routes, clean-up cron), `xray.ts` (Workers AI in JSON
  mode, checked answers, one retry, labelled sample fallback, daily cap),
  `apply.ts`, `lib/guards.ts` (origin, Turnstile, hashed rate limits).
- `migrations/`: D1 schema. `evals/`: X-ray test cases and runner.
- Content-Security-Policy: `astro.config.mjs` (`security.csp`), plus
  `frame-ancestors` and other headers in `public/_headers`.
- Fonts are self-hosted (SIL OFL, licences in `public/fonts/`), Latin only.

Motion respects reduced-motion settings everywhere, and every section reads
without JavaScript (the inbox shows its sorted answer; the forms say they
need JavaScript).
