---
inclusion: always
---

# Rules for the "bill and proof vault" case study

These rules apply to every file, spec, commit message, alt text and meta tag for this case study. They override any other instruction.

## Confidentiality: never include
- The client's name, the original product name, or any name from the client's documents. Use only "an accounting firm" and "a bill and proof vault".
- Any amount, price, price range, currency symbol or budget figure. Costs appear only as categories and as the currency-free index curve.
- Commercial or partnership terms of any kind.
- Country-specific product names (for example, the client's accounting software or tax systems). Use "accounting software", "tax ID checks" and "local tax fields".
- Screenshots, slides, documents or text copied from the real project files.

## Honesty
- Never say or imply the product was built, launched, piloted, shipped or has users. No "results", "metrics", "users love", or project status.
- Claims stop at what was done: questions, research, decisions, architecture, cost model and plans.

## Wording
- Use the text in `case-study-content.json` exactly as written. Don't invent, expand or "improve" copy. If text is missing for a UI need (e.g., a button label), propose it in the spec for approval.
- American English (color, behavior, organize).
- First person singular ("I"), unless told the site speaks as "we".

## Build
- Astro components plus plain TypeScript. No new UI framework or runtime dependency without approval.
- Progressive enhancement: everything is readable without scripts.
- WCAG 2.2 AA; respect `prefers-reduced-motion`.
- Reuse the site's existing styles and components; add only one accent color (not teal).
- Don't change other pages or the form, Worker, database or deploy setup.
