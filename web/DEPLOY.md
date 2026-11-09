# Deploying suvriti.com

Status (9 Nov 2026): not deployed yet. The Worker `suvriti-web` hasn't been
created, there's no GitHub repository, and suvriti.com isn't registered.

## How it will run

- Cloudflare Worker `suvriti-web` with static assets from `dist/`
  (`wrangler.jsonc`). Pages are served without running code; the Worker
  handles `/api/*` only.
- Deploy on push: Cloudflare Workers Builds (Cloudflare's built-in GitHub
  integration) watches `main`. No GitHub Actions, no secrets in the repository.
  - Root directory: repository root
  - Build command: `cd web && npm install && npm run build`
  - Deploy command: `cd web && npx wrangler deploy`. Once the D1 database
    arrives (founding-sprint applications), this becomes
    `cd web && npx wrangler d1 migrations apply DB --remote && npx wrangler deploy`,
    so migrations run as part of every deploy.
  - Watch paths: `web/*`
  - A commit that fails `npm run build` (type checks included) doesn't
    deploy; the live site keeps its last good version.
- Until the domain exists, the site lives at
  `https://suvriti-web.<account>.workers.dev`, which `public/_headers` keeps
  out of search results.

## One-time setup (to do)

1. Create a GitHub repository for this folder and push `main`.
2. In Cloudflare, go to Workers & Pages, then Create, then Import a
   repository. Pick the repository and fill in the settings above. Workers
   Builds can also be created through the Cloudflare API.
3. Check the workers.dev address, then the security headers:
   `curl -sI https://suvriti-web.<account>.workers.dev/`.
4. Later: register suvriti.com, add it under Domains & Routes, and redirect
   www to the bare domain.

## Rolling back

Cloudflare dashboard, then Workers & Pages, then suvriti-web, then
Deployments. Promote an earlier version. Build logs are there too.

## Manual deploy (only if a push can't be used)

`npm run deploy` builds and replaces the live site. Ask first.
