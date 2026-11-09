# suvriti.com

The Suvriti studio website, in the "Dina" look: a precise, bright instrument.
A pale pixel grid that warms under the pointer, glass cards showing what an
agent did, a flowing line from familiar tools into an orange agent card, one
orange accent, Archivo (wide) for type and Geist Mono for small labels.

## Run it

```bash
npm install
npm run dev        # http://localhost:4321
npm test           # unit tests (Vitest)
npm run build      # astro check + Worker type check + static build
npm run budgets    # size budgets on the build (run after build)
npm run preview    # build, then serve dist/ through the Worker (wrangler dev, port 8787)
```

## Checks

- `node scripts/shoot.ts [url] [--reduced]` drives headless Chrome through
  each page at 1440×900 and 390×844. It reports sideways scrolling, console
  errors and exceptions, and checks that the hero scene runs. It also checks
  the home page with JavaScript off. Screenshots go to `shots/` (git-ignored).
  It needs the dev server running.
- Colour contrast is a unit test (`test/palette.test.ts`) on the palette in
  `src/lib/palette.ts` (WCAG 2.2 AA: text 4.5:1, headlines 7:1, controls and
  focus 3:1).

## How it fits together

- `src/lib/palette.ts`: the colours, turned into CSS custom properties in
  `src/layouts/Base.astro`.
- `src/components/HeroArt.astro`: the hero artwork (decorative, `aria-hidden`,
  sample data). `src/data/copy.ts`: every word on the home page.
- `src/scripts/hero.ts` runs `src/scripts/hero-scene.ts`: the grid shimmer,
  the wave, the card tilt and the rising "+1 approved" chips. It pauses when
  the hero is off screen or the tab is hidden, and shows a still frame under
  reduced motion.
- `worker/index.ts`: the Cloudflare Worker. It runs only for `/api/*`; pages
  are static files. `public/_headers` sets security headers for those.
- Fonts are self-hosted (SIL OFL, licences in `public/fonts/`), Latin only.

Writing style for all copy: British English, sentence case, no em dashes or
exclamation marks, calm and plain. Sample figures are labelled "Sample".
