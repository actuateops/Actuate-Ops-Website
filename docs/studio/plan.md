# Studio OS: the brief for the overnight build

Approved by Neelesh Jain (CTO, Actuate Ops) on 31 December 2026 at 21:30 IST. He is away until the morning and asked for as much as possible, built to a high standard. Every agent on this run reads this whole file before starting, then `docs/studio/build-log.md`.

**The orchestrator** is the agent running the night: it hands out tasks and merges branches. **You** are an agent doing one task.

## 1. What we're building

**Studio OS** is a seventh product on the Actuate Ops platform in `os/`: the system an agency uses to run client work, with a portal for its clients. Actuate Ops will run it for itself. Its first real client will be a company whose website, branding, SEO, digital marketing, CRM and later an AI OS Actuate Ops is taking over. That client's name and details must never appear in code, demo data, tests or screenshots.

- **Team side** (the back office; team members sign in with an emailed code): a Clients board; project boards in the style of monday.com with Table, Kanban, Timeline and Calendar views; an item side panel with updates; service playbooks and a new-client wizard; client messages in threads; a files library; approvals with versions; requests; an access checklist; notifications; invoices and monthly retainers; monthly reports; support requests; meetings and decisions; a dashboard and My work; search, import, export and help; a weekly client update; WhatsApp messages copied into threads; proposals; time and margin.
- **Client side** (the portal at `/p/studio`): each client contact gets a private link that signs them in on that device. They see only their own company's shared work. They can approve or ask for changes, upload files, write in threads, answer requests, mark access as given, see invoices and reports, raise support requests and confirm meeting notes.

## 2. Hard rules

Never:
- push, pull or fetch, or change git remotes (the user pushes himself, from his own app);
- run anything that reaches Cloudflare: no `wrangler deploy`, `wrangler login`, `wrangler secret`, `wrangler r2`, `wrangler d1 … --remote`, no Cloudflare MCP tools, never `OS_REMOTE=1`. Local `vite` dev servers are fine;
- make live AI calls (`AI_LIVE` stays `"0"`) or send real email or WhatsApp messages;
- change anything under `web/` or outside this repo (apart from the worktree folders in section 3);
- change how the other six products look or behave;
- add, remove or upgrade npm packages (`package.json` dependencies and `package-lock.json` stay as they are);
- use `git add -A`, `git add .`, `git commit -a`, `git reset --hard`, `git clean`, `git stash`, `git rebase`, any `--force`, or delete files you didn't create in this run;
- commit `.dev.vars`, `.wrangler/`, `dist/`, `shots/` or `node_modules/`;
- put real client data anywhere: demo clients are made-up businesses unrelated to sports flooring, with `.example` email addresses;
- add password fields, or ask clients for passwords, anywhere;
- show numbers the data doesn't give (no invented stats, reviews or testimonials).

Shared code (outside the Studio OS folders) may change only as listed here. Each change must keep every existing test passing unchanged, must not change other products, and must be listed under "Shared changes" in the build log:
- the product registries: `shared/products/index.ts`, `worker/products/index.ts`, `src/products.ts`, `scripts/shoot/index.ts`;
- `test/products.test.ts`: add `"studio"` to the list of product ids, nothing else;
- `package.json`: the `dev:studio` script and the description;
- `src/app/Layout.tsx`: a `data-product` attribute on the `.shell` element;
- `worker/files.ts` and `worker/products.ts`: an optional per-product list of extra file types (task 11);
- `scripts/shoot.ts` and `scripts/shoot/kit.ts`: additive options only, if a task truly needs them;
- `os/README.md` and `os/DEPLOY.md` (task 25).

Anything else shared: find a way inside Studio OS. If there's none, write it under "Questions for the morning" and skip that part.

## 3. How the run is organised

- **Integration branch:** `studio-os`, in the main worktree `/Users/nejain/Documents/GitHub/Actuate-Ops-Website`. Only the orchestrator merges into it. Tasks 2 and 25 run there directly.
- **Parallel slots:** up to three agents work at once, each in its own git worktree on its own branch `studio/<task>`, made from `studio-os` by the orchestrator:

  | Slot | Folder | Dev server port |
  |---|---|---|
  | a | `/Users/nejain/Documents/GitHub/aos-wt/a` | 5191 |
  | b | `/Users/nejain/Documents/GitHub/aos-wt/b` | 5192 |
  | c | `/Users/nejain/Documents/GitHub/aos-wt/c` | 5193 |
| d | `/Users/nejain/Documents/GitHub/aos-wt/d` | 5194 |

  Work only in your own folder and commit only on your own branch. Never check out another branch, merge, or touch another slot. `os/node_modules` and `os/clients/demo-studio/.dev.vars` (a local `LINK_SECRET`) are already there.
- **Other agents work at the same time** on other parts of Studio OS. Stay inside the files your task owns (section 7). Never edit a file another feature owns. Shared Studio files (`core.ts`, `studio.css`, the `ui/` kit, entity files) change only for a real bug, minimally, noted in the build log.
- **Dev servers:** start one only for UI checks, on your slot's port, and stop it when done. Two starting at the same moment can clash, so take the lock while yours starts:

  ```sh
  cd <your folder>/os
  find /tmp -maxdepth 1 -name aos-dev.lock -mmin +3 -exec rmdir {} \; 2>/dev/null
  until mkdir /tmp/aos-dev.lock 2>/dev/null; do sleep 3; done
  OS_CLIENT=demo-studio nohup npx vite --port <port> --strictPort > /tmp/aos-dev-<slot>.log 2>&1 & echo $! > /tmp/aos-dev-<slot>.pid
  for i in $(seq 1 60); do curl -sf -o /dev/null http://localhost:<port>/api/boot && break; sleep 1; done
  rmdir /tmp/aos-dev.lock
  ```

  Stop it with `kill $(cat /tmp/aos-dev-<slot>.pid)`. Screenshots: `npm run shoot -- studio http://localhost:<port> [--only=a,b] [--phone]` (Chrome's debugging port follows the dev server port, so slots don't clash). Then open the PNGs in `os/shots/` with the file reader and look at them.
- **The main worktree's demo** runs on 5187 (`npm run dev:studio`).
- Merge conflicts are expected only in list files (feature lists, nav, routes, screenshot pages); the orchestrator resolves them.

## 4. The task loop

1. Run `date` and note the time. A task gets about 50 minutes. At 60 minutes, finish what works, commit it and report.
2. Read the parts of this brief your task needs, the build log, and `git log --oneline -15`.
3. Write the tests first: API tests in `test/studio/<area>.test.ts` using `test/harness.ts`, and unit tests for pure logic. The harness keeps one cookie per `browser(env)`, so use a separate browser for each person (a team member, each client contact).
4. Build until they pass.
5. Check: `cd os && npm run check && npx vitest run`. Both must pass, including every test that was there before.
6. For UI: run the demo (section 3), take desktop and phone screenshots of every page you touched, look at them, and fix what's wrong: sideways scrolling, console errors, failed API calls, anything that looks broken or unfinished next to section 11.
7. Write your log in `docs/studio/log/task-<N>.md` (section 13).
8. Commit only your own files, by path: `git add <paths>` then `git commit -m "Studio OS task <N>: <what it adds, in plain words>"`. Commit at every working point; several commits per task are fine.
9. Report back in 200 words or fewer: what works, test counts, commits, decisions, anything not done.

When something blocks you: commit the part that works, restore only your own unfinished files, write the problem under "Questions for the morning", and carry on with the rest of the task. Don't stop to ask: nobody is there. When the brief doesn't decide something, choose what's closest to it and list the choice under "Decisions to review".

Every commit leaves a working product: no page, menu item or button for something that doesn't work yet.

## 5. Codebase map

Read what your task needs. Paths are under `os/`.

- `README.md`: the platform, and "Adding a product".
- **Product pack:** `shared/products/kit.ts` (ProductPack, ProductDef, ModuleDef, RoleDef, NavItem, `T()`, COMMON, COMMON_NAV, OWNER_ROLE). Example: `shared/products/ca/index.ts`, `shared/products/ca/templates.ts`.
- **Records:** `shared/schema.ts` (FieldDef, EntityDef, `opts()`, cleanRecord), `shared/entities.ts` (entityOf, entitiesIn, protectedOf). Examples: `shared/products/ca/entities.ts`, `shared/products/jewellery/erp.ts`. Storage and helpers: `worker/db.ts` (createRec, updateRec, getRec, mustGet, listRecs, listAll, deleteRec, audit). Generic API with hooks, redaction and protected fields: `worker/records.ts`.
- **Server product:** `worker/products.ts` (ServerProduct, JobDef, SettingDef, mountGuarded, serverOf, defaultSeed). `worker/products/jewellery/index.ts` with `worker/products/jewellery/erp/kit.ts` and `erp/index.ts` is **the feature-module pattern Studio OS copies** (`joined()`).
- **Access:** `worker/context.ts` (me, need, needAdmin, can, product), `shared/products.ts` (accessTo). Access is per module; there is no per-record scoping, which is why the portal has its own API.
- **Signed links and rate limits:** `worker/guards.ts` (linkToken, readToken, expiringToken, readExpiring, readLink, rateLimit, clientIp).
- **Link-only pages to learn from:** `worker/products/ca/public.ts` (client upload portal), `worker/products/jewellery/public.ts` with `work.ts` sendDesign/decideDesign (approval with versions; a stale version gets 409; files served only on the token), `worker/products/events/public.ts` (proposal accepted with a typed name), `src/pages/public/Shell.tsx` (PublicShell, usePublic), `src/pages/jewellery/ApprovalView.tsx`, `src/pages/public/PortalView.tsx`.
- **Files:** `worker/files.ts` (saveFile, fileResponse, fileRow, attachFile; 15 MB; allowed types); file routes in `worker/index.ts`.
- **Billing:** `worker/billing.ts` (invoiceLink, invoiceView, issueInvoice, recordPayment), `shared/invoice.ts`; `UiProduct.billing.party`.
- **"Needs a person" and WhatsApp:** `worker/messaging.ts` (queueItem, resolveQueue, conversationFor, addMessage, sendNow, say, modeFor, respond), `worker/queue.ts`, `worker/inbox.ts`, `worker/assistant.ts`.
- **Email:** `env.MAIL.send({...})`, used today only by `sendCode` in `worker/auth.ts`.
- **Jobs and settings:** `JobDef` and `SettingDef` in `worker/products.ts`; examples in `worker/products/jewellery/jobs.ts` and `worker/products/jewellery/index.ts`.
- **Demo seed:** `worker/seed/index.ts` (resetDemo), `worker/seed/kit.ts` (seedUsers), `worker/products/jewellery/seed.ts`.
- **App:** `src/app/registry.ts` (UiProduct), `src/app/page.tsx` (`page()`), `src/app/router.tsx`, `src/app/Layout.tsx`, `src/app/boot.tsx` (useBoot, useCan, useProduct), `src/lib/api.ts`, `src/lib/data.ts` (useApi). UI kit: `src/components/ui.tsx`, `Dialog.tsx`, `fields.tsx`, `EntityForm.tsx`, `Toast.tsx`, `Charts.tsx`, `Icons.tsx`. Tokens: `src/styles/app.css`. Feature modules in the app: `src/pages/jewellery/erp/kit.ts` and `index.ts`.
- **Tests:** `test/harness.ts` (makeEnv, browser, `as(role)`, settle), `test/d1.ts`; examples `test/jewellery.test.ts`, `test/ca.test.ts`, `test/products.test.ts`. Baseline: 24 files, 381 tests, about 11 s; `npm run check` about 18 s.
- **Screenshots:** `scripts/shoot.ts`, `scripts/shoot/kit.ts`, `scripts/shoot/jewellery.ts`.

Gotchas: D1 binds at most 100 values per query (use `json_each` for long lists). React effects calling `scrollIntoView` need braces (it returns a Promise in Chrome). Sub-apps mounted with `mountGuarded` (all `/api/public` routes) must use plain routes, not middleware, so checks go inside each handler. Money is whole paise. Dates are `YYYY-MM-DD` in the install's time zone (`todayOf(env)`). Public links need `LINK_SECRET`, which the local `.dev.vars` provides.

## 6. Product definition

- `id: "studio"`, name **Studio OS**, tagline "Client work, approvals and a client portal for an agency."
- `customer: { entity: "client", one: "client", many: "clients" }`; `business: { noun: "agency", full: "agency" }`. Messages use the `{agency}` placeholder.
- `demo: { name: "Actuate Ops", short: "Actuate", colour: "#1f2f52", city: "Bengaluru", owner: "Neelesh Jain" }`. The other demo team members have made-up names: Riya Sharma (Account manager) and Kabir Rao (Team member). The platform's demo strip calls the demo business "made-up"; that sentence is shared code we don't change (it's listed as a decision to review).
- **Modules** (the ids are fixed):

  | id | Label | Covers | Core |
  |---|---|---|---|
  | `dashboard` | Today | Today and My work | yes |
  | `clients` | Clients | clients, contacts, the notification log | yes |
  | `projects` | Projects | projects, stages, items | yes |
  | `threads` | Client messages | threads and posts | |
  | `approvals` | Approvals | deliverables and requests | |
  | `files` | Files | the files library | |
  | `access` | Access | the access checklist | |
  | `reporting` | Monthly reports | reports | |
  | `support` | Support | support requests | |
  | `meetings` | Meetings | meetings, decisions, action items | |
  | `proposals` | Proposals | proposals | |
  | `time` | Time | time logs and margin | |
  | `billing`, `messages`, `queue`, `team`, `settings` | from COMMON | | |

- **Roles:** `owner` "Owner" (admin, `"all"`); `manager` "Account manager" (edit on every module except team and settings); `member` "Team member" (edit on dashboard, projects, threads, approvals, files, access, reporting, support, meetings, time, queue and messages; view on clients; no billing, no proposals).
- Money fields (project fees, time costs, margin) carry `module: "billing"`, so team members never see them.
- **Menu:** each task adds its entry once its page works. Final order: Today, My work, Clients, Projects, Client messages, Approvals, Support, Meetings, Monthly reports, Proposals, Time, Billing, WhatsApp, Needs a person, Settings. Files, Access and Requests live on client and project pages, not in the menu.
- **WhatsApp templates** (`shared/products/studio/templates.ts`): `handover` and `bill` (shared code sends these), plus one per notification kind (task 14). Use the `{agency}` placeholder.
- **Workflows** (Settings → AI and WhatsApp): `replies` (WhatsApp replies), `client_notices` (task 14), `weekly_update` (task 21).
- **Demo clients** (all made up): Saffron Table (restaurant group, Pune: website, SEO, digital marketing), Indigo Loom (handloom fashion label, Jaipur: branding, website), Brightpath Learning (coaching institute, Bengaluru: CRM set-up, AI OS), Greenleaf Organics (organic grocery delivery, Hyderabad: digital marketing, paused). Two or three contacts each, `@<name>.example` emails, phones `+91 90000 300xx`. At least one contact per client can approve; at least one has no portal access.

## 7. Code layout and the feature contract

Studio OS copies Jewellery OS's ERP modules: every feature lives in its own files and joins the product through one line in a list. This is what lets several agents build at once.

```
shared/products/studio/
  index.ts            the pack (def, own, entities, protected, templates, workflows, leads)
  nav.ts              the menu: one line per feature
  colours.ts          the palette, status colours and contrast helpers (task 4a)
  playbooks.ts        default service playbooks (task 8a)
  templates.ts        WhatsApp templates
  entities/index.ts   joins the entity files below, and their protected fields
  entities/<area>.ts  clients.ts, projects.ts, threads.ts, files.ts, approvals.ts, access.ts,
                      reports.ts, support.ts, meetings.ts, proposals.ts, time.ts, settings.ts
worker/products/studio/
  index.ts            studioServer, joining STUDIO_FEATURES like jewellery's joined()
  kit.ts              the StudioFeature type
  features.ts         STUDIO_FEATURES: one line per feature
  core.ts             shared loaders and rules (clientOf, projectOf, progress), used by features
  notify.ts           notify(): writes the notification log (task 3); delivery (task 14)
  seed.ts             the base demo seed: team, business details, clients, contacts (task 3)
  portal/session.ts   portal links, the cookie, portalSession(c), portalJson() (task 9)
  portal/base.ts      enter, link, leave, me, home (task 9)
  portal/views.ts     allow-list views of shared records (task 9; features add their own views in their own files)
  features/<id>/      api.ts, portal.ts, seed.ts and logic for one feature
src/pages/studio/
  product.tsx         studioUi, joining STUDIO_UI
  kit.ts              the StudioUi type
  features.ts         STUDIO_UI: one line per feature
  ui/                 the design kit (task 4a): one component per file, ui/index.ts exports them
  studio.css          tokens and kit styles, scoped (task 4a)
  <feature>/          pages and the feature's own CSS file
  portal/             the portal app, shell and pages (task 9); portal/<feature>/ for each feature's pages
scripts/shoot/studio.ts   pages to screenshot: one line per page
test/studio/              one test file per feature, plus helpers.ts
clients/demo-studio/      wrangler.jsonc (committed) and .dev.vars (local only)
```

**Server feature** (`worker/products/studio/kit.ts`):

```ts
export interface StudioFeature {
  id: string;                         // "projects", "threads", ...
  api?: Hono<AppEnv>;                 // team API at /api/studio/<id>/...
  portal?: Hono<AppEnv>;              // portal API at /api/public/studio/portal/<id>/... (plain routes; call portalSession(c) in each)
  seed?: (env: Env) => Promise<void>; // demo data, run in list order after the base seed
  jobs?: JobDef[];
  hooks?: Record<string, Hooks>;      // rules for generic writes to its records
  settings?: SettingDef[];
  search?: string[];                  // record kinds global search looks in
  actions?: Record<string, ActionFn>;
}
```

`/api/studio/today` stays at the root of the team API (the products test needs it).

**App feature** (`src/pages/studio/kit.ts`): `{ id, routes?, settingsTabs?, help?, exports?, imports?, links?, aiTasks?, portal?: PortalPage[] }`, where a `PortalPage` is `{ path, element, tab?: { label, icon, order, more?: boolean } }` and adds a page and, optionally, a tab to the portal. The portal is one public route, `/p/studio/*`, with its own nested routes.

Each feature owns its entity file, `features/<id>/` folders on both sides, its portal folder, its CSS file and its test file. List files (`features.ts`, `nav.ts`, `scripts/shoot/studio.ts`) get one line per feature.

## 8. Data model

Task 3 defines every record kind below in the entity files (generic records, so no database migration), with statuses, `promote` (parent, ref, day, start, end) and protected fields. Later tasks may add fields to their own entity file. A field marked **(p)** is protected: only product code sets it, never a generic write. Internal fields (notes, internal flags, fees) never reach the portal.

- **client** (module `clients`): name; status (lead, onboarding, active, paused, left); industry; city; website; email and phone (for bills); gstin; address; manager (user); colour (a group colour, for its avatar); notes (internal); portal_welcome (shown in the portal).
- **contact** (`clients`, parent client): client_id; name; title; email; phone; can_approve (boolean); portal (boolean, "Can use the portal"); notify (email, whatsapp, none); digest (instant, daily); status (active, removed); portal_key **(p, hidden)**; last_seen **(p)**.
- **project** (`projects`, parent client): client_id; name; service (website, branding, seo, marketing, crm, ai_os, other); billing (one_time, monthly); status (planning, active, waiting, on_hold, done, cancelled); start; due; fee (money, `module: "billing"`); lead (user); summary (shared); internal_note; progress **(p)** (0 to 100, from its items); playbook **(p)**; last_invoiced **(p)** (`YYYY-MM`).
- **stage** (`projects`, parent project): project_id; name; colour (group colour); order; client_visible (boolean, default true). The board's groups.
- **item** (`projects`, parent project, ref stage): project_id; stage_id; title; status (not_started, working, stuck, waiting_client, review, done); priority (low, medium, high, critical); owner (user); start; due; show_client (boolean, default false); description (shared when show_client); internal_note; order; done_at **(p)**. The board's rows.
- **deliverable** (`approvals`, parent project): project_id; item_id; title; kind (design, copy, document, video, other); description; state **(p)** (draft, waiting, changes, approved); versions **(p)** `[{ n, files: [fileId], note, sent_at, sent_by, sent_to: [contactId] }]`; decisions **(p)** `[{ version, decision, contact_id, name, note, at }]`; approved_at **(p)**; approved_name **(p)**; internal_note.
- **request** (`approvals`, parent project): project_id; title; details; due; status (open, answered, done); answer **(p)**; answered_by **(p)**; answered_at **(p)**; files **(p)**; internal_note. "Needs from you."
- **access** (`access`, parent client): client_id; project_id; system (search_console, registrar, dns, email, gbp, analytics, meta, whatsapp, hosting, ads, other); what; how (the steps to give it); status (needed, asked, given, checked, not_needed); given_at **(p)**; given_note **(p)**; checked_by **(p)**; internal_note. No password fields, ever.
- **thread** (`threads`, parent client): client_id; project_id; item_id; ticket_id; subject; kind (client, internal, item); channel (portal, whatsapp); status (open, closed); last_at **(p)**; last_text **(p)**; team_unread **(p)**; reads **(p)** `{ "u:<userId>": iso, "c:<contactId>": iso }`.
- **post** (`threads`, parent thread): thread_id; body; author_kind (team, client, system) **(p)**; author_id **(p)**; author_name **(p)**; internal (boolean: a team-only note in a client thread) **(p)**; files **(p)**; mentions **(p)**.
- **asset** (`files`, parent client): client_id; project_id; name; folder (brand, photos, documents, deliverables, reports, other); file_id **(p)**; type **(p)**; size **(p)**; shared (boolean: the client sees it); uploaded_by_kind **(p)**; uploaded_by_name **(p)**; note.
- **report** (`reporting`, parent project): project_id; month (`YYYY-MM`); title; done ("What we did"); numbers `[{ label, value, note }]` (entered by hand); next ("Next month"); files **(p)**; status (draft, published); published_at **(p)**; acks **(p)** `[{ contact_id, name, at, comment }]`; internal_note.
- **ticket** (`support`, parent client): number (auto, prefix `SR-`); client_id; project_id; title; kind (change, problem, question); priority (low, normal, high, urgent); details; status (new, in_progress, waiting_client, resolved, closed); opened_by_kind, opened_by_id, opened_by_name **(p)**; target_reply_at **(p)**; first_reply_at **(p)**; resolved_at **(p)**; thread_id **(p)**.
- **meeting** (`meetings`, parent client): client_id; project_id; title; at (datetime); attendees; notes; decisions `[text]`; actions `[{ text, owner, due, item_id }]`; shared (boolean); confirmations **(p)** `[{ contact_id, name, at }]`; internal_note.
- **playbook** (`settings`): service; name; about; billing; stages, deliverables, requests, access (json, in the shape of `playbooks.ts`). A saved playbook replaces the built-in one for its service.
- **notification** (`clients`, parent client): client_id; contact_id; channel (email, whatsapp); kind; subject; body; link; entity; entity_id; status (queued, waiting, sent, simulated, failed, skipped); sent_at; error; batch. All **(p)**: only product code writes it.
- **timelog** (`time`, parent project): project_id; item_id; user; date; minutes; note; billable.
- **proposal** (`proposals`, parent client): number (auto, prefix `PR-`); client_id; title; intro; phases `[{ name, service, billing, playbook, lines: [{ desc, qty, price }] }]`; valid_until; status (draft, sent, accepted, declined, expired); accepted **(p)** `{ contact_id, name, at }`.
- Shared kinds used as they are: **invoice** and **payment** (billed to the client record).

Statuses carry the colour names from section 11, not the platform's tones.

## 9. The client portal

**Getting in.** The standard "magic link", with the token out of the address bar after the first visit.
- The link is `<origin>/p/studio/link/<token>`, with `token = expiringToken(env, "studio-link", contactId, 14, contact.portal_key)`: it works for 14 days.
- `POST /api/public/studio/portal/enter { token }` checks the token, that the contact is active and has portal access, and that their client hasn't left. It sets the cookie, records `last_seen`, writes an audit entry, and the page replaces its address with `/p/studio`.
- The cookie `os_portal` holds `expiringToken(env, "studio-session", contactId, 30, contact.portal_key)`: HttpOnly, SameSite=Lax, `Path=/api/public/studio`, Secure on https, 30 days, renewed when under 15 days are left.
- **Cancel access** (team) gives the contact a new `portal_key`, so every link and sign-in of that one person stops at once. Removing the contact, setting `portal` off, or the client leaving does the same.
- `POST /portal/link { email }` lets a person ask for a new link: rate-limited per address and per email; the same answer whether or not the email is known; the link goes out as a notification (on demo installs it's also returned, like the platform's `/api/public/me/link`).
- `POST /portal/leave` signs out.
- Signed out or cancelled: the API answers 401 `{ code: "signed_out" }`, and the page explains plainly and offers "Email me a new link".

**Every portal request:**
- `portalSession(c)` reads the cookie, checks it against the contact's current key, and loads the contact and client.
- Every query filters by that client. Every record fetched by id is checked against that client and its visibility; anything else is a 404, never a 403.
- Answers are built by allow-list views (`portal/views.ts` and each feature's own), never by spreading `rec.data`.
- Answers carry `Cache-Control: no-store`, `Referrer-Policy: no-referrer` and `X-Robots-Tag: noindex` (helper `portalJson()`).
- Files are served only at `/api/public/studio/portal/files/:id`, and only when the file belongs to a record this client may see: a shared asset, a deliverable version that was sent, a non-internal post in a client thread, a request, a published report, their own ticket.
- Rate limits per contact: posts and uploads 60 an hour, decisions 20 an hour. Uploads follow the file rules; at most 20 files at once.
- Writes record the contact (id and name) as the author; approvals also keep the typed name, time and version.

**What clients see:**
- their client record (name, welcome text), their own contacts' names, and our team's names on their projects;
- projects (without fee or internal notes), visible stages, items with `show_client` (without `internal_note`);
- client threads (without internal posts);
- shared files, sent deliverables, requests, access items, issued invoices (with the platform's invoice link), published reports, their tickets, shared meetings, sent proposals.

**View as client** lets the team see exactly what a contact sees. On `/p/studio/preview/<contactId>`, the portal app sends the header `X-Studio-Preview: <contactId>`. With a team session that can view clients, `portalSession` builds the same session read-only, and every write answers 403 "This is a preview". The page shows a "Preview of what <name> sees" bar.

**Security tests** (`test/studio/portal-security.test.ts`, started in task 9; each feature adds its routes):
- Two clients, each with contacts. The test adds internal data marked `INTERNAL-ONLY` to every kind of record: notes, internal items, internal posts, unshared assets, drafts, fees.
- It calls every portal GET route as one client's contact and checks that no answer contains `INTERNAL-ONLY`, another client's names or ids, or a fee.
- It fetches the other client's record ids directly and expects 404.
- It checks that cancelled keys, removed contacts, a left client, expired tokens and preview writes are all refused, and that the cookie flags are right.

## 10. Notifications

- **Task 3** writes `notify(env, { client_id, to: "all" | "approvers" | contactIds, kind, subject, text, link?, entity?, entity_id? })`. It writes one `notification` record per contact (`queued`, or `skipped` when the contact chose none or has no address) and returns them. Features call it from the start. Nothing is sent until task 14.
- **Task 14** adds delivery:
  - email through `env.MAIL` and WhatsApp through the platform's templates;
  - both simulated on demo installs and wherever `MAIL` or WhatsApp isn't set up: the log says "simulated" and nothing leaves the machine;
  - each contact's channel and instant-or-daily choice, with a daily digest;
  - the `client_notices` workflow mode (assisted by default: a person approves in "Needs a person"; "auto" sends on its own);
  - the log page on the client page.
- Kinds: portal_link, approval_needed, request, reply, report_ready, invoice, ticket_update, meeting_shared, weekly_update, proposal.

## 11. Design: monday.com's ideas, our own build

The user likes monday.com's UI and wants Studio OS to be as good. We take monday's patterns, not its brand: no logo, illustrations, icon set or pixel copies, and no `@vibe/core` package (decided: a large dependency that would fight the platform's white-label theming).

**Scope.** Every style lives in `src/pages/studio/studio.css` and feature CSS files, under `.shell[data-product="studio"]` (the back office) and `.portal` (the client portal). The other products must look exactly the same.

**Look.**
- **Font:** Figtree, self-hosted from `public/fonts/figtree.woff2`, licence in `public/fonts/figtree-OFL.txt` (the folder's existing pattern). Download the latin variable woff2 from Google Fonts' CSS API (`https://fonts.googleapis.com/css2?family=Figtree:wght@300..900`, with a modern browser user agent) and the licence from `https://raw.githubusercontent.com/google/fonts/main/ofl/figtree/OFL.txt`. If either fails, use the system font stack.
- **Surfaces:** background `#f6f7fb`, cards and boards white, borders `#d0d4e4`, grid lines `#e6e9ef`, text `#323338`, secondary text `#676879`, row hover `#f5f6f8`, selected row `#e5f0ff`.
- **Primary actions** use the install's brand colour (`--brand`), so the product stays white-label. Radius 8 px for cards and 4 px for buttons and cells. Soft shadows only on floating things (menus, the side panel, the bulk bar).
- **Sizes:** text 14 px, line height 1.45, page titles 24 to 28 px bold, generous white space.

**Status colours.** Cells are filled with colour and centred text, with a text colour that passes 4.5:1. monday's brightest colours fail with white text, so use deeper shades with white text, or dark text (`#323338` or darker) on light ones. Task 4a's test checks every pair. Suggested starting points:

| Name | Fill | Text | Used for |
|---|---|---|---|
| grey | `#c4c4c4` | dark | Not started, Draft, Lead |
| orange | `#fdab3d` | dark | Working on it, Asked, On hold |
| red | `#c9304a` | white | Stuck, Changes asked, Urgent |
| purple | `#7c3aed` | white | Waiting on client, Waiting for approval |
| blue | `#0062cc` | white | In review, Onboarding, Given, Sent |
| green | `#00854d` | white | Done, Active, Approved, Checked, Published |
| dark | `#4b5563` | white | Left, Closed, Cancelled |

Priorities: Low `#579bfc` (dark text), Medium `#5559df`, High `#401694`, Critical `#333333` with a warning icon (all white text). Stage (group) colours are bright strips (blue `#579bfc`, purple `#a25ddc`, green `#00c875`, orange `#fdab3d`, red `#e2445c`, teal `#00a9c8`, pink `#e44bb0`, navy `#225091`, brown `#9d6b4f`, grey `#9aa0a6`), each with a darker text shade for the group's title that passes 4.5:1 on white. A colour is never the only signal: every status shows its words.

**Patterns.**
- **Board page:** breadcrumb (Clients › Saffron Table › Website), title and one-line description, then view tabs with icons (Table, Kanban, Timeline, Calendar), then a toolbar: New item (primary), search, person filter, status filter, "Hide done".
- **Group:**
  - a 6 px colour strip down the left; a header with a collapse chevron, the title in its colour and an item count;
  - a sticky column header and a sticky first column;
  - 36 to 40 px rows; filled status cells; owner avatars;
  - dates in red with a flag when overdue and not done;
  - a timeline pill (the done part in the group colour, the rest grey, "3 – 17 Jan");
  - a "+ Add item" row; a summary row with a status bar showing each status's share (with a hover card of counts).
- **Editing in place:** click a status cell to get a picker of coloured buttons; click a person to pick from the team; dates open a date input. Changes show at once, roll back with a toast if the save fails, and are kept in the audit trail.
- **Selection:** row checkboxes bring up a floating bar at the bottom ("2 selected · Status · Owner · Move to stage · Delete · ×").
- **Side panel:** slides in from the right (600 px; full screen on phones). Item title editable, status, owner and dates, tabs Updates, Files, Activity.
- **Kanban:** a column per status with a coloured header and count; cards with title, owner, due date and stage; drag between columns, with a "Move to" menu for keyboard users.
- **Timeline:** rows grouped by stage, bars coloured by status, a red line for today, week or month zoom.
- **Calendar:** a month grid with items on their due dates, coloured by status.
- **Dashboards:** white widget cards in a grid: numbers with what they count, status bars, lists, and charts from `src/components/Charts.tsx`.
- **Phones:** boards become stacked cards per group (title, status pill, owner, due). Nothing scrolls sideways.
- **Motion:** quick (150 to 200 ms) ease-out for panels and menus; none under `prefers-reduced-motion`.
- **Loading:** skeleton rows, not spinners in the middle of the page.

**The user's page rules (all pages, team and portal):**
- every page has a title and a one-line explanation of what it's for;
- main actions sit at the top; extras go under a "More details" disclosure;
- buttons say what happens ("Send for approval", "Copy portal link", "Approve this version"), never "Submit", and never change size or move things while busy;
- controls with lasting effects get a visible line saying why and when to use them ("Cancel access: this person's links and sign-ins stop working at once"), tied with `aria-describedby`;
- empty states say what to do next and offer the button;
- people always know where they are: active menu item, breadcrumbs, "Step 2 of 4" in wizards, progress shown;
- status colours have a legend; charts have area fills, axes, a hover card and an expand button;
- stat grids never leave one card alone on a row;
- numbers come only from the data;
- the portal explains itself: what's here, how to reply, our promised reply time, and that only invited people see it.

**Accessibility (WCAG 2.2 AA):**
- everything works with a keyboard, with focus always visible;
- board cells use a roving tabindex, so arrow keys move between them, Enter edits and Escape closes;
- pickers and menus have proper roles and labels;
- dialogs trap focus;
- hit areas are at least 24 px;
- `prefers-reduced-motion` is respected.

## 12. Tasks

Ordered by priority. The orchestrator assigns tasks to slots. Each task lists what it builds, the tests that prove it, and what to screenshot.

### Task 2: the product skeleton (main worktree, alone)
- The pack with the full module list, roles, the Today menu entry, demo brand, `handover` and `bill` templates and the `replies` workflow. Entity files exist with `index.ts` joining them (empty lists for now) and the pack's `entities` lists `invoice` and `payment`.
- `worker/products/studio/`: `index.ts` (joins STUDIO_FEATURES as jewellery joins ERP_MODULES), `kit.ts`, `features.ts` (empty list), `core.ts` (empty for now), `today.ts` with `GET /today` returning counts the data gives.
- `src/pages/studio/`: `product.tsx` (joins STUDIO_UI), `kit.ts`, `features.ts`, and a Today page with its explanation line.
- Registration in all four registries.
- `clients/demo-studio/wrangler.jsonc` (copy demo-ca's; fake database id `00000000-0000-4000-8000-000000005701`, bucket `os-demo-studio-files`).
- `.dev.vars` with a fresh `LINK_SECRET` (local only, never committed).
- `dev:studio` on port 5187.
- `scripts/shoot/studio.ts` (port 5187, role `owner`, today plus the basic pages).
- The products test id list.
- `data-product` in `Layout.tsx`.
- Check: grep shared worker and app code for special handling of the record names `client`, `contact`, `project`, `item`, `proposal`, `report` and similar before task 3 uses them, and note what you find in the build log.
- Tests: the products test passes for studio (boots, every role signs in, `/api/studio/today` is 404 on other installs).
- Screens: `npm run dev:studio`, Today as owner, desktop and phone.

### Task 3: records and demo data (slot)
- Every entity in section 8, with statuses (colour names), options, `promote`, titles, protected fields and hooks:
  - a new contact gets a `portal_key`;
  - project `progress` is recalculated when its items change (share of items done, ignoring none);
  - item `done_at` is set when status becomes done;
  - generic writes can't set protected fields;
  - deleting a client is refused while it has projects.
- `core.ts` loaders and `notify.ts` (section 10).
- `seed.ts`: the team (owner, manager, member), business details for bills, the four demo clients, their contacts, and for each client one to three projects with stages and items in every status. Dates are relative to today, some overdue, some due this week. Mix shared and internal items.
- Tests: create, read, change and delete per role (a member can't see fees or edit clients); protected fields; progress; the demo seed loads with users for every role.

### Task 4a: the design kit (slot)
- `studio.css` scope and tokens; Figtree; restyle the platform's frame inside the studio scope only (sidebar, top bar, buttons, inputs, cards) toward section 11.
- `shared/products/studio/colours.ts` and a unit test that every fill/text pair and every group title colour passes 4.5:1.
- Components in `ui/`, one per file:
  - StatusPill with its picker; PeopleCell (avatar stack, picker); DateCell (overdue); TimelineCell; PriorityCell;
  - StatusBar (the summary battery); GroupHeader; ViewTabs; Toolbar;
  - BoardTable (groups, sticky header and first column, roving-tabindex keyboard movement, add-item row, selection);
  - BulkBar; SidePanel (focus trap, reduced motion); Legend; EmptyState; Skeleton; Breadcrumbs; WidgetCard.
  - Typed props; no data fetching inside the kit.
- A design kit page at `/kit` (not in the menu) showing every component with sample data, for review.
- Tests: unit tests for status counts and shares, overdue rules, timeline maths.
- Screens: `/kit` desktop and phone.

### Task 8a: service playbooks (slot)
- `shared/products/studio/playbooks.ts`: typed default playbooks for website, branding, SEO (monthly), digital marketing (monthly), CRM set-up, AI OS rollout and other. Each has stages with colours, items (title, start offset and length in days, show to client, priority), deliverables, requests to the client, and access needed with plain step-by-step "how to give us access" text.
  - Website follows the proposal phases: Kick-off, Content check, Design, Build and test, Launch, Aftercare.
  - AI OS follows Actuate Ops' way: Audit, Test on past work, Shadow mode, Assisted, Live.
  - Access steps never ask for passwords: they ask for a user to be added, or for read-only access.
- A pure `planFromPlaybook(playbook, start)` returning the stages, items with dates, deliverables, requests and access items to create.
- Tests: every playbook is valid (unique names, known colours and systems, no password wording); dates are worked out right.

### Task 4b + 5: Clients board and project board (slot)
- **Clients page:** a board grouped by client status. Columns: account manager, services (from projects), progress, next due date, waiting on (us or client), unread client messages (shown once threads exist; leave the column out until then), contacts with portal access. Status changes in place.
- **Client page:** a header with the client, then tabs: Projects (cards with progress and stage), Contacts (add, edit, remove), Details. Later tasks add Messages, Files, Access, Billing, Notifications tabs through the app feature list.
- **Projects page:** a board of all projects grouped by status.
- **Project page, Table view:**
  - stages as groups with everything in section 11;
  - edit status, owner, dates, priority and "Show to client" in place;
  - add items; select several rows for bulk actions;
  - filter by person and status, search, hide done;
  - keyboard movement between cells.
- Team API under `/api/studio/projects/...` (board data in one call, item edits, bulk edits, stage add, rename and reorder) and `/api/studio/clients/...` (board, client page, contacts).
- Tests: board data, item changes update progress, bulk edits, permissions.
- Screens: clients, client, projects, project, each desktop and phone.

### Task 9: the client portal foundation (slot)
Build everything in section 9: links, cookie, session, preview, views, `portalJson`.
- **Team side:** contact actions "Copy portal link", "Send portal link" (a `portal_link` notification) and "Cancel access", each with its explanation line; "View as client".
- **Portal app** (`/p/studio/*`):
  - a phone-first shell in the agency's brand: header with logo and name, tabs from the portal page list (bottom tab bar on phones, top tabs on desktop), and an always-visible "Message us" action once threads exist;
  - **Home:** a greeting, "Needs you" (fed by features: each adds its own items through a small registry), project cards with progress and current stage, and recent shared updates;
  - **Projects:** a read-only board and timeline of shared items;
  - the signed-out page with "Email me a new link";
  - a "How this portal works" help panel.
- The security test file (section 9).
- Screens: the portal home, a project and the signed-out page, desktop and phone (the shoot finder gets a link from the team API, then visits it first).

### Task 8b: new-client wizard and playbook settings (slot)
- "Add a client" opens a wizard, Step 1 of 4 to Step 4 of 4:
  1. Company: name, industry, city, website, account manager.
  2. People: contacts, with who can approve and who uses the portal.
  3. Services: pick playbooks, with a start date, billing and fee for each.
  4. Check and create.
- `POST /api/studio/onboard` validates everything and creates the client, contacts, projects, stages, items, deliverables, requests and access items in one go from `planFromPlaybook`.
- Settings → Playbooks: view the built-in playbooks, save an edited copy, go back to the built-in one.
- Tests: onboarding creates exactly the expected records; bad input is refused with the field named; saved playbooks are used.
- Screens: each wizard step, the playbooks tab.

### Task 6 + 7: side panel and the other views (slot)
- The item side panel (section 11):
  - **Updates:** internal team discussion on the item, with @mentions of team members and attached files; stored as posts in a `kind: "item"` thread.
  - **Files.**
  - **Activity:** from the audit trail.
- Kanban, Timeline and Calendar as tabs on the project page, with native drag and drop (no library).
- Tests: posting updates, mentions, activity; unit tests for the timeline layout and calendar grid.
- Screens: the panel open, each view, desktop and phone.

### Task 10: client messages (slot)
- Threads per client, optionally about a project or item. Both sides can start a topic and reply, with files.
- **Team:** an inbox (Client messages in the menu) and a Messages tab on the client page; internal notes inside a client thread; "Seen by"; unread counts.
- A client post makes a "Needs a person" item and raises the unread count; a team reply makes a `reply` notification.
- **Portal:** a Messages tab with topics, replies, files and "Start a new topic", and the "Message us" action.
- Tests: client posts reach the team; internal notes never reach the portal; unread counts; isolation (add to the security tests).
- Screens: inbox, a thread, portal messages, desktop and phone.

### Task 11 + 12: files and approvals (slot)
- **Files library** per client (folders Brand, Photos, Documents, Deliverables, Reports, Other):
  - both sides upload; the team decides what is shared;
  - a Files tab on the client page and in the portal.
  - Extra types for Studio OS only, through an optional per-product list in `worker/files.ts`: SVG (always downloaded, never shown inline), PPTX, AI, PSD, EPS and MP4 within the size limit.
- **Approvals:**
  - deliverables with versions (files and a note); "Send for approval" to contacts who can approve (an `approval_needed` notification);
  - the portal's approval page: image and PDF viewer, approve with a typed name, or ask for changes with a note; a stale version gets 409;
  - version history; a "Needs a person" item for the team; an Approvals page in the menu (waiting, changes asked, approved).
- Tests: other products still refuse the new types; portal file isolation; approval rules as in Jewellery OS; only contacts who can approve can approve.
- Screens: files tab, portal files, approvals page, portal approval, desktop and phone.

### Task 13: requests and access (slot)
- **Requests** ("Needs from you"): the team asks; the client answers with text and files in the portal; the team marks done. Each request feeds the portal's "Needs you" list.
- **Access checklist** per client:
  - each item shows the system, what we need and the step-by-step "how to give us access" text;
  - statuses: needed, asked, given, checked;
  - the client marks "I've given access" with a note; the team checks it;
  - a clear "Never send us passwords" line in the portal.
- Tests: both sides' status changes; isolation.
- Screens: the project's Requests and the client's Access tabs, the portal pages.

### Task 14: notifications (slot)
Delivery as in section 10:
- the digest job;
- each contact's preferences (also editable by the contact in the portal: "How we contact you");
- the Notifications tab on the client page;
- the templates for each kind.

Tests: triggers, digest, preferences, simulation (nothing calls `MAIL` on demo installs), approval mode.

### Task 15 + 16: invoices, retainers and monthly reports (slot)
- **Invoices:** billed to the client record (`billing.party: "client"`).
  - A Billing tab on the client page, and portal Invoices with the platform's invoice link and UPI.
  - A monthly job drafts an invoice for each active monthly project with a fee, once per month (`last_invoiced`), and adds a "Needs a person" item to check and issue it.
- **Monthly reports:**
  - write a report (what we did, numbers entered by hand, next month, files); publish to the portal (a `report_ready` notification);
  - the client marks it read or comments (the comment goes into a thread);
  - Monthly reports in the menu.
- Tests: the portal shows only that client's issued invoices; the job runs once a month; drafts stay hidden.

### Task 17: support requests (slot)
- **Portal:** a form (change, problem or question; priority; details; files) and the client's list of requests.
- **Team:** a Support board grouped by status, a target reply time per priority (from settings), and the conversation as a thread.
- Tests: opening, isolation, status changes, reply time.

### Task 18: meetings and decisions (slot)
- A meeting log: notes, decisions and action items, where actions become board items.
- Share with the client (a `meeting_shared` notification); the client confirms "Yes, this is what we agreed", which records the contact and time.
- Tests: confirmation; action items become items; unshared meetings stay hidden.

### Task 19: dashboard and My work (slot)
- **Today:** widgets for waiting on the client, approvals waiting, overdue items, unread client messages, invoices due, workload by person, projects by status. Each comes only from the data, each links through.
- **My work:** the signed-in person's items grouped by Past due, Today, This week, Next week, Later, with status changes in place.
- Tests: the totals.

### Task 20: search, import and export, settings, help (slot)
- Global search covers clients, contacts, projects, items and threads.
- Clients and contacts import from CSV and export to CSV.
- Settings → Studio: the portal welcome text, promised reply time ("We reply within one working day"), support reply targets, default account manager.
- Help entries for every page.

### Task 21: weekly client update (slot)
A weekly draft per active client, made by rules from the board:
- what was done this week, what's next, and what's waiting on the client;
- AI may reword it later, when AI is on;
- the team edits and approves it in "Needs a person";
- once approved, it's posted to the client's thread and sent as a `weekly_update` notification.

### Task 22: WhatsApp into threads (slot)
- Studio OS's WhatsApp pipeline: a message from a known contact's number is copied into their client's WhatsApp thread (`channel: "whatsapp"`) and makes a "Needs a person" item.
- An unknown number goes to a person, as today.
- Tests with the simulator.

### Task 23: proposals (slot)
- Proposals with phases and price lines, sent to the portal.
- The client accepts with a typed name (the Event OS pattern), or declines.
- Accepting creates the projects from the playbooks.

### Task 24: time and margin (slot)
- Log time on items.
- Each project gets a margin card for owners and managers only: fee minus time at each person's cost rate, set in settings.
- The portal never shows any of it.

### Task 26: polish pass (slot, if time remains)
A fresh look at every page, desktop and phone, against section 11:
- spacing, alignment and empty states;
- keyboard use and focus;
- wording that tells people what to do.

Fix what's found, inside Studio OS only.

### Task 25: check, document and report (main worktree, last)
- Run the full check, tests and `OS_CLIENT=demo-studio npm run build`.
- Take screenshots of every page and portal page, desktop and phone. Compare the CA demo with `os/shots/baseline-ca/`.
- Do a keyboard and reduced-motion pass.
- Remove modules and menu entries for features that weren't built.
- Add a Studio OS section to `os/README.md`, and Studio templates and portal notes to `os/DEPLOY.md`.
- Write the real install's config with `npm run new-client -- actuateops --product=studio --brand="Actuate Ops" --owner=neelesh@actuateops.com --url=https://portal.actuateops.com --local`. It writes files only and never touches Cloudflare; commit the `wrangler.jsonc` only.
- Write `docs/studio/morning-report.md`, covering:
  - what was built and how to try it (links and steps);
  - test results;
  - decisions to review and questions;
  - what wasn't done;
  - next steps: going live, then onboarding the first real client with the Website and SEO playbooks.

## 13. The build log

From task 3 on, each task writes its log in its own file, `docs/studio/log/task-<N>.md` (for example `task-4a.md`), so parallel branches never clash. `docs/studio/build-log.md` holds tasks 1 and 2 and the run's overview. Read both before starting.

Shared words (services, access systems, priorities, status and group colour names) are in `shared/products/studio/vocab.ts`. Use them; don't redefine them.

```
## Task <N>: <title> (<slot>, <branch>)
Started <time>, finished <time>. Status: done | partly done | blocked.
- Built: ...
- Tests: <new tests>; full run <files>/<tests> passed; check passed.
- Screens: <pages shot, desktop and phone>; what was fixed after looking.
- Shared changes: ... (or none)
- Decisions to review: ...
- Questions for the morning: ...
- Not done: ...
```

## 14. Notes from earlier tasks (kept up to date by the orchestrator)

Read the task logs in `docs/studio/log/` for detail. What every later task must know:

- **Record rules live in one place.** `worker/products/studio/core.ts` has the loaders (`clientOf`, `contactOf`, `projectOf`, `stageOf`, `itemOf`, `contactsOf`, `projectsOf`, `stagesOf`, `itemsOf`, `byTitle`) and the rules (`createContact`, `updateContact`, `updateClient`, `removeClient`, `createStage`, `removeStage`, `createItem`, `updateItem`, `removeItem`, `removeProject`, `refreshProgress`, `newPortalKey`). Your routes must call these rules, never `createRec`/`updateRec` directly on those kinds, or progress, `done_at` and portal keys go wrong.
- **Hooks for a record kind live in one feature only.** `index.ts` joins hooks with `Object.assign`, so a second feature with hooks for the same kind would replace the first. The `records` feature (`features/records/`) owns the hooks for client, contact, project, stage and item. Your feature adds hooks only for its own kinds.
- **Status colours:** `statusColour(entity, value)` and `STATUS_COLOURS` from `shared/products/studio/entities/index.ts` give the colour name; `shared/products/studio/colours.ts` gives the hex fill and text.
- **The design kit** is `src/pages/studio/ui/` (import from `ui/index.ts`; see `/kit` and `designkit/`). Build every screen from it so the product looks like one thing. In parallel tasks don't edit kit files (only the wave's named owner may fix kit bugs); wrap a component in your feature folder if you need a variant. `frame.css` (fonts, tokens, frame look) loads with the app; `studio.css` loads with the kit.
- **Test helpers:** `test/studio/helpers.ts` has `studioEnv`, `signedIn(env, role)`, `team(env)`, `must`, `all`, and finders (`findClient`, `findContact`, `findProject`, `findStage`, `findItem`). Put new helpers in your own file.
- **Demo data:** `worker/products/studio/seed.ts` (`seedStudio`, `DEMO_TEAM` user ids). Your feature's own demo data goes in its own `seed` (run after the base seed), using the existing clients and projects by name.
- **Playbooks:** `shared/products/studio/playbooks.ts` (`PLAYBOOKS`, `playbookFor`, `planFromPlaybook`, `validatePlaybook`); the review page is `docs/studio/playbooks.md`.
- **Places on pages where features add parts** (`src/pages/studio/kit.ts`, rendered through `src/pages/studio/slots.ts`): `clientTabs` (client page), `projectTabs` (project page), `projectViews` (board views beside Table), `contactActions` (actions on each contact). The pages that render them must call the `slots.ts` functions.
- **Routes features agree on:**
  - Team side:
    - `/clients`: the Clients board;
    - `/clients/new`: the new-client wizard (task 8b);
    - `/clients/:id` and `/clients/:id/<tab>`: the client page;
    - `/projects`: all projects;
    - `/projects/:id`, `/projects/:id?view=<view>` and `/projects/:id/<tab>`: the project page;
    - `/kit`: the design kit.
  - Portal: `/p/studio/*`.
- **Built in wave 1 (tasks 5, 9 and 8b; see their logs):**
  - **Clients API** `/api/studio/clients`: `GET /`, `GET /:id`, `PATCH /:id`, `POST /:id/contacts`, `PATCH /:id/contacts/:contact`, `DELETE /:id/contacts/:contact`.
  - **Projects API** `/api/studio/projects`:
    - `GET /`, `PATCH /:id`;
    - `GET /:id/board`: project, client, stages, items, people and the caller's rights, in one call;
    - items: `POST /:id/items`, `PATCH /:id/items/:item`, `DELETE /:id/items/:item`, `POST /:id/items/bulk`;
    - stages: `POST /:id/stages`, `PATCH /:id/stages/:stage`, `DELETE /:id/stages/:stage`, `POST /:id/stages/order`.
  - **App pages:**
    - `src/pages/studio/clients/`: ClientsPage, ClientPage with tabs, ContactsTab with `contactActions()`, DetailsTab;
    - `src/pages/studio/projects/`: ProjectsPage, ProjectPage with view tabs and `projectViews()` and `projectTabs()`, TableView, cells, and the board data hooks in `data.ts`, which your views should reuse.
  - **Portal (server):**
    - `worker/products/studio/portal/`: `session.ts` (`portalSession(c, { write })`, `portalJson`, `portalLimit`, `authorOf`, `portalAudit`, `noPreview`, `PORTAL_LIMITS`), `views.ts` (allow-list views), `base.ts` (`/enter`, `/link`, `/leave`, `/me`, `/home`, `/projects`, `/projects/:id`), and `files.ts` (`/files/:id`, served only when a feature's `portalFile` says yes).
    - Features feed the portal through `needsYou`, `homeUpdates` and `portalFile` on `StudioFeature` (`worker/products/studio/kit.ts`).
    - Team actions are at `/api/studio/portal/contacts/:id/(link|send|cancel)`.
  - **Portal (app):** `src/pages/studio/portal/` (PortalApp, Shell, Home, Projects, Project, SignedOut, Help, `api.ts`, `portal.css`). Features add pages and tabs through `portal` in their StudioUi.
  - **Portal test helpers:** `test/studio/portal-helpers.ts` (`portalAs`, `linkFor`, `enter`, `PORTAL_GETS`, `PORTAL_FOREIGN`, `addInternal`, `leaks`). Add your portal routes to `PORTAL_GETS` and `PORTAL_FOREIGN`, and your internal data to `addInternal`.
  - **Onboarding:** `POST /api/studio/onboard`, and playbooks at `GET /api/studio/onboard/playbooks`, `PUT` and `DELETE /api/studio/onboard/playbooks/:service`. Pages: the wizard at `/clients/new` (`src/pages/studio/onboard/`) and Settings → Playbooks (`src/pages/studio/playbooks/`).
- **How agents work from now on:** `docs/studio/agent-guide.md`. Agents are stopped at 60 minutes, so commit early.

## 15. Added by the owner at 02:45 on 1 January 2027

The owner added three things before going to sleep, and asked for everything that seems fit, to be checked in the morning:

1. **The full set of services** Actuate Ops will provide (task 27). Studio OS's service list must match the services on actuateops.com, plus the AI OS, each with a playbook.
2. **Onboarding the first real client, Apex Sport Surfaces, with every service we'll deliver to them** (task 28). The engagement is planned from the CEO meeting: how we start, what we deliver, in what order. Their data never goes into this repo's demo, seed, tests or screenshots. It lives in the client's own workspace (`/Users/nejain/Desktop/TJL/apex sport surfaces`) and is loaded into a local, real Actuate Ops install of Studio OS. Nothing is deployed.
3. **Any other product that would be useful:** Contractor OS (brief in `docs/contractor/plan.md`), for businesses that make and install, from enquiry to quotation, work order, factory, site and handover.

## 16. Built in wave 2 (tasks 6, 7, 10 and 27; see their logs)

- **Item side panel:** `src/pages/studio/projects/ItemPanel.tsx`. Open it with `useOpenItem()` from `projects/open.ts`, or link to `?item=<id>`. Item updates are at `/api/studio/updates/items/:id`, and their files stay team-only.
- **Client messages:**
  - Write every message through `worker/products/studio/features/threads/rules.ts`, so counts and notifications stay right.
  - Team API `/api/studio/threads`:
    - list with `?client=`;
    - start a topic with `{ client_id, subject, body, team_only? }`;
    - `GET /:id`;
    - `POST /:id/posts` takes a form with `body`, `internal` and `files`.
  - The portal's routes are at `/api/public/studio/portal/threads`.
  - The promised reply time is read from the `studio.reply_time` setting; task 20 saves it.
- **Board views:** `src/pages/studio/views/` holds Kanban, Timeline and Calendar.
- **Services:** 21 services in `shared/products/studio/vocab.ts`, in seven groups (`SERVICE_GROUPS`), each with its line from the website and a playbook. One onboarding call is limited to about 950 database queries, so large bundles must be split or batched (task 28).
- **Portal security crawl:** don't edit `test/studio/portal-helpers.ts`. Add your feature's file `test/studio/crawl/<feature>.ts`, exporting `crawl: CrawlPart`: `gets`, `foreign`, `ids`, `addInternal`. The crawler picks it up on its own.
