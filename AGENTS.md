# AGENTS.md

<!-- stack-context:vercel:start -->
## Vercel

This project deploys to Vercel and runs its daily job with Vercel Schedules
(beta, static schedule in `Asia/Seoul`). Cron Jobs are legacy; do not use them.
Vercel docs change often. When work touches deployment, cron or schedules,
functions, environment variables, or storage, first fetch the current official
docs index at https://vercel.com/llms.txt and read the relevant pages, then
reconcile them with the project's installed Vercel and framework versions.
Use the `deploy-to-vercel` skill for deployment and the `vercel-schedules`
skill for scheduled jobs.
<!-- stack-context:vercel:end -->

<!-- stack-context:naver-maps:start -->
## NAVER Maps

The runner map uses the NAVER Maps JavaScript API v3 (NAVER Cloud Platform
Maps product). No official agent skill exists. When work touches the map,
first read the current official docs at
https://navermaps.github.io/maps.js.ncp/docs/ and reconcile them with the
script version the project loads.

Location search uses two NAVER APIs, called from the server so keys stay
secret. No official agent skill exists for either. When work touches search,
first read the current official docs and reconcile them with the request
format the project sends:
- Place names: NAVER API HUB local search
  (`https://naverapihub.apigw.ntruss.com/search/v1/local`; the old NAVER
  Developers Search API stops issuing new keys on 2026-07-31), keyed by a
  NAVER API HUB application.
- Addresses: NCP Maps Geocoding
  (https://api.ncloud-docs.com/docs/application-maps-geocoding), keyed by the
  same NCP Maps application as the map.
<!-- stack-context:naver-maps:end -->

<!-- stack-context:neon:start -->
## Neon Postgres

The database is Neon Postgres, provisioned through the Vercel Marketplace.
When work touches the database, connections, or migrations, use the `neon`
and `neon-postgres` skills, fetch the current docs index at
https://neon.com/docs/llms.txt, and reconcile it with the installed
`@neondatabase/serverless` version.
<!-- stack-context:neon:end -->

<!-- stack-context:drizzle:start -->
## Drizzle ORM

The app reads and writes the database through Drizzle ORM. No official agent
skill exists. When work touches schema, queries, or migrations, first fetch
the current docs index at https://orm.drizzle.team/llms.txt and reconcile it
with the installed `drizzle-orm` and `drizzle-kit` versions.
<!-- stack-context:drizzle:end -->

<!-- stack-context:tailwind:start -->
## Tailwind CSS

Styling uses Tailwind CSS v4. No official agent skill or llms.txt exists.
When work touches styling setup or utilities, read the current official docs
at https://tailwindcss.com/docs and reconcile them with the installed
`tailwindcss` version.
<!-- stack-context:tailwind:end -->

<!-- stack-context:testing:start -->
## Tests

Unit tests run with Vitest; run all tests with `npm test`. When work touches
test setup, fetch the current docs index at https://vitest.dev/llms.txt and
reconcile it with the installed `vitest` version. To check the running app in
a browser, use the `playwright-cli` skill; for Next.js dev-server checks, use
the `next-dev-loop` skill.
<!-- stack-context:testing:end -->

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
