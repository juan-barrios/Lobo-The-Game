# Known Issues — Pending Fixes

_Audit date: 2026-12-04. Scope: `src/`, `database.rules.json`, `tests/`. No code was changed during the audit._

## How to read this file

- **Status tags**
  - `[CONFIRMED-EMULATOR]`: reproduced against `database.rules.json` in the Firebase Database Emulator.
  - `[CODE-READ]`: established by reading the code path end to end; not executed.
- **Severity**
  - **P0**: stops a normal multi-device game.
  - **P1**: wrong game outcome or broken role.
  - **P2**: wrong or misleading UI, robustness.
  - **P3**: cleanup or polish.
- Line numbers refer to the files as of the audit and will drift as fixes land.
- Check items off (`- [x]`) in the tracker at the bottom as they are fixed.

## Baseline at audit time

| Check | Result |
|---|---|
| `npx tsc -b` | passes |
| `npx eslint .` | passes, no output |
| `npm run test:unit` + `test:simulation` | 51/51 pass |
| `npm run test:rules` (emulator) | 17/17 pass |

### Why the suites are green despite the P0 issues

- `tests/setup.ts` mocks `firebase/database` globally, so unit and simulation tests never meet the security rules.
- `tests/rules/database.rules.test.ts` only writes **single paths**. The client sends **multi-path `update()` calls**, which are atomic: one denied path rejects the whole write. No test reproduces the client's real write shapes.

## Architecture context (needed to understand the issues)

- **Host / moderator.** The host (or the moderator when narration is off) is the only client allowed to write most of `rooms/{code}`. It runs all game logic in the browser: role assignment, night resolution, deaths and victory.
- **Private data.**
  - Roles live in `roomPrivate/{code}/players/{id}/role`.
  - A non-host client can read **only its own** private record. It therefore knows only its own role, plus fellow werewolves for werewolves and its discoveries for the Seer.
  - The host reads everything.
- **Receipts.** Actions record a one-time receipt before applying their effect: `roomActions/...`, `roomPrivate/.../actions/...`, `seerRequests`, `cupidRequests`, and `pendingDecision → resolved`.
- **Death pipeline.** Deaths go through `processDeathResolution` (`src/utils/gameRules.ts`) and are written by `persistResolutionResult` (`src/context/GameContext.tsx:912`).
- **Phase moves.** Phases change in four places:
  - `changePhase` (`:777`)
  - `advanceNightStage` (`:1034`)
  - `startGame` (`:655`)
  - `persistResolutionResult`, which changes the phase as a side effect.

  These four do **not** share one implementation, which is the source of several bugs below.

---

## P0: Blocks normal play

### P0-1: Non-host action writes are rejected by the rules (votes, Seer, Witch, Cupid, Little Girl) `[CONFIRMED-EMULATOR]`

**What happens**

Every player action ends with a multi-path `update()` that includes `rooms/{code}/updatedAt`. The rules grant writes under `rooms/$roomId` only to the host or moderator, and there is no child rule for `updatedAt`. The entire update is rejected.

| Action | File:line of failing update | Extra denied path |
|---|---|---|
| Day vote / werewolf night vote (`submitVote`) | `GameContext.tsx:1261-1276` | none |
| Seer saves discovery (`inspectAsSeer`) | `GameContext.tsx:1307-1311` | none |
| Witch potions (`submitWitchAction`) | `GameContext.tsx:1370-1376` | none |
| Little Girl usage (`requestLittleGirlObservation`) | `GameContext.tsx:1497-1501` | none |
| Cupid (`linkLovers`) | `GameContext.tsx:1525-1532` | `roomPrivate/{code}/game/cupidLinkedPlayers` has **no write rule at all** |

**Lock-out effect**

Each flow commits its receipt (roomActions / actions / seerRequests / cupidRequests / pendingDecision) **before** the failing update. A retry is refused as "already submitted", so the player cannot recover.

**Emulator evidence**

- A non-host vote update with `updatedAt` fails; the identical update without it succeeds.
- The Witch update behaves the same way.
- Cupid fails both with the combined update and with a standalone `cupidLinkedPlayers` write.

**Fix direction**

- Do **not** simply delete `updatedAt`. Actors write it to trigger the host's `onValue` on `rooms/{code}`. That listener (`GameContext.tsx:181-223`) only re-reads `roomPrivate` when the public room changes, so without the nudge the host would not see Witch or Cupid data.
- Option A: add a rule at `rooms/$roomId/updatedAt` that lets any active player in the room write it (validate `newData.isNumber()` or server timestamp).
- Option B: have the host attach `onValue` listeners to `roomPrivate/{code}/game` and `roomPrivate/{code}/players`, then drop `updatedAt` from actor writes.
- Cupid: either add a rule for `roomPrivate/$roomId/game/cupidLinkedPlayers` scoped to the Cupid with a matching `cupidRequests` entry, or have the host derive `cupidLinkedPlayers` from `cupidRequests`.
- Consider applying the effect and the receipt in the **same** atomic update, or making the receipt idempotent for the same payload, so a failure does not lock the player out.

**Test to add**

A rules test per action that sends the exact multi-path object the client sends. Ideally, extract a builder function used by both client and test.

---

### P0-2: Hunter shot and Sheriff succession only work when the actor is the host `[CONFIRMED-EMULATOR for rules part; CODE-READ for target part]`

**Where:** `GameContext.tsx:1380-1434` (`submitHunterShot`, `submitSheriffSuccessor`) and `firebaseOperations.ts` `claimPendingActionForActor`.

Three separate failures stack up:

1. **Claim is denied.** `claimPendingActionForActor` runs a transaction on `rooms/{code}/activeResolution`, which has no child rule, so only the host may write it.
2. **Targets are invalid.** Even before that, the actor's client sees no roles for other players. `getValidTargets` (`gameRules.ts:82`) requires `player.role`, so every target fails with "Choose a living target." Victory evaluation on that client would also be wrong: it only sees itself as a role holder.
3. **Results can't be written.** `persistResolutionResult` called from the actor's client writes `players/*/isAlive`, `activeResolution`, `phase` and `winners`, all host-only (confirmed denied).

**Effect:** a non-host Hunter or Sheriff can only wait 15 seconds for the host to "continue without action".

**Fix direction**

- The actor should write only an **intent**, e.g. `roomPrivate/{code}/actions/{gameId}/{pendingActionId}` = `{ targetId }` with a rule scoped to `pendingActions[].actorId`.
- The host's client observes the intent, validates it with full role knowledge, and calls `submitRuleHunterShot` / `submitSheriffSuccession` plus `persistResolutionResult` itself.
- Target validation for the actor UI should use "alive and not self", not "has role".

---

### P0-3: Seer can inspect only once per game `[CONFIRMED-EMULATOR]`

**Where**
- `GameContext.tsx:1293`: path `roomPrivate/{code}/seerRequests/{gameInstanceId}/{uid}`.
- `database.rules.json`, `seerRequests.$gameId.$uid.write`: requires `!data.exists()`.
- The role-read grant on `roomPrivate/players/$playerId/role` also points at that single node.

**Effect:** night 2 and later fail with "already submitted this round" (the client transaction aborts, and the rules would deny it too).

**Fix direction**

- Key requests by round or phase, e.g. `seerRequests/{gameId}/{round}/{uid}`.
- Update the role-read rule to look up `seerRequests/{gameId}/{currentRound}/{auth.uid}/targetPlayerId`, using `rooms/$roomId/round`.

---

### P0-4: Witch potions re-apply on every later night `[CODE-READ]`

**Where**
- `advanceNightStage`, `GameContext.tsx:1122-1147`, uses `state.room.witchAction?.poisonTargetId` and `state.room.witchAction?.heal` **without checking `witchAction.round === state.room.round`**.
- The listener (`:281`) sources `witchAction` from `roomData.witchAction ?? privateGame.witchAction ?? ownPrivate?.witchAction`.
- `persistResolutionResult` clears only the public `rooms/{code}/witchAction` (`:964`). `roomPrivate/{code}/game/witchAction` and `roomPrivate/{code}/players/{witch}/witchAction` are never cleared until `resetGame`.

**Effect**

- A single heal saves **every** later werewolf victim, including after the Witch dies.
- A poison is re-queued every night; it is harmless once the target is dead, but it is still wrong.
- This is live today when the host is the Witch, and becomes live for everyone once P0-1 is fixed.

**Fix direction**

- Ignore `witchAction` unless `round === state.room.round` (and ideally `gameInstanceId` matches).
- Clear `roomPrivate/{code}/game/witchAction` when the night resolves.

---

### P0-5: "Play again" hangs at the end of the first night `[CODE-READ]`

**Where**
- Resolution IDs carry no game-instance ID:
  - `night:{round}` (`GameContext.tsx:1111`)
  - `${cause}:${round}:${playerId}` (`:998`)
- `claimNewResolution` stores `rooms/{code}/resolutionClaims/{resolutionId}` with `status: 'complete'` (`firebaseOperations.ts`).
- `resetGame` (`:1583-1648`) never clears `resolutionClaims`, and neither does `startGame`.
- In `advanceNightStage`, `claimNewResolution` (`:1113`) is called **outside** the `try` block.

**Effect:** on the second game in the same room, `night:1` is already complete, so the claim throws. The rejection is unhandled and the night never ends. Exiling the same player in the same round number in a later game also collides.

**Fix direction**

- Prefix resolution IDs with `gameInstanceId`.
- Clear `rooms/{code}/resolutionClaims` in `resetGame` and `startGame`.
- Move the claim inside a `try`/`catch` that surfaces the error.

---

### P0-6: Minimum valid setup produces an instant werewolf win `[CODE-READ]`

**Where**
- `WaitingRoom.tsx:61-66`: `maxWerewolves = floor(playing / 2)`.
- `WaitingRoom.tsx:88`: minimum is 4 playing.
- The default `werewolfCount` is 2 (`GameContext.tsx:436`).
- `gameRules.ts:135`: wolves win when `livingWolves >= livingVillage`.
- `processDeathResolution` evaluates victory even when nobody died. Night 1 always resolves through it (`GameContext.tsx:1143`).

**Effect:** with 4 players and 2 wolves (2 v 2), the werewolves win at the first dawn.

**Fix direction**

- Require `werewolfCount < playing / 2`, i.e. wolves strictly fewer than the village. Something like `maxWerewolves = ceil(playing / 2) - 1`, or a lookup table by player count.
- Re-validate at `startGame`, not only when the stepper changes.
- Optionally skip the victory check when a resolution produced zero deaths.

---

### P0-7: The night after an exile has no pending decision `[CODE-READ]`

**Where:** `persistResolutionResult`, night branch, `GameContext.tsx:965-982`.

When an exile moves the game to night, this branch:
- sets `round`, `nightSubPhase` and votes,
- but does **not** create `pendingDecision` (compare `changePhase` at `:856`),
- and does **not** bump `phaseVersion`.

**Effect:** the first night role (Seer, or Cupid) calls `resolveRoleDecision`, which finds `current == null` and aborts with "This role decision is stale, expired, or already resolved". The Seer is blocked on every night that follows an exile.

**Fix direction:** extract one `buildNightStartUpdates(room, newRound)` helper used by `startGame`, `changePhase('night')` and `persistResolutionResult`. It should:
- bump `phaseVersion`,
- create `pendingDecision`,
- reset votes, `hasVoted`, `nightKillTarget` and `witchAction`.

---

## P1: Wrong outcome or broken role

### P1-1: Little Girl always sees "nothing to observe" for non-hosts `[CODE-READ]`

`observeAsLittleGirl` (`gameRules.ts:363`) filters `players` by `role === 'werewolf'`, but her client knows no other roles, so the list is empty.

**Fix:** the observation must be computed by someone who knows the roles. Either the host answers a request written to a private path, or a one-shot rule grant lets her read one wolf's identity, mirroring the Seer grant.

### P1-2: Role deadlines expire during narrator audio `[CODE-READ]`

**Where**
- `createRolePendingDecision` (`GameContext.tsx:112`) sets `deadlineAt = now + timers[subPhase]` when the sub-phase starts.
- The narrator then waits 8s (first sub-phase) or 1s, plus the clip length, before waking the role (`GameRoom.tsx:246-260`).
- The UI timer pauses during audio, but `deadlineAt` does not.

**Effect:** with the default Witch timer of 5s, the deadline can pass before she is woken. `resolveRoleDecision` then rejects her action.

**Fix:** start the deadline after narration finishes (host writes `deadlineAt` once audio ends), or add a fixed grace period for audio.

### P1-3: One-use potion state gets overwritten with stale data `[CODE-READ]`

**Where**
- `persistResolutionResult` (`GameContext.tsx:922-923`) writes `state.room.roleUseState` both to `roomPrivate/game/roleUseState` and to the **acting client's** private `roleUseState`.
- The listener (`:287-290`) prefers `ownPrivate.roleUseState` over `privateGame.roleUseState`.

**Effect**

- After the first persist, the host's own private copy shadows the game copy.
- Later Witch updates to the game copy are then overwritten by the host's stale copy on the next persist.
- The Witch's own client still blocks reuse, but the authoritative record is wrong. The host's night resolution and any reconnect logic read wrong values.

**Fix:** keep exactly one authoritative store (`roomPrivate/game/roleUseState`) for the host. Mirror only the relevant slice into the role-holder's private record. Never write the host's private copy from `persistResolutionResult`.

### P1-4: The Witch can "heal" when there is no victim `[CODE-READ]`

`validateWitchAction` (`gameRules.ts:147`) does not check that `nightKillTarget` exists. Only the UI checkbox is disabled. A crafted call consumes the heal for nothing.

**Fix:** pass `nightKillTarget` into the validator and reject `heal` without a victim.

### P1-5: The Sheriff election ignores the Sheriff toggle `[CODE-READ]`

- `changePhase` (`GameContext.tsx:822`) and `persistResolutionResult` (`:962`) set `votingType = 'sheriff'` on round 1 unconditionally.
- The vote tally (`GameRoom.tsx:310-314`) doubles the Sheriff's vote without checking config.

**Fix:** gate both on `configuration.enabledRoles.includes('sheriff')`.

### P1-6: Removed or departed players are dealt roles and counted alive `[CODE-READ]`

- `startGame` (`GameContext.tsx:675-677`) uses all `state.room.players`, ignoring `removal.status !== 'active'`.
- The start minimum (`WaitingRoom.tsx:62-64`, `:90`) also counts them.
- `evaluateVictory` treats them as living role holders.

**Fix:** filter by `removal.status === 'active'` everywhere a playing roster is built.

### P1-7: Role assignment drops roles silently and is biased `[CODE-READ]`

In `src/utils/roles.ts`:
- `:136-141`: special roles beyond the available players are dropped with no warning.
- `:123`: `sort(() => Math.random() - 0.5)` is a biased shuffle.
- `WaitingRoom` does not check that `werewolfCount + specials <= players`.

**Fix:** use a Fisher–Yates shuffle, and validate the composition before start with a clear error.

### P1-8: Lovers are never told they are linked `[CODE-READ]`

- `loverId` is written privately (works once P0-1 is fixed).
- The only UI marker (❤️, `GameRoom.tsx:1056`) is inside the player list, which only the creator can open (`:931`).

**Fix:** after Cupid acts, show each lover a private notice with their partner's name. Whether to show the partner's team depends on your rules choice.

### P1-8b: "Reveal role on death" does nothing `[CODE-READ]`

- The rules force `rooms/.../players/$id/role` to stay empty (`"role": { ".validate": "!newData.exists()" }`).
- No other public field carries a dead player's role, so non-host clients never learn it.
- The player list where it would appear is also host-only.

**Fix:** add a host-written public field such as `rooms/{code}/revealedRoles/{playerId}`, written on death when `revealRoleOnDeath` is on. Allow it in the rules and render it for everyone.

---

## P2: UI, robustness, information leaks

### P2-1: Wrong "killed last night" banner `[CODE-READ]`

- `lastKilledPlayer` is only overwritten when someone dies (`GameContext.tsx:934-937`), never cleared.
- On a quiet night (heal, wolf tie, no kill), the day banner (`GameRoom.tsx:756-763`) repeats the previous victim or even the exiled player.
- Only one death is shown when two happen (wolf plus poison).

**Fix:** write `rooms/{code}/lastNightDeaths: string[]` (empty when nobody died) on every night resolution, and render all of them.

### P2-2: The exile animation never plays `[CODE-READ]`

- `GameRoom.tsx:100` requires `room.phase === 'voting'` when `lastKilledPlayer` changes.
- The exile write switches the phase to `night` in the same update.

**Fix:** key the animation off a dedicated `lastExile` field, or off `lastKilledPlayer` changing while the previous phase was voting.

### P2-3: A crashed phase change locks the room `[CODE-READ]`

The `phaseTransition` claim (`GameContext.tsx:784-796`) is `status: 'claimed'` with no expiry. If the host's tab dies between claim and update, every later `changePhase` aborts with "Another client is already advancing this phase."

**Fix:** add `leaseExpiresAt` and allow takeover after it, like `resolutionClaims`.

### P2-4: Automatic wins leave `lifecycleStatus` as `playing` `[CODE-READ]`

`persistResolutionResult` (`:954-958`) sets `phase: 'finished'` but not `lifecycleStatus: 'finished'` and does not bump `phaseVersion`. Manual `endGame` (`:1563`) does both.

**Fix:** set both fields on automatic victory.

### P2-5: End-game controls are wrong or missing `[CODE-READ]`

- With vote assistance off, the End Game button calls `endGame('villagers')` regardless of who won (`GameRoom.tsx:880`), while its message says "return to the waiting room".
- With vote assistance on, there is no end-game control at all.
- With vote assistance off, there are no phase controls, so narration and timers never progress.

**Fix:** offer a winner picker (villagers / werewolves / lovers) and correct the copy. Decide what the no-assistance mode should drive.

### P2-6: Secret roles are readable in the public room `[CODE-READ]`

Any authenticated client reading `rooms/{code}` can learn hidden roles:

- `pendingDecision.actorId` + `type` identify the Seer, Witch and Cupid.
- `votes/*` entries for night votes carry `voterId`, which identifies the werewolves.
- `nightKillTarget` is public.
- `players/*/hasVoted` during night sub-phases reveals who acted.

The UI hides these, but the data is in every browser.

**Fix:** move night votes, `nightKillTarget` and actor-specific decision data under `roomPrivate`. The public `pendingDecision` should carry only `type` and the deadline, not `actorId`. The rules for actor writes then need to look up the actor privately. See also `docs/SECURITY_LIMITATIONS.md`, which already lists the host-trust limitation.

### P2-7: Werewolf votes can't be changed, and splits mean no kill `[CODE-READ]`

- `submitVote` writes a one-time receipt keyed per phase version, so a wolf cannot revise a vote.
- In `advanceNightStage` (`:1093-1097`), any tie means no kill.
- With two wolves disagreeing, nobody dies.

This may be intended (see "Confirm intended" below). If not, allow revoting until the sub-phase ends and break ties by the first vote cast, or require consensus.

---

## P3: Cleanup and polish

- **No-op button:** the "(Dead)" button is an empty placeholder (`GameRoom.tsx:1063-1071`). Remove it or implement it.
- **Duplicate vote tally:**
  - `handlePhaseChange` (`GameRoom.tsx:304-329`) re-implements `calculateVoteResult` (`gameRules.ts:89`), which is otherwise unused.
  - The duplicate doesn't filter dead voters or targets.
  - Use the shared function.
- **Timers:** they only run when narration is on (`useGameTimer.ts:26`), so the timer settings do nothing otherwise. Document this or support timers without narration.
- **Narrator gaps:**
  - The `*_sleeps` clips and `player_killed` are imported (`narrator.ts`) but never played.
  - Win audio in `GameOver.tsx:17-31` plays on **every** client; it isn't gated to the host the way `GameRoom` does it.
- **Outdated doc:** `Missing_audios.md` lists files that now exist in `src/audio/`. Delete or update it.
- **Duplicate mapping:** `getRoom` (`GameContext.tsx:515-614`) duplicates the room mapping from the listener (`:226-316`). Extract one `mapRoom(raw, privateData)`.
- **Leftover state:** the Witch's local UI state (`witchHeal`, `witchPoisonTarget`) isn't reset between nights.
- **Dead branch:** the `sheriff_died_election_start` branch (`GameRoom.tsx:212-216`) is unreachable, because succession is direct and there's no re-election.

---

## Test gaps to close

1. **Write-shape rules tests.** For each client action, assert that the exact multi-path update succeeds for the right actor and fails for others. That would have caught P0-1, P0-2 and P0-3.
2. **Multi-night scenario.** Seer on night 2, Witch heal on night 1 followed by a kill on night 2 (P0-3, P0-4), and a night that follows an exile (P0-7).
3. **Replay scenario.** `resetGame` → `startGame` → full first night (P0-5).
4. **Composition tests.** 4 players with 2 wolves is rejected or doesn't auto-win (P0-6); removed players are excluded (P1-6).
5. **Non-host view tests.** Run role logic using a non-host player array (only own role known) for the Hunter, Sheriff and Little Girl (P0-2, P1-1).

---

## Rule decisions (confirmed by the owner)

| Behavior | Decision |
|---|---|
| Werewolves cannot kill on night 1 | **Keep.** |
| A lone werewolf skips the night-1 werewolf phase | **Keep.** |
| Day 1 is only the Sheriff election, with no exile vote | **Keep.** |
| Exile tie | One revote, then **one of the tied players is chosen at random** (changed). |
| Sheriff election tie | Keep: two revotes, then random. |
| Sheriff succession is a direct pick | Keep. |
| Sheriff double vote | Keep: counts only in exile votes. |
| Witch potions | **Only one potion per night** (changed); each still once per game. |
| Little Girl | **May peek every night, with a 25% chance per peek of being caught and dying at dawn** (changed). |
| Lovers win only as the last two players on opposing teams | Keep. |
| Reveal role on death | Keep as an option, off by default. |
| Witch is shown the victim (now private to her) | Correct as is. |

---|---|---|
| Werewolves cannot kill on night 1 ("You cannot kill anyone tonight") | `GameRoom.tsx:581-585` | Wolves kill every night, including night 1 |
| A lone werewolf skips the night-1 werewolf phase entirely | `gameLogic.ts:20` | Same as above |
| ~~Wolf vote tie means no kill~~ — resolved: wolves see each other's votes, may change them, and a tie is decided at random | `GameContext.tsx` | Wolves must agree on a victim |
| Day 1 is only the Sheriff election, with no exile vote | `GameRoom.tsx:388-390` | Election, then debate and exile the same day |
| Sheriff succession is a direct pick, with no re-election | `gameRules.ts:304` | Matches "appoint a successor"; fine |
| Witch may use both potions in one night | `GameContext.tsx:1345` | Varies by edition; fine if intended |

---

## Suggested fix order

1. **P0-1** (rules for `updatedAt` and Cupid), together with the write-shape rules tests. This unblocks real play.
2. **P0-4** and **P0-5**: small, isolated changes to night resolution and reset.
3. **P0-7**: the shared night-start helper, which also tidies phase handling.
4. **P0-3** (Seer per round), then **P0-2** (Hunter/Sheriff via host-processed intents).
5. **P0-6**, **P1-5**, **P1-6**, **P1-7**: lobby and composition validation.
6. **P1-1**, **P1-2**, **P1-3**, **P1-4**, **P1-8**, **P1-8b**: role correctness.
7. P2 items, then P3.

## Tracker

- [x] P0-1 Non-host action writes rejected (`updatedAt`, `cupidLinkedPlayers`) — fixed via Option A (new rules + write-shape rules tests). Receipt-before-effect lock-out is not changed.
- [x] P0-2 Hunter/Sheriff only work for host — non-host writes an intent to `roomPrivate/.../actions/{gameId}/{pendingActionId}`; the host validates and persists (effect in `GameContext`). Target list no longer requires a known role. Rules test covers the write shape; the host-side effect has no automated test.
- [x] P0-3 Seer one inspection per game — requests keyed `seerRequests/{gameId}/{round}/{uid}`; role-read rule uses the current round.
- [x] P0-4 Witch potions re-apply every night — round/game filter in `advanceNightStage`; private `witchAction` cleared at dawn. No new test yet.
- [x] P0-5 Replay hangs at first night end (`resolutionClaims`) — IDs prefixed with `gameInstanceId`, claims cleared in `resetGame`, claim error handled. No new test yet.
- [x] P0-6 Instant werewolf win at minimum setup — default wolves 1, lobby cap `ceil(n/2)-1`, re-validated in `startGame` (from 4 playing players). Optional "skip victory check on zero deaths" not done.
- [x] P0-7 No pending decision after exile→night — `persistResolutionResult` now bumps `phaseVersion` and creates `pendingDecision` (inline, not yet the shared `buildNightStartUpdates` helper). No new test yet.
- [x] P1-1 Little Girl sees nothing (non-host) — she files a request under `roomPrivate/.../actions/{gameId}/little-girl:...`; the host/moderator picks the wolf with `observeAsLittleGirl` and writes `littleGirlResult` into her private record, which she reads. Rules-tested; the host-side effect has no automated test and no multi-device run.
- [x] P1-2 Role deadlines expire during narration — with narration on, the deadline starts with a 30s grace; the host restarts it (`startRoleDecisionDeadline`) once the wake-up audio ends. Rules let only host/moderator change `deadlineAt`. Rules-tested; the narrator-audio hookup is not.
- [x] P1-3 Stale `roleUseState` overwrite — `persistResolutionResult` mirrors only into role holders' records (not the acting host's); the listener prefers the game copy. No test yet.
- [x] P1-4 Witch heal without victim — `validateWitchAction` takes `nightKillTarget`; unit-tested.
- [x] P1-5 Sheriff election not gated by config — election (both phase-change paths) and the double vote now require `sheriff` in `enabledRoles`; otherwise round 1 goes straight to an exile vote. No test yet.
- [x] P1-6 Removed players dealt roles / counted alive — `isActivePlayer` used in `startGame`, lobby counts and `evaluateVictory`.
- [x] P1-7 Role drop + biased shuffle — Fisher–Yates, and `validateComposition` shared by lobby and `startGame` (applies from 4 playing players).
- [x] P1-8 Lovers never informed — `GameRoom.tsx` shows a persistent ❤️ banner naming the partner (no team shown) to each lover, visible to non-creators. UI only; no automated or multi-device test.
- [x] P1-8b Reveal-on-death — host writes `rooms/{code}/revealedRoles/{id}` in `persistResolutionResult` when the option is on; everyone sees a 'Fallen' list and the death banner names the role. Rules-tested (no rules change needed).
- [x] P2-1 Death banner — `lastNightDeaths` written on every night resolution (null when quiet), all deaths rendered, 'Nobody died' shown.
- [x] P2-2 Exile animation — keyed off new `lastExile {playerId, round}` instead of the phase.
- [x] P2-3 `phaseTransition` lease — `leaseExpiresAt` (15s); lapsed claims can be taken over.
- [x] P2-4 Auto-victory now sets `lifecycleStatus: finished`, bumps `phaseVersion`, sets `finishedAt`.
- [x] P2-5 End-game — winner picker + correct copy, available in both modes. Not done: what the no-vote-assistance mode should drive (narration/timers) is still a product decision.
- [x] P2-6 Roles leaked via public room data — three slices: (1) `nightKillTarget` is private (`roomPrivate/.../game/nightKillTarget` for the host, `players/{witch}/nightVictim` for the Witch); (2) night votes live only in the private `roomActions` receipts (host-readable), night actions write a private `nightActed` marker and nothing public except `updatedAt`, and the rules reject public night votes / `hasVoted` / `votedFor` outside the voting phase; (3) the public `pendingDecision` no longer carries `actorId` (nor an id containing it) — the actor is in `roomPrivate/.../game/pendingDecisionActor` and the rules authorise the actor by matching the decision id. Pure builders (`buildVoteUpdates`, `buildPendingDecisionUpdates`) are unit-tested; each grant is rules-tested. Still visible by design/out of scope: sub-phase timing (`nightSubPhase`), the `actor_disconnected` status combined with public presence, the Hunter's pending action, `revealedRoles`. Not run on several real devices.
- [x] P2-7 Werewolf votes — wolves vote through `submitWerewolfVote` into `roomPrivate/.../wolfVotes/{gameId}/{round}/{playerId}`; every wolf (and the host/moderator) sees who voted for whom live, and a wolf can change their vote until the sub-phase ends. A tie is broken at random (`tallyWerewolfVotes`, unit-tested). Rules-tested (only living wolves write their own vote in the werewolves sub-phase; only wolves and the host read). Not run on several real devices.
- [~] P3 Cleanup — done: dead '(Dead)' button removed, shared `calculateVoteResult` used, win audio host-only, `Missing_audios.md` deleted, Witch UI state reset per night, dead sheriff branch removed. Not done: duplicate room mapping (`getRoom` vs listener), timers/narrator-off behavior, unused `*_sleeps`/`player_killed` clips.
- [~] Test gaps 1–5 — partly: added Little Girl view tests and rules tests for the new write shapes. Still missing: multi-night, replay and host-side effect tests.
- [ ] Rule divergences confirmed and documented
