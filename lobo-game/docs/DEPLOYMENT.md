# Deployment and Rollback

## Current state

- Project: `lobo-the-game`.
- Realtime Database: strict `database.rules.json` deployed and post-deploy matched on 2026-07-13.
- Authentication: Anonymous sign-in verified with temporary users; no permanent test users remain.
- Cloud Functions: API disabled, billing disabled, none deployed.
- Hosting: remote site `lobo-the-game` exists; there is no local `hosting` block/target, and Phase 3 made no Hosting deployment or change.

## Release checks

```powershell
npm install
npm run typecheck
npm run lint
npm run test:unit
npm run test:simulation
npm test -- --run
npm run test:rules
npm run build
npm audit
npm audit --omit=dev
```

Review `git diff`, confirm `.env.local` is ignored, inspect `dist` with `npm run preview`, and execute [`PLAYTHROUGH_CHECKLIST.md`](PLAYTHROUGH_CHECKLIST.md) on target browsers/devices. The production build assumes root-path hosting (`base` is Vite default) and client-side routing, so any host must rewrite unknown paths to `/index.html`.

## Rules deployment

Confirm active account and project, rerun the emulator suite, then deploy only Database Rules:

```powershell
firebase use lobo-the-game
firebase projects:list
npm run test:rules
firebase deploy --only database
firebase database:get /.settings/rules --project lobo-the-game --output <temporary-file>.json
```

Compare the retrieved JSON semantically with `database.rules.json`, then remove the temporary file. Never deploy the permissive backup as a routine rollback. If strict Rules cause a confirmed outage, prefer a corrected strict ruleset; any emergency permissive rollback requires explicit security-owner approval and immediate follow-up.

## Application hosting

Hosting is intentionally unconfigured locally. Although the remote project has a site named `lobo-the-game`, repository ownership and overwrite intent were not established. Before deployment, explicitly select that site or a dedicated target, add `public: "dist"`, an SPA rewrite to `/index.html`, and reviewed cache headers. Verify invite-link origin, direct navigation, audio assets, environment values, and source-map policy. Then use `firebase deploy --only hosting:<target>` only for that confirmed target.

## Functions migration

Do not enable billing or the Functions API as part of frontend deployment. When authorized, create a separate Functions workspace, extract a shared pure rule package, implement all critical authority operations, test with emulators, deploy functions, verify commands, switch the frontend, and only then restrict authoritative fields to Functions. Rollback must restore the client coordinator and compatible Rules together; never leave a half-migrated flow.

## Data cleanup

Current rooms expire after 24 hours but are retained. A future scheduled job should first mark eligible rooms closed, wait a documented retention period, recheck `updatedAt`, and atomically remove public, private, and action paths. It must support emulator/dry-run testing and idempotent retries.
