# Lobo Game Tests

The suite uses **Vitest**, **React Testing Library** and, for the security Rules, the **Firebase Emulator Suite**.

## Structure

| Path | What it covers |
| --- | --- |
| `setup.ts` | In-memory Firebase Realtime Database mock used by every non-Rules suite, so tests never contact a live backend |
| `logic/gameRules.test.ts` | Voting, Sheriff double vote, tie-breaks, night order, Witch potions, Hunter, Lovers chain and victory priority |
| `logic/roles.test.ts`, `logic/roles_composition.test.ts` | Role assignment (Fisher–Yates) and composition validation |
| `logic/voting.test.ts`, `logic/vote_updates.test.ts` | Exile voting flow and the vote update builder (no public night votes) |
| `logic/pending_decision.test.ts` | Pending-decision builder keeps the actor off public data |
| `logic/game_start.test.ts`, `logic/host_modes.test.ts` | Room creation, joining, start requirements, narrated host vs. moderator, replay reset |
| `logic/night_kill_bug.test.ts`, `logic/little_girl_view.test.ts` | Werewolf vote tally and the Little Girl observation |
| `logic/phase2Security.test.ts` | UID/player/session separation, stale-action rejection, atomic room reservation, leases and fallbacks |
| `components/` | `AuthProvider` anonymous sign-in states and the lobby UI |
| `full_simulation.test.ts` | A complete mocked game from lobby to victory |
| `rules/database.rules.test.ts` | `database.rules.json` against the Auth + Realtime Database emulators (project `demo-lobo-the-game`) |
| `logic/_timers.ts` | Shared default timer settings for tests |

## Running tests

```bash
npm run test:unit         # logic + components
npm run test:simulation   # full mocked game
npm test -- --run         # every non-Rules suite
npm run test:rules        # Rules tests; needs Java 17+ and the Firebase CLI
```

Run a single file with `npx vitest --run tests/logic/voting.test.ts`.
