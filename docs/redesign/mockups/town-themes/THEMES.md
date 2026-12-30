# Town page themes

`town-themes/` is a themeable copy of mockup A (the town map). It holds seven
looks of the same page so the owner can compare them. Only the look changes;
every word still comes from `../shared/content.js`.

Preview: `http://localhost:8091/town-themes/?theme=<id>`. The **Look** button at
the bottom left switches themes. It is a review tool and will not ship with the
final site.

## Files

| File | Owner | What it is |
|---|---|---|
| `index.html`, `style.css`, `app.js` | shared, do not edit | The page, its tokens and the drawing kit |
| `themes/registry.js` | shared, do not edit | `window.TownThemes` |
| `themes/today.js`, `themes/today.css` | shared, do not edit | Theme `today`, the current look. It is also the base palette every theme is merged over |
| `picker.js`, `picker.css` | shared, do not edit | The review picker |
| `themes/<id>.js`, `themes/<id>.css` | **one theme builder each** | Your theme |

Theme ids: `classic`, `night`, `clay`, `blueprint`, `pixel`, `paper`. Each starts
as a placeholder marked `PLACEHOLDER: replaced by the theme builder`. Replace
both of your files completely. `index.html` already loads them.

## Rules

- Edit only your own two files. Don't touch shared files or other themes.
- Every CSS rule starts with `html[data-theme="<id>"]`. Don't style `.lookpick`.
- Text must meet WCAG 2.2 AA contrast: 4.5:1 for body text, 3:1 for large text and UI parts such as focus rings, borders of controls and the "you are here" marks. Check every pair you change (ink on bg, ink-2 on surface, on-dark on dark, on-accent on accent, accent-ink on bg and accent-soft).
- Respect `prefers-reduced-motion`. `ctx.reduced` is true when it is set. In that case draw one still frame and don't animate. The global rule in `style.css` already stops CSS animations and transitions.
- Pause when the hero is off screen: in your animation loop, check `ctx.isHeroVisible()` and skip drawing when it returns false.
- No external JS libraries. Plain JS, Canvas 2D, WebGL or SVG only. External fonts are fine through `fonts`.
- Keep every behaviour working: hover and focus tips, click to zoom, keyboard focus on buildings, mini-map "You are here", breadcrumb, menu current state, Try your AI OS and the How we work dashboard. Overlays must use `pointer-events: none`. Layers already do.
- Don't add or change page words. If your look needs a label, ask first.
- Your `mount` must return a dispose function that cancels its animation frames, timers and listeners. Layers are removed for you.

## The theme object

```js
TownThemes.register({
  id: 'night',                 // matches the file names and ?theme=night
  name: 'Night city',          // shown in the picker and on the Look button
  line: 'One short line',      // shown under the name in the picker
  palette: { ... },            // SVG colours, deep-merged over today's palette
  art: { ... },                // optional drawing switches
  fonts: ['https://fonts.googleapis.com/css2?family=...&display=swap'],
  mount(ctx) { ...; return () => { /* stop everything */ }; },
});
```

Switching themes runs these steps in order: dispose the old theme and remove
its layers, set `html[data-theme]`, merge the palette, swap the font links,
rebuild `<defs>`, redraw the town, the mini-map and every building icon (strip,
section heads, rooms, next cues, work art), then call `mount(ctx)`.

## CSS tokens (`style.css` `:root`)

Override any of them under `html[data-theme="<id>"] { ... }`. You can also add
any rule under that selector, for example `html[data-theme="night"] .room { ... }`.

**1. Fonts**

| Token | Controls |
|---|---|
| `--font-sans` | Body text, buttons, chips, form |
| `--font-mono` | Labels, kicker, eyebrows, tags, pills, crumb, hint, milestone text |
| `--font-display` | h1 to h4, brand, big numbers (KPI, stat), next-cue name, dashboard title. Defaults to `--font-sans` |
| `--display-weight` | Weight of the h1 and section h2 |
| `--heading-weight` | Weight of every other heading |
| `--display-tracking` | Letter spacing of the h1 and section h2 |
| `--label-case`, `--label-tracking` | Text case and spacing of the mono labels |

**2. Light surfaces and text**

| Token | Controls |
|---|---|
| `--bg` | Page background, item tiles, KPI tiles, enter tag, svc tiles |
| `--paper` | Odd sections (through `--section-alt-bg`), ghost buttons, chips, crumb, hint, inputs, menu dropdown, phone strip cards |
| `--surface` | Cards: rooms, modules, gallery frame, people, form, app screen, chart hover card |
| `--surface-muted` | Side bar of the Try your AI OS screen |
| `--ink`, `--ink-2` | Main and secondary text |
| `--line`, `--line-soft`, `--line-faint`, `--line-strong` | Borders: general, screen rows, mini lists, inputs |

**3. Accent**

| Token | Controls |
|---|---|
| `--accent` | Dots, pills, active marker, arrows, chart line and focus ring by default |
| `--accent-ink` | Accent-coloured text on light backgrounds (kicker, eyebrows, roles) |
| `--accent-soft` | Current menu item, tags, next-door hover |
| `--on-accent` | Text on accent fills |

**4. Dark surfaces**: primary buttons, pills, tip card, AI line, next cue, mode cards, app title bar, dashboard, footer and bottom bar.

| Token | Controls |
|---|---|
| `--dark` | The dark fill itself, and the gallery frame divider |
| `--dark-raised` | Dashboard markers, stat box, chart box |
| `--dark-row`, `--dark-row-on` | Dashboard list rows before and after they appear; bottom-bar links |
| `--dark-inset` | Background of the next-cue icon |
| `--dark-line`, `--dark-line-2` | Marker border; list icon ring and app dots |
| `--on-dark`, `--on-dark-body`, `--on-dark-soft`, `--on-dark-muted`, `--on-dark-faint` | Text on dark, from strongest to faintest |
| `--accent-on-dark` | Accent text on dark (tip number, next label, mode number, marker number) |

**5. Status**: `--green` (success text), `--ok-bg`, `--ok-line`, `--ok-strong` (done ticks), `--sample-bg`, `--sample-ink` ("Sample" badges, footer note), `--note-bg`, `--note-ink`, `--note-line` (app screen note), `--draft-bg`, `--draft-ink` (shadow-mode draft tag).

**6. Page areas**

| Token | Controls |
|---|---|
| `--header-bg`, `--header-line`, `--header-blur` | Fixed header |
| `--hover-bg` | Menu link and door hover background |
| `--hero-bg` | Hero background (any CSS background) |
| `--panel-bg`, `--panel-line`, `--panel-blur` | Hero text panel |
| `--veil-bg` | Colour the zoom fades through |
| `--section-bg`, `--section-alt-bg` | Even and odd sections |
| `--art-bg` | Section heading art tile |
| `--try-bg` | Try your AI OS box |
| `--frame-art-bg` | Work gallery art side |
| `--screen-line` | Try your AI OS screen border |
| `--road-stripe`, `--road-stripe-2` | The How we work road stripe |
| `--minimap-bg`, `--minimap-blur` | Mini-map card |
| `--bottombar-bg` | Phone bottom bar |
| `--foot-bg`, `--foot-ink` | Footer |

**7. Chart**: `--chart-line` (line, area fill, hover dot), `--chart-grid`, `--chart-axis`, `--chart-label`, `--chart-hover` (hover guide).

**8. Brand mark**: `--brand-top`, `--brand-left`, `--brand-right` (the three faces of the header logo cube).

**9. Town effects in CSS**

| Token | Controls |
|---|---|
| `--win-lit` | Fill of a lit window (windows switch on and off at random) |
| `--ms-hover-sign`, `--ms-hover-text` | Milestone sign and text on hover |
| `--town-hover-filter` | Filter on a hovered or focused building |
| `--town-here-filter` | Filter on the building of the section you are in |
| `--how-hover-filter` | Filter on the hovered How road |
| `--agents-filter` | Filter on the moving agent dots |
| `--mini-hover-filter`, `--mini-here-stroke` | Mini-map hover and current block |

**10. Shadows**: `--shadow-ink` (base colour of the soft shadows), `--glow` (hover glow on buttons, chips, doors, tiles), `--lift` (menu dropdown, frame hover), `--shadow-panel` (hero panel), `--shadow-soft` (menu hover), `--shadow-hint`, `--shadow-float` (mini-map), `--shadow-screen`, `--shadow-dash`, `--shadow-tip`, `--shadow-card` (rooms, modules, frame, people, form; `none` by default), `--shadow-next-hover`, `--shadow-bottombar`, `--shadow-hovcard`, `--ring-soft` (crumb dot, input focus).

**11. Radii**: `--round` scales every radius except pills (`0` = square corners, `1.5` = rounder). `--radius-pill` is used by pills and tags, and `--radius-btn` by buttons, chips, the segment control and menu links. Both are 999px by default. Set `--radius-btn: 0` for square buttons. `--radius-4` to `--radius-28` form the scale. `--radius-panel` (hero panel, dashboard, form), `--radius-card` (rooms, gallery frame) and `--radius-box` (modules, mode cards, screen, mini-map, menu) are the main blocks.

**12. Focus ring**: `--focus-color`, `--focus-width`, `--focus-offset`, `--focus-radius`. Keep it at 3:1 against every background it lands on.

## Palette (`palette` in JS)

The town SVG is drawn in JS, so its colours come from the palette. Your palette
is deep-merged over `themes/today.js`. Give only the keys you change. Keep
`palette.accent` the same as your CSS `--accent`.

| Key | Controls |
|---|---|
| `accent` | Beacon, AI OS glow and core, awning, flag, billboard mark, vault ring, agent dots and the mini-map "here" dot, unless overridden below |
| `stops.<id>` | Main colour of each building: `build`, `grow`, `design`, `data`, `care`, `aios`, `work`, `about`, `talk` (`how` is unused). **Must be 6-digit hex**: the faces are shaded from it |
| `shade.top`, `.left`, `.right` | Face shading: positive values lighten, negative darken. Set all to 0 for a flat look |
| `shade.roofBack`, `.roofEnd`, `.roofFront` | Shading of the gable roofs |
| `halo` | Soft glow behind the town |
| `ground.top`, `.left`, `.right`, `.mini` | Town plate top and sides; mini-map ground |
| `road.fill`, `.how`, `.howCross`, `.line`, `.lineOpacity` | Roads, the How road, its crossings, dashed centre lines |
| `plate.fill`, `.aios`, `.about` | Block plates under the buildings |
| `tree.leaf`, `.leaf2`, `.trunk`, `.shadow`, `.highlight` | Trees (`highlight` is a shade amount) |
| `win.left`, `.right` | Default window colours |
| `metal` | Poles, antenna, telescope |
| `milestone.post`, `.sign`, `.text`, `.shadow` | How road milestone posts |
| `agent.color`, `agent.core` | Agent dots (colour defaults to accent) |
| `mini.how`, `mini.here`, `mini.hereRing` | Mini-map milestones and "you are here" dot |
| `details.<building>.*` | Small parts per building: see `themes/today.js` for every key. Keys noted "accent" there default to `accent` |

## Art options (`art`)

| Option | Effect |
|---|---|
| `outline: { color, width }` | Stroke on every face, roof, window, tree and plate |
| `wireframe: true` | All shapes unfilled and stroked in `outline.color` (default accent) and `outline.width` (default 1). Shadows hidden. Lit windows still fill through `--win-lit` |
| `filter: { id, markup }` | `markup` is a full `<filter id="...">` element. It is applied to the hero town group (`g.town-art`), not to icons or the mini-map |
| `defs: '<linearGradient id="...">…'` | Extra SVG defs (gradients, patterns, filters). They live in one always-rendered hidden SVG (`#themeDefs`), so CSS anywhere can use `fill: url(#id)` |

## SVG classes for CSS

Each building is `g.bld[data-stop="<id>"] > g.lift`. The How road is
`g.bld.bld-how[data-stop="how"]`. Icons are `svg[data-icon="<id>"]`, and building
icons also carry `data-stop`. Mini-map blocks are `g.mbld[data-stop]`.

Shapes: `face-top`, `face-left`, `face-right` (box faces; roofs also carry `roof`),
`box`, `plate`, `base`, `win`, `door`, `detail`, `accent`, `pole`, `glow`, `core`,
`core-inner`, `ring`, `beacon`, `flag`, `awning`, `dome`, `column`, `board`,
`board-face`, `chimney`, `fence`, `sign`, `sign-mark`, `van`, `van-window`,
`tree`, `tree-shadow`, `trunk`, `leaf`, `leaf-hi`, `ground-top`, `ground-side`,
`road`, `road-how`, `road-cross`, `road-line`, `halo`, `ms`, `ms-shadow`,
`ms-post`, `ms-sign`, `mtext`, `agent`, `agent-halo`, `agent-dot-svg`,
`agent-core`, `here`, `here-pulse`, `here-dot-svg`. Lit windows also get `.on`.

Example: `html[data-theme="paper"] .town .face-right { filter: url(#paperGrain); }`.
CSS beats the SVG `fill` attributes, so you can recolour shapes with CSS too.

## `mount(ctx)`

Called after the town is drawn with your theme active. Return a dispose function.

| `ctx.` | What it is |
|---|---|
| `hero` | `#home` section |
| `cam` | The zooming camera div that wraps the art |
| `townWrap`, `svg` | Town container and the town `<svg>` |
| `buildings` | `Map` from stop id (`build` … `talk`, `how`) to its `g.bld` |
| `stops` | Stop list: `{ id, name, target, nav, line, bx, by }` |
| `pointer` | Live object: `x`, `y` eased in -1..1 over the hero; `px`, `py` raw px in the hero; `active` while the pointer is over it |
| `reduced` | `true` when reduced motion is on |
| `isHeroVisible()` | `false` when the hero is scrolled off screen |
| `layer(name)` | Returns (and creates if needed) a div covering the hero art area. `layer('back')` sits behind the town and `layer('front')` in front, both under the hero panel. Pass a second argument `'back'` or `'front'` for extra named layers. They zoom with the camera, ignore the pointer and are hidden on phone (the hero art is hidden there) |
| `project(gx, gy, gz)` | Town grid point to px in the hero / layer (when not zooming). The grid is 14 × 14 tiles. Blocks start at 0, 5 and 10; roads run at 4 and 9 |
| `iso(gx, gy, gz)` | The same point in town SVG units |
| `theme`, `palette`, `art` | The active theme and its merged palette |

Loop pattern:

```js
mount(ctx) {
  const c = document.createElement('canvas');
  ctx.layer('back').appendChild(c);
  let raf = 0;
  const frame = (t) => {
    raf = requestAnimationFrame(frame);
    if (!ctx.isHeroVisible()) return; // idle off screen
    /* draw */
  };
  if (ctx.reduced) { /* draw one still frame */ } else raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}
```

Size canvases from the layer's `getBoundingClientRect()` × `devicePixelRatio`, and resize on `resize`. Remove that listener in dispose.

## Screenshots

The static server runs on port 8091 from `docs/redesign/mockups`. If it's down, restart it:
`cd docs/redesign/mockups && python3 -m http.server 8091`

From the repo root, use your own CDP port so parallel runs don't clash:

```
CDP_PORT=<port> node docs/redesign/tools/shoot.mjs "http://localhost:8091/town-themes/?theme=<id>" town-<id> --screens=10
CDP_PORT=<port> node docs/redesign/tools/shoot.mjs "http://localhost:8091/town-themes/?theme=<id>" town-<id> --screens=8 --phone
```

Shots go to `docs/redesign/shots/town-<id>-desktop-NN.jpg` and `-phone-NN.jpg`.
The tool prints console errors at the end, and there should be none. Compare
with `town-today-*` to check that nothing moved.
