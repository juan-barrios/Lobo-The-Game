# Phase 1 gameplay rules and data model

## Implemented rules

- The Witch has one healing potion and one poison potion per game. She may use both during the same night, use either one, or skip. Poison cannot target the Witch or a dead player.
- A dead Hunter pauses progression and has 15 seconds to choose a living target. After that, the room creator may continue with no shot.
- A dead Sheriff directly chooses a living successor. This also pauses progression and has the same 15-second no-successor creator fallback. There is no replacement election.
- A Little Girl may make one observation per night while the Werewolves are awake; each peek carries a 25% chance of her being caught and dying at dawn. One active Werewolf is selected from a stable ID-sorted list using randomness, displayed only in the requesting browser for four seconds, and never added to rendered hidden markup or persisted.
- Opposite-faction lovers form the independent Lovers team. They win only when both are alive and are the only survivors. Same-faction lovers keep their original faction victory.
- Deaths are processed by one idempotent pipeline. Prevention, duplicate filtering, Hunter actions, lover chains, Sheriff succession, and victory are resolved in that order. Hunter actions take priority over succession when both are pending.

## Realtime Database fields added or extended

- `rooms/{code}/roleUseState`
  - `witchHealUsed: boolean`
  - `witchPoisonUsed: boolean`
  - `hunterShots/{playerId}: boolean`
  - `littleGirlObservations/{playerId}: number`
- `rooms/{code}/witchAction`: stable action ID, round, actor ID, heal flag, optional poison target, and submitted flag.
- `rooms/{code}/activeResolution`: stable resolution ID, queued/processed death events, completed action IDs, pending Hunter/Sheriff actions, next phase, and status.
- `rooms/{code}/victoryType`: faction/lovers result, or `manual` when the creator ends the game.
- `rooms/{code}/winnerPlayerIds`: exact winners used by the game-over screen.
- `rooms/{code}/players/{playerId}/isSheriff`: now read back into the client model and reset on replay.

The legacy `witchHealUsed`, `witchKillUsed`, and `witchKillTarget` fields remain mirrored for compatibility during Phase 1.

## Phase 2 notes

Realtime Database rules must ensure only the relevant role can write its action, only the current Sheriff/Hunter can resolve their pending choice, and only the authoritative host can advance a resolution. The current room listener receives the complete room payload, so UI privacy is not a security boundary. Little Girl observations avoid persisting the revealed identity, but role assignment, Werewolf intent, and Witch actions still require server-enforced read/write isolation. Atomic transactions or trusted server code are also needed to prevent competing hosts or simultaneous clients from overwriting resolution state.
