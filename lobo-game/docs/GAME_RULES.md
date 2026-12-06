# Implemented Game Rules

## Setup and night order

The host configures Werewolf count, enabled roles, vote assistance, narration, reveal-on-death, and timers. With narration enabled the host plays; with narration disabled the host becomes a non-playing moderator, so one additional browser is required. Roles are shuffled among playing participants. Sheriff is elected, not assigned.

Night order is Cupid on round one when enabled, Seer, Werewolves, Witch, then day. A single Werewolf skips the first-night meeting. Little Girl may observe only while Werewolves are awake and does not block advancement.

## Roles

- Villager: discussion and daytime vote only.
- Werewolf: living Werewolves choose a living non-Werewolf at night.
- Seer: one current-phase request reveals only the selected player's role; discoveries are stored privately.
- Cupid: first-night selection links two distinct players. Lover death is an immediate idempotent chain event.
- Witch: one heal and one poison per game. Heal cancels that night's Werewolf victim; poison targets another living player. Consumption is recorded even across reconnect/reset handling for that game instance.
- Hunter: any death cause creates one pending shot if a living target exists. Hunter actions are resolved before stable victory.
- Little Girl: once per night, during the Werewolf phase, one random living Werewolf is shown for four seconds. Each peek has a 25% chance (`LITTLE_GIRL_CAUGHT_CHANCE`) that the pack catches her; she is not told, and dies when the night resolves. The identity is memory-only.
- Sheriff: election winner gets a double exile vote. A dead Sheriff selects a living successor; skipping after the fallback removes the office.

## Deaths and pending actions

All deaths enter a centralized resolution with stable event IDs. Healing, poison, exile, Hunter shot, and lover-chain events are processed once. Hunter actions sort before Sheriff succession. The affected actor may respond; after 15 seconds the current host or moderator may skip. Timers and narration pause while a resolution is pending.

## Voting

Only living, active players may vote for living targets. Sheriff weight is two where enabled. A unique top result wins. The first normal exile tie starts one revote; a second consecutive tie exiles one of the tied players chosen at random. Votes and attempts reset on phase changes and replay.

## Victory priority

1. If exactly two living players remain, are mutual lovers, and are on opposite teams, Lovers win.
2. If no Werewolf lives, all assigned non-Werewolves win.
3. If living Werewolves equal or outnumber living non-Werewolves, Werewolves win.
4. The host/moderator may manually end the game with `manual` victory metadata.

Hunter resolution delays victory so the shot can change the outcome. Winner finalization is guarded against duplicates. Replay creates a new game-instance ID and removes prior action receipts/private game actions.
