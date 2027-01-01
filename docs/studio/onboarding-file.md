# The client onboarding file

A real client's set-up, kept in the client's own workspace (never in this repo), and loaded into a running Studio OS install with `node scripts/studio-load.ts` (task 28). One JSON file per client. Dates are `YYYY-MM-DD`. Money is whole paise, or `null` when the price isn't set yet (it's never invented). Every field not marked required may be left out.

```jsonc
{
  "client": {
    "name": "…",                      // required
    "status": "onboarding",           // lead | onboarding | active | paused
    "industry": "…", "city": "…", "website": "https://…",
    "email": "…", "phone": "+91…", "gstin": "…", "address": "…",
    "colour": "blue",                 // a group colour from vocab.ts
    "notes": "…",                     // internal: only the team sees it
    "portal_welcome": "…"             // shown to the client in the portal
  },
  "contacts": [
    { "name": "…", "title": "…", "email": "…", "phone": "…",
      "can_approve": true, "portal": true, "notify": "email" }  // notify: email | whatsapp | none
  ],
  "projects": [
    {
      "service": "website",           // required: a service id from vocab.ts
      "name": "…",                    // default: the service's name
      "billing": "one_time",          // one_time | monthly; default: the playbook's
      "status": "planning",           // planning | active | waiting | on_hold | done | cancelled
      "start": "2027-01-11",          // required
      "fee": null,
      "summary": "…",                 // shared with the client
      "internal_note": "…",
      "playbook": true,               // build the stages, items, deliverables, requests and access from the playbook
      "items": [                      // more board items, added after the playbook's
        { "stage": "Kick-off",        // a stage name; made if the project doesn't have it yet
          "title": "…", "start": "…", "due": "…", "status": "not_started",
          "priority": "medium", "show_client": true, "description": "…", "internal_note": "…" }
      ],
      "deliverables": [ { "title": "…", "kind": "design", "description": "…" } ],
      "requests": [ { "title": "…", "details": "…", "due": "…" } ]
    }
  ],
  "access": [                         // the client's access checklist (beyond the playbooks')
    { "system": "registrar", "what": "…", "how": "…", "status": "needed", "project": "website" }
  ],
  "meetings": [                       // meetings already held, with what was decided
    { "title": "…", "at": "2026-12-30T11:00", "attendees": "…", "notes": "…",
      "decisions": ["…"], "actions": [ { "text": "…", "due": "…", "project": "website" } ],
      "shared": false }
  ],
  "threads": [                        // team-only notes to start with (nothing is sent to the client)
    { "subject": "…", "team_only": true, "posts": ["…"] }
  ]
}
```

- `project` in `access` and `actions` names a project by its service id.
- An action with `project` becomes a board item on that project's first stage.
- Loading refuses a file whose client name already exists on the install, unless `--replace` is given.
