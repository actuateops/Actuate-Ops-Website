# Redesign build: checkpoint 2 (the rest of the site)

The owner approved checkpoint 1 (home, `/services`, the five group pages, `/ai-os`) and asked us to
finish the whole site in the same design. Read first, in this order:

1. `docs/redesign/BUILD.md`: the look (Paper cut), way-finding rules, build rules, how to check. All still apply.
2. `docs/redesign/COMPONENTS.md`: the foundation you build with (layout, components, tokens, scripts).
3. The checkpoint 1 pages as working examples: `web/src/pages/index.astro`, `web/src/pages/services/[group].astro`,
   `web/src/pages/ai-os.astro`, and their components in `web/src/components/town/`.

## What changes from checkpoint 1

- Old pages are now being **replaced**. Each builder moves its pages from `layouts/Base.astro` to `layouts/Town.astro`
  by rewriting the page file in place (same path). Do **not** delete old components, styles, scripts, data or tests;
  the lead removes unused old code at the end.
- **Words are already written** in `web/src/data/town/` (`how.ts`, `about.ts`, `faq.ts`, `talk.ts`, `work.ts`,
  `legal.ts`). Use them as written. If a component truly needs a word that isn't there (a button label, an aria
  label), add it to that data file with a `// DRAFT` comment and list it in your report. Don't rewrite existing words.
- The words rules still hold: British English, sentence case, no em dashes, no exclamation marks, "we" voice,
  **never invent numbers, clients, reviews or testimonials**; demo figures carry `SampleBadge`.

## Shared files: who may edit what

Several builders run at the same time. Edit only the files your task owns. Shared files you don't own: read them,
don't edit them; if you need a change there, say so in your report.

| Owned by | Files |
|---|---|
| Frame builder (task C) | `layouts/Town.astro`, `components/town/{Header,MiniMap,Footer,NextCue,Section,Card,Button,Tag,Screen,...}.astro` (the top-level ones), `styles/town/{tokens,base,components,town}.css`, `scripts/town/{index,frame,motion,tip,zoom,parallax,home-places}.ts`, `components/town/aios/TryOs.astro` and `styles/town/aios.css` (phone order only) |
| Everyone else | New files for your pages: `components/town/<area>/…`, `styles/town/<area>.css`, `scripts/town/<area>.ts` |

Nobody edits: `web/worker/**`, `web/migrations/**`, `wrangler.jsonc`, `astro.config.mjs`, `package.json`,
`src/data/site.ts`, `src/pages/sitemap.xml.ts`, `scripts/check-*.ts`, `public/_redirects` (the lead does these).
No git commands, no deploys, no new npm dependencies.

Use `isCalm()`/`town:motion` from `scripts/town/motion.ts` for any animation; respect reduced motion and Pause motion.

## The page pattern (copy it from the checkpoint 1 pages)

- `Town` layout with `title`, `description`, `current`, `breadcrumb` (place name from the data file's `crumb`), `stop`.
- An intro block at the top: torn `Tag` eyebrow, the `h1`, the lede, and an "On this page" list of anchor links
  (see `ai-os.astro` for the pattern) so visitors know what's below.
- Then each part is a `Section` (alternate sheets so neighbours differ, the page's own building's sheet first:
  `stop(id).sheet`), each ending with a `next` cue to the following section; the last section's cue goes to the
  next place in the town (How → Work → About → Talk; Talk's last cue goes back to the town square `/`).
- White `Card`s on the sheet; never small text straight on grain. Grids never leave one card alone on a row
  (check at 1280, 1024, 820 and 390 px).
- One `h1`, no skipped heading levels (Section titles are `h2`, cards `h3`).
- JSON-LD where it helps: `FAQPage` for FAQ blocks (questions and answers exactly as shown), `AboutPage`/`Person`
  on About, `ContactPage` on Talk. Breadcrumbs are emitted by the layout.
- Works without JavaScript; check the page with JS off (Chrome DevTools: Cmd+Shift+P, "Disable JavaScript").

## How to check (from `web/`)

`npm run check`, `npx vitest run`, `npm run build`, `npm run budgets`, `node scripts/check-pages.ts`.
Serve the build on **your own port** (the lead uses 4399): `python3 -m http.server <port> --directory dist` in the
background (restart it after each build: dist is recreated). Screenshots:
`CDP_PORT=<your cdp port> node ../docs/redesign/tools/shoot.mjs http://localhost:<port>/<path> <name> --screens=10`
(add `--phone` for 390 px). Read every shot yourself and fix what looks wrong: overlapping text, a lone card,
a section with no visible end, low contrast, broken alignment. Builders have missed black windows and white-on-white
chips before. Also shoot tablet width with `--width=820` (and 1024).

If another builder's file breaks `npm run check` or the build, don't fix their file: wait a minute and retry, and
mention it in your report.

## Report back (short)

Files added and changed; anything you needed in a file you don't own; words you added (with `// DRAFT`); known gaps;
the paths of your last screenshots.
