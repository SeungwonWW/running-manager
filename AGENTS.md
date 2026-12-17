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
<!-- stack-context:naver-maps:end -->
