# Phase 2 Firebase technical notes

This is a temporary implementation/migration note, not the Phase 3 architecture or release-readiness document.

## Schema v2 boundary

New rooms use `schemaVersion: 2`. Public room/lifecycle/player/presence state remains under `rooms/{roomCode}`. Authenticated action receipts live under `roomActions/{roomCode}/{gameInstanceId}`. Role assignments, browser session identifiers, lover links, Seer discoveries, Witch payloads, and other private state live under `roomPrivate/{roomCode}`.

The UI still maps legacy schema-v1 room shapes for non-destructive reads. A schema-v1 player has no Firebase Authentication UID, so it cannot be securely restored or silently claimed. Such a room must be completed with its original client or recreated as schema v2. There is no safe automatic UID migration because the historical data contains no verifiable account-to-player mapping.

The strict `database.rules.json` intentionally applies to schema v2 and has no permissive legacy exception. Do not deploy it while schema-v1 rooms must remain writable. Preserve `database.rules.before-phase2.json` until legacy retention policy is decided.

## Coordination constants and fallbacks

- Room expiration metadata: 24 hours. Expiration and physical deletion require scheduled backend cleanup.
- Host disconnect grace: 30 seconds. After that, the earliest-joined eligible connected player may win the guarded host-claim transaction.
- Resolution lease: 15 seconds. An expired lease may be claimed by another eligible coordinator.
- Hunter shot and Sheriff succession fallback: 15 seconds, then the current host/moderator may atomically claim the fallback and skip the decision.
- Cupid, Seer, and Witch: their configured role timer becomes the pending-decision deadline. The host may advance without a submission only after atomically claiming the expired fallback.
- Little Girl: observation is optional and non-blocking. Only the one-use receipt/count is persisted. The observed identity is never persisted and cannot be replayed after reconnection.

Client leases, transactions, and Rules coordinate clients; they are not trusted execution.

## Required Cloud Functions boundary

Production trust still requires Cloud Functions for role assignment/private distribution, phase advancement, night and death resolution, pending-decision timeouts, victory evaluation/finalization, automatic host reassignment, room expiration, and scheduled cleanup. Until those functions own the writes, the host/moderator client remains privileged and can inspect the private game state required by the Phase 1 engine.
