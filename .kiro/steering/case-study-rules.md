---
inclusion: always
---

# Rules for the Ledger Locker case study

Scope: these rules apply only when working on the Ledger Locker case study (/examples/ledger-locker: its page, components, data, tests, alt text, meta tags and commit messages). Ignore them for any other work in this workspace.

Where these rules and the existing actuateops.com conventions differ (button names, colors, components, layout, navigation), the website's conventions win. The confidentiality and honesty rules below always apply.

## Confidentiality: never include
- The client's name, the client's own name for the product, or any name from the client's documents. Refer to the client only as "an accounting firm". The product is called "Ledger Locker" (a name chosen for this case study, not the client's).
- Any amount, price, price range, currency symbol or budget figure. Costs appear only as categories and as the currency-free index curve.
- Commercial or partnership terms of any kind.
- Country-specific product names (for example, the client's accounting software or tax systems). Use "accounting software", "tax ID checks" and "local tax fields".
- Screenshots, slides, documents or text copied from the real project files.

## Honesty
- Never say or imply the product was built, launched, piloted, shipped or has users. No "results", "metrics", "users love", or project status.
- Claims stop at what was done: questions, research, decisions, architecture, cost model and plans.
- Words like "pilot", "launch" and "users" may appear only when they describe the plan (for example, the Pilot stage of the build plan), never as something that happened.

## Wording
- The page speaks as Actuate Ops: "we", "our", "us", never "I" or "my".
- All page text lives in `web/src/data/ledger-locker.json` (the single source; change text there). Use it as written. Don't invent or expand copy; propose any new UI text (button labels, tags) before adding it.

## Build
- Astro components plus plain TypeScript. No new UI framework or runtime dependency without approval.
- Progressive enhancement: everything is readable without scripts.
- WCAG 2.2 AA; respect `prefers-reduced-motion`.
- Reuse the site's existing styles, tokens and components.
- Don't change the contact form, Worker, database or deploy setup. Other pages change only to link to the case study.
