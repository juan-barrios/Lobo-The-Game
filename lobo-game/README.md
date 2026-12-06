# Lobo — Los Hombres Lobo de Castronegro

Lobo is a real-time, browser-based social-deduction game for private groups. A host creates a four-digit room, shares an invite URL or QR code, configures roles and timers, and coordinates a complete Werewolf game across multiple browsers. The current Phase 3 classification is **suitable for trusted private groups**: strict Realtime Database Rules are deployed, but critical game outcomes are still calculated by the host browser rather than a trusted server.

## Features

- Anonymous Firebase Authentication with UID-bound player and browser-session identity.
- Transactional room-code reservation, joining, start/reset claims, action receipts, phase guards, and resolution leases.
- Invite URLs, QR codes, waiting room, presence, reconnection, host transfer, kicking, leaving, moderator mode, and replay.
- Werewolf voting, Seer inspection, Cupid and lovers, Witch potions, Hunter shot, Little Girl observation, Sheriff election/succession, exile voting, and three automatic victory types.
- Optional host-device narration, configurable timers, paused timers during pending actions, and manual phase controls.
- Public/private Realtime Database path separation and schema-v2-only access under deployed strict Rules.

## Implemented game rules

- **Villager:** no night action; wins with the village when every Werewolf is dead.
- **Werewolf:** votes for a living non-Werewolf at night; the pack wins when living Werewolves equal or outnumber living non-Werewolves.
- **Seer:** inspects one player during each Seer phase. The one-shot request authorizes only the selected role read; discoveries remain private to the Seer.
- **Cupid and Lovers:** Cupid links two players on the first night. Either lover's death immediately chains to the other. If the last two living players are cross-team lovers, they win together before normal team victory is evaluated.
- **Witch:** has one healing potion and one poison potion for the entire game. Either, both, or neither may be used on a Witch turn; poison must target another living player.
- **Hunter:** death pauses resolution for one shot at a living target. After 15 seconds, the host or moderator may skip; the shot is then consumed.
- **Little Girl:** once per night during the Werewolf phase, sees one randomly selected living Werewolf for four seconds. Each peek has a 25% chance of her being caught, in which case she dies at dawn. The identity is memory-only and is not restored or replayed.
- **Sheriff:** elected by vote and has a double-weight exile vote. Death pauses resolution for succession; after 15 seconds the host or moderator may skip, leaving no Sheriff.
- **Voting ties:** the first exile tie causes one revote; a second consecutive tie exiles one of the tied players chosen at random. Sheriff voting and normal exile voting are separate flows.
- **Death reveal:** the configured `revealRoleOnDeath` option controls public reveal; private roles remain off schema-v2 public player records.

See [docs/GAME_RULES.md](docs/GAME_RULES.md) for the exact flow and victory priority.

## Technology

React 19, TypeScript 5.9, Vite 7, React Router 7, Firebase Authentication and Realtime Database, `qrcode.react`, Vitest, Testing Library, ESLint, and the Firebase Emulator Suite. Cloud Functions, Firebase Hosting, Firestore, and Storage are not used by the application.

## Local setup

Requirements: Node.js 20 or newer, npm, Java 17+ for the Realtime Database emulator, and Firebase CLI access when deploying.

```powershell
npm install
Copy-Item .env.local.example .env.local
npm run dev
```

Fill `.env.local` with the registered Firebase web-app values. Required variables are:

```dotenv
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_DATABASE_URL=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

Startup fails with a clear error when any required variable is missing. Never commit `.env.local`. For a separate Firebase project, create a Realtime Database, enable Anonymous Authentication, register a web app, and deploy the included Rules. The authorized production project for this repository is `lobo-the-game`; always confirm the active project before deployment.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite development server |
| `npm run typecheck` | Strict TypeScript project check |
| `npm run lint` | ESLint, including React Hooks rules |
| `npm run test:unit` | Logic and component tests with Firebase mocks |
| `npm run test:simulation` | Complete mocked game simulation |
| `npm test -- --run` | All non-Rules Vitest suites |
| `npm run test:rules` | Auth + Realtime Database emulator Rules tests |
| `npm run build` | Type-check and optimized Vite build |
| `npm run preview` | Serve the production build locally |
| `npm audit --omit=dev` | Production dependency audit |

The emulator command uses the isolated demo project `demo-lobo-the-game`; it does not contact production data.

## Firebase and deployment

`firebase.json` configures Authentication and Realtime Database emulators plus `database.rules.json`. Strict Rules were deployed to `lobo-the-game` on 2026-07-13 and verified against the local file. Deploy Rules only after emulator tests pass:

```powershell
firebase use lobo-the-game
npm run test:rules
firebase deploy --only database
```

No Functions directory or local Hosting target is configured. A remote site named `lobo-the-game` exists, but Phase 3 did not deploy or overwrite it because local SPA rewrites and ownership intent are not configured. See [docs/FIREBASE_SETUP.md](docs/FIREBASE_SETUP.md) and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Architecture and security

Routes are lazy loaded: `/`, `/join/:roomCode`, `/room/:roomCode`, `/game/:roomCode`, and `/game-over`. `AuthContext` gates anonymous authentication; `GameContext` owns synchronized room state and commands; pure helpers in `src/utils` implement voting, night order, roles, death resolution, and victory; `src/services` contains Firebase transactions, identity, session, presence, authority, and lease coordination.

Public state is under `rooms/{roomCode}`. Private roles and decisions are under `roomPrivate/{roomCode}`. Idempotent public action receipts are under `roomActions/{roomCode}/{gameInstanceId}`. UID, logical player ID, browser session ID, and connection ID are separate. Phase versions and game-instance IDs reject stale actions; 15-second leases permit resolution takeover.

Authentication proves a Firebase identity, Rules bind that UID to allowed paths, and transactions coordinate concurrent clients. They do **not** make host-generated role assignments, phase results, deaths, or winners trustworthy. A modified host client can still manipulate authoritative outcomes. Legacy schema-v1 rooms are retained but are unreadable and unwritable to clients; users must create schema-v2 rooms.

## Known limitations

- No trusted Cloud Functions boundary; critical outcomes remain host-client authoritative.
- Anonymous identity normally restores only in the same browser profile, not automatically across devices.
- Little Girl observations are intentionally brief and non-restorable.
- Browser autoplay may block narration until user interaction; missing audio fails gracefully.
- Rooms have a 24-hour expiry and clients block expired activity, but there is no scheduled cleanup service.
- Automated browser/multi-device tests are not installed; the documented manual matrix has not been executed in this environment.
- Firebase Hosting exists remotely but is not configured locally and was not deployed or changed in Phase 3.
- The 34 retained schema-v1 rooms are inaccessible to current clients and require administrator archival/retention decisions.

Further detail: [architecture](docs/ARCHITECTURE.md), [security limitations](docs/SECURITY_LIMITATIONS.md), [legacy policy](docs/LEGACY_ROOM_POLICY.md), and [manual test plan](docs/MANUAL_TEST_PLAN.md).
