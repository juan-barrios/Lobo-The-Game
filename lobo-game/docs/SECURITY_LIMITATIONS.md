# Security Model and Limitations

## Enforced controls

**Authentication:** Every current client signs in anonymously. Firebase UID is distinct from logical player, browser session, and connection identifiers.

**Realtime Database Rules:** Global access defaults to deny. Only authenticated schema-v2 room reads are allowed; legacy reads/writes are denied. Public player creation binds UID, private records are owner-isolated, special role reads use one-shot grants, removed users cannot act, and closed/expired rooms reject writes and joins. Action paths validate actor UID, game instance, phase version, and active removal state.

**Transactions and leases:** Room reservation, start/reset, joining, authority transfer, kicking/closure, action receipts, pending claims, phase changes, and resolution ownership use transactions or stable identifiers. A 15-second lease supports takeover. These protect against races and stale cooperative clients.

**Cloud Functions:** Nothing is enforced by Functions. The API is disabled and billing is off.

## Client-only authority

The host or moderator browser assigns roles, advances phases, resolves night actions and deaths, finalizes winners, runs timeouts, and coordinates host reassignment. Rules constrain who may write and preserve private-path isolation, but they cannot prove that a host-calculated result follows game rules. A malicious host can use a modified client to choose assignments, forge allowed outcomes, reveal private state available to the coordinator, or manipulate timing.

This prevents classification as production-ready for public adversarial play. It is suitable only where the host is trusted.

## Additional limitations

- Anonymous Auth persistence is browser-profile scoped; moving devices creates a new UID unless an account-linking design is added.
- The host/moderator must read private game state to coordinate the client rule engine.
- Automatic host transfer is client-coordinated after a 30-second grace period.
- Expiry metadata is 24 hours, but no trusted scheduler closes or deletes rooms. Clients and Rules block expired writes.
- Legacy schema-v1 records remain in production for retention but current clients cannot read, write, join, or claim them.
- Little Girl identity display is intentionally not recoverable after refresh.
- Audio autoplay is controlled by the browser and may require user interaction.
- There is no abuse monitoring, rate limiting beyond transaction semantics, App Check, operational alerting, or server audit trail.

## Required trusted-backend migration

Move role assignment/private distribution, phase resolution, centralized death resolution, and winner finalization together into authenticated idempotent server commands. Commands must verify UID/player identity, authority, game instance, phase version, and command ID in a transaction. Only after all four critical flows are deployed and emulated should Rules remove corresponding client writes. Later priorities are pending timeouts, host reassignment, expiry closure, retention cleanup, monitoring, and rate limiting.
