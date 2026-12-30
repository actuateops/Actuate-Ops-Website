# Website redesign

Actuate Ops is redesigning actuateops.com as an IT firm that builds with AI
(websites, apps, dashboards, SEO, AEO, digital marketing, design, care) plus
**Your AI OS** (modules with AI agents).

- The current site is kept as the git tag `site-v1` and stays live from `main`
  until the new design replaces it.
- Work happens on the `redesign` branch.

## Round 1: six home-page mockups

`mockups/` holds six static options (A town, B building, C journey, D desktop,
E control room, F atlas). They share all words and sample data from
`mockups/shared/content.js` (placeholder copy), so they differ only in design.
`BRIEF.md` is the brief each one was built to.

Preview:

```
cd docs/redesign/mockups && python3 -m http.server 8091
# then open http://localhost:8091/
```

Screenshots: `node docs/redesign/tools/shoot.mjs <url> <name> [--screens=10] [--phone]`
writes to `docs/redesign/shots/` (git-ignored). `tools/sheet.mjs` makes a contact sheet.
