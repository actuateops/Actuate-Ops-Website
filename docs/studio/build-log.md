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
## Task 2: the product skeleton (main worktree, studio-os)
Started 22:03, finished 22:24. Status: done.
- Built:
  - **The pack**, in `os/shared/products/studio/`:
    - `index.ts`: the definition from section 6, with all 17 modules (fixed ids), the three roles with their access maps, the demo brand, `agency` as the business noun, the `replies` workflow and no website lead kinds;
    - `nav.ts`: Today, Billing, WhatsApp, Needs a person and Settings, one line each, with the final order in its comment;
    - `templates.ts`: `handover` and `bill`, using `{agency}`;
    - `entities/index.ts`: joins twelve area files (`clients.ts` to `settings.ts`). Each file has an empty `<AREA>_ENTITIES` list and an empty `<AREA>_PROTECTED` map, so task 3 fills them without touching `index.ts`. The pack's `entities` is `invoice`, `payment`, then every Studio record (none yet).
  - **The server side**, in `os/worker/products/studio/`:
    - `kit.ts`: the StudioFeature type from section 7;
    - `features.ts`: an empty `STUDIO_FEATURES`;
    - `core.ts`: empty for now;
    - `today.ts`: `GET /api/studio/today`;
    - `index.ts`: `studioServer`. Today sits at the root of the team API. `joined()` puts each feature's `api` at `/api/studio/<id>/` and its `portal` at `/api/public/studio/portal/<id>/` (mounted as `publicRoutes`, so they answer only on Studio OS installs). It also joins the features' settings, jobs, actions, hooks and search, and runs their seeds after the base seed.
  - **Today's API** gives counts only, and only for the person's role:
    - open "Needs a person" items the role can open (`openCounts`, the same count as the menu);
    - WhatsApp chats with unread messages (the menu badge's count);
    - for roles with Billing: open invoices, what's left on them, today's payments and the last 7 days'.
    - Each part is `null` for a role without its module.
  - **The app side**, in `os/src/pages/studio/`:
    - `kit.ts`: the StudioUi and PortalPage types;
    - `features.ts`: an empty `STUDIO_UI`;
    - `product.tsx`: `studioUi`, with Today behind the dashboard guard, then each feature's routes, settings tabs, help, exports, imports, links and AI task names joined on;
    - `Today.tsx`: the title, then "<date>: what's waiting for your team right now", then the counts as stat cards. When nothing is waiting it shows an empty state instead: what will show there, a demo-only hint to try the WhatsApp simulator, and an "Open WhatsApp" button ("Open Billing" for a role without WhatsApp).
  - **Registration and the demo install:**
    - Studio OS is in the four registries;
    - `data-product` is on `.shell`;
    - `package.json` has `dev:studio` (port 5187) and the new description;
    - `scripts/shoot/studio.ts`: port 5187, the owner role, Today and the four basic pages, one line each;
    - `clients/demo-studio/wrangler.jsonc`: demo-ca's, with database id `00000000-0000-4000-8000-000000005701`, bucket `os-demo-studio-files` and PRODUCT `studio`;
    - a local `clients/demo-studio/.dev.vars` with a fresh `LINK_SECRET` (`openssl rand -hex 32`). The root `.gitignore` ignores it (`.dev.vars`), and it isn't committed.
- **Name check** (task 3 relies on this). I searched the shared code for each of the 15 record names in quotes, and for entity comparisons, routes, settings tabs and CSS classes. The shared code is `os/worker/*.ts` (except CA's, Dental's and Event OS's own files there), `worker/seed/`, `shared/*.ts`, `shared/entities/`, `shared/clinic/`, `src/app`, `src/components`, `src/lib`, `src/pages/shared`, `src/pages/public`, `src/pages/clinic` and `src/site`.
  - `client` is already CA OS's record, and `proposal` is Event OS's.
    - On Studio installs, Studio's own definitions win: `entityOf("studio", …)`, and `defOf` through the database's bound product, which `worker/index.ts` sets on every request and cron run.
    - Lookups made without a product get CA's or Event OS's: `ENTITIES[name]`, `PROTECTED[name]`, `defOf(name)` without a database, and `entity(name)` in the app before boot sets the product. Studio code must always go through `entityOf`/`protectedOf` with `"studio"`, or the bound database.
  - `src/pages/shared/Import.tsx` adds a GSTIN column to any import of a record named `client`, and saves it as `gstins: [{ gstin, trade_name, filing: "monthly" }]` (CA OS's shape). A Studio client import (task 20) would show that column. If Studio's `client` keeps a plain `gstin` field, the column does nothing useful; the fix would be shared code, so that's a question for then.
  - `src/pages/public/ProposalView.tsx` is Event OS's page at `/p/proposal/:token`. It reads `entity("proposal")`'s `event_type` options with non-null assertions. It can't load data on a Studio install (its API answers on Event OS only), but Studio's proposals must not reuse that page or that path.
  - Nothing in the shared code handles `contact`, `project`, `stage`, `item`, `thread`, `post`, `asset`, `report`, `ticket`, `meeting`, `playbook`, `notification` or `timelog` as record names. `item` appears only as a column key in a width rule (`fields.tsx`), and `contact` only as a widget id on the website's customer page. All the record names in section 8 can be used as they are.
  - Names to avoid:
    - record kinds `misc`, `brand` and `conversation` (file access treats them specially in `worker/index.ts`), and the shared ones (`invoice`, `payment`, `task` and the clinic core's);
    - app paths `/messages` (the WhatsApp inbox, so Client messages needs another path), `/queue`, `/billing`, `/settings` and `/import`;
    - Settings tab ids `brand`, `business`, `team`, `website`, `modules`, `assistant`, `messages`, `jobs`, `data`, `demo` and `activity`;
    - public paths `/p/portal/` (CA OS's upload portal) and `/p/proposal/` (Event OS);
    - CSS classes in the shared `app.css`: `.thread` and `.thread__*` (the WhatsApp inbox), `.portal__files` and `.portal__pick` (CA OS's upload portal) and `.proposal-hero*` (Event OS). The website's `site.css` also has `.board*` and `.contact-rows*`, but it loads only with the website.
- Tests:
  - New: `test/studio/today.test.ts` (4 tests). A new demo starts at zero. One simulated WhatsApp message shows as one waiting, the same as `/api/counts`. Account managers get money; team members get `billing: null`. Signed out gets a 401.
  - `products.test.ts` now covers studio: it boots, every role signs in, its Today and the shared pages answer, and other products' APIs are 404 on it. `/api/studio/today` is 404 on the other six.
  - Full run 25 files / 388 tests passed (baseline 24/381); check passed.
- Screens:
  - `npm run dev:studio`, then `npm run shoot -- studio` and `npm run shoot -- studio --phone`: Today, Needs a person, WhatsApp, Billing and Settings, desktop and phone. No sideways scrolling, no console errors, no failed API calls.
  - I also checked Today with one simulated WhatsApp message: four cards on desktop, two by two on a phone, matching the menu badges. Then I reset the local demo (Settings → Demo's reset, brand kept) and took Today again, so the saved shots show the empty state.
  - `/site` renders the website's shared parts on Studio OS.
  - Nothing needed fixing.
  - For other agents: the first `--phone` run hung, and the tool's time limit stopped it. The dev server, started as a job of the same shell, stopped with it. Starting the server with `< /dev/null` and `disown`, and running the shoot in the background with its log polled, worked every time after that.
- Shared changes:
  - `shared/products/index.ts`, `worker/products/index.ts`, `src/products.ts`, `scripts/shoot/index.ts`: Studio OS added at the end of each list;
  - `test/products.test.ts`: `"studio"` added to the list of ids;
  - `package.json`: `dev:studio` and the description (no dependency changes);
  - `src/app/Layout.tsx`: `data-product={p.id}` on `.shell`. No style uses it yet, so every product looks the same.
- Decisions to review:
  - Until task 3's `seed.ts`, the demo uses the platform's default seed: one person per role, named Neelesh Jain, "Actuate account manager" and "Actuate team member". Task 3 adds Riya Sharma and Kabir Rao.
  - Today counts what the menu counts: "Needs a person" items the role can open, and chats with unread messages. It doesn't use `basicToday`'s total of every open item and its sum of unread messages. That way a team member is never told about items tied to modules they can't open, and the numbers match the menu badges.
  - Bills aren't tied to the client record yet: `billing.party` is unset, so a name is typed. There's no `client` record on Studio installs until task 3, and task 15 sets it.
  - Global search looks only in invoices for now. Features add their kinds before it.
  - Settings → Modules lists every module in section 6, as the brief says, including ones with no page yet. Task 25 removes those that weren't built.
  - The `replies` workflow says that nothing goes out on its own yet: every message waits for a person, with a holding reply drafted. Task 22 changes that wording with its pipeline.
  - The shoot's `importEntity` is `client`. It's used only for a new local install's set-up shots, and works once task 20 adds the client import.
  - `products.test.ts`'s first test is still titled "are the six products", because the brief allows only the id list to change.
- Questions for the morning:
  - Studio OS has no website entry: adding one means changing `src/site/products.ts`, which isn't one of the shared files this run may change. So a Studio install's `/site` shows the shared screens only, and that includes a "Your page" tile, although Studio's clients use the portal, not customer pages. Should Studio OS get its own website entry, or should the shared website hide "Your page" for products without customer pages?
- Not done: nothing from task 2.


## Run notes (orchestrator)
- 23:03 to 00:03: wave 1 (tasks 5, 9, 8b) ran in parallel. Agents are stopped at 60 minutes, and all three were stopped before committing. Their work passed check and tests, so it was committed as checkpoints and merged at 02:35. From then on, agents follow `docs/studio/agent-guide.md` and commit early.
- 1 January, 02:33: one test, `jewellery-marketing.test.ts` › "honours STOP at once…", fails between 00:00 and 05:30 IST on untouched code too. Jewellery OS stores the STOP date as the UTC date, not the date in the install's time zone. This is a question for the morning; Jewellery OS isn't changed tonight.
- 02:45: the owner added the full service list, onboarding Apex Sport Surfaces and any other useful product (brief, section 15).
