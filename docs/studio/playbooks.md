# Studio OS: service playbooks

Drafted by the agent overnight on 31 December 2026, for Neelesh to correct: wording, durations, what the client sees, and the access steps.

A playbook is what a new project of one service starts with: the board's stages and items, the deliverables the client approves, what we ask the client for, and the access we need. When the team adds a client and picks a service (task 8b), the project is created from its playbook. An edited copy saved in Settings replaces the built-in one for its service.

How to read this page:
- **Days** count from the project's start date, which is day 1. An item on days 2–4 starts on day 2 and is due on day 4. They are calendar days, weekends included.
- **Client sees: yes** means the item and its description show in the client's portal. Items marked no are for our team only.
- **Monthly playbooks** (SEO and Digital marketing) plan the set-up and the first month. Planning the months after that isn't built yet.
- **Access steps** never ask for a password: the client adds our team email (or, on Meta, our business) with a named role, or tells us what we need to know. The menu names were checked against each product's help pages on 31 December 2026. Products rename their menus often, so please confirm them before a client sees them.
- The source is `os/shared/products/studio/playbooks/`, one file per service, with the shared access steps in `access.ts`. Corrections go there; this page was generated from it.

| Playbook | Billing | Stages | Items | Planned length |
|---|---|---|---|---|
| [Website](#website) | One-time | 6 | 29 | 62 days |
| [Branding](#branding) | One-time | 4 | 16 | 39 days |
| [SEO](#seo) | Monthly | 2 | 15 | 52 days (set-up and the first month) |
| [Digital marketing](#digital-marketing) | Monthly | 5 | 16 | 52 days (set-up and the first month) |
| [CRM set-up](#crm-set-up) | One-time | 5 | 17 | 59 days |
| [AI OS rollout](#ai-os-rollout) | One-time | 5 | 19 | 70 days |
| [Other project](#other-project) | One-time | 3 | 7 | 21 days |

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
