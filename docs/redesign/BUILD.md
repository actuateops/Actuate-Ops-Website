# Redesign build: checkpoint 1

The owner chose the **town map** layout in the **Paper cut** look. We now build the real
site in `web/` (Astro 7, static, Cloudflare Worker for `/api/*` only), on the `redesign`
branch. The old site stays live from `main` (tag `site-v1`).

References (read only):
- Layout and behaviour: `docs/redesign/mockups/town-themes/` (index.html, app.js, style.css)
- The chosen look: `docs/redesign/mockups/town-themes/themes/paper.css` and `paper.js`
  (open `http://localhost:8091/town-themes/?theme=paper`)
- Words: `docs/redesign/mockups/shared/content.js` (placeholder copy, use as written)
- Old site conventions: `web/src/layouts/Base.astro`, `web/src/data/site.ts`, `web/scripts/check-pages.ts`

## Checkpoint 1 scope

| Page | Path |
|---|---|
| Home | `/` (replaces the old home) |
| Services hub | `/services` |
| Group pages (one template) | `/services/build`, `/services/grow`, `/services/design`, `/services/data`, `/services/care` |
| Your AI OS | `/ai-os` (includes the full Try your AI OS demo) |

Old pages (`/how`, `/work`, `/about`, `/talk`, `/for`, `/products`, `/privacy`, `/work/ledger-locker`)
stay as they are for now and keep using the old `Base.astro`. Don't edit or delete them.
The new header links to `/how`, `/work`, `/about`, `/talk`; that's fine for now.

## Look: Paper cut, with these agreed fixes

1. **Software stays sharp.** Product screens (Try your AI OS, the How we work dashboard,
   any app or dashboard illustration) are clean, modern, flat UI inside a paper frame,
   not paper-textured. The contrast tells the story: a human team building real software.
2. **Easier to scan.** Clean white (or near-white) cards on the paper background; each
   section has its own colour sheet (terracotta, mustard, sage, ink blue, dusty pink tints);
   no grain behind small text (grain only on large background areas).
3. **Light on phones.** On screens under 760 px, and when `prefers-reduced-motion` is set:
   no parallax, no SVG drop-shadow filters on the town (use a pre-drawn flat shadow shape),
   no turbulence grain (use a tiny tiled image or none). Keep the look, drop the cost.
4. **Hero motion a bit stronger** than the mockup (paper layers shift with the pointer),
   calm everywhere else. A visible "Pause motion" button in the hero (WCAG 2.2.2),
   remembered for the visit (sessionStorage key `actuateops-motion`, as today).

## Way-finding (the owner's rules, all required)

- Header on every page: logo, a breadcrumb that starts with "Town" (for example
  `Town › Growth tower › SEO`), the menu (Home, Services, Your AI OS, How we work, Work,
  About us) with the current item marked (Home on `/`), and the main action **Talk to us**.
- A small town map (mini-map) in a corner on every new page, marking "You are here" on
  the building of the current page/section, every building clickable. On phones it becomes
  a compact bottom bar.
- Buildings = places: Build studio → `/services/build`, Growth tower → `/services/grow`,
  Design atelier → `/services/design`, Data observatory → `/services/data`, Care depot →
  `/services/care`, AI OS works → `/ai-os`, How-we-work road → `/how`, Work gallery → `/work`,
  About house → `/about`, Front office → `/talk`.
- Every section has a visible start and end and ends with a clear "next" cue.
- Hover on interactive parts feels alive (lift, shadow, accent glow, tip with "Open ↗");
  same on keyboard focus; on touch, tap opens directly.
- Buttons say what happens, never change size or shift layout while busy.
- Stat grids never leave one card alone on a row. Charts: area fill, axes, hover card.
- **Never invent numbers, clients, reviews or testimonials.** Demo figures carry a visible
  "Sample" label.

## Build rules

- Astro components + plain TypeScript. **No new npm dependencies.** No UI framework.
- **HTML first:** every word is in the HTML at build time (data files in `src/data/`, not
  client JS). The town SVG is generated at build time in TypeScript (port the drawing kit
  from the mockup's app.js into `src/lib/town/`). Client scripts only add behaviour.
  Everything is readable and navigable without JavaScript.
- New code lives apart from the old site: layout `src/layouts/Town.astro`, styles
  `src/styles/town/`, components `src/components/town/`, scripts `src/scripts/town/`,
  data `src/data/town/`, lib `src/lib/town/`. Don't import the old styles into new pages.
- Fonts: self-hosted only (the CSP has `font-src 'self'`). Fraunces (headings, roman and
  italic) and Instrument Sans (text and labels), Latin subset woff2, from Google Fonts
  (SIL OFL; put the licence text next to them in `public/fonts/`). Keep total font bytes
  on the home page under 120 KB; update `scripts/check-budgets.ts` to measure the new
  fonts. Preload only the main text face.
- CSP stays as it is (`astro.config.mjs`); no inline event handlers, no external scripts.
- WCAG 2.2 AA: text 4.5:1, large text 3:1, controls and focus 3:1, visible focus, one `h1`
  per page, no skipped heading levels, alt text, `prefers-reduced-motion` respected.
  Add `test/town-palette.test.ts` that checks the new tokens' contrast, like
  `test/palette.test.ts` does for the old ones.
- JavaScript budget: 60 KB gzipped on first load of the home page (`npm run budgets`).
- SEO/AEO: unique title and description per page, canonical, Open Graph, JSON-LD
  (Organization/ProfessionalService on home; Service on group pages; BreadcrumbList on
  inner pages), and the pages in `src/pages/sitemap.xml.ts`.
- Words: use `content.js` text as written. Where a page needs more text (for example the
  group pages' services in more detail), write it in the data file, plain British English,
  sentence case, no em dashes, no exclamation marks, "we" voice, and mark the file header
  `// DRAFT COPY: written by the agent, for the owner to correct.`
- Contact form, Worker, database and deploy setup: don't change them.
- Don't run git commands; don't deploy; don't start Cloudflare builds.

## How to check

From `web/`:
- `npm run check` (types), `npx vitest run` (tests), `npm run build`, then
  `npm run budgets` and `node scripts/check-pages.ts`.
- Preview the build: `python3 -m http.server 4399 --directory dist` (run in the background),
  then screenshot with
  `CDP_PORT=<port> node ../docs/redesign/tools/shoot.mjs http://localhost:4399/<path> <name> --screens=10`
  (add `--phone` for phone). Shots go to `docs/redesign/shots/` (git-ignored). Read them, fix, repeat.
- Run long commands with a timeout or in the background; the build takes a minute.

## Report back (short)

What was built, what to try, what's draft copy, known gaps, last screenshot paths.
