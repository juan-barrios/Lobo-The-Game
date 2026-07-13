# Architecture

## Runtime layers

1. `src/main.tsx` mounts `App`.
2. `AuthProvider` waits for an existing Firebase user or signs in anonymously before rendering the game.
3. `GameProvider` restores the session hint, validates UID/session/removal/lifecycle state, subscribes to the room, and exposes commands.
4. Lazy route components render landing, invite join, waiting room, active game, and game over.
5. Pure modules in `src/utils` handle role assignment, night order, voting, death events, pending actions, and victory. They do not import Firebase.
6. `src/services/firebaseOperations.ts` implements transactions, presence, authority transfer, action claims, phase guards, reset/start claims, and leases.

## Identity and presence

Firebase UID authenticates the browser. A generated player ID identifies the logical participant, a private session ID prevents another browser session from restoring that player, and a connection ID identifies a live connection. Session storage is only a restoration hint. Player records are retained through disconnects; `.info/connected`, `onDisconnect`, server timestamps, and status transitions represent connected, reconnecting, disconnected, removed, left, and abandoned states.

The host receives a 30-second reconnection grace period. Eligible connected players are selected deterministically when client-coordinated reassignment runs. Pending Hunter and Sheriff actions expose a 15-second host/moderator fallback; Cupid, Seer, and Witch use configured timers and guarded fallbacks.

## Database paths

| Path | Contents | Normal access |
| --- | --- | --- |
| `rooms/{code}` | Schema, lifecycle, settings, public players, authority, phase, votes, public resolution | Authenticated schema-v2 participants; authoritative writes by current host/moderator, narrow actor writes by UID |
| `roomPrivate/{code}/players/{playerId}` | UID, private session, role, lover state, discoveries, private role-use state | Owner and host/moderator; special one-shot role grants |
| `roomPrivate/{code}/game` | Host-required private resolution state | Host/moderator plus narrowly authorized role fields |
| `roomPrivate/{code}/actions/{gameId}` | Private role-action payloads | Actor and host/moderator |
| `roomPrivate/{code}/seerRequests` | One-shot inspection grants | Requesting Seer and host/moderator |
| `roomPrivate/{code}/cupidRequests` | One-shot lover-selection grants | Requesting Cupid and host/moderator |
| `roomActions/{code}/{gameId}` | Idempotent public action receipts | Owning actor; validated against UID, phase, game, and removal state |

Schema-v2 public players never contain `role` or `loverId`. Little Girl identities never enter Firebase.

## Coordination model

Room codes are reserved transactionally with a 20-attempt limit. Start and reset use claims. Actor contexts include UID, player/session IDs, game instance, and phase version. Death events and command receipts use stable IDs. A 15-second lease permits a new coordinator to resume an abandoned resolution. Winner finalization is idempotent. These controls prevent ordinary races and stale clients, not deliberate manipulation by the current host.

## Build and routes

Routes use React `lazy` with an announced loading fallback. Vite separates Firebase and React vendor chunks for long-term caching; audio remains separate hashed assets. There is no service worker, server-side rendering, Functions rewrite, or Hosting configuration.

## Trusted boundary

No Cloud Functions are implemented. Role assignment, phase advancement, resolution, death continuation, victory, fallback execution, host reassignment, expiry, and cleanup remain coordinated by browsers. Strategy B is therefore active: retain the client coordinator and deploy the strictest compatible Rules. A future migration must move role assignment, phase/death resolution, and victory together before removing those client write permissions.
