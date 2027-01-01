// The security and backups playbook, billed monthly: an access review,
// two-step sign-in on every admin account, roles cut to each job, backups
// kept apart and proved by restoring them, then monthly checks. Nobody
// shares a sign-in with us: each person secures their own account.
import { DNS, EMAIL_SETTINGS, HOSTING_SECURITY } from "./access.ts";
import type { Playbook } from "./types.ts";

export const SECURITY: Playbook = {
  service: "security",
  name: "Security and backups",
  about: "Monthly security for your website, apps and the accounts behind them: who has access and with what role, two-step sign-in on every admin account, daily backups kept apart and tested by restoring them, and security updates applied promptly. Each person secures their own account; we never need anyone's sign-in.",
  billing: "monthly",
  stages: [
    {
      name: "Set-up",
      colour: "blue",
      items: [
        { title: "Kick-off call", start: 0, days: 1, show_client: true, priority: "high", description: "We agree the systems we cover, who on your side owns each one, and who to call if something looks wrong." },
        { title: "Access review", start: 1, days: 7, show_client: true, priority: "critical", description: "Everyone who has access to each system, with their role. Old staff and unknown users are removed, with your yes." },
        { title: "Two-step sign-in on admin accounts", start: 3, days: 10, show_client: true, priority: "critical", description: "Each person with admin rights turns on two-step verification for their own account. We send the steps; nobody shares anything with us." },
        { title: "Daily backups kept apart", start: 4, days: 5, show_client: true, priority: "high", description: "Daily backups of your site and data, kept in a separate place." },
        { title: "Roles cut to each job", start: 6, days: 5, show_client: true, priority: "high", description: "Each person's role reduced to what their job needs." },
        { title: "Email protection records", start: 8, days: 5, show_client: true, priority: "high", description: "SPF, DKIM and DMARC records set up so others can't easily send email pretending to be you. Checked before and after, so your own email keeps working." },
        { title: "Security updates", start: 10, days: 5, show_client: false, priority: "high", description: "Everything out of date updated, on a copy first." },
        { title: "Restore test", start: 12, days: 3, show_client: true, priority: "critical", description: "We restore a backup to a test copy, to prove the backups work." },
        { title: "Security starting report", start: 16, days: 3, show_client: true, priority: "high", description: "What we found and fixed, and what's left, in plain words." },
      ],
    },
    {
      name: "Monthly checks",
      colour: "green",
      items: [
        { title: "Sign-in alerts reviewed", start: 21, days: 28, show_client: false, priority: "high", description: "Unusual sign-ins and failed attempts looked into as they're flagged. A person decides what to do." },
        { title: "Security updates applied", start: 21, days: 7, show_client: false, priority: "high", description: "Security updates applied promptly, on a copy first where they could break something." },
        { title: "Monthly access check", start: 35, days: 3, show_client: true, priority: "high", description: "New and departed staff checked against each system's users." },
        { title: "Monthly restore test", start: 40, days: 3, show_client: true, priority: "high", description: "A backup restored to a test copy again, to prove it still works." },
        { title: "Monthly security note", start: 45, days: 2, show_client: true, priority: "high", description: "What we checked, fixed and changed this month." },
      ],
    },
  ],
  deliverables: [
    { title: "Access review", kind: "document", stage: "Set-up", item: "Access review", description: "Who has access to what, and the changes we suggest, for your yes." },
    { title: "Security starting report", kind: "document", stage: "Set-up", item: "Security starting report" },
  ],
  requests: [
    { title: "Systems to cover", details: "Your website, apps, email, domain and the other systems that hold customer or company data.", due: 2 },
    { title: "Who approves removing access", details: "One person who says yes before we remove anyone's access.", due: 2 },
    { title: "An owner for each system", details: "Who at your company owns each system and can add or remove its users.", due: 3 },
    { title: "Staff who've left", details: "Anyone who left in the past year, so we can check their access is gone everywhere.", due: 5 },
  ],
  access: [HOSTING_SECURITY, DNS, EMAIL_SETTINGS],
};
