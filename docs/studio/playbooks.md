# Studio OS: service playbooks

Drafted by the agent overnight on 31 December 2026, for Neelesh to correct: wording, durations, what the client sees, and the access steps.

The 14 playbooks for the rest of the service list (Online store to Support) were added on 1 January 2027 (task 27). They are the agent's drafts too, for Neelesh to correct, and the menu names in their new access steps weren't checked against the products' help pages.

A playbook is what a new project of one service starts with: the board's stages and items, the deliverables the client approves, what we ask the client for, and the access we need. When the team adds a client and picks a service (task 8b), the project is created from its playbook. An edited copy saved in Settings replaces the built-in one for its service.

How to read this page:
- **Days** count from the project's start date, which is day 1. An item on days 2–4 starts on day 2 and is due on day 4. They are calendar days, weekends included.
- **Client sees: yes** means the item and its description show in the client's portal. Items marked no are for our team only.
- **Monthly playbooks** (SEO, AEO, Digital marketing, Content and copywriting, Local listings, Hosting and care, Security and backups, and Support) plan the set-up and the first month. Planning the months after that isn't built yet.
- **Order:** the playbooks follow the website's service groups (Build, Grow, Design, Data, Care), then the AI OS and Other, as in `os/shared/products/studio/vocab.ts`.
- **Access steps** never ask for a password: the client adds our team email (or, on Meta, our business) with a named role, or tells us what we need to know. The menu names in the first seven playbooks were checked against each product's help pages on 31 December 2026; the ones added for the new services (App Store Connect, Google Play Console, payment providers, marketplaces, CRMs and call tracking) weren't. Products rename their menus often, so please confirm them before a client sees them.
- The source is `os/shared/products/studio/playbooks/`, one file per service, with the shared access steps in `access.ts`. Corrections go there; this page was generated from it.

| Group | Playbook | Billing | Stages | Items | Planned length |
|---|---|---|---|---|---|
| Build | [Website](#website) | One-time | 6 | 29 | 62 days |
| Build | [Online store](#online-store) | One-time | 6 | 25 | 71 days |
| Build | [Web app or portal](#web-app-or-portal) | One-time | 5 | 24 | 73 days |
| Build | [Mobile app](#mobile-app) | One-time | 6 | 23 | 85 days |
| Build | [CRM set-up](#crm-set-up) | One-time | 5 | 17 | 59 days |
| Grow | [SEO](#seo) | Monthly | 2 | 15 | 52 days (set-up and the first month) |
| Grow | [AEO](#aeo) | Monthly | 2 | 16 | 52 days (set-up and the first month) |
| Grow | [Digital marketing](#digital-marketing) | Monthly | 5 | 16 | 52 days (set-up and the first month) |
| Grow | [Content and copywriting](#content-and-copywriting) | Monthly | 3 | 13 | 49 days (set-up and the first month) |
| Grow | [Local listings](#local-listings) | Monthly | 2 | 15 | 52 days (set-up and the first month) |
| Design | [Branding](#branding) | One-time | 4 | 16 | 39 days |
| Design | [UI and UX design](#ui-and-ux-design) | One-time | 5 | 17 | 49 days |
| Design | [Graphics and video](#graphics-and-video) | One-time | 5 | 14 | 30 days |
| Data | [Dashboards and reports](#dashboards-and-reports) | One-time | 5 | 16 | 67 days |
| Data | [Integrations](#integrations) | One-time | 5 | 15 | 64 days |
| Data | [Data clean-up and migration](#data-clean-up-and-migration) | One-time | 5 | 14 | 39 days |
| Care | [Hosting and care](#hosting-and-care) | Monthly | 2 | 11 | 47 days (set-up and the first month) |
| Care | [Security and backups](#security-and-backups) | Monthly | 2 | 14 | 49 days (set-up and the first month) |
| Care | [Support](#support) | Monthly | 2 | 8 | 35 days (set-up and the first month) |
| AI OS | [AI OS rollout](#ai-os-rollout) | One-time | 5 | 19 | 70 days |
| Other | [Other project](#other-project) | One-time | 3 | 7 | 21 days |

## Website

**One-time.** A new website, from kick-off to a month of aftercare. Launch is planned for the fifth week, if wording and photos come back on time.

### Stages and items

**1. Kick-off** (blue)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Kick-off call | 1 | yes | High | We agree the pages, the site's main goal, who approves the wording, and the dates in this plan. |
| Collect logo, photos and brand files | 2–5 | yes | High | Everything you send goes into your files library in the portal. |
| List the current site's pages | 2–4 | no | Medium | Every old address gets a new page to forward to, so search rankings and bookmarks survive the launch. |
| Set up Search Console on the current site | 2–4 | yes | Medium | Search Console is Google's free tool that shows how your site appears in search. We record where you stand before anything changes. |
| Agree the site map and page list | 4–5 | yes | High | The list of pages and what each one is for, for you to confirm. |

**2. Content check** (purple)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Draft page wording | 5–10 | yes | High | We draft the wording for every page from what you've told us, and mark anything we need you to check. |
| Missing photos and project details | 7–13 | yes | Medium | Anything still missing after kick-off, such as photos of recent work and a line on each. |
| Permission for client names, logos and reviews | 7–13 | yes | High | We show a client's name, logo or review only with your yes. |
| Your review of the wording | 11–14 | yes | High | You check facts, names and numbers, and mark what to change. |

**3. Design** (pink)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Home page design | 6–10 | yes | High | The look of the home page on a phone and on a laptop, sent to you for approval. |
| Inner page designs | 11–14 | yes | Medium | The main kinds of page, such as a service page and the contact page, in the approved style. |
| Changes from your feedback | 13–15 | yes | Medium | We make the changes you asked for and send the designs again. |
| Design approval | 16–17 | yes | High | You approve the designs, so the build can start. |

**4. Build and test** (orange)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Build the pages | 18–25 | yes | High | Every page built with the approved design and wording. |
| Contact form and enquiry emails | 22–24 | yes | High | Each enquiry from the form reaches your inbox. We send test enquiries to check. |
| Search basics on every page | 23–25 | no | Medium | Titles, descriptions, headings, image descriptions, and business details in the format search engines read. |
| Forwarding from old addresses | 25–26 | no | High | Every old page address forwards to its new page. |
| Test on phones and laptops | 26–28 | yes | High | Every page checked on common phones and browsers for speed, broken links and accessibility. |
| Preview for your review | 28–31 | yes | High | You click through the finished site on a private preview link and list anything to fix. |

**5. Launch** (green)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Final sign-off | 32 | yes | Critical | You approve the finished site for launch. |
| Record email settings before the switch | 32 | no | Critical | Copy every DNS record, especially the email ones, before changing anything, so email keeps working. |
| Switch the domain to the new site | 33 | yes | Critical | The new site goes live at your address. We keep a copy of the old site as a fallback. |
| Submit the new site to Google | 33 | no | High | Submit the sitemap in Search Console and check it for errors. |
| Launch-day checks | 33–34 | no | High | Forms, forwarding, HTTPS and email checked on the live site. |

**6. Aftercare** (teal)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Fix anything found after launch | 35–48 | yes | Medium | Small fixes to anything that isn't working as agreed. |
| Training on changes after launch | 37 | yes | Medium | A short session on how to ask for changes, and how to make small ones yourself if your site has an editor. |
| Search Console check | 42–43 | no | Medium | Check Google is picking up the new pages and old addresses forward without errors. |
| Handover: files, accounts and how-to | 47–49 | yes | High | Your site's files, a list of every account and who has access, and how to ask for changes. |
| One-month review | 61–62 | yes | Medium | We look at the first month together: what the visitor statistics show, enquiries from the site, and what to improve. |

### Deliverables

| Deliverable | Kind | Stage | Board item | Description |
|---|---|---|---|---|
| Site map and page list | Document | Kick-off | Agree the site map and page list |  |
| Page wording | Copy | Content check | Draft page wording | The wording for every page, for you to check facts and approve. |
| Home page design | Design | Design | Home page design |  |
| Inner page designs | Design | Design | Inner page designs |  |
| Final site sign-off | Other | Launch | Final sign-off | The finished site on its preview link, approved for launch. |
| Handover pack | Document | Aftercare | Handover: files, accounts and how-to |  |

### What we ask the client for

| Request | Due | Details |
|---|---|---|
| Who approves the wording | day 3 | The name of the one person who checks facts and approves the wording, and how they'd like us to reach them. |
| Logo files | day 4 | Your logo in the best format you have (SVG, AI, EPS, PDF or a large PNG), and any brand colours and fonts you use. |
| Business details for the site | day 6 | Your company's full name, address, phone, email, opening hours and social media links, as they should appear on the site. |
| Photos of recent work | day 8 | Your best recent photos, as large as you have them, with a line on each: what it shows and where. Tell us if a client mustn't be named. |
| Domain and email details | day 8 | Where your domain is registered, who provides your email, and who at your company looks after them. We check these before launch so your email keeps working. |
| Client names and reviews we may show | day 11 | Which client names, logos and reviews we may show on the site. We show none without your yes. |

### Access we need

**Google Search Console:** Full permission on your website's Search Console property, for our team email.

1. Open Google Search Console (search.google.com/search-console) and choose your website's property.
2. Click Settings, then Users and permissions. Only the property's owners see this page; if you can't find it, tell us who set up Search Console.
3. Click Add user and enter our team email.
4. Under Permission, choose Full, then click Add.
5. Not using Search Console yet? Tell us. Once we have DNS access we'll verify your domain and add your company's Google account as an owner.

**Domain registrar:** Shared access to your domain at its registrar, for our team email, without purchases or transfers.

1. Tell us where your domain is registered (for example GoDaddy, Namecheap or Hostinger). Not sure? Tell us the domain and we'll look it up.
2. Sign in there and open the page for sharing access. On GoDaddy it's Delegate Access, then Invite to Access. On Namecheap it's Domain List, then Manage next to the domain, then Sharing & Transfer, then Share Access. On Hostinger it's Account Sharing, in your profile menu.
3. Invite our team email. Choose access to the domain and its DNS only: no purchases and no transfers.
4. Tell us when you've sent the invite. You stay the owner and can remove our access at any time.

**DNS:** Edit access to your domain's DNS records, for our team email.

1. Tell us where your DNS is managed. It's usually your domain registrar; if your website uses Cloudflare, it's Cloudflare.
2. If it's your registrar, the access from the domain registrar step covers DNS too, so there's nothing more to do.
3. If it's Cloudflare: in the Cloudflare dashboard go to Members (under Manage Account) and click Invite members. Only a Super Administrator of your account can do this.
4. Enter our team email, choose your domain as the scope and Domain DNS as the role, click Create policy, then Invite members.
5. Before we change any record, we save a copy of every current record, so nothing (such as your email set-up) is lost.

**Email settings:** The name of your email provider, and a short screen-share if a setting must change. No user needed.

1. Tell us who provides your company email (for example Google Workspace, Microsoft 365, or your domain or hosting company).
2. We check your email records in DNS before we change anything, and send you a list of what we found.
3. If a setting must change at your email provider, we send you the exact steps, or join a short screen-share while you make the change.
4. We never need to read anyone's email, and we don't need a user on your email system.

**Website hosting:** An admin user on your current website's hosting or site builder, for our team email, to copy your pages and set up forwarding.

1. Tell us where your website is built or hosted (for example Wix, WordPress or a hosting company).
2. Open its settings for the people who can work on the site. On Wix it's Settings, then Roles & Permissions, then Invite People. On WordPress it's Users, then Add New User. On Hostinger it's Account Sharing, in your profile menu.
3. Invite our team email with an admin role. On WordPress, choose Administrator and tick Send User Notification, so we set up our own sign-in.
4. Tell us when it's done. You can remove our access whenever you like.

## Online store

**One-time.** An online store with a catalogue, cart, payments and delivery options, linked to your stock. The catalogue starts first, because products, prices and photos take longest. Launch is planned for the seventh week, once test orders and refunds work from start to finish.

### Stages and items

**1. Kick-off** (blue)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Kick-off call | 1 | yes | High | We agree what you'll sell online, where you deliver, how customers pay, who approves the store, and the dates in this plan. |
| Payment account in your name | 2–11 | yes | Critical | You open a payment account in your company's name with the provider we agree. The provider checks your documents first, so this starts now. |
| Agree the categories and pages | 3–5 | yes | High | The product categories, the main pages and how customers find a product, for you to confirm. |

**2. Catalogue** (purple)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Product sheet | 4–5 | yes | High | One sheet with a row per product: name, price, sizes or options, stock and photos. We send it to you to fill in. |
| Products, prices and stock from you | 6–15 | yes | High | You fill in the product sheet. We check the rows as they come in. |
| Product descriptions | 9–18 | yes | Medium | We write or tidy each product's description, for you to check prices and facts. |
| Product photos | 9–18 | yes | Medium | Your photos cropped and sized the same way, so the catalogue looks even. |

**3. Design** (pink)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Home and product page designs | 7–12 | yes | High | The home page, a category page and a product page, on a phone and a laptop, for your approval. |
| Cart and checkout design | 11–14 | yes | High | The cart and checkout, with as few steps as possible. |
| Design approval | 16–17 | yes | High | You approve the designs, so the build can start. |

**4. Build and test** (orange)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Build the store | 18–29 | yes | High | Pages, catalogue, search and filters built with the approved designs. |
| Payments, delivery charges and tax | 23–27 | yes | Critical | Checkout connected to your payment account, with your delivery areas, charges and tax settings. |
| Link stock to your records | 25–30 | yes | High | Stock comes from your shop or warehouse records, so the store only sells what you have. |
| Order emails and the orders screen | 28–31 | yes | Medium | Customers get an email for each order. Your team sees and updates orders on one screen. |
| Store policies | 28–30 | yes | High | Your delivery, returns, refund, terms and privacy pages, written from the rules you give us. |
| Test orders and refunds | 32–35 | yes | Critical | Test orders paid, sent and refunded from start to finish, on phones and laptops. |
| Preview for your review | 35–39 | yes | High | You place test orders on a private preview link and list anything to fix. |

**5. Launch** (green)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Final sign-off | 41 | yes | Critical | You approve the store for launch. |
| Switch payments to live | 42 | no | Critical | Payments moved from test to live, then one real order placed and refunded to check. |
| Store live on your domain | 42 | yes | Critical | The store goes live at your address, with forwarding from any old pages. |
| Launch-week checks | 42–48 | no | High | Orders, payments, stock and emails checked every day in the first week. |

**6. Training and aftercare** (teal)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Training for your team | 44–45 | yes | High | How to add products, change prices and stock, and handle orders and refunds. |
| Quick guide | 44–47 | yes | Medium | A short guide to everyday store tasks, for new staff too. |
| Fix anything found after launch | 43–63 | yes | Medium | Small fixes to anything that isn't working as agreed. |
| One-month review | 71 | yes | Medium | We look at the first month together: orders, carts left before paying, and what to improve. |

### Deliverables

| Deliverable | Kind | Stage | Board item | Description |
|---|---|---|---|---|
| Categories and pages | Document | Kick-off | Agree the categories and pages |  |
| Product descriptions | Copy | Catalogue | Product descriptions | Every product's description, for you to check prices and facts. |
| Home and product page designs | Design | Design | Home and product page designs |  |
| Cart and checkout design | Design | Design | Cart and checkout design |  |
| Store policies | Copy | Build and test | Store policies |  |
| Final store sign-off | Other | Launch | Final sign-off | The finished store on its preview link, approved for launch. |
| Quick guide | Document | Training and aftercare | Quick guide |  |

### What we ask the client for

| Request | Due | Details |
|---|---|---|
| Who approves the store | day 3 | The one person who checks prices and wording and approves the store, and how they'd like us to reach them. |
| A payment account in your company's name | day 8 | Open an account with the payment provider we agree, in your company's name, and tell us when it's approved. We'll help with the steps. |
| Your products, prices and stock | day 15 | The product sheet filled in: every product with its price, options and current stock. |
| Product photos | day 11 | The best photo you have of each product, as large as you have it, and any lifestyle photos. |
| Delivery and returns rules | day 11 | Where you deliver, what delivery costs, how long it takes, and your rules for returns and refunds. |
| Business details for orders | day 11 | Your company's full name, address and tax number, as they should appear on order emails and invoices. |

### Access we need

**Something else:** A team member on your payment provider's dashboard, for our team email, with a developer or view-only role (not an owner, and no payout rights).

1. Open a payment account in your company's name with the provider we agree (for example Razorpay, Cashfree or Stripe). The provider checks your company's documents first, so start early.
2. In its dashboard, open the settings for the team or users.
3. Invite our team email with the developer role, or view-only if there's no developer role.
4. Where the store needs a key from your account, you create it on a short screen-share with us and paste it into the store's settings yourself. Never send it by message or email.
5. Payouts go only to your bank account, and you can remove our access at any time.

**Domain registrar:** Shared access to your domain at its registrar, for our team email, without purchases or transfers.

1. Tell us where your domain is registered (for example GoDaddy, Namecheap or Hostinger). Not sure? Tell us the domain and we'll look it up.
2. Sign in there and open the page for sharing access. On GoDaddy it's Delegate Access, then Invite to Access. On Namecheap it's Domain List, then Manage next to the domain, then Sharing & Transfer, then Share Access. On Hostinger it's Account Sharing, in your profile menu.
3. Invite our team email. Choose access to the domain and its DNS only: no purchases and no transfers.
4. Tell us when you've sent the invite. You stay the owner and can remove our access at any time.

**DNS:** Edit access to your domain's DNS records, for our team email.

1. Tell us where your DNS is managed. It's usually your domain registrar; if your website uses Cloudflare, it's Cloudflare.
2. If it's your registrar, the access from the domain registrar step covers DNS too, so there's nothing more to do.
3. If it's Cloudflare: in the Cloudflare dashboard go to Members (under Manage Account) and click Invite members. Only a Super Administrator of your account can do this.
4. Enter our team email, choose your domain as the scope and Domain DNS as the role, click Create policy, then Invite members.
5. Before we change any record, we save a copy of every current record, so nothing (such as your email set-up) is lost.

**Email settings:** The name of your email provider, and a short screen-share if a setting must change. No user needed.

1. Tell us who provides your company email (for example Google Workspace, Microsoft 365, or your domain or hosting company).
2. We check your email records in DNS before we change anything, and send you a list of what we found.
3. If a setting must change at your email provider, we send you the exact steps, or join a short screen-share while you make the change.
4. We never need to read anyone's email, and we don't need a user on your email system.

**Something else:** A user on the system that holds your stock (for example your accounting software or shop system), for our team email, with read-only access where offered, so the store can read stock levels.

1. Tell us which tools hold this work today (for example your accounting software, a CRM, a shared sheet or a marketplace seller account).
2. In each tool, open the settings for users or team members.
3. Invite our team email with the same role your own staff use for this work, not an admin, unless we agree otherwise. Where a tool has a read-only role, choose that.
4. If a tool can't add users, export the data yourself and upload it in the portal instead.
5. Tell us when it's done. You can remove our access at any time.

## Web app or portal

**One-time.** A web app or portal built around how your business works, with sign-in and the right permissions for each kind of user. You try a clickable prototype before we build, see progress demos along the way, and test it with your team before it goes live.

### Stages and items

**1. Discovery** (blue)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Kick-off workshop | 1 | yes | High | We walk through the work the app should handle, who does it today, and what gets in the way. |
| Map the tasks the app should handle | 2–6 | yes | High | Every task, who does it and what they need to see, for you to check. |
| Users and roles | 4–6 | yes | High | The kinds of people who'll use the app, and what each may see and change. |
| Data and connections | 4–8 | yes | Medium | What the app keeps, where it comes from, and which of your tools it must talk to. |
| Agree the first release | 9–10 | yes | High | The features in the first release and what waits for later, for you to approve. |

**2. Prototype** (purple)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Clickable prototype | 11–17 | yes | High | The main screens linked together, so you can click through the tasks before anything is built. |
| Try it with your team | 18–20 | yes | High | A few of the people who'll use the app try the prototype while we watch and take notes. |
| Changes from what we learned | 20–22 | yes | Medium | We change the prototype where people got stuck. |
| Prototype approval | 23–24 | yes | High | You approve the prototype, so the build can start. |

**3. Build** (orange)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Sign-in and roles | 25–31 | yes | High | Each person signs in with their own account and sees what their role allows. |
| Main features | 27–50 | yes | High | The tasks in the first release, built screen by screen. |
| Automated tests | 27–50 | no | Medium | Tests that run on every change, so new work doesn't break what already works. |
| First progress demo | 38 | yes | Medium | We show you what's built so far on a test copy. |
| Admin screens | 39–46 | yes | Medium | Screens for your team to manage users, settings and records. |
| Connections to your tools | 39–47 | yes | High | The app reads and writes the agreed data in your other tools, tested with sample records. |
| Second progress demo | 51 | yes | Medium | The first release, nearly complete, on a test copy. |

**4. Test** (teal)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Security and permission checks | 52–55 | yes | Critical | We check each role sees only what it should, and the app's security basics. |
| Testing with your team | 55–61 | yes | High | Your team uses the app on a test copy with sample data and lists anything to fix. |
| Fixes from testing | 59–64 | yes | High | We fix what testing found and tell you when each fix is ready to check. |

**5. Launch** (green)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Final sign-off | 65 | yes | Critical | You approve the app for launch. |
| Go-live | 66 | yes | Critical | The app goes live at its address, with your real data. |
| Launch-week checks | 66–72 | no | High | Errors, sign-ins and speed checked every day in the first week. |
| Training | 67–68 | yes | High | Short sessions for each role on the live app. |
| Handover notes and next features | 69–73 | yes | Medium | How the app is built and run, every account and who has access, and a plan for the next features. |

### Deliverables

| Deliverable | Kind | Stage | Board item | Description |
|---|---|---|---|---|
| Task map | Document | Discovery | Map the tasks the app should handle |  |
| First release | Document | Discovery | Agree the first release | The features in the first release, and what waits for later. |
| Clickable prototype | Design | Prototype | Clickable prototype |  |
| Final app sign-off | Other | Launch | Final sign-off | The tested app on its test copy, approved for launch. |
| Handover notes | Document | Launch | Handover notes and next features |  |

### What we ask the client for

| Request | Due | Details |
|---|---|---|
| Who decides on the app | day 3 | One person who decides on features and approves the prototype and the launch. |
| Who will use it | day 4 | The kinds of people who'll use the app (staff, customers, partners), roughly how many of each, and what each must and mustn't see. |
| How the work is done today | day 6 | Sheets, forms, emails or screenshots of how this work is done now, as they are. |
| Rules and exceptions | day 8 | The rules the app must follow, and the unusual cases your team handles by hand. |
| Testers on your side | day 15 | A few people who'll try the prototype and test the app before launch, and when they're free. |

### Access we need

**DNS:** Edit access to your domain's DNS records, for our team email.

1. Tell us where your DNS is managed. It's usually your domain registrar; if your website uses Cloudflare, it's Cloudflare.
2. If it's your registrar, the access from the domain registrar step covers DNS too, so there's nothing more to do.
3. If it's Cloudflare: in the Cloudflare dashboard go to Members (under Manage Account) and click Invite members. Only a Super Administrator of your account can do this.
4. Enter our team email, choose your domain as the scope and Domain DNS as the role, click Create policy, then Invite members.
5. Before we change any record, we save a copy of every current record, so nothing (such as your email set-up) is lost.

**Something else:** A user on each tool the app must connect to, for our team email, with the same role your staff use, so we can build and test the connections.

1. Tell us which tools hold this work today (for example your accounting software, a CRM, a shared sheet or a marketplace seller account).
2. In each tool, open the settings for users or team members.
3. Invite our team email with the same role your own staff use for this work, not an admin, unless we agree otherwise. Where a tool has a read-only role, choose that.
4. If a tool can't add users, export the data yourself and upload it in the portal instead.
5. Tell us when it's done. You can remove our access at any time.

## Mobile app

**One-time.** Native iPhone and Android apps, from first sketches to the App Store and Google Play. Your team tests the app on their own phones before it's sent to the stores, and the stores' own review comes before release.

### Stages and items

**1. Discovery** (blue)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Kick-off call | 1 | yes | High | We agree what the app is for, who uses it, the features of the first version, and the dates in this plan. |
| Developer accounts in your name | 2–15 | yes | Critical | Apple and Google developer accounts opened in your company's name. Both check the company first, so this starts now. |
| Sketch the main screens | 2–7 | yes | High | Rough sketches of the main screens and how they link, for you to comment on. |
| Agree the first version | 8–9 | yes | High | The features in the first version and what waits for later, for you to approve. |

**2. Prototype** (purple)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Clickable prototype | 10–16 | yes | High | The main screens linked together, to try on a phone before anything is built. |
| Try it with your team | 17–19 | yes | High | A few people try the prototype while we watch and take notes. |
| Prototype approval | 20–21 | yes | High | You approve the prototype, so the build can start. |

**3. Build** (orange)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| App structure and sign-in | 22–29 | yes | High | Sign-in and the app's basic structure, on iPhone and Android. |
| Main features | 25–48 | yes | High | The features of the first version, built screen by screen. |
| Automated tests | 25–50 | no | Medium | Tests that run on every change, so new work doesn't break what already works. |
| Notifications | 41–45 | yes | Medium | The notifications we agreed, with a way for each person to turn them off. |

**4. Test on real phones** (teal)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Test versions for your team | 51–60 | yes | High | Test versions sent to your team's phones through Apple's TestFlight and Google Play's internal testing. |
| Checks on older and smaller phones | 53–58 | no | Medium | The app checked on older and smaller phones, with large text and screen readers. |
| Fixes from testing | 56–63 | yes | High | We fix what testing found and send a new test version. |

**5. Store listings** (pink)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Store listing text and screenshots | 57–62 | yes | High | The app's name, description and screenshots for each store, for your approval. |
| Privacy details for the stores | 59–62 | yes | High | The stores ask what data the app collects and why. We fill this in from how the app works, for you to confirm. |
| Final sign-off | 63 | yes | Critical | You approve the app to be sent to the stores. |
| Send to the App Store and Google Play | 64 | yes | Critical | Both versions sent to the stores for their review. |
| Store review | 64–70 | yes | High | Apple and Google review each app. We answer their questions and make any changes they ask for. |

**6. Release** (green)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Release in the stores | 71 | yes | Critical | The app goes live in both stores on the day we agree. |
| Release-week checks | 71–77 | no | High | Crash reports, store reviews and sign-ins checked every day. |
| Handover and update plan | 75–78 | yes | High | The app's code, every account and who has access, and a plan for updates as phones and store rules change. |
| One-month review | 85 | yes | Medium | We look at the first month together: what the stores' figures show, what people ask for, and what to improve. |

### Deliverables

| Deliverable | Kind | Stage | Board item | Description |
|---|---|---|---|---|
| Screen sketches | Design | Discovery | Sketch the main screens |  |
| Clickable prototype | Design | Prototype | Clickable prototype |  |
| Store listings | Copy | Store listings | Store listing text and screenshots |  |
| Final app sign-off | Other | Store listings | Final sign-off | The tested app, approved to be sent to the stores. |
| Handover pack | Document | Release | Handover and update plan |  |

### What we ask the client for

| Request | Due | Details |
|---|---|---|
| Who decides on the app | day 3 | One person who decides on features and approves the prototype and the release. |
| Apple and Google developer accounts | day 6 | Open an Apple Developer Program membership and a Google Play developer account in your company's name, or tell us if you have them. We'll help with the steps. |
| Logo and brand files | day 6 | Your logo in the best format you have, and your brand colours and fonts. |
| Support details for the stores | day 22 | The support email, website and privacy policy address the stores will show for your app. |
| Testers and their phones | day 31 | The people who'll test the app, the email each uses for Apple or Google, and whether they have an iPhone or an Android phone. |

### Access we need

**Something else:** The App Manager role in your company's App Store Connect account, for our team email (you stay its Account Holder).

1. Your company needs its own Apple Developer Program membership, in the company's name. Not enrolled yet? Tell us and we'll talk you through it. Apple checks the company first (it asks for a D-U-N-S number), so start early.
2. Sign in to App Store Connect (appstoreconnect.apple.com) and click Users and Access.
3. Click the add button (+), enter our team email and choose the App Manager role.
4. Click Invite. You stay the Account Holder and can remove us at any time.

**Something else:** A user on your company's Google Play Console, for our team email, who can manage your app's releases and store listing (you stay its owner).

1. Your company needs its own Google Play developer account, in the company's name. Not set up yet? Tell us and we'll talk you through it. Google checks the company first, so start early.
2. Sign in to Google Play Console (play.google.com/console) and click Users and permissions.
3. Click Invite new users and enter our team email.
4. Under App permissions, add your app and allow managing releases and the store listing. We don't need admin rights on the whole account.
5. Click Invite user. You can remove our access at any time.

## CRM set-up

**One-time.** A CRM set up around how your team sells: the pipeline, the fields, your data imported, everyone trained, then a two-week trial run alongside your current way of working before go-live.

### Stages and items

**1. Discovery** (blue)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Discovery workshop | 1 | yes | High | We walk through how an enquiry becomes a customer today: where enquiries come from, who follows up, and what gets written down. |
| Collect current lists and sheets | 2–6 | yes | Medium | Your current customer lists, enquiry sheets and quotation formats, as they are. |
| Map the current process | 2–5 | yes | High | A one-page picture of your sales steps today, with the gaps, for you to check. |
| Agree the pipeline and fields | 6–7 | yes | High | The stages an enquiry moves through and the details recorded at each, for you to approve. |

**2. Set-up** (purple)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Pipeline and stages | 8–11 | no | High | The agreed stages, with the rule for moving an enquiry from one to the next. |
| Fields and forms | 10–13 | no | High | The details you record, with required fields kept to the few that matter. |
| Users and roles | 12–14 | yes | Medium | Each person gets their own sign-in and sees what their role needs. |
| Connect enquiry sources | 13–18 | yes | High | Website forms and other sources flow into the CRM, tested with sample enquiries. |
| Reminders and follow-ups | 16–19 | no | Medium | Follow-up dates and reminders, so no enquiry is forgotten. |

**3. Import** (orange)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Clean the data | 19–22 | no | High | Duplicates merged, and phone numbers and emails tidied, before anything is imported. |
| Test import | 23–24 | yes | High | A small sample imported first, for you to check. |
| Full import | 25–26 | yes | High | All current customers and open enquiries loaded and spot-checked. |

**4. Training** (teal)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Training sessions | 27–29 | yes | High | Short hands-on sessions for each role, on the real system with your own data. |
| Quick guide | 27–30 | yes | Medium | A short guide to the everyday steps, for new staff too. |

**5. Go-live** (green)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Trial run alongside your current way | 31–44 | yes | High | The CRM runs alongside your current way of working, and we fix what gets in the way. |
| Go-live | 45 | yes | Critical | From today, every new enquiry is handled in the CRM. |
| Check-in after go-live | 59 | yes | Medium | We check the CRM is being used, and fix what slows people down. |

### Deliverables

| Deliverable | Kind | Stage | Board item | Description |
|---|---|---|---|---|
| Current process map | Document | Discovery | Map the current process |  |
| Pipeline and fields | Document | Discovery | Agree the pipeline and fields |  |
| Quick guide | Document | Training | Quick guide |  |
| Go-live sign-off | Other | Go-live | Go-live | Your yes to handling every new enquiry in the CRM. |

### What we ask the client for

| Request | Due | Details |
|---|---|---|
| Who owns the CRM on your side | day 3 | One person who decides on stages, fields and rules, and approves go-live. |
| Staff list and roles | day 4 | Everyone who will use the CRM, their role, and the products or areas each one handles. |
| Current lists and sheets | day 6 | Your customer lists, enquiry sheets and exports from the tools you use now, as they are. |
| Quotation formats | day 8 | Your current quotation formats, so the CRM records the right products and details. |
| Training times | day 22 | Times that suit each team for a short training session. |

### Access we need

**Website hosting:** An admin user on your website, for our team email, to send its enquiry forms into the CRM (not needed if we built it).

1. Tell us where your website is built or hosted (for example Wix, WordPress or a hosting company).
2. Open its settings for the people who can work on the site. On Wix it's Settings, then Roles & Permissions, then Invite People. On WordPress it's Users, then Add New User. On Hostinger it's Account Sharing, in your profile menu.
3. Invite our team email with an admin role. On WordPress, choose Administrator and tick Send User Notification, so we set up our own sign-in.
4. Tell us when it's done. You can remove our access whenever you like.

**Something else:** A user on each tool that holds your customers and enquiries today, with read-only access where the tool offers it, so we can export them.

1. Tell us which tools hold this work today (for example your accounting software, a CRM, a shared sheet or a marketplace seller account).
2. In each tool, open the settings for users or team members.
3. Invite our team email with the same role your own staff use for this work, not an admin, unless we agree otherwise. Where a tool has a read-only role, choose that.
4. If a tool can't add users, export the data yourself and upload it in the portal instead.
5. Tell us when it's done. You can remove our access at any time.

## SEO

**Monthly.** Monthly search work so people find you on Google and in AI answers. Three weeks of set-up, then new pages, a guide, listings, technical checks and a report every month. Search results move slowly, over months.

### Stages and items

**1. Set-up** (blue)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Kick-off call | 1 | yes | High | We agree your goals, the searches that matter most, the areas you serve and the competitors to watch. |
| Search Console set-up | 2–5 | yes | High | We get access, check your site is verified, and record where you stand today. |
| Analytics check | 2–6 | yes | Medium | We check Google Analytics records visits and enquiries correctly, and fix what's missing. |
| Site audit | 3–11 | yes | High | Speed, pages Google can't read, broken links, duplicate pages, titles and descriptions. You get a short list of what we'll fix, in order. |
| Business Profile check | 6–10 | yes | High | Your Google Business Profile's name, categories, hours, services and photos checked and brought up to date. |
| Listings check | 9–14 | no | Medium | Name, address and phone checked on the main directories, so they match everywhere. |
| Agree the target searches and plan | 15–17 | yes | High | The searches we'll track every month, and the pages and guides planned for the next few months, for you to approve. |
| Starting-point report | 18–21 | yes | High | Where you stand before our work starts, so each month can be compared with it. |

**2. Monthly work** (green)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| New pages | 22–42 | yes | High | New pages from your recent work and services, written to answer what people search for. You check each one before it goes live. |
| A guide | 25–38 | yes | Medium | One guide that answers a question your customers often ask. |
| Business Profile updates | 22–49 | yes | Medium | Posts, new photos and replies to reviews on your Google Business Profile. |
| Listings kept consistent | 29–35 | no | Low | New or changed listings checked so your details match everywhere. |
| Technical checks | 36–40 | no | Medium | Speed, broken links and errors in Search Console, fixed as they appear. |
| Monthly report | 49–51 | yes | High | What we did, what changed in search, and the plan for next month. |
| Monthly review call | 52 | yes | Medium | We go through the report together and agree next month's pages and guide. |

### Deliverables

| Deliverable | Kind | Stage | Board item | Description |
|---|---|---|---|---|
| Site audit | Document | Set-up | Site audit |  |
| Target searches and plan | Document | Set-up | Agree the target searches and plan |  |
| New pages | Copy | Monthly work | New pages | The wording for each new page, for you to check before it goes live. |
| Guide | Copy | Monthly work | A guide |  |

### What we ask the client for

| Request | Due | Details |
|---|---|---|
| Your goals and main services | day 3 | What you most want more of (calls, enquiries or visits), your main services, and the areas you serve. |
| Who checks facts | day 4 | One person who checks the facts on new pages before they go live. |
| Competitors to watch | day 4 | The businesses you compete with most, and any you admire online. |
| Your other listings | day 8 | Directories and marketplaces where your business is listed, with the name and phone shown on each. |
| Photos and details of recent work | day 15 | Photos and a few lines on recent jobs, for new pages, and whether we may name each client. |

### Access we need

**Google Search Console:** Full permission on your website's Search Console property, for our team email.

1. Open Google Search Console (search.google.com/search-console) and choose your website's property.
2. Click Settings, then Users and permissions. Only the property's owners see this page; if you can't find it, tell us who set up Search Console.
3. Click Add user and enter our team email.
4. Under Permission, choose Full, then click Add.
5. Not using Search Console yet? Tell us. Once we have DNS access we'll verify your domain and add your company's Google account as an owner.

**Google Analytics:** Editor role on your website's Google Analytics property, for our team email.

1. Open Google Analytics (analytics.google.com) and choose your website's property.
2. Click Admin (the gear at the bottom left).
3. Under Property, click Access management.
4. Click + at the top right, then Add users, and enter our team email.
5. Choose the Editor role, then click Add.
6. No Analytics yet? Tell us, and we'll set it up in your company's account so you own the data.

**Google Business Profile:** Manager access to your Google Business Profile, for our team email (you stay the owner).

1. Sign in to the Google account that manages your business, then search Google for your business name.
2. On your Business Profile, click More (the three dots), then Business Profile settings, then People and access.
3. Click Add and enter our team email.
4. Under Access, choose Manager, then click Invite.
5. If your browser doesn't show this option, try the same steps in the Google Maps app on your phone.

**Website hosting:** An admin user on your website, for our team email, to add pages and fix technical problems (not needed if we built it).

1. Tell us where your website is built or hosted (for example Wix, WordPress or a hosting company).
2. Open its settings for the people who can work on the site. On Wix it's Settings, then Roles & Permissions, then Invite People. On WordPress it's Users, then Add New User. On Hostinger it's Account Sharing, in your profile menu.
3. Invite our team email with an admin role. On WordPress, choose Administrator and tick Send User Notification, so we set up our own sign-in.
4. Tell us when it's done. You can remove our access whenever you like.

## AEO

**Monthly.** Monthly work so AI assistants such as ChatGPT, Gemini and Google's AI Overviews describe your business correctly and cite your pages: answer-style guides and FAQs, structured data, llms.txt, and the same facts everywhere. Each month we ask the assistants the same questions and report what they say. Nobody controls their answers, so we report what we find, not promises.

### Stages and items

**1. Set-up** (blue)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Kick-off call | 1 | yes | High | We agree the questions customers ask before they buy, the facts about you that must be right, and the competitors to compare with. |
| Questions to track | 2–5 | yes | High | The questions customers ask AI assistants about your kind of work, for you to approve. We ask the same ones every month. |
| Search Console and Bing Webmaster Tools | 2–6 | no | Medium | Your site added to Google's and Bing's webmaster tools, since AI assistants don't all search with Google. |
| Starting check of AI answers | 4–8 | yes | High | We ask ChatGPT, Gemini and Google (where it shows an AI Overview) each question, and record whether you're named, what's said about you, and which pages they cite. |
| Facts check across the web | 5–11 | yes | Medium | Your name, address, phone, services and other facts checked on your site, Business Profile, listings and social profiles, so they match everywhere. |
| Structured data | 9–15 | yes | High | Structured data (schema) on your pages for your organisation, places, services, products and FAQs, so machines read your facts correctly. Tested with Google's own tools. |
| llms.txt | 13–14 | yes | Low | A short plain-text guide to your site for AI tools, at /llms.txt. It's a new, informal convention, so we add it as a small extra, not as a promise. |
| Agree the content plan | 16–18 | yes | High | The answer-style guides and FAQs for the next few months, starting with the questions where you're missing or described wrongly, for you to approve. |
| Starting-point report | 19–21 | yes | High | What the assistants say about you before our work starts, so each month can be compared with it. |

**2. Monthly work** (green)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Answer-style guide | 22–35 | yes | High | One guide that answers a customer's question in its first lines, then sets out the facts plainly. You check every claim before it goes live. |
| FAQs on your key pages | 22–31 | yes | High | Clear questions and answers on your main service pages, with matching structured data. |
| Fix wrong facts at their source | 25–38 | yes | Medium | Where an assistant gets something wrong, we find where it comes from (an old listing, a directory, an out-of-date page) and correct it there. |
| Listings on trusted directories | 29–42 | no | Medium | Accurate listings on industry directories and association pages, which AI answers draw on. Never paid links or made-up reviews. |
| Monthly AI answers check | 46–48 | yes | High | We ask ChatGPT, Gemini and Google's AI Overviews the agreed questions again and record what changed: whether you're named, what's said, and which pages are cited. |
| Monthly report | 49–51 | yes | High | What we did, what the assistants say now compared with the starting point, and the plan for next month. |
| Monthly review call | 52 | yes | Medium | We go through the report together and agree next month's guide and FAQs. |

### Deliverables

| Deliverable | Kind | Stage | Board item | Description |
|---|---|---|---|---|
| Questions to track | Document | Set-up | Questions to track |  |
| Starting check of AI answers | Document | Set-up | Starting check of AI answers | What each assistant says about you today, with the pages it cites. |
| Content plan | Document | Set-up | Agree the content plan |  |
| Answer-style guide | Copy | Monthly work | Answer-style guide |  |
| FAQs | Copy | Monthly work | FAQs on your key pages | The questions and answers for your key pages, for you to check before they go live. |

### What we ask the client for

| Request | Due | Details |
|---|---|---|
| Questions your customers ask | day 3 | The questions customers ask you before they buy, by phone, email or WhatsApp. Their exact words help most. |
| Facts that must be right | day 4 | Your company's full name, the year it started, its places, services and certifications, and anything you've seen described wrongly online. |
| Who checks facts | day 4 | One person who checks the facts in each guide and FAQ before it goes live. |
| Your listings and profiles | day 8 | Every directory, marketplace and social profile where your business appears. |
| Proof for your claims | day 15 | Certificates, standards you meet, awards and published projects we may mention, with the documents that show them. We only state what can be shown. |

### Access we need

**Google Search Console:** Full permission on your website's Search Console property, for our team email.

1. Open Google Search Console (search.google.com/search-console) and choose your website's property.
2. Click Settings, then Users and permissions. Only the property's owners see this page; if you can't find it, tell us who set up Search Console.
3. Click Add user and enter our team email.
4. Under Permission, choose Full, then click Add.
5. Not using Search Console yet? Tell us. Once we have DNS access we'll verify your domain and add your company's Google account as an owner.

**Website hosting:** An admin user on your website, for our team email, to add pages and fix technical problems (not needed if we built it).

1. Tell us where your website is built or hosted (for example Wix, WordPress or a hosting company).
2. Open its settings for the people who can work on the site. On Wix it's Settings, then Roles & Permissions, then Invite People. On WordPress it's Users, then Add New User. On Hostinger it's Account Sharing, in your profile menu.
3. Invite our team email with an admin role. On WordPress, choose Administrator and tick Send User Notification, so we set up our own sign-in.
4. Tell us when it's done. You can remove our access whenever you like.

**Google Business Profile:** Manager access to your Google Business Profile, for our team email (you stay the owner).

1. Sign in to the Google account that manages your business, then search Google for your business name.
2. On your Business Profile, click More (the three dots), then Business Profile settings, then People and access.
3. Click Add and enter our team email.
4. Under Access, choose Manager, then click Invite.
5. If your browser doesn't show this option, try the same steps in the Google Maps app on your phone.

## Digital marketing

**Monthly.** Monthly paid campaigns on Meta (Facebook and Instagram, including ads that open a WhatsApp chat) and Google Ads. Set-up and a campaign plan first, then launch, then weekly optimising and a monthly report. Ad spend is paid to the platforms directly, from accounts in your name.

### Stages and items

**1. Set-up** (blue)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Kick-off call | 1 | yes | High | We agree the goal (calls, enquiries or sales), the areas to reach, who approves ads, and what you're comfortable spending. |
| Accounts check | 2–5 | yes | High | We check your Meta Business portfolio, Google Ads and Google Analytics are in your company's name, and get access. |
| Review past campaigns | 2–5 | no | Medium | What has and hasn't worked before, so we build on it. |
| Tracking set-up | 4–9 | yes | High | Enquiries, calls and WhatsApp clicks from ads are recorded in Analytics and in the ad platforms, and tested. |
| Audiences | 6–9 | no | Medium | Who we'll reach: areas, interests and past website visitors. |

**2. Campaign plan** (purple)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Campaign plan | 10–13 | yes | High | Channels, audiences, offers, how the budget is split, and what we'll measure, for you to approve. |
| Ad wording and visuals | 13–16 | yes | High | The first ads in each format, for your approval. |
| Landing pages check | 13–15 | no | Medium | Each ad leads to a page that answers it, with a clear way to get in touch. |
| Your approval of the plan and ads | 17–18 | yes | High | Nothing goes live until you approve the plan and the ads. |

**3. Launch** (orange)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Campaigns live | 19 | yes | Critical | Campaigns switched on, with spending limits set. |
| First-week checks | 19–25 | no | High | Daily checks on spend, ad approvals, tracking and the first enquiries. |

**4. Optimise** (teal)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Weekly optimising | 26–46 | no | High | Pause what doesn't work, move budget to what does, and test new wording and images. |
| Search terms and audiences clean-up | 31–35 | no | Medium | Searches and audiences that waste money are excluded. |
| New ads to test | 33–39 | yes | Medium | Fresh wording and visuals to test against the best ads so far, sent to you for approval. |

**5. Report** (green)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Monthly report | 49–51 | yes | High | Spend, enquiries and cost per enquiry for each channel, from the platforms' own figures, and what we'll change next month. |
| Monthly review call | 52 | yes | Medium | We go through the report together and agree next month's plan. |

### Deliverables

| Deliverable | Kind | Stage | Board item | Description |
|---|---|---|---|---|
| Campaign plan | Document | Campaign plan | Campaign plan |  |
| Ad wording and visuals | Design | Campaign plan | Ad wording and visuals |  |
| New test ads | Design | Optimise | New ads to test |  |

### What we ask the client for

| Request | Due | Details |
|---|---|---|
| Goals and budget | day 3 | What you want from ads, what you're comfortable spending each month (paid to the platforms directly), and any offers we can promote. |
| Who approves ads | day 3 | One person who approves ad wording and images. |
| A phone number for ad enquiries | day 6 | A number your team answers quickly. A separate number for ads lets us count the calls they bring. |
| Photos and videos | day 8 | Recent photos and short videos we may use in ads, and whether anyone shown must give permission. |

### Access we need

**Meta Business (Facebook and Instagram):** Partner access for our business to your Facebook Page, Instagram account, ad account and dataset (pixel), without full control.

1. Open Meta Business Suite (business.facebook.com) and choose your business portfolio at the top left.
2. Click Settings, then Partners (under Users).
3. Click Add, then Give a partner access to your assets.
4. Enter the business portfolio ID we send you.
5. Choose your Facebook Page, Instagram account, ad account and dataset (pixel). For each, allow managing content and ads and viewing insights. We don't need full control.
6. Click Save. Your accounts stay in your portfolio, and you can remove our access at any time.
7. If your Page or Instagram account isn't in a business portfolio yet, tell us and we'll talk you through adding it first.

**Google Ads:** Standard access to your Google Ads account, for our team email (you stay its admin).

1. Sign in to Google Ads (ads.google.com) and open your account.
2. Click Admin (the gear), then Access and security.
3. Click the + button and enter our team email.
4. Choose Standard as the access level, then click Send invitation.
5. If we send a link request from our manager account instead, accept it on the Managers tab of the same page.
6. No account yet? Tell us: we'll help you open one in your company's name, so you own it and its history.

**WhatsApp Business:** Partner access for our business to your WhatsApp Business account in Meta Business Suite, without full control.

1. Open Meta Business Suite (business.facebook.com) and choose your business portfolio.
2. Click Settings, then under Accounts choose WhatsApp accounts (it may be called Messaging accounts).
3. Choose your WhatsApp account, open its Partners tab and click Assign partner.
4. Enter the business portfolio ID we send you, allow managing message templates and campaigns (not full control), then click Assign.
5. If you use the WhatsApp Business app on a phone and don't see an account here, tell us and we'll talk you through linking it first.

**Google Analytics:** Editor role on your website's Google Analytics property, for our team email.

1. Open Google Analytics (analytics.google.com) and choose your website's property.
2. Click Admin (the gear at the bottom left).
3. Under Property, click Access management.
4. Click + at the top right, then Add users, and enter our team email.
5. Choose the Editor role, then click Add.
6. No Analytics yet? Tell us, and we'll set it up in your company's account so you own the data.

## Content and copywriting

**Monthly.** Monthly writing in your voice: website pages, guides, social posts and a newsletter, planned around what your customers ask. A short voice guide and a plan come first; then each month's pieces are edited and fact-checked before you approve them.

### Stages and items

**1. Set-up** (blue)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Kick-off call | 1 | yes | High | We agree what the writing is for, who reads it, who approves it, and the facts we may and mayn't use. |
| Read what you have | 2–5 | no | Medium | Your website, brochures, proposals and past posts, so we learn how you talk about your work. |
| Interviews with your team | 4–8 | yes | High | Short calls with the people who know the work best, for the facts and stories only they have. |
| Voice guide | 7–11 | yes | High | A short guide to how you sound: words you use and avoid, tone, and examples, for you to approve. |
| Content plan | 11–14 | yes | High | The pages, guides and posts for the coming months, each tied to a real customer question, for you to approve. |

**2. Monthly writing** (green)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Website pages written or rewritten | 15–28 | yes | High | The month's pages from the plan, written in your voice. |
| A guide | 17–30 | yes | Medium | One guide that answers a question your customers often ask. |
| Social posts | 15–35 | yes | Medium | The month's posts, written for each channel, for you to approve before they're scheduled. |
| Edit and fact check | 27–34 | no | High | Every piece edited, and its facts checked against what you've told us, before it reaches you. |
| Newsletter | 31–35 | yes | Medium | One email to your customer list with your news and something useful to read. |
| Publish what you approved | 36–42 | yes | Medium | Approved pages and guides published on your site, and posts scheduled. |

**3. Report** (purple)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Monthly report | 46–48 | yes | High | What we wrote and published, how it was read where the figures exist, and next month's plan. |
| Monthly review call | 49 | yes | Medium | We go through the report together and agree next month's pieces. |

### Deliverables

| Deliverable | Kind | Stage | Board item | Description |
|---|---|---|---|---|
| Voice guide | Document | Set-up | Voice guide |  |
| Content plan | Document | Set-up | Content plan |  |
| Website pages | Copy | Monthly writing | Website pages written or rewritten | The wording for each page, for you to check before it goes live. |
| Guide | Copy | Monthly writing | A guide |  |
| Social posts | Copy | Monthly writing | Social posts |  |
| Newsletter | Copy | Monthly writing | Newsletter |  |

### What we ask the client for

| Request | Due | Details |
|---|---|---|
| Who approves the writing | day 3 | One person who checks facts and approves each piece, and how they'd like us to reach them. |
| Brochures, proposals and past posts | day 4 | Anything you've written about your work before, as it is. |
| People we may interview | day 5 | The people who know the work best, and when they're free for a short call. |
| What we may and mayn't mention | day 8 | Client names, projects and figures we may mention, and anything we must never mention. |
| Photos for posts and pages | day 11 | Recent photos we may use, and whether anyone shown must give permission. |

### Access we need

**Website hosting:** An editor user on your website, for our team email, to publish the pages and posts you approve (not needed if we built it).

1. Tell us where your website is built or hosted (for example Wix, WordPress or a hosting company).
2. Open its settings for the people who can work on the site. On Wix it's Settings, then Roles & Permissions, then Invite People. On WordPress it's Users, then Add New User.
3. Invite our team email with a role that can publish pages and posts. On WordPress, choose Editor and tick Send User Notification, so we set up our own sign-in.
4. Tell us when it's done. You can remove our access whenever you like.

**Meta Business (Facebook and Instagram):** Partner access for our business to your Facebook Page and Instagram account, to schedule the posts you approve, without full control.

1. Open Meta Business Suite (business.facebook.com) and choose your business portfolio at the top left.
2. Click Settings, then Partners (under Users).
3. Click Add, then Give a partner access to your assets.
4. Enter the business portfolio ID we send you.
5. Choose your Facebook Page and Instagram account, and allow managing content and viewing insights. We don't need full control or your ad account.
6. Click Save. You can remove our access at any time.

## Local listings

**Monthly.** Monthly care of your local listings: a Google Business Profile for each office and factory, and the same name, address and phone on IndiaMART, JustDial, ExporterIndia and every other listing. Set-up first, then photos, posts, review replies for you to approve, and a monthly check that nothing has changed.

### Stages and items

**1. Set-up** (blue)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Kick-off call | 1 | yes | High | We list every office and factory with its address, phone and hours, and agree who approves review replies. |
| One name, address and phone for each place | 2–4 | yes | High | The exact way each place's name, address and phone are written, used the same way everywhere. Small differences confuse Google and your customers. |
| Find every listing | 2–8 | no | Medium | Every listing of your business we can find, old and duplicate ones too, with what each one shows. |
| Business Profile for each office and factory | 5–14 | yes | Critical | We claim or create a profile for each place, checked against Google's rules (a profile is for a staffed place customers can contact during its hours), with its categories, hours, services and description. |
| Verify new profiles | 8–21 | yes | High | Google asks to verify each new or changed profile, for example with a short video of the signboard and premises. We tell you exactly what's needed. |
| Photos for each place | 9–18 | yes | Medium | Signboard, entrance, inside, the team at work and your products, for each office and factory. Your own photos, never stock images. |
| IndiaMART, JustDial and ExporterIndia made to match | 11–20 | yes | High | Your profiles on these sites updated to the same name, address, phone and services, with your best photos. |
| Duplicates and old listings closed | 15–24 | no | Medium | Duplicate and out-of-date listings merged, corrected or closed, so customers don't call an old number. |
| Agree how we reply to reviews | 18–20 | yes | Medium | How we reply to reviews in your name, with examples, for you to approve. |

**2. Monthly work** (green)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Review replies | 22–49 | yes | High | We draft a reply to every new review on each profile. You approve each one before it's posted. |
| Profile posts and updates | 22–49 | yes | Medium | Posts about recent work, offers and news on each Business Profile, and hours kept right on holidays. |
| New photos | 29–38 | yes | Low | Fresh photos of recent work added to each profile and listing. |
| Monthly listings check | 41–45 | no | High | Name, address, phone and hours checked on every listing. Changes suggested by the public on Google are checked, and undone when wrong. |
| Monthly report | 49–51 | yes | High | Calls, direction requests and website visits from each profile (Google's own figures), the reviews answered, and next month's plan. |
| Monthly review call | 52 | yes | Medium | We go through the report together and agree next month's posts and photos. |

### Deliverables

| Deliverable | Kind | Stage | Board item | Description |
|---|---|---|---|---|
| Name, address and phone for each place | Document | Set-up | One name, address and phone for each place |  |
| Business Profile details | Copy | Set-up | Business Profile for each office and factory | The description, services and categories for each profile, for you to check. |
| How we reply to reviews | Document | Set-up | Agree how we reply to reviews |  |

### What we ask the client for

| Request | Due | Details |
|---|---|---|
| Every office and factory | day 3 | The address, phone, opening hours and person in charge of each office and factory, and whether customers visit it. |
| Who approves review replies | day 3 | One person who approves replies to reviews, and how fast they can usually answer us. |
| Your marketplace and directory accounts | day 6 | Your IndiaMART, JustDial, ExporterIndia and other accounts, and who at your company runs each one. |
| Documents for new profiles | day 8 | Google may ask for proof of address for a new profile, such as a utility bill or registration for that place. We'll tell you if it does. |
| Photos of each place | day 11 | Photos of the signboard, entrance, inside and the team at work for each office and factory, or a time we can come and take them. |

### Access we need

**Google Business Profile:** Manager access to the Business Profile of each office and factory, for our team email (you stay the owner).

1. Sign in to the Google account that manages your business, then open business.google.com to see every profile you manage.
2. Open the first profile, click More (the three dots), then Business Profile settings, then People and access.
3. Click Add and enter our team email.
4. Under Access, choose Manager, then click Invite.
5. Do the same for each office and factory. If a place has no profile yet, tell us: we'll create it and add you as its owner.

**Something else:** A user on your IndiaMART, JustDial and ExporterIndia accounts, for our team email, to keep your name, address, phone and photos the same everywhere.

1. Tell us which of these sites, and which other directories, list your business, and who at your company runs each account.
2. In each account, open the settings for users or team members, and invite our team email with a role that can edit the business profile.
3. If a site can't add a user, we send you the exact changes to make, or join a short screen-share while you make them.
4. We never need you to share how you sign in. You can remove our access at any time.

## Branding

**One-time.** A brand identity: what the brand stands for, a logo, colours and typefaces, and a brand kit with guidelines and templates. About six weeks, depending on how quickly choices are made.

### Stages and items

**1. Discovery** (blue)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Discovery workshop | 1 | yes | High | We talk through your business, your customers, what sets you apart, and brands you like and dislike. |
| Brand questionnaire | 1–4 | yes | Medium | A short set of questions for you and anyone else who should have a say. |
| Look at competitors and the market | 2–5 | no | Medium | How others in the market present themselves, to find room to stand out. |
| Brand brief | 6–7 | yes | High | One page on who the brand is for, what it should say and how it should feel, for you to approve. |

**2. Concepts** (purple)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Mood boards | 8–10 | yes | Medium | A few visual directions to react to before any logo work starts. |
| Logo concepts | 11–15 | yes | High | Logo ideas, first in black and white so the shape works before colour is added. |
| Concepts presentation | 16 | yes | High | We walk you through each concept and how it answers the brief. |
| Your choice of direction | 17–18 | yes | High | You pick one direction, with notes on what to change. |

**3. Refine** (orange)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Refine the chosen logo | 19–23 | yes | High | The chosen logo worked up from your notes. |
| Colours and typefaces | 20–23 | yes | Medium | A colour palette and typefaces that work on screen and in print. |
| Try it in real use | 23–25 | yes | Medium | The logo on a website header, a business card, a social media post and a sign, to check it works at every size. |
| Final logo approval | 27–28 | yes | Critical | You approve the final logo, colours and typefaces. |

**4. Brand kit** (green)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Logo files in every format | 29–31 | yes | High | Colour, black and white versions, for print and screen. |
| Brand guidelines | 29–34 | yes | High | A short guide to using the logo, colours, typefaces and tone of voice. |
| Templates | 32–36 | yes | Medium | A business card, a letterhead and social media templates in the new style. |
| Brand kit handover | 38–39 | yes | High | Everything in your files library, with a short walkthrough. |

### Deliverables

| Deliverable | Kind | Stage | Board item | Description |
|---|---|---|---|---|
| Brand brief | Document | Discovery | Brand brief |  |
| Logo concepts | Design | Concepts | Logo concepts |  |
| Final logo, colours and typefaces | Design | Refine | Refine the chosen logo |  |
| Brand guidelines | Document | Brand kit | Brand guidelines |  |
| Brand templates | Design | Brand kit | Templates |  |

### What we ask the client for

| Request | Due | Details |
|---|---|---|
| Who signs off the brand | day 3 | Everyone who must approve the brand, so we can include them from the concepts stage. |
| Your current logo and materials | day 4 | Any logo, signs, brochures or packaging you use today, even if you plan to replace them. |
| Answers to the brand questionnaire | day 5 | Your answers to the questions we send after the workshop. |
| Brands you like and dislike | day 5 | A few brands, in any industry, whose look you like or dislike, with a line on why. |

### Access we need

None.

## UI and UX design

**One-time.** Screens for your website or app that are clear on the first visit: user journeys, wireframes, visual designs for phone and desktop, and a clickable prototype tried with real people before anything is built. Your developers get a design file they can build from.

### Stages and items

**1. Discovery** (blue)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Kick-off call | 1 | yes | High | We agree what the screens are for, who uses them, who approves the designs, and the dates in this plan. |
| Review the current screens | 2–6 | yes | Medium | What works and what gets in the way on your current site or app, from a walk-through and your visitor figures. |
| Talk to people who use it | 3–9 | yes | High | Short calls with a few customers or staff about the tasks they come to do. |
| Agree the main tasks | 9–10 | yes | High | The tasks the screens must make easy, in order of importance, for you to approve. |

**2. Journeys and wireframes** (purple)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| User journeys | 11–14 | yes | High | The steps a person takes for each main task, from arriving to done. |
| Wireframes of the key screens | 13–19 | yes | High | Plain black-and-white layouts of the key screens, so we agree what goes where before the look. |
| Wireframe review | 20–21 | yes | High | We walk you through the wireframes and note what to change. |

**3. Visual design** (pink)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Visual style | 22–25 | yes | High | Colours, type, buttons and spacing for screens, from your brand. |
| Key screens for phone and desktop | 24–31 | yes | High | The key screens in the approved style, on a phone and a laptop. |
| Changes from your feedback | 32–34 | yes | Medium | We make the changes you asked for and send the designs again. |

**4. Prototype and testing** (orange)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Clickable prototype | 34–37 | yes | High | The designs linked together, so the main tasks can be tried on a phone or laptop. |
| Try it with people | 38–41 | yes | High | We watch a few people try the main tasks on the prototype, and note where they get stuck. |
| Fixes from testing | 42–44 | yes | Medium | We change the designs where people got stuck, and tell you what changed and why. |

**5. Handover** (green)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Accessibility notes | 45–47 | no | Medium | Contrast, focus order, labels and touch sizes noted for each component, to meet WCAG 2.2 AA. |
| Design file and component list | 45–48 | yes | High | A design file your developers can build from, with every component, its states and the spacing rules. |
| Final design approval | 48 | yes | Critical | You approve the final designs. |
| Handover call with your developers | 49 | yes | High | We walk your developers through the file and answer their questions. |

### Deliverables

| Deliverable | Kind | Stage | Board item | Description |
|---|---|---|---|---|
| User journeys | Document | Journeys and wireframes | User journeys |  |
| Wireframes | Design | Journeys and wireframes | Wireframes of the key screens |  |
| Key screen designs | Design | Visual design | Key screens for phone and desktop |  |
| Clickable prototype | Design | Prototype and testing | Clickable prototype |  |
| Design file and component list | Document | Handover | Design file and component list |  |

### What we ask the client for

| Request | Due | Details |
|---|---|---|
| Who approves the designs | day 3 | One person who approves the wireframes and designs, and how they'd like us to reach them. |
| Your brand files | day 4 | Your logo, brand colours, fonts and any brand guide. |
| Known problems with the current screens | day 6 | Complaints, questions customers keep asking, and anything your team works around. |
| People we may talk to | day 6 | A few customers or staff willing to have a short call with us, and the best way to reach them. |
| Who will build the designs | day 8 | Your developers or the company building the screens, so we agree the design file's format with them early. |

### Access we need

**Google Analytics:** Viewer role on your website's Google Analytics property, for our team email.

1. Open Google Analytics (analytics.google.com) and choose your website's property.
2. Click Admin (the gear at the bottom left).
3. Under Property, click Access management.
4. Click + at the top right, then Add users, and enter our team email.
5. Choose the Viewer role, then click Add.

**Something else:** A user on your current app or site, for our team email, with the same role your customers or staff have, so we see what they see.

1. Tell us which tools hold this work today (for example your accounting software, a CRM, a shared sheet or a marketplace seller account).
2. In each tool, open the settings for users or team members.
3. Invite our team email with the same role your own staff use for this work, not an admin, unless we agree otherwise. Where a tool has a read-only role, choose that.
4. If a tool can't add users, export the data yourself and upload it in the portal instead.
5. Tell us when it's done. You can remove our access at any time.

## Graphics and video

**One-time.** The everyday visuals a business needs, in your brand style: social post and story templates, banners for your website, ads and marketplaces, print items, and short product or explainer videos. You approve each piece, and get every file in the sizes each place needs.

### Stages and items

**1. Brief** (blue)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Kick-off call | 1 | yes | High | We agree what you need, where each piece will be used, and who approves it. |
| List of pieces and sizes | 2–4 | yes | High | Every piece with where it goes and its size, for you to confirm. |
| Collect brand files, photos and footage | 2–6 | yes | High | Everything you send goes into your files library in the portal. |

**2. Templates** (purple)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Social post and story templates | 5–10 | yes | High | Templates for posts and stories your team can reuse, for your approval. |
| Changes from your feedback | 11–13 | yes | Medium | We make the changes you asked for and send the templates again. |

**3. Banners and print** (orange)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Banners for your website, ads and marketplaces | 9–14 | yes | High | Banners in the sizes each place needs, for your approval. |
| Print items | 11–16 | yes | Medium | Flyers, brochures or catalogue pages, ready for your printer. |
| Print checks | 17–18 | no | Medium | Colours, margins and resolution checked against your printer's requirements before anything is printed. |

**4. Video** (pink)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Video scripts | 9–12 | yes | High | A short script and shot list for each video, for your approval. |
| Filming or footage | 13–17 | yes | Medium | We film at your premises on a day we agree, or work from the footage you send. |
| Edit, captions and music | 18–23 | yes | High | Each video edited, with captions and licensed music. |
| Video review | 24–26 | yes | High | You watch each video and tell us what to change. |

**5. Final files** (green)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Final approval | 27–28 | yes | High | You approve every finished piece. |
| Files sized for every place | 28–30 | yes | Medium | Every piece exported in the sizes and formats each place needs, in your files library. |

### Deliverables

| Deliverable | Kind | Stage | Board item | Description |
|---|---|---|---|---|
| Social media templates | Design | Templates | Social post and story templates |  |
| Banners | Design | Banners and print | Banners for your website, ads and marketplaces |  |
| Print items | Design | Banners and print | Print items |  |
| Video scripts | Copy | Video | Video scripts |  |
| Videos | Video | Video | Edit, captions and music |  |
| Final files | Other | Final files | Files sized for every place |  |

### What we ask the client for

| Request | Due | Details |
|---|---|---|
| Who approves the work | day 3 | One person who approves each piece, and how they'd like us to reach them. |
| Logo and brand guide | day 3 | Your logo in the best format you have, and your brand colours, fonts and guide. |
| Products and messages to feature | day 4 | The products, offers and messages each piece should show. |
| Photos and footage | day 6 | Your best photos and any video clips, and whether anyone shown must give permission. |
| Your printer's requirements | day 11 | If anything will be printed: your printer's name, and the sizes and file format they need. |

### Access we need

None.

## Dashboards and reports

**One-time.** One screen with the numbers you run on (sales, stock, cash and customers), pulled read-only from your own systems and updated every day, plus summaries by email or WhatsApp. Every number has a plain definition, and is checked against your own reports before launch.

### Stages and items

**1. Questions** (blue)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Kick-off call | 1 | yes | High | We agree the decisions the dashboard should help with, who uses it, and how often. |
| Questions your numbers should answer | 2–5 | yes | High | The questions, in your words, for you to check. |
| Definitions of every number | 5–8 | yes | High | What each number means and how it's worked out, in plain words, for you to approve. For example, whether sales include tax. |
| Agree the first dashboard | 9–10 | yes | High | The screens and numbers in the first version, for you to approve. |

**2. Data sources** (purple)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Systems that hold the numbers | 4–7 | yes | Medium | Each system, sheet and file the numbers come from, and who looks after it. |
| Read-only connections | 8–15 | yes | High | Read-only connections to each system, so the dashboard never changes your records. |
| Data quality check | 11–15 | no | Medium | Gaps, duplicates and odd values found early, with a note on each for you. |

**3. Build** (orange)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Join the data | 16–21 | no | High | The numbers joined across systems, with the agreed definitions. |
| Dashboard for phone and desktop | 19–28 | yes | High | The agreed screens, readable on a phone and a laptop. |
| Daily updates | 25–28 | yes | High | The dashboard refreshes from your systems every day, with an alert to us if an update fails. |

**4. Check** (teal)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Numbers checked against your reports | 29–33 | yes | Critical | Each number compared with your own reports for past months. Any difference is explained before launch. |
| Your review | 33–36 | yes | High | You use the dashboard for a few days and list anything to change. |

**5. Launch** (green)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Scheduled summaries | 37–40 | yes | Medium | A summary by email or WhatsApp to the people and on the days you choose. |
| Training | 39 | yes | Medium | How to read each screen, and what to do when a number looks wrong. |
| Handover | 40–42 | yes | Medium | The definitions, where each number comes from, and how to ask for changes. |
| One-month review | 67 | yes | Medium | We look at a month of use together: what's read, what isn't, and what to change. |

### Deliverables

| Deliverable | Kind | Stage | Board item | Description |
|---|---|---|---|---|
| Questions and definitions | Document | Questions | Definitions of every number |  |
| First dashboard plan | Document | Questions | Agree the first dashboard |  |
| Dashboard | Other | Build | Dashboard for phone and desktop | The working dashboard on a private link, for you to try. |
| Number checks | Document | Check | Numbers checked against your reports | Each number compared with your own reports, with every difference explained. |

### What we ask the client for

| Request | Due | Details |
|---|---|---|
| Who owns the numbers | day 3 | One person who approves the definitions and checks the numbers. |
| Your current reports | day 4 | The reports and sheets you use today, with a few past months, so we can check our numbers against them. |
| Your systems and who runs them | day 5 | Every system, sheet and file the numbers live in, and who at your company looks after each. |
| Who gets the summaries | day 22 | Who should get a summary, how (email or WhatsApp), and how often. |

### Access we need

**Something else:** Read-only users on the systems that hold your numbers (for example your accounting software, CRM, store or sheets), for our team email.

1. Tell us which tools hold this work today (for example your accounting software, a CRM, a shared sheet or a marketplace seller account).
2. In each tool, open the settings for users or team members.
3. Invite our team email with the same role your own staff use for this work, not an admin, unless we agree otherwise. Where a tool has a read-only role, choose that.
4. If a tool can't add users, export the data yourself and upload it in the portal instead.
5. Tell us when it's done. You can remove our access at any time.

**Google Analytics:** Viewer role on your website's Google Analytics property, for our team email.

1. Open Google Analytics (analytics.google.com) and choose your website's property.
2. Click Admin (the gear at the bottom left).
3. Under Property, click Access management.
4. Click + at the top right, then Add users, and enter our team email.
5. Choose the Viewer role, then click Add.

## Integrations

**One-time.** Enquiries from IndiaMART and ExporterIndia, WhatsApp Business chats and tracked calls flowing into your CRM, so nobody types a lead twice. Each connection is tested on your past leads first, then switched on one at a time, with alerts if one stops, a log of what moved, and notes on each.

### Stages and items

**1. Map** (blue)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Kick-off call | 1 | yes | High | We agree which lead sources to connect first, and who on your side checks the results. |
| Map your tools and where data is typed twice | 2–6 | yes | High | Every place enquiries arrive and every place they're typed again, for you to check. |
| Agree the fields for each source | 6–8 | yes | High | Which details from each source go into which CRM field, how duplicates are spotted, and who each new lead goes to. |

**2. Marketplace lead feeds** (purple)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| IndiaMART lead feed | 9–14 | yes | High | New IndiaMART enquiries go into your CRM with the buyer's details, the product and the message. |
| ExporterIndia lead feed | 11–16 | yes | High | The same for ExporterIndia enquiries, or a daily import where the site offers no automatic feed. |
| Test the feeds on past leads | 15–18 | yes | Critical | Past leads from each marketplace run through the connection into a test pipeline, and each one checked against what your team logged, before the feed is switched on. |

**3. WhatsApp and calls** (orange)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| WhatsApp Business into the CRM | 15–22 | yes | High | Chats with new enquirers linked to their lead in the CRM, so your team sees the whole conversation. |
| Call tracking into the CRM | 17–24 | yes | High | Calls to your tracked numbers logged against the lead, with the source, time and length. |
| Test on past chats and calls | 23–26 | yes | Critical | Past chats and calls replayed into the test pipeline and checked, before going live. |

**4. Switch on** (teal)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Switch on one source at a time | 27–33 | yes | Critical | Each connection switched on in turn, with your team checking the new leads in its first days. |
| Alerts if a connection stops | 27–30 | yes | High | We're told at once if a connection stops or a lead fails to arrive, and so are you if you'd like. |
| Log of what moved | 29–31 | no | Medium | A simple log of every lead that moved and when, so a missing one can be traced. |

**5. Handover** (green)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Notes on each connection | 34–37 | yes | Medium | What each connection does, what it needs to keep working, and what to do if it stops. |
| Training for your team | 36 | yes | Medium | How leads now arrive, what to do with a duplicate, and what an alert means. |
| Check-in after a month | 64 | yes | Medium | We check every source's leads against the CRM for the month, and fix anything that slipped through. |

### Deliverables

| Deliverable | Kind | Stage | Board item | Description |
|---|---|---|---|---|
| Tool map | Document | Map | Map your tools and where data is typed twice |  |
| Fields for each source | Document | Map | Agree the fields for each source |  |
| Test results on past leads | Document | Marketplace lead feeds | Test the feeds on past leads | Each past lead, what the connection made of it, and any differences, for your yes before switching on. |
| Test results on past chats and calls | Document | WhatsApp and calls | Test on past chats and calls |  |
| Notes on each connection | Document | Handover | Notes on each connection |  |

### What we ask the client for

| Request | Due | Details |
|---|---|---|
| Who checks the results | day 3 | One person who knows your leads well and checks the tests before each connection is switched on. |
| Your lead sources | day 4 | Every place enquiries come from today: marketplaces, WhatsApp numbers, phone numbers, website forms and others. |
| Past leads for testing | day 6 | Exports of recent leads from each marketplace and from your CRM, so we can test each connection on real past data. |
| Your lead rules | day 6 | Who gets each kind of lead, and what your team does with a duplicate. |
| Your tracked numbers | day 8 | The phone numbers you show on each marketplace, your website and your ads, and which service provides them. |

### Access we need

**Something else:** An admin user on your CRM, for our team email, to set up the incoming connections (you stay the owner).

1. Tell us which CRM you use. If it's one we set up for you, there's nothing to do.
2. In the CRM, open the settings for users or team members.
3. Invite our team email with an admin role: setting up connections needs one. We'll ask you to lower it to your staff's role once the connections are live.
4. Tell us when it's done. You can remove our access at any time.

**Something else:** The lead feed from your IndiaMART and ExporterIndia seller accounts to your CRM, set up with you on a short screen-share, without our team email needing a sign-in of its own.

1. Tell us which marketplaces send you enquiries, and who at your company runs each seller account.
2. We book a short screen-share with that person. You sign in to the seller account yourself and open the part that connects leads to a CRM.
3. Where it needs a key, you create it and paste it into the connection's settings yourself while we guide you. Never send it by message or email.
4. Where a site has no connection for CRMs, we agree a daily export instead, which your team uploads in the portal.

**WhatsApp Business:** Partner access for our business to your WhatsApp Business account, to connect its chats to your CRM, without full control.

1. Open Meta Business Suite (business.facebook.com) and choose your business portfolio.
2. Click Settings, then under Accounts choose WhatsApp accounts (it may be called Messaging accounts).
3. Choose your WhatsApp account, open its Partners tab and click Assign partner.
4. Enter the business portfolio ID we send you, allow managing messages (not full control), then click Assign.
5. If your number is on the WhatsApp Business app on a phone, tell us first: connecting it to a CRM changes how the number works, and we'll explain the choices before anything changes, so no chats are lost.

**Something else:** A user on your call-tracking or business phone service, for our team email, with a reports or developer role.

1. Tell us which service gives you your tracked or business phone numbers.
2. In its dashboard, open the settings for users or team members.
3. Invite our team email with a reports or developer role, enough to send call details to your CRM. We don't need billing or admin rights.
4. Tell us when it's done. You can remove our access at any time.

## Data clean-up and migration

**One-time.** Your records moved from spreadsheets or old software into a new system without losing history. A safe copy of the original comes first, then the clean-up (you decide every merge), a test move, and the full move, with totals and history checked against the old system.

### Stages and items

**1. Check the data** (blue)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Kick-off call | 1 | yes | High | We agree what moves, from where to where, the day of the final move, and who decides on merges and fixes. |
| Safe copy of the original data | 2–3 | yes | Critical | A full copy of every source, kept unchanged, before we touch anything. |
| Data check report | 3–8 | yes | High | Each source's records, duplicates, odd formats and gaps, with examples, in a short report. |

**2. Plan** (purple)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Field mapping | 9–12 | yes | High | Where each old field goes in the new system, and what happens to fields with no home. |
| Rules for merging and fixing | 10–13 | yes | High | How we spot duplicates and fix formats. You decide every rule that changes your records. |

**3. Clean** (orange)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Merge duplicates | 14–20 | yes | High | Likely duplicates listed for your yes or no. Only the ones you approve are merged. |
| Fix formats and fill gaps | 14–20 | no | Medium | Dates, phone numbers, addresses and names put in one format, and gaps filled from other sources or marked. |
| Your check of the cleaned data | 21–24 | yes | High | You check a sample of the cleaned records before anything moves. |

**4. Test move** (teal)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Test move of a sample | 25–27 | yes | High | A sample of records moved into a test copy of the new system. |
| Totals and history checked | 27–29 | yes | Critical | Counts, totals and a sample of records compared between the old system and the new one, line by line. |

**5. Full move** (green)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Old system closed to changes | 31 | yes | Critical | From this day, changes go into the new system only, so nothing is lost between the two. |
| Full move | 31–32 | yes | Critical | Every record moved into the new system. |
| Checks after the move | 32–35 | yes | Critical | Totals and history checked against the old system with your team. |
| Sign-off and handover | 37–39 | yes | High | A note of what moved, what was changed and why, and where the safe copy is kept. |

### Deliverables

| Deliverable | Kind | Stage | Board item | Description |
|---|---|---|---|---|
| Data check report | Document | Check the data | Data check report |  |
| Field mapping and rules | Document | Plan | Field mapping | Where every field goes, and the rules for merging and fixing, for your approval. |
| Cleaned data for your check | Other | Clean | Your check of the cleaned data |  |
| Migration sign-off | Document | Full move | Sign-off and handover | Your yes that totals and history match, and the note of what moved. |

### What we ask the client for

| Request | Due | Details |
|---|---|---|
| Who decides on merges | day 3 | One person who decides the merge and fix rules and approves the cleaned data. |
| Exports from every source | day 4 | A full export of each spreadsheet and system, as it is, or a user so we can export it. |
| Records to leave behind | day 8 | Old records you don't need in the new system, and how long your accountant or the law says to keep them. |
| The day of the final move | day 11 | A quiet day when nobody needs to change records for a few hours. |

### Access we need

**Something else:** A user on the old system and on the new one, for our team email, with read-only access to the old one where offered, to export and import the data.

1. Tell us which tools hold this work today (for example your accounting software, a CRM, a shared sheet or a marketplace seller account).
2. In each tool, open the settings for users or team members.
3. Invite our team email with the same role your own staff use for this work, not an admin, unless we agree otherwise. Where a tool has a read-only role, choose that.
4. If a tool can't add users, export the data yourself and upload it in the portal instead.
5. Tell us when it's done. You can remove our access at any time.

## Hosting and care

**Monthly.** Monthly hosting and care for your website or app: we set up or take over the hosting, then apply and test updates, watch for downtime and slow pages, make small changes and fixes, and send a short note each month on what we did.

### Stages and items

**1. Set-up** (blue)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Kick-off call | 1 | yes | High | We agree what we look after, how to ask for changes, and the best times for updates. |
| Take stock | 2–5 | yes | High | A list of the site's software, add-ons, accounts and who has access, with anything out of date. |
| Hosting set up or taken over | 5–11 | yes | Critical | Your site moved to managed hosting, or the current hosting taken over. A move happens at a quiet time, and the old copy is kept until all is well. |
| Daily backups | 6–8 | yes | High | Daily backups, kept in a separate place from the site. |
| Monitoring for downtime and slow pages | 9–11 | yes | High | We're alerted at once if the site goes down or slows, and look into it. |
| Renewal dates checked | 9–11 | no | Medium | The domain's and the security certificate's renewal dates checked, so nothing lapses. |
| First updates | 12–15 | no | High | Everything out of date updated on a copy first, checked, then on the live site. |

**2. Monthly care** (green)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Monitoring and fixes | 16–43 | no | High | Downtime and slow pages looked into as they happen, with each fix noted. |
| Small content changes | 16–43 | yes | Medium | Small changes to words, pictures and pages that you send us. |
| Software updates applied and tested | 22–28 | no | High | Updates tried on a copy first, then applied to the live site and checked. |
| Monthly note | 46–47 | yes | High | A short note on what we updated, fixed and changed, and anything coming up. |

### Deliverables

| Deliverable | Kind | Stage | Board item | Description |
|---|---|---|---|---|
| Hosting plan | Document | Set-up | Hosting set up or taken over | How and when your hosting is set up or moved, for your approval before anything changes. |

### What we ask the client for

| Request | Due | Details |
|---|---|---|
| Who asks for changes | day 3 | The people at your company who may ask us for changes, and how they'll reach us. |
| Where the site is today | day 3 | Where your site is hosted and your domain registered, and who set them up. |
| A quiet time for updates | day 6 | The days and times when a short pause on the site would matter least. |

### Access we need

**Website hosting:** An admin user on your website's hosting or site builder, for our team email, to look after updates, monitoring and backups.

1. Tell us where your website is built or hosted (for example Wix, WordPress or a hosting company).
2. Open its settings for the people who can work on the site. On Wix it's Settings, then Roles & Permissions, then Invite People. On WordPress it's Users, then Add New User. On Hostinger it's Account Sharing, in your profile menu.
3. Invite our team email with an admin role. On WordPress, choose Administrator and tick Send User Notification, so we set up our own sign-in.
4. Tell us when it's done. You can remove our access whenever you like.

**Domain registrar:** Shared access to your domain at its registrar, for our team email, without purchases or transfers.

1. Tell us where your domain is registered (for example GoDaddy, Namecheap or Hostinger). Not sure? Tell us the domain and we'll look it up.
2. Sign in there and open the page for sharing access. On GoDaddy it's Delegate Access, then Invite to Access. On Namecheap it's Domain List, then Manage next to the domain, then Sharing & Transfer, then Share Access. On Hostinger it's Account Sharing, in your profile menu.
3. Invite our team email. Choose access to the domain and its DNS only: no purchases and no transfers.
4. Tell us when you've sent the invite. You stay the owner and can remove our access at any time.

**DNS:** Edit access to your domain's DNS records, for our team email.

1. Tell us where your DNS is managed. It's usually your domain registrar; if your website uses Cloudflare, it's Cloudflare.
2. If it's your registrar, the access from the domain registrar step covers DNS too, so there's nothing more to do.
3. If it's Cloudflare: in the Cloudflare dashboard go to Members (under Manage Account) and click Invite members. Only a Super Administrator of your account can do this.
4. Enter our team email, choose your domain as the scope and Domain DNS as the role, click Create policy, then Invite members.
5. Before we change any record, we save a copy of every current record, so nothing (such as your email set-up) is lost.

**Email settings:** The name of your email provider, and a short screen-share if a setting must change. No user needed.

1. Tell us who provides your company email (for example Google Workspace, Microsoft 365, or your domain or hosting company).
2. We check your email records in DNS before we change anything, and send you a list of what we found.
3. If a setting must change at your email provider, we send you the exact steps, or join a short screen-share while you make the change.
4. We never need to read anyone's email, and we don't need a user on your email system.

## Security and backups

**Monthly.** Monthly security for your website, apps and the accounts behind them: who has access and with what role, two-step sign-in on every admin account, daily backups kept apart and tested by restoring them, and security updates applied promptly. Each person secures their own account; we never need anyone's sign-in.

### Stages and items

**1. Set-up** (blue)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Kick-off call | 1 | yes | High | We agree the systems we cover, who on your side owns each one, and who to call if something looks wrong. |
| Access review | 2–8 | yes | Critical | Everyone who has access to each system, with their role. Old staff and unknown users are removed, with your yes. |
| Two-step sign-in on admin accounts | 4–13 | yes | Critical | Each person with admin rights turns on two-step verification for their own account. We send the steps; nobody shares anything with us. |
| Daily backups kept apart | 5–9 | yes | High | Daily backups of your site and data, kept in a separate place. |
| Roles cut to each job | 7–11 | yes | High | Each person's role reduced to what their job needs. |
| Email protection records | 9–13 | yes | High | SPF, DKIM and DMARC records set up so others can't easily send email pretending to be you. Checked before and after, so your own email keeps working. |
| Security updates | 11–15 | no | High | Everything out of date updated, on a copy first. |
| Restore test | 13–15 | yes | Critical | We restore a backup to a test copy, to prove the backups work. |
| Security starting report | 17–19 | yes | High | What we found and fixed, and what's left, in plain words. |

**2. Monthly checks** (green)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Sign-in alerts reviewed | 22–49 | no | High | Unusual sign-ins and failed attempts looked into as they're flagged. A person decides what to do. |
| Security updates applied | 22–28 | no | High | Security updates applied promptly, on a copy first where they could break something. |
| Monthly access check | 36–38 | yes | High | New and departed staff checked against each system's users. |
| Monthly restore test | 41–43 | yes | High | A backup restored to a test copy again, to prove it still works. |
| Monthly security note | 46–47 | yes | High | What we checked, fixed and changed this month. |

### Deliverables

| Deliverable | Kind | Stage | Board item | Description |
|---|---|---|---|---|
| Access review | Document | Set-up | Access review | Who has access to what, and the changes we suggest, for your yes. |
| Security starting report | Document | Set-up | Security starting report |  |

### What we ask the client for

| Request | Due | Details |
|---|---|---|
| Systems to cover | day 3 | Your website, apps, email, domain and the other systems that hold customer or company data. |
| Who approves removing access | day 3 | One person who says yes before we remove anyone's access. |
| An owner for each system | day 4 | Who at your company owns each system and can add or remove its users. |
| Staff who've left | day 6 | Anyone who left in the past year, so we can check their access is gone everywhere. |

### Access we need

**Website hosting:** An admin user on your website's hosting or site builder, for our team email, to set up backups, apply security updates and review its users.

1. Tell us where your website is built or hosted (for example Wix, WordPress or a hosting company).
2. Open its settings for the people who can work on the site. On Wix it's Settings, then Roles & Permissions, then Invite People. On WordPress it's Users, then Add New User. On Hostinger it's Account Sharing, in your profile menu.
3. Invite our team email with an admin role. On WordPress, choose Administrator and tick Send User Notification, so we set up our own sign-in.
4. Tell us when it's done. You can remove our access whenever you like.

**DNS:** Edit access to your domain's DNS records, for our team email.

1. Tell us where your DNS is managed. It's usually your domain registrar; if your website uses Cloudflare, it's Cloudflare.
2. If it's your registrar, the access from the domain registrar step covers DNS too, so there's nothing more to do.
3. If it's Cloudflare: in the Cloudflare dashboard go to Members (under Manage Account) and click Invite members. Only a Super Administrator of your account can do this.
4. Enter our team email, choose your domain as the scope and Domain DNS as the role, click Create policy, then Invite members.
5. Before we change any record, we save a copy of every current record, so nothing (such as your email set-up) is lost.

**Email settings:** The name of your email provider, and a short screen-share if a setting must change. No user needed.

1. Tell us who provides your company email (for example Google Workspace, Microsoft 365, or your domain or hosting company).
2. We check your email records in DNS before we change anything, and send you a list of what we found.
3. If a setting must change at your email provider, we send you the exact steps, or join a short screen-share while you make the change.
4. We never need to read anyone's email, and we don't need a user on your email system.

## Support

**Monthly.** A named person to message when something needs changing or stops working, through the portal, email or WhatsApp. They learn your set-up first, then handle each request or bring in the right person, keep a list of where each one stands, and check in with you every month.

### Stages and items

**1. Set-up** (blue)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Kick-off call | 1 | yes | High | We introduce your named contact, and agree how to reach us, the reply times, and what counts as urgent. |
| Learn your set-up | 2–8 | no | High | Your systems, accounts and who looks after each, written down so anyone on our team can help. |
| How to ask for help | 3–5 | yes | High | A short note for your team on raising a request in the portal, by email or on WhatsApp, and what to include. |
| Open requests list | 4–5 | yes | Medium | One list in the portal of every open request and where it stands. |

**2. Monthly support** (green)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Requests handled | 8–35 | yes | High | Each request answered by your named person, or passed to the right specialist. |
| Short guides for your team | 15–28 | yes | Medium | How-to notes for the questions your team asks most. |
| Monthly summary | 34–35 | yes | Medium | What was asked, what was done, and what's still open. |
| Monthly check-in | 35 | yes | Medium | We go through the month's requests and anything you're planning, with advice before you start something new. |

### Deliverables

| Deliverable | Kind | Stage | Board item | Description |
|---|---|---|---|---|
| How to ask for help | Document | Set-up | How to ask for help |  |

### What we ask the client for

| Request | Due | Details |
|---|---|---|
| Who may raise requests | day 3 | The people at your company who may ask us for help, and how each prefers to reach us. |
| What counts as urgent | day 4 | The problems that stop your business, so we treat them first. |
| Your systems and accounts | day 6 | The website, apps and tools we support, and who at your company looks after each. |

### Access we need

**Website hosting:** An admin user on the website or app we support, for our team email (not needed if we built it or already look after it).

1. Tell us where your website is built or hosted (for example Wix, WordPress or a hosting company).
2. Open its settings for the people who can work on the site. On Wix it's Settings, then Roles & Permissions, then Invite People. On WordPress it's Users, then Add New User. On Hostinger it's Account Sharing, in your profile menu.
3. Invite our team email with an admin role. On WordPress, choose Administrator and tick Send User Notification, so we set up our own sign-in.
4. Tell us when it's done. You can remove our access whenever you like.

## AI OS rollout

**One-time.** One piece of your work moved onto an AI OS, step by step: audit, test on past work, shadow mode, assisted, then live. Mostly plain software, AI only where judgement is needed, and a person approves anything that matters. Each stage earns the right to the next.

### Stages and items

**1. Audit** (blue)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Kick-off and goals | 1 | yes | High | We agree which piece of work to look at first, and what a good result looks like for you. |
| Watch the work being done | 2–6 | yes | High | We sit with your team and map each step: what comes in, who decides, what goes out, and where it goes wrong. |
| Collect past examples | 2–7 | yes | High | Real past cases and what was decided in each, to test against later. |
| Choose where AI helps | 6–8 | yes | High | Most steps become plain software. AI goes only where judgement is needed, and a person approves anything that matters. |
| Audit report and plan | 9–10 | yes | High | What we found, what we'll build first, and what stays with people, for you to approve. |

**2. Test on past work** (purple)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Build the first workflow | 11–17 | no | High | Built into the tools your team already uses wherever possible, with every exception sent to a person. |
| Run it on past cases | 16–19 | yes | High | The workflow works through past cases, and we compare its answers with what your team decided. |
| Review the differences together | 20–21 | yes | High | We go through every case where it answered differently, and fix the cause. |
| Ready for shadow mode? | 22 | yes | Critical | We move on only when you're happy with the results on past work. |

**3. Shadow mode** (orange)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Run in shadow mode | 23–36 | yes | High | It works on real cases alongside your team, but nothing it does reaches anyone. We compare its work with your team's. |
| Build for the exceptions | 26–32 | no | High | Cases it can't handle go to a person, with the reason. Build for these, not just the easy cases. |
| Shadow results review | 37–38 | yes | Critical | We review the results with you and decide together whether it's ready to assist. |

**4. Assisted** (teal)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Switch on assisted mode | 39 | yes | High | It drafts the work, and a person checks and approves each one before anything goes out. |
| Train your team | 40–42 | yes | High | Short sessions on approving, correcting and handing a case to a person. |
| Watch what people change | 39–52 | no | Medium | Every correction and refusal is reviewed, and the workflow improved from them. |
| Assisted results review | 53–54 | yes | Critical | We decide with you which kinds of work, if any, may run on their own. |

**5. Live** (green)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Go live | 55 | yes | Critical | The kinds of work you agreed run on their own. Anything that matters still waits for a person's approval. |
| Watch and improve | 55–68 | yes | Medium | We check the results every week, review exceptions, and improve it. |
| Handover and what's next | 69–70 | yes | Medium | How it works, who to call, and which piece of work to look at next. |

### Deliverables

| Deliverable | Kind | Stage | Board item | Description |
|---|---|---|---|---|
| Audit report and plan | Document | Audit | Audit report and plan |  |
| Results on past work | Document | Test on past work | Run it on past cases |  |
| Shadow mode results | Document | Shadow mode | Shadow results review |  |
| Team guide | Document | Assisted | Train your team | How to approve, correct and hand over cases. |
| Go-live sign-off | Other | Live | Go live | Your yes to the kinds of work that may run on their own. |

### What we ask the client for

| Request | Due | Details |
|---|---|---|
| Who owns this on your side | day 3 | One person who knows the work well and decides what the system may do. |
| Time with the people who do the work | day 4 | A few hours with the people who do this work today, so we see how it's really done. |
| The rules you follow | day 6 | Any written rules, price lists, templates or checklists used for this work. |
| Past examples | day 7 | Real past cases of this work, with what was decided in each, so we can test against them. |

### Access we need

**Something else:** A user on each tool the work runs in, with the same role as the people who do the work (not an admin).

1. Tell us which tools hold this work today (for example your accounting software, a CRM, a shared sheet or a marketplace seller account).
2. In each tool, open the settings for users or team members.
3. Invite our team email with the same role your own staff use for this work, not an admin, unless we agree otherwise. Where a tool has a read-only role, choose that.
4. If a tool can't add users, export the data yourself and upload it in the portal instead.
5. Tell us when it's done. You can remove our access at any time.

## Other project

**One-time.** A short plan for work that fits no other service: agree the scope, do the work, take your feedback, and hand over. Edit it to fit the job.

### Stages and items

**1. Plan** (blue)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Kick-off call | 1 | yes | High | We agree what's needed, what a good result looks like, and the dates. |
| Agree the scope and plan | 2–4 | yes | High | What we'll deliver and when, for you to confirm. |

**2. Do the work** (orange)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| First version | 5–11 | yes | High | We do the work and send you the first version. |
| Your feedback | 12–14 | yes | High | You tell us what to change. |
| Changes from your feedback | 15–17 | yes | Medium | We make the changes and send the work again. |

**3. Hand over** (green)

| Item | Days | Client sees | Priority | Description |
|---|---|---|---|---|
| Final approval | 18–19 | yes | High | You approve the finished work. |
| Handover | 20–21 | yes | Medium | The finished work and its files, in your files library. |

### Deliverables

| Deliverable | Kind | Stage | Board item | Description |
|---|---|---|---|---|
| Scope and plan | Document | Plan | Agree the scope and plan |  |
| Finished work | Other | Hand over | Final approval |  |

### What we ask the client for

| Request | Due | Details |
|---|---|---|
| What you need and by when | day 2 | What the work is for, what a good result looks like, and any dates that matter. |
| Files and examples | day 4 | Anything we should work from: files, examples or earlier versions. |

### Access we need

None.
