# Lobo — Los Hombres Lobo de Castronegro (app)

> The main README, in Spanish, is at the [repository root](../README.md). This file is a short English summary for developers.

Lobo is a real-time, browser-based Werewolf (social-deduction) game for private groups. A host creates a four-digit room, shares an invite URL or QR code, configures roles and timers, and runs a complete game across several browsers, one per player.

## Highlights

- **React 19 + TypeScript 5.9 (strict) + Vite 7**, lazy-loaded routes, separate vendor chunks.
- **Firebase Anonymous Auth + Realtime Database** with deny-by-default Rules that keep roles, night votes and role actions on private paths (`roomPrivate/…`) and never on public player records.
- **Serverless coordination:** transactional room-code reservation, start/reset claims, idempotent action receipts, phase versions and game-instance IDs that reject stale clients, and 15-second leases for resolution takeover.
- **Pure game engine** in `src/utils` (roles, night order, voting, deaths, victory) with no Firebase imports, unit-tested in isolation.
- **Tests:** Vitest logic and component suites with an in-memory Firebase mock, a full-game simulation, and Rules tests against the Firebase Emulator (`demo-lobo-the-game`, never production).

## Quick start

Requirements: Node.js 20+, npm, and a Firebase project with Realtime Database and Anonymous Authentication enabled. Java 17+ and the Firebase CLI are needed only for `npm run test:rules`.

```bash
npm install
cp .env.local.example .env.local   # fill in the six VITE_FIREBASE_* values
npm run dev
```

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite development server |
| `npm run dev:emulators` | Vite against the local Auth + Realtime Database emulators (no credentials needed) |
| `npm run typecheck` | Strict TypeScript project check |
| `npm run lint` | ESLint, including React Hooks rules |
| `npm run test:unit` | Logic and component tests with Firebase mocks |
| `npm run test:simulation` | Complete mocked game simulation |
| `npm run test:rules` | Auth + Realtime Database emulator Rules tests |
| `npm run build` | Type-check and optimized Vite build |

## Security model in one paragraph

Authentication proves a Firebase identity, Rules bind that UID to the paths it may use, and transactions coordinate concurrent clients. There are no Cloud Functions, so role assignment, phase results, deaths and the winner are still calculated by the host browser: the game is meant for **trusted private groups**. Moving those four flows to server commands is the planned next step. See [docs/SECURITY_LIMITATIONS.md](docs/SECURITY_LIMITATIONS.md).

## Documentation

[Architecture](docs/ARCHITECTURE.md) · [Game rules](docs/GAME_RULES.md) · [Security](docs/SECURITY_LIMITATIONS.md) · [Known issues audit](docs/KNOWN_ISSUES.md) · [Firebase setup](docs/FIREBASE_SETUP.md) · [Deployment](docs/DEPLOYMENT.md) · [Manual playthrough checklist](docs/PLAYTHROUGH_CHECKLIST.md) · [Legacy room policy](docs/LEGACY_ROOM_POLICY.md)

Older design notes are kept in [docs/historial](docs/historial/README.md) for reference only.
