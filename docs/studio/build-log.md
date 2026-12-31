# Studio OS: build log

The overnight build of Studio OS, following `docs/studio/plan.md`. Each task adds its own section below; nobody rewrites another's.

Run started 31 December 2026, 21:17 IST, on branch `studio-os` (from `main` at `3feff8f`). Nothing is pushed or deployed: the user reviews the branch in the morning and pushes himself.

## Task 1: safe start (orchestrator, studio-os)
Started 21:17, finished 21:45. Status: done.
- Built:
  - branch `studio-os`;
  - `npm ci` in `os/` (node_modules was missing; no packages changed);
  - this log and the brief (`docs/studio/plan.md`).
- Baseline before any change:
  - `npm run check` passed (about 18 s);
  - `npx vitest run` passed: 24 files, 381 tests (about 11 s);
  - `npm run build` passed (demo-dental).
- Screens: CA demo baseline in `os/shots/baseline-ca/` (Today, Clients, a client, Billing, Settings, the client upload portal; desktop). The CA shoot needs public links, so the CA demo got a local `clients/demo-ca/.dev.vars` with a `LINK_SECRET` (git-ignored, not committed). Without one, the CA finder fails on `portal.link`. This was already the case before the run.
- Shared changes: none.
- Decisions to review:
  - The demo brand is "Actuate Ops", as approved. The platform's demo strip and sign-in page call every demo business "made-up", so on this demo they say "a made-up agency". Fixing that means changing shared wording for all products, which needs your approval.
  - Parallel work runs in three git worktrees beside the repo (`/Users/nejain/Documents/GitHub/aos-wt/a`, `b` and `c`), each on its own `studio/<task>` branch. They are merged into `studio-os`, and the worktrees are removed at the end.
