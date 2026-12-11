# Legacy Room Policy

## Decision

Schema-v1 rooms are preserved unchanged in Realtime Database. They are not migrated, rebound to new UIDs, moved, or deleted. Current clients must create a schema-v2 room.

Strict Rules deny all client reads and writes when `schemaVersion` is absent or not `2`. This prevents a newly authenticated user from claiming a UID-less legacy player and keeps legacy compatibility from weakening schema-v2 isolation. Because denying a room read also hides its schema, invite UI uses the safe combined message: the room is unavailable, missing, or legacy and must be recreated. Session restoration has explicit legacy rejection when legacy data is available in a trusted/mocked context.

## Activity thresholds

Classification uses `updatedAt` when present, otherwise `createdAt`, measured at the 2026-07-13 audit:

- Recently active: 0–7 days.
- Possibly active: over 7 through 30 days.
- Clearly stale: over 30 days.
- Indeterminate: no usable activity timestamp.

Status strings such as `lobby` and `playing` do not count as activity. All 34 retained rooms lack `updatedAt`, lack schema-v2 UID binding, and are 154–205 days old by creation time, so all are clearly stale. See [LEGACY_ROOM_INVENTORY_2026-07-13.md](historial/LEGACY_ROOM_INVENTORY_2026-07-13.md).

## Retention and backup

The deployed pre-Phase-3 Rules are preserved locally. The inventory contains only room code, public status, timestamps, counts, UID presence, and classification. No names, roles, votes, sessions, or actions are stored in Git. No pre-existing room was modified during Phase 3.

An administrator who needs a full backup must export it outside the repository to encrypted restricted storage using the Firebase CLI procedure in `FIREBASE_SETUP.md`. A future deletion policy requires an explicit retention period, owner approval, and confirmation that records are no longer legally or operationally required.
