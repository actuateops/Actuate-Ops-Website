# Redesign mockups, round 1: shared brief

Actuate Ops (actuateops.com) is redesigning its website from the ground up. It is
moving from "AI solutions" to an **IT firm that builds with AI**: websites, stores,
apps, dashboards, SEO, AEO, digital marketing, design and care, plus **Your AI OS**,
a system for the client's business made of modules (customer support, bookings,
invoices...) with AI agents that do routine work and bring decisions to a person.

We are making six home-page mockups in very different styles. The owner will pick
one. Each mockup is a different answer to one question: **how does a visitor always
know where they are, what the company does and where they can go, like a game world
but in a professional design?**

## What you build

One self-contained home page in your own folder:

```
docs/redesign/mockups/<your-folder>/index.html   (plus style.css, app.js, any SVG/images)
```

- Plain HTML, CSS and vanilla JS. No frameworks, no npm, no external JS libraries.
- Fonts: `../shared/fonts/archivo-wdth.woff2` (variable, wdth 62 to 125, wght 100 to 900)
  and `../shared/fonts/geist-mono.woff2` are available. You may also load Google Fonts
  with a `<link>` if your concept needs a different face (for example a serif).
- All words come from `window.AO` in `../shared/content.js` (load it with
  `<script src="../shared/content.js"></script>` before your script). Render from it or
  copy its text exactly. **Don't write new marketing copy.** Small UI labels your
  navigation needs (for example "Floor 3", "You are here", "Scroll or click a building")
  are fine; keep them short and plain.
- Portraits: `../shared/lokesh.webp`, `neelesh.webp`, `twinkle.webp` (show as circles).
- Only touch files in your own folder. Don't edit `shared/`, `web/`, `os/`, or other
  mockups. Don't run git commands.

## Sections, in this order (use these ids)

1. `home`: hero with `AO.hero` (kicker, h1 title, lede, two buttons) and your concept's
   "where can I go" device (map, lift panel, path, dock...) using `AO.hero.doors` or the nav.
2. `services`: `AO.services`, five groups (Build, Grow, Design, Data, Care), their items
   and the "AI" line of each group.
3. `ai-os`: `AO.aiOs`. The intro, the modules, the three modes (Shadow, Assisted, Auto)
   and the interactive **Try your AI OS** (spec below).
4. `how`: `AO.how`. Three stages (Sprint, Pilot, Partner) **with a sticky dashboard on the
   right that slowly updates as each stage scrolls into view** (spec below).
5. `work`: `AO.work` (one case study card).
6. `about`: `AO.about` (three people).
7. `talk`: `AO.talk` (a short form: the fields, the submit button and a WhatsApp link).
   The form doesn't need to send anything.
8. Footer: `AO.footer` (show the "Mockup for review" note).

## Way-finding rules (the owner's own rules, all required)

- An always-visible menu with **Home** plus the `AO.nav` items and the main action
  **Talk to us**. The item for the section in view is marked as current (Home on the hero).
- Your concept's own "you are here" device, always visible on desktop (a mini-map, a lift
  panel, a progress path, window titles...). It shows where you are and lets you jump.
- Every section has a visible start and end, and ends with a clear "next" cue.
- If your navigation is unusual, say how to use it on screen where it is needed
  (for example "Scroll, or click a building"), not only in a help page.
- Hover on interactive things must feel alive: lift with a shadow, a soft accent glow, an
  "Open ↗" style pill or tip. Show the same on keyboard focus. On touch, tap opens directly.
- Buttons say what happens ("Approve", "Send back", "Send message"), never "Submit",
  and never change size or shift the layout while busy.
- Stat grids never leave one card alone on a row. Charts have an area fill, axes and a
  hover card.
- Any number on a dashboard is sample data and shows a visible **Sample** label.
  Never present it as a real result.

## Try your AI OS (inside `ai-os`)

- Chips for the business type (`AO.aiOs.businessTypes`) and toggles for modules
  (`AO.aiOs.modules`, multi-select, at least one; start with Customer support and
  Bookings selected).
- A sample OS screen that updates live: a sidebar listing the chosen modules, the sample
  company name, KPI cards for the chosen modules (no single card alone on a row), and a
  **Needs a person** queue built from the chosen modules' `queue` items, with
  `{customer}`/`{customers}` replaced by the business type's words.
- Approve and Send back buttons on queue items really work (the item moves to "Done"
  or "Sent back" with a short inline confirmation).
- A mode switch (Shadow, Assisted, Auto) that changes what the screen shows (Shadow: drafts
  only, nothing sent; Assisted: approval buttons; Auto: routine items done on their own,
  only big items wait) with `AO.aiOs.modesNote` visible.
- `AO.aiOs.sampleNote` always visible on the screen.

## How we work (section `how`)

- Left: the three stages from `AO.how.stages` (number, name, when, title, body, points).
- Right: a sticky dashboard. When a stage scrolls into view the dashboard **slowly**
  changes to that stage's `dash`: the title swaps, the stat counts up from `from` to `to`
  (show "of 40" when `of` is set), list items tick one after another (states: done,
  active, todo, up, down), and for Partner a small area chart draws its `series`.
  Show a "Sample data" label on the dashboard.
- Stage markers (01, 02, 03) show which stage is active. Clicking a marker scrolls to it.

## Quality bar

- Awwwards-level, modern and unusual, but professional and calm enough for a business
  owner. **Not** a generic SaaS template. Your mockup must look clearly different from
  the other five concepts.
- Works on a phone at 390 px wide (your navigation device may collapse to a simpler form).
- Accessibility: one `h1`, no skipped heading levels, visible focus, WCAG AA contrast,
  alt text, `prefers-reduced-motion` respected (no movement, final states shown).
- No console errors.

## How to check your work

A static server is already running: `http://localhost:8091/<your-folder>/`
(restart it if needed with `cd docs/redesign/mockups && python3 -m http.server 8091`).

Screenshots (desktop, then phone), using the CDP port you were given:

```
CDP_PORT=<port> node docs/redesign/tools/shoot.mjs http://localhost:8091/<folder>/ <folder> --screens=10
CDP_PORT=<port> node docs/redesign/tools/shoot.mjs http://localhost:8091/<folder>/ <folder> --screens=8 --phone
```

Images go to `docs/redesign/shots/<folder>-desktop-NN.jpg` and `-phone-NN.jpg`. Read them,
fix what looks wrong, repeat. The tool also prints console errors. Run the commands with a
timeout (they take about a minute).

## Time budget and priorities

About 45 minutes. If time runs short, finish in this order and keep it working:
1. Hero and the concept's navigation device (this is what the owner is choosing).
2. How we work with the updating dashboard.
3. Try your AI OS.
4. Services.
5. Work, About, Talk, footer.
6. Phone layout.
7. Polish (motion, hover, details).

## Report back (short)

- What the visitor sees and does (two or three plain sentences, no jargon).
- How the navigation works and what to try.
- Known gaps.
- The screenshot paths you checked last.
