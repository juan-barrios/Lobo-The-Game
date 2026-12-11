# Firebase Setup

## Production project

The authorized project is `lobo-the-game`; its default Realtime Database instance is `lobo-the-game-default-rtdb`. Anonymous Authentication and Realtime Database are required. A registered web app supplies the public SDK configuration. Cloud Functions and Hosting are not part of the current runtime.

Never copy credentials into documentation or Git. Copy `.env.local.example` to `.env.local` and set the six required `VITE_FIREBASE_*` values from Firebase Console > Project settings > Your apps. Source startup validation rejects missing values.

## Local emulators

Java 17+ and Firebase CLI are required. `npm run test:rules` starts isolated Auth and Database emulators on ports 9199 and 9100 for project `demo-lobo-the-game`, runs the Rules tests, and stops them. No production credentials or data are used.

For interactive emulator work:

```powershell
firebase emulators:start --project demo-lobo-the-game --only auth,database
```

The browser application does not currently auto-connect to emulators; use the Rules test harness for isolated validation unless emulator connection flags are deliberately added.

## Rules

`database.rules.json` defaults to deny, requires Authentication, denies schema-v1 rooms, binds public/private paths to UID, rejects expired/closed writes, and checks game instance and phase version. Validate with the emulator before deployment:

```powershell
firebase use lobo-the-game
npm run test:rules
firebase deploy --only database
```

The pre-Phase-3 deployed Rules are preserved in `docs/historial/rules/database.rules.before-phase3-2026-07-13.json`. Rollback is an explicit administrator decision because those Rules permit public room access; prefer fixing forward. If emergency rollback is approved, temporarily point `firebase.json` at the backup, deploy only `database`, then restore the strict filename.

## Backups and room data

Do not export production room contents into Git. An administrator can create a protected local export with:

```powershell
firebase database:get / --project lobo-the-game --export --output <secure-outside-repository>.json
```

Store exports encrypted with access controls. The repository contains only a non-sensitive legacy metadata inventory. Do not fabricate UIDs or rewrite schema-v1 ownership.

## Functions feasibility

As verified on 2026-07-13, project billing is disabled and the Cloud Functions API is disabled. There is no Functions directory or shared server package. Do not enable the API, alter billing, or deploy partial Functions without project-owner authorization and a coherent authority migration.
