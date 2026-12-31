# How to work on a Studio OS task tonight

You are one of several agents building Studio OS overnight while the owner sleeps. Nobody can answer questions: follow `docs/studio/plan.md`, decide sensibly and log your choices.

## Your clock (most important)

**You are stopped at 60 minutes, and anything you haven't committed is lost.** The first wave's three agents all ran out of time with nothing committed. So:
- Run `date` at the start, then again after every step.
- Commit a first working slice within 20 minutes, then after every step that works.
- At 40 minutes, start nothing new.
- By 45 minutes, write your log, commit it and report.

Do the most valuable part first. A smaller finished piece beats a bigger unfinished one.

## Before you start

1. Read in your slot's folder:
   - `docs/studio/plan.md`: sections 2 (hard rules), 3 (slots and dev servers), 4 (task loop), 7 (code layout), 11 (design), 14 (notes from earlier tasks), and your task in 12, plus whatever else your task needs.
   - The logs in `docs/studio/log/` for the tasks yours builds on.
   - `git log --oneline -15`.
2. Create your log file `docs/studio/log/task-<N>.md` at once, marked "in progress", and update it with every commit.

## While you work

- **Where you work:**
  - Only in your slot folder, on its branch. Never check out another branch, merge, or touch the main repo folder or other slots.
  - Only in the files your task owns. List files (`features.ts`, `nav.ts`, `scripts/shoot/studio.ts`) get one line per feature.
  - Don't edit the design kit (`src/pages/studio/ui/`), `core.ts`, `studio.css`, `frame.css`, entity files or test helpers unless your prompt says you own them. Wrap or add instead, and log anything you had to touch.
- **Rules and data:**
  - Use the `core.ts` rules for clients, contacts, projects, stages and items (section 14).
  - The demo's records have fixed ids that stay the same after a reset, for example `cli_demo_saffron`, `pro_demo_saffron_web` and `con_demo_saffron_1`. Use them in screenshot paths.
- **Tests:**
  - Write the tests first: `test/studio/<area>.test.ts`, with helpers from `test/studio/helpers.ts` and `test/studio/portal-helpers.ts`.
  - Portal routes go into the security crawler in `test/studio/portal-security.test.ts`, with internal data marked `INTERNAL-ONLY`. Extend it with your feature's paths and records.
  - Check with `cd os && npm run check && npx vitest run`.
  - One failure isn't ours: `jewellery-marketing.test.ts` › "honours STOP at once…" fails between 00:00 and 05:30 IST. Jewellery OS stores a date in UTC, and it's logged for the owner. Ignore that one failure and don't fix it. Every other test must pass.
- **UI checks:**
  1. Start the demo on your slot's port, with the lock in section 3.
  2. If it shows yesterday's data, reset it as owner: Settings → Demo → reset.
  3. Take screenshots, desktop and `--phone`, with `--only=` set to your pages, and look at them.
  4. Fix sideways scrolling, console errors, failed calls, and anything that doesn't match section 11 or the owner's page rules.
  5. Stop your dev server before you report.
- **Commits:** `git add <explicit paths>` then `git commit -m "Studio OS task <N>: <plain summary>"`. Never `git add -A` or `git add .`, never push, never touch Cloudflare, no new packages, nothing under `web/`, and no changes to the other six products.

## Report back (200 words or fewer)

- What works
- What's not done
- Test counts
- Commit hashes
- Decisions the owner should review
