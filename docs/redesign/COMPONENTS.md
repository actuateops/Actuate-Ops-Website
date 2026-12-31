# Town site: components, tokens and rules

The foundation of the redesign (checkpoint 1) in `web/`. Read `BUILD.md` first; this file says
how to use what is already built. Everything here is Astro + plain TypeScript, no dependencies.

| What | Where |
|---|---|
| Layout | `web/src/layouts/Town.astro` |
| Components | `web/src/components/town/` |
| Styles | `web/src/styles/town/` (`fonts.css`, `tokens.css`, `base.css`, `components.css`, `town.css`) |
| Data (all words) | `web/src/data/town/` (`site.ts` frame and places, `home.ts` home page words) |
| Town drawing (build time) | `web/src/lib/town/` (`palette.ts`, `iso.ts`, `buildings.ts`, `town.ts`) |
| Client scripts | `web/src/scripts/town/` (loaded once by `Town.astro`) |
| Fonts | `web/public/fonts/` (`instrument-sans.woff2`, `fraunces-opsz.woff2`, `fraunces-italic.woff2` + OFL files) |
| Grain image | `web/public/images/town/grain.png` (made by `node scripts/town-grain.ts`) |

## Rules for page builders

1. **Use `Town.astro`.** Never import the old styles (`src/styles/*.css`) or old components into a town page.
   Old pages keep `Base.astro`; don't edit them.
2. **Words live in data files** (`src/data/town/<page>.ts`), never in client JS. New words you write: mark the
   file `// DRAFT COPY: written by the agent, for the owner to correct.` British English, sentence case, no
   em dashes, no exclamation marks, "we" voice. `content.js` text is used as written.
3. **One `h1` per page, no skipped levels.** Section titles are `h2` (Section does this), cards `h3`.
   The footer has two `h2`s, so never end the page on an `h4`.
4. **Every section is a `Section`** (visible start, framed sheet, `next` cue at the end). Alternate the
   sheets down a page so neighbours differ.
5. **Cards are white on the sheet** (`Card`); never put small text straight on grain.
6. **Software is sharp.** Product screens and dashboards go in `Screen` and use only `--ui-*` tokens and
   `.ui-*` classes: flat, 8 px radius, no grain, no paper shadows inside.
7. **Never invent numbers, clients, reviews or testimonials.** Every demo figure gets a `SampleBadge`.
8. **Stat grids never leave one card alone on a row; charts have area fill, axes and a hover card.**
9. **Buttons say what happens** and never change size while busy. Use `Button`.
10. **No italic on the home page** (the Fraunces italic face would push fonts over 120 KB). Inner pages
    may use `<em>` in headings; the italic face then loads (45 KB).
11. **JavaScript:** home page first load under 60 KB gzipped (now about 2 KB). Page scripts import only
    tiny modules; never import `src/data/*` or `src/lib/town/*` into a client script (it bundles them).
12. **CSP:** no inline event handlers, no external scripts or fonts. Inline `style="--x: …"` is fine.
13. **New pages go in `src/pages/sitemap.xml.ts`** (unless noindex) and need a unique title and description.
14. **Links to planned pages:** `scripts/check-pages.ts` has a `PLANNED` list (`/services`,
    `/services/<group>`, `/ai-os`). Links to them are allowed while they don't exist; once a page is built
    its links and anchors are checked normally. The home hero links to **`/ai-os#try`**, so the AI OS page
    needs `id="try"` on the Try your AI OS block.
15. **Home anchors:** the home page's old-anchor redirect (`lib/moved.ts`) skips ids that exist on the
    page, so home sections may use `id="how"`, `"about"`, `"talk"`.
16. Check with `npm run check`, `npx vitest run`, `npm run build`, `npm run budgets`,
    `node scripts/check-pages.ts`, and screenshots (BUILD.md).

## Layout: `Town.astro`

```astro
---
import Town from "../../layouts/Town.astro";
---
<Town
  title="SEO and AEO · Actuate Ops"
  description="…"
  current="services"
  breadcrumb={[{ label: "Growth tower", href: "/services/grow" }, { label: "SEO" }]}
  stop="grow"
  jsonLd={{ "@context": "https://schema.org", "@type": "Service", name: "SEO", provider: { "@id": "https://actuateops.com/#org" } }}
>
  …sections…
</Town>
```

| Prop | Type | Notes |
|---|---|---|
| `title` | string, required | Full `<title>` and `og:title`. Unique per page. |
| `description` | string, required | Meta and `og:description`. |
| `current` | `"home" \| "services" \| "ai-os" \| "how" \| "work" \| "about" \| "talk" \| "none"` | Menu item marked (`aria-current="page"`). `"talk"` marks the Talk to us button. Default `"none"`. |
| `breadcrumb` | `{ label, href? }[]` | Places after "Town". The last is this page (no `href` needed). Empty on home. Also emits `BreadcrumbList` JSON-LD when not empty. |
| `stop` | `StopId` | Building marked "You are here" on the mini-map and bottom bar. Defaults from `current` (`services` has no default: pass the group's stop, or leave empty on `/services`). |
| `jsonLd` | object or object[] | Extra JSON-LD. On `/` the layout already emits `ProfessionalService` with `@id` `https://actuateops.com/#org`. |
| `noindex` | boolean | `robots: noindex` instead of canonical; JSON-LD left out. |

The layout renders: meta + canonical + Open Graph + Twitter card, preload of Instrument Sans only, JSON-LD,
skip link (`#main`), `Header`, `<main id="main">`, `Footer`, `MiniMap` (+ phone bottom bar + the tip),
and `scripts/town/index.ts`.

## Components (`src/components/town/`)

### Header
Used by the layout; you don't place it. Props: `current`, `breadcrumb` (as above). Logo, breadcrumb
(`<nav aria-label="You are here">`, "Town" first), menu (Home, Services, Your AI OS, How we work, Work,
About us), **Talk to us**. Under 1180 px the menu moves into a popover (`popover` attribute, works without
JS); under 760 px the breadcrumb wraps to two lines and the Talk to us button moves into the menu. A long last crumb ellipsises rather than pushing the buttons out.

### MiniMap
Used by the layout. Prop: `here?: StopId`. Desktop: a card fixed bottom-right with the flat town, every
block a link, "You are here: <name>" and a pulsing marker. Up to 1180 px (phones and tablets): a dark bottom bar with
"You are here" and a scrolling list of every place (short names). Also renders the shared tip element.
Keep 120 px clear at the bottom of the last content on phones (the footer already does).

### Footer
Used by the layout. Brand, where, email, WhatsApp link, menu, places in the town, footer line.

### TownHero
The home hero. Props: `titleId?` (default `"hero-title"`, the id of your h1), `here?: StopId`.
Slot: the panel content. Renders the big town (each building an `<a href>` to its page), the hint, and
the **Pause motion** checkbox. Section id is `town` (use `#town` for "back to the town" cues).

```astro
<TownHero titleId="hero-title" here="home">
  <Tag torn as="p">…kicker…</Tag>
  <h1 id="hero-title">…</h1>
  <p class="lede">…</p>
  <div class="hero-actions"><Button href="/talk" size="lg">Talk to us</Button>…</div>
  <Doors doors={HERO.doors} />
</TownHero>
```

### Doors
Props: `doors: { label, note, href }[]`, `label?` (nav name, default "Where to start"). A list of big links
with a note each and "Open ↗" on hover.

### Section
A framed colour sheet. Props:

| Prop | Type | Notes |
|---|---|---|
| `id` | string, required | Section id; the h2 gets `${id}-title`. |
| `title` | string, required | The h2. |
| `eyebrow` | string, required | Torn paper label above the h2. |
| `lede` | string | Paragraph under the h2. |
| `sheet` | `"terracotta" \| "mustard" \| "sage" \| "ink" \| "pink"` | Default terracotta. |
| `icon` | `StopId` | Building drawn beside the heading. |
| `enter` | string | Start line text, e.g. `"Stop 01 · Build studio"` (use `stopNumber(id)`). |
| `next` | `{ href, name, label?, icon? }` | The next cue at the end. Or fill `<Fragment slot="next">…</Fragment>`. |

Slot: the section's content (cards, grids, screens).

```astro
<Section id="services" sheet="mustard" eyebrow="Services" title="One team for everything digital."
  lede="…" icon="build" enter="Stops 01 to 05 · Services"
  next={{ href: "#ai-os", name: "AI OS works", icon: "aios" }}>
  <ul class="grid">…<Card as="li" … />…</ul>
</Section>
```

### NextCue
Props: `href`, `name`, `label?` (default "Next stop"), `icon?: StopId`, `dir?: "next" | "down" | "up"`
(default: `#anchor` → down ↓, other page → next →). Dark ink bar with the building and an arrow.

### Card
Props: `title?`, `level?: 2 | 3 | 4` (default 3), `text?`, `href?` (whole card is one link and shows
"Open ↗"), `icon?: StopId`, `edge?: Sheet | "none"` (colour peeking out, default pink),
`as?: "div" | "article" | "li"`, `class?`. Slot: extra content. With `as="li"` and `href`, the `<li>` wraps
the link. Lay cards out with your own grid (`display: grid`); avoid a single card on the last row.

### Button
Props: `href?` (renders `<a>`, else `<button>`), `variant?: "primary" | "ghost" | "dark"`,
`size?: "sm" | "md" | "lg"`, `arrow?` (→), `external?` (new tab + hidden "(opens in a new tab)"),
`type?`, `class?`, any other attribute (`data-*`, `aria-*`). Slot: the label. One primary per area.

### Tag
Props: `tone?: "accent" | "label" | "pink" | "sage" | "ink"`, `torn?` (torn paper label, slight tilt),
`as?: "span" | "p"`, `class?`. Small uppercase label.

### SampleBadge
Props: `text?` (default "Sample"), `class?`. Put it next to every demo figure.

### BuildingIcon
Props: `id: StopId`, `class?`. Inline SVG of one place (`aria-hidden`); always name the place in text nearby.
Size it with CSS (`width`); it keeps its aspect ratio.

### Screen
A software screen in a paper frame. Props: `title` (window bar), `label?` (group name for screen
readers), `class?`. Slots: default (body, inside `.ui-body`), `bar` (extra items in the window bar, e.g. a
mode pill). Inside use `--ui-*` tokens.

### BrandMark
The logo block (decorative). Prop: `class?`.

## Data (`src/data/town/site.ts`)

- `NAV` (menu items `{ id, label, href }`), `CTA` (`Talk to us` → `/talk`), types `NavId`, `Current`.
- `STOPS`: every place `{ id, name, short, href, line, color, sheet, nav }`, in town order:
  home (Town square, `/`), build (`/services/build`), grow, design, data, care, aios (`/ai-os`),
  how (`/how`), work (`/work`), about (`/about`), talk (`/talk`). `stop(id)` returns one (throws on a typo),
  `stopNumber(id)` gives "01"…"10".
- `SHEETS`, type `Sheet`; `MILESTONES` (the How road posts); `FOOTER`; `FRAME` (frame words: skip link,
  map labels, Pause motion…); `BRAND`, `WHATSAPP`, `whatsappHref()` (re-exported from `data/site.ts`).
- `src/data/town/home.ts`: `HERO`, `HOME_META`. Add each home section's words here.

## Tokens (`src/styles/town/tokens.css`)

Colours that carry text are plain `#rrggbb` and tested in `test/town-palette.test.ts` (it reads the file:
add any new text/background pair there).

| Group | Tokens | Purpose |
|---|---|---|
| Fonts | `--font-text` (Instrument Sans), `--font-display` (Fraunces), `--weight-display` 560, `--weight-heading` 600, `--weight-strong`, `--tracking-label` | Text vs headings. h1/h2 use Fraunces optical size 144. |
| Paper and text | `--paper` page, `--paper-raised` header/mini-map/panels, `--card` white cards, `--ink` headings/text (≥7:1), `--ink-2` secondary (≥4.5:1 everywhere), `--line`, `--line-soft` (decorative), `--control-line` input/ghost borders (≥3:1) | Base surfaces. |
| Accent | `--accent` main action fill, `--accent-ink` accent text, `--accent-deep` button card edge, `--accent-soft`, `--on-accent` | Terracotta. |
| Dark ink | `--dark`, `--dark-raised`, `--dark-line`, `--on-dark`, `--on-dark-2`, `--accent-on-dark` | Footer, next cue, bottom bar. |
| Riso inks | `--ink-terracotta`, `--ink-mustard`, `--ink-sage`, `--ink-blue`, `--ink-pink` | Strong colours: sheet edges, card edges. Not for text. |
| Section sheets | `--sheet-terracotta`, `--sheet-mustard`, `--sheet-sage`, `--sheet-ink`, `--sheet-pink` | Light tints behind sections; `--ink` and `--ink-2` pass on all. |
| Labels/status | `--label-bg`/`--label-ink` (torn labels), `--sample-bg`/`--sample-ink`, `--ok`/`--ok-bg` | |
| Software UI | `--ui-bg`, `--ui-surface`, `--ui-line`, `--ui-ink`, `--ui-ink-2`, `--ui-accent`, `--ui-on-accent`, `--ui-radius`, `--ui-font` | Sharp product screens. |
| Focus | `--focus`, `--focus-width`, `--focus-offset` | Ink-blue ring (on dark use `--accent-on-dark`). |
| Shadows | `--shadow-card`, `--shadow-lift`, `--shadow-float`, `--glow`, `--edge` / `--edge-sm` (offsets for the "sheet peeking out": `box-shadow: var(--edge) var(--ink-mustard), var(--shadow-card)`) | Warm card shadows. |
| Radii | `--radius` 3px, `--radius-sm` 2px | Cut card corners. |
| Layout | `--wrap` 1120px, `--gutter`, `--header-h` (68/60) | Use `.wrap` for the page column. |
| Motion | `--ease`, `--ease-spring`, `--dur` | |
| Grain | `--grain` | Tiled 3 KB PNG. Only on large areas (body, hero, section sheets, footer). |

Helper classes (base.css): `.wrap`, `.label` (small uppercase), `.lede`, `.visually-hidden`.

## Section colour sheets

| Sheet | Background | Edge | Belongs to |
|---|---|---|---|
| `terracotta` | `--sheet-terracotta` | `--ink-terracotta` | Town square, AI OS works, About house |
| `mustard` | `--sheet-mustard` | `--ink-mustard` | Build studio, Work gallery |
| `sage` | `--sheet-sage` | `--ink-sage` | Care depot |
| `ink` | `--sheet-ink` | `--ink-blue` | Growth tower, Data observatory, Front office |
| `pink` | `--sheet-pink` | `--ink-pink` | Design atelier, How-we-work road |

`stop(id).sheet` gives a place's sheet. On the home page, alternate so neighbours differ (suggested order is
in the comment in `src/pages/index.astro`).

## The town drawing (`src/lib/town/`)

- `palette.ts`: the Paper cut colours (`PAPER`).
- `iso.ts`: the isometric kit: `P(x, y, z)`, `box`, `qL`/`qR` (quads on the two visible faces), `gable`,
  `tree` (cut-paper tree), `pole`, `winRowsL`/`winRowsR` (windows; every 5th lit, every 7th blinks),
  `hull`, `corners`, `shade`.
- `buildings.ts`: `DRAW[id](x, y, colour)` for each of the nine buildings returns its paper layers
  `{ plate, base, trees, body, outline }`; `HEIGHT[id]`.
- `town.ts`: `townSVG({ here })` (hero), `miniSVG(here)` (mini-map), `iconSVG(id, class)` (icons),
  `vaultSVG()` (the Work gallery's vault art), `stopCenter(id)`.

Each hero building is `<a class="bld" href data-stop data-tip data-name data-line data-num data-depth
aria-label="Name: line">` containing `.lift > .l-plate, .l-shadow, .l-base, .l-trees, .l-body`.
Shadows: on desktop with motion allowed, SVG card filters (`#tw-ground`, `#tw-plate`, `#tw-body`,
`#tw-body-hi` on hover, `#tw-here`, `#tw-tree`); on phones and with reduced motion, the pre-drawn flat
shadows (`.flat-sh`) and an accent edge on hover instead.

### Adding a building icon (or a new place)
1. Add the place to `STOPS` in `data/town/site.ts` (id, name, short, href, line, colour, sheet, nav) and
   extend the `StopId` type.
2. Add its colour to `PAPER.stops` and any detail colours to `PAPER.details` (`palette.ts`).
3. Write `DRAW.<id>(x, y, c)` in `buildings.ts` on a 4 × 4 block: put the ground slab in `plate`, trees in
   `trees`, small props in `base`, the building in `body`, and its silhouette corners in `outline`.
   Add `HEIGHT.<id>` (z units, for the icon's view box and parallax depth).
4. For the big town and mini-map, give it a block in `BLOCK` (`town.ts`); the 3 × 3 grid is full, so a new
   place needs a bigger grid (`N`, `ROADS`, `BLOCK_AT`) or replaces one.
5. Use it anywhere with `<BuildingIcon id="<id>" />`, `Card icon`, `Section icon` or `NextCue icon`.

## Scripts (`src/scripts/town/`) and their data attributes

All are loaded by `Town.astro` (one bundle, about 2 KB gzipped). Each does nothing if its elements are
missing. Without JS everything is a plain link.

| Module | Looks for | Does |
|---|---|---|
| `motion.ts` | `[data-motion-toggle]` (checkbox) | Pause motion: sets `html[data-motion="paused"]` (CSS pauses all animations), remembers it in `sessionStorage` key `actuateops-motion`, fires `town:motion`. Exports `isPaused()`, `isReduced()`, `isSmall()`, `isCalm()` for your scripts. The checkbox also works without JS via CSS `:has()`. |
| `tip.ts` | `a[data-tip]` with `data-name`, `data-line`, `data-num`; `[data-town-tip]` | Paper tag tip with "Open ↗" on hover (not touch) and keyboard focus; adds `.is-tip` to the link (lift + glow). Mini-map tips open to the left. |
| `zoom.ts` | `[data-hero]`, `[data-cam]`, `[data-veil]`, `a.bld` inside the cam | Click a building: camera zooms towards it, the page fades, then navigates. Skipped with reduced motion, Pause motion, phones and modifier keys. |
| `parallax.ts` | `[data-hero]`, `[data-depth]` inside it, feOffset `#tw-*-off` | Pointer parallax of the paper layers (34 px at depth 1) with shadows shifting the other way; slow sway when idle. Desktop only, stops when calm or the hero is off screen. |
| `frame.ts` | `[data-menu-link]`, `#town-menu`, `[data-bottombar]` | Closes the phone menu after a choice; scrolls the bottom bar to the current place. |

Your own page scripts: import `isCalm` from `../../scripts/town/motion.ts` and listen for `town:motion`
to stop animations when the visitor pauses motion. Cross-document view transitions are on
(`@view-transition` in `base.css`); the header and mini-map keep their place (`view-transition-name`).

## Fonts and budgets

- Instrument Sans (variable 400 to 700, 29 KB, preloaded), Fraunces roman (variable 400 to 700 with optical
  size, 66 KB), Fraunces italic (variable 400 to 700, 45 KB, loads only when italic is shown).
- `npm run budgets` measures the fonts named in the home page's CSS (italic only if the home page has
  `<em>`/`<i>`): 94.8 KB now, limit 120 KB. JavaScript: 2 KB now, limit 60 KB.
