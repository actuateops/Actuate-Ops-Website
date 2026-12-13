# Case study brief: Ledger Locker

> Built as `/examples/ledger-locker` (renamed from "bill and proof vault" on 13 Dec 2026). Page text now lives in `web/src/data/ledger-locker.json`; where this brief and the actuateops.com conventions differ, the site wins (see `.kiro/steering/case-study-rules.md`).

**Page working title:** From a folder of bills to a product you can build
**Suggested route:** follow the site's existing convention for work or case-study pages, using the slug `ledger-locker`
**Content source:** `case-study-content.json` (all page text lives there; render it as written)
**Rules:** `case-study-rules.md` (confidentiality, wording and build rules; they override anything else)

---

## 1. Purpose and reader

- **Reader:** a future client who has a product idea and a budget, and is deciding whether to trust me with it. They are usually not technical.
- **What the page must make them feel:** "This person will take my idea seriously, think it through properly, and won't surprise me with costs."
- **My role as shown:** product and technology partner, from the first question to a costed, buildable plan.
- **What the page must never claim:** that the product was built, launched, piloted or used. The story ends at the plan. No project status is shown anywhere.

## 2. Story structure

The page follows the client's own journey: each section answers a worry a client brings, in the order they have it. Section 4 is the centerpiece.

| # | Section (JSON `sections[].id`) | Client worry it answers | Interaction |
|---|---|---|---|
| 1 | `idea` | "Will you understand my problem?" | None |
| 2 | `questions` | "Will you think before building?" | Light: reveal each question's "why it matters" |
| 3 | `studied` | "Will you do the homework?" | Light: count-up numbers; findings list |
| 4 | `decisions` | "Will you make good calls for me?" | **Main:** 4 pick-and-reveal decisions + 3 flip cards |
| 5 | `plan` | "Will I understand what I'm getting?" | Bill journey step-through + document cards |
| 6 | `costs` | "Will costs surprise me?" | Cost map with filters + cost-per-business slider |
| 7 | `build` | "How will you actually build it?" | Light: stepped stage timeline |
| 8 | `work-with-me` | "What do I get, and how do I start?" | Call to action to the existing contact form |

A short header (title, subtitle, role, tags, reading time from `meta`) sits above section 1. A compact progress indicator or section nav helps on long scrolls, if it fits the site's patterns.

## 3. Interaction specifications

### 3.1 Featured decision (section 4) — used 4 times

Data: `decisions.reading`, `decisions.proof`, `decisions.apps`, `decisions.separation`, in that order.

1. Show the decision `title` and `question`, with the options as selectable cards (real buttons in a radio-like group).
2. When the visitor picks an option, show that option's `whereItWorks` first, then its `tradeOff`. Every option gets a fair, positive framing. **There is no right or wrong:** no scores, no ticks or crosses, no "correct!" language, no red/green judgment colors.
3. After a pick, a "See what I chose" control reveals:
   - the chosen option (`choiceId`), visually marked as "My choice" (neutral marker, using the accent color);
   - the `why` points;
   - the "When I'd choose differently" line (`chooseDifferently`), visually distinct as a short aside;
   - the `note`, if not empty.
4. The visitor can switch options freely before and after the reveal. Revealing doesn't lock anything.
5. Above the four decisions, show the four-step `method` (Question, Options, Trade-offs, Choice) and the six `principles` as a compact strip.

**Without scripts:** every option shows its `whereItWorks` and `tradeOff`, and the choice block sits in a native `<details>` element ("See what I chose"). The scripts only add the selection behavior.

### 3.2 Flip cards (section 4) — used 3 times

Data: `flipCards.dashboard`, `flipCards.cloud`, `flipCards.signin`.

- Front: `title` and `question`. Back: `choice`, `why` and "Also considered" (`alsoConsidered`).
- Activated by click, tap, Enter or Space. Each card is a real button with `aria-expanded`.
- Reduced motion: no 3D flip; a simple fade or instant swap.
- Without scripts: front and back are both visible, stacked.

### 3.3 Bill journey (section 5)

Data: `billJourney.stops` (7 stops) and `billJourney.behindEveryStop`.

- A simple diagram, drawn in SVG or HTML, showing the 7 stops in order as one path (horizontal on desktop, vertical on mobile).
- "Next" and "Back" controls plus direct selection of any stop. The active stop is highlighted in the accent color; its `text` is shown in a panel next to or below the diagram.
- Each stop lists its linked decisions (`decisionIds`) as small links that scroll to the matching decision or flip card in section 4. An empty `decisionIds` shows nothing.
- "Behind every stop" is shown as a band under the path, not as an 8th stop.
- Optional: a small bill icon moves along the path between stops (disabled under reduced motion).
- Without scripts: the stops render as an ordered list with all text visible.

Below it, `documents` render as 8 cards in a grid (title + 3 items), under `documentsHeading` and `documentsIntro`.

### 3.4 Cost map and curve (section 6)

**Cost map** (`costMap`):
- Five stage columns or rows in order: before building, while building, before launch, every month, every year.
- Each item shows its name with a small tag for `fixed` or `usage`, plus an "Often forgotten" marker where `forgotten` is true.
- Filter chips: All / Fixed / Grows with use / Often forgotten. Filtering dims or hides non-matching items. It never reorders the groups.
- Two smaller blocks below: "Possible, depending on choices" (`possible`) and "Usually outside the build budget" (`outside`).
- **No amounts, no currency symbols, no price ranges anywhere.**

**Cost curve** (`costCurve`):
- A slider with discrete stops (`stops`: 10 to 2,000 businesses).
- A line chart (SVG) of the relative cost per business across all stops, with a marker on the current stop and its index value (e.g., "12 of 100").
- A two-part bar showing the fixed share vs the usage share at the current stop.
- Compute with `model` and `formula` in a small, pure TypeScript function, unit-tested with Vitest. Expected values at the stops: 100, 44.4, 25.9, 16.7, 12.0, 9.3, 8.3, 7.9.
- Show `illustrativeNote` under the chart.
- Without scripts: a static SVG of the full curve, plus a small table of stop → index.

### 3.5 Light interactions

- Section 2: question cards; selecting one reveals `whyItMatters`. Without scripts, all are visible.
- Section 3: numbers count up once when scrolled into view; with reduced motion they show final values at once.
- Section 7: the 7 `stages` as a stepped timeline, split by `stagePhaseLabels` (2 before any code, 5 after), then the three `method` cards and `dateLine`.

## 4. Visual direction

- **Base:** the site's existing layout, typography, spacing, navigation, footer and components. Reuse them; don't restyle the site.
- **One project accent color**, used only for: the active state, "My choice" markers, the journey highlight and the chart line. Propose it in the design step for approval. Constraints:
  - not teal or green-teal (avoid anything close to #0E5E5A);
  - WCAG AA contrast for any text or UI on it;
  - works on the site's existing background colors.
- **Illustrations:** flat 2D line art with small touches of the accent, used sparingly: a header illustration and simple icons for the journey stops. No 3D, no clay, no stock photos, no screenshots from the real project.
- **Density:** generous whitespace, short paragraphs, one idea per block. On mobile, every interaction must work with one thumb.

## 5. Technical requirements

- Astro components plus small TypeScript scripts. **No new UI framework** (no React, Preact, Svelte or Vue) and no new runtime dependencies without asking.
- Page content is imported from `case-study-content.json` at build time and typed with TypeScript interfaces. Put the JSON wherever the site keeps content or data (e.g., `src/content` or `src/data`), following existing conventions.
- Progressive enhancement: the full story, every option, choice and reason is readable with scripts disabled.
- Accessibility (WCAG 2.2 AA):
  - real buttons and links, keyboard operable;
  - visible focus;
  - `aria-live="polite"` for revealed content;
  - SVG charts with a text alternative;
  - respect `prefers-reduced-motion`;
  - logical heading order (one h1, a section h2 for each, decision titles as h3).
- Performance: static output; scripts loaded only where needed; no layout shift when content reveals.
- Tests (Vitest): the cost-curve function; that every `decisionIds` reference in `billJourney` points to an existing decision or flip card; that every `choiceId` matches one of its options.
- Add the page to wherever the site lists work or case studies, if such a list exists, and give it proper meta title, description and social preview text taken from `meta`.

## 6. Acceptance checklist

- [ ] All 8 sections render in order, using only text from the JSON.
- [ ] 4 featured decisions work as pick → fair framing → reveal choice, "why" and "When I'd choose differently"; no right/wrong cues.
- [ ] 3 flip cards work by mouse, touch and keyboard.
- [ ] The bill journey steps through 7 stops, and decision links scroll to the right place.
- [ ] The cost map shows no amounts or currency; filters work; the curve values match the expected list.
- [ ] Everything is readable with scripts off; reduced motion is respected.
- [ ] The accent color is approved, it isn't teal, and it passes AA.
- [ ] No banned words or details from `case-study-rules.md` appear anywhere, including alt text, meta tags, comments and commit messages.
- [ ] Tests pass; the site builds; the existing pages are unchanged.
