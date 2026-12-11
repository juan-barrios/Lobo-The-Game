# Manual Playthrough Checklist

Covers everything fixed or changed in the `KNOWN_ISSUES.md` work (P0–P3, the privacy pass and the rule decisions). None of it has been run on several real devices yet. Tick each box, and write down anything that surprises you.

> [`MANUAL_TEST_PLAN.md`](historial/MANUAL_TEST_PLAN.md) is the older, broader plan (archived). Where it disagrees with this file (exile ties end with "no exile", Little Girl "once per game", "both potions in one night"), this file is right: those rules changed.

**Tester / date / build / browsers:** ____________________

## 0. Setup

- [ ] Use a **temporary room only**. Never test in a room you want to keep.
- [ ] You need **7 separate sessions**, each with its own anonymous identity: one normal window plus six incognito windows or profiles, or real phones. Seven players allow a full role mix. Four is the minimum the lobby accepts, and it is enough for sections 3 and 10.
- [ ] Name them so you can tell them apart: `Host`, `P2` … `P7`.
- [ ] Keep the **Firebase console → Realtime Database** open on the room, to check what is public (`rooms/{code}`) and what is private (`roomPrivate/{code}`).
- [ ] Open the browser console on at least the host and one player. Note any red errors during the run.
- [ ] Settings for the first run:
  - [ ] Werewolves: 2
  - [ ] Roles on: Seer, Witch, Hunter, Cupid, Little Girl, Sheriff
  - [ ] Vote assistance: **on**
  - [ ] Narrator: **off** first, **on** in section 12
  - [ ] Reveal role on death: **on** first, **off** in section 8
- [ ] Write down who got which role. Only the host sees every role: use the host's "View All Players & Roles".

## 1. Lobby and start (P0-6, P1-6, P1-7)

- [ ] Players join with the invite code. Nobody is duplicated after a refresh.
- [ ] The werewolf count is capped (about half the players, minus one). Raising it past the cap is refused.
- [ ] Start with fewer than 4 players: refused, with a clear message.
- [ ] Start with a bad role mix (for example more special roles than players): refused.
- [ ] Kick one player before starting: they are **not** dealt a role and are not counted in the lobby total.
- [ ] Start the game. Every player sees the role reveal. Roles look random across a couple of replays (not always in the same order).

## 2. Privacy: what a player's browser can see (P2-6)

Do this with a **non-host player** in mind, during the first night and again on later nights. Just read the data in the database console.

- [ ] In `rooms/{code}`, there is **no** `nightKillTarget`.
- [ ] In `rooms/{code}/votes`, there are **no entries with `phase: night`**.
- [ ] `rooms/{code}/players/*/hasVoted` and `votedFor` stay **false/empty at night**.
- [ ] `rooms/{code}/pendingDecision` has **no `actorId`**, and its `id` does not contain a player id.
- [ ] No role appears in `rooms/{code}` for any player (only in `roomPrivate`).
- [ ] `roomPrivate/{code}/wolfVotes/...` exists while the wolves vote. Open the same path from a **non-wolf** player's session: the read is refused.
- [ ] `roomPrivate/{code}/game/nightKillTarget` and `pendingDecisionActor` exist. A non-host session cannot read them.
- [ ] Known and accepted: the current night sub-phase (which role is awake) is public.

## 3. Night 1 (kept rules: no wolf kill, Cupid first)

- [ ] Cupid wakes first. Only Cupid sees the choose-two-lovers panel. Cupid links two players and the panel confirms it.
- [ ] **Lovers (P1-8):** both chosen players see a ❤️ banner naming their partner, even if they are not the host. Nobody else sees it. The banner updates to "(who has died)" later.
- [ ] Seer wakes next and inspects one player. The Seer sees that player's role. Nobody else sees anything about it.
- [ ] Werewolves wake. The screen says it is the first night and **no kill is possible**. Wolves can see each other.
- [ ] Little Girl (see section 6 for details) may peek here too.
- [ ] Night ends. Nobody died. Day 1 is **only the Sheriff election**.
- [ ] **No other player's screen shows who acted** (no "voted" tick on others' rows).

## 4. Sheriff election (P1-5)

- [ ] Everyone alive votes. A unique top result becomes Sheriff (⭐), and all clients show the badge.
- [ ] Force a tie: revote happens; a second tie revotes again; a third tie picks the Sheriff **at random**.
- [ ] After the election the game goes to night 2 (no exile vote on day 1).
- [ ] Turn the Sheriff role **off** in a separate game: day 1 goes straight to an exile vote, and no vote counts double.

## 5. Werewolf voting (P2-7, P2-6)

On night 2, with two wolves:

- [ ] Both wolves see the list of living non-wolves. A wolf does **not** see other players' votes unless they are a wolf.
- [ ] When wolf A votes, wolf B sees "🐺 A" next to that target immediately, without refreshing.
- [ ] Wolf A changes their vote: the marker moves, and wolf B sees it move. The text says the vote can be changed until the night ends.
- [ ] Wolves **cannot** target another wolf.
- [ ] Wolves agree: the chosen player dies at dawn.
- [ ] Force a tie across several nights: the victim is one of the two tied players, and over many nights **both outcomes occur** (it is random, not always the first).
- [ ] No wolf votes at all: nobody dies from wolves that night.
- [ ] A villager or Seer cannot reach the wolf panel, even by reloading.

## 6. Little Girl (P1-1, rule change)

- [ ] During the wolf phase the Little Girl sees a **"Peek"** panel. Other roles do not.
- [ ] She peeks and sees one wolf's name for about 4 seconds. The name is **not** stored anywhere in the database.
- [ ] A refresh right after does not bring the name back.
- [ ] A second peek the **same night** is refused. The button is disabled.
- [ ] Next night the button is enabled again.
- [ ] Peek repeatedly over several nights (use a test room): roughly 1 peek in 4 gets her caught.
- [ ] When caught, she was **not told**, and she dies at dawn together with the wolves' victim. Two deaths show on the day screen.
- [ ] The Witch cannot save the caught Little Girl (the heal is only for the wolves' victim).
- [ ] If she is the Hunter's or a Lover's partner, the chain deaths still trigger.
- [ ] Works when she is **not** the host (this was the P1-1 bug) and when she is.

## 7. Witch (P0-4, P1-3, P1-4, rule change)

- [ ] The Witch sees tonight's victim. No one else does.
- [ ] She sees the victim only on the right night (a stale victim from an earlier night never shows).
- [ ] Heal is disabled when there was **no victim**.
- [ ] Choosing the heal **disables the poison targets**, and picking a poison target clears the heal. Submitting both is impossible.
- [ ] Heal: the victim survives. The heal potion shows as consumed. The next night the heal is disabled.
- [ ] Poison on a later night: the target dies. The poison is consumed.
- [ ] After a skip (no potion), nothing is consumed.
- [ ] Potions do **not** re-apply on later nights (the P0-4 bug: the old action replaying).
- [ ] The Witch's local choices reset each night (heal box unticked, no stale poison target).
- [ ] Reload the Witch's tab mid-night: the choice already submitted is remembered, and the potions remain consumed.

## 8. Deaths, roles and banners (P1-8b, P2-1, P2-2, P2-4)

- [ ] **Reveal on:** when someone dies, everyone sees a "Fallen" list with the role, and the banner says "They were the …". The dead player's role also shows in rows the host sees.
- [ ] **Reveal off** (new game): no role is shown for the dead.
- [ ] Quiet night (heal, or no wolf vote): the day screen says **"Nobody died last night."** and does **not** repeat the previous victim.
- [ ] Two deaths in one night (wolf + poison): **both** are listed.
- [ ] Exile: the exile animation **plays** on every client, once, and does not replay after a refresh or later phases.
- [ ] Victory by elimination: the game-over screen shows on all clients, the room is marked finished (no more actions possible), and the winner list is right.

## 9. Hunter, Sheriff succession, lovers (P0-2)

- [ ] Kill the Hunter (night kill, poison, then exile in separate runs): the game pauses and the Hunter picks a target. Works for a **non-host** Hunter. The shot kills the target.
- [ ] Hunter does not respond for 15 seconds: the host can skip, and the game continues.
- [ ] Kill the Sheriff: they pick a successor (**non-host** too). The badge moves. Skipping removes the office.
- [ ] Kill a Lover: the partner dies of grief at the same time. A Hunter-lover chain still lets the Hunter shoot.
- [ ] Sheriff's vote counts **double only in exile votes**, not in the Sheriff election. Check the totals.

## 10. Exile votes and ties (P1-5, rule change)

- [ ] A normal exile vote: top vote is exiled and the animation plays.
- [ ] First tie: "Tie in votes! Revoting…", votes reset, everyone can vote again.
- [ ] Second tie: one of the tied players is exiled **at random**. Nobody-exiled never happens now. Repeat several times: both tied players are chosen sometimes.
- [ ] Dead players' votes and votes for dead players are ignored.
- [ ] The Sheriff's double weight changes a result that would otherwise tie.

## 11. Replay and phase recovery (P0-5, P0-7, P2-3, P2-4)

- [ ] After a game ends, **reset to the lobby and start again** (replay). The new game's first night completes normally and does not hang when it ends.
- [ ] Old tabs from the previous game cannot act (their actions are rejected).
- [ ] After an exile leads into night, the first role (Cupid/Seer/Witch) gets its decision prompt with a timer, and the night advances.
- [ ] Close the host tab **right as** a phase change starts, reopen, and the room is **not stuck** on "Another client is already advancing this phase". It recovers within about 15 seconds.
- [ ] Host closes the tab for good: after the grace period another connected player becomes host and can continue (see M10 in the old plan).

## 12. Narrator, timers, role deadlines (P1-2, P3)

- [ ] **Narrator on:** audio plays **only on the host's device**. The win sound also plays only on the host's device, not on everyone's.
- [ ] The Witch (5-second default timer) is **not** locked out while the wake-up audio plays: the deadline starts after the audio, with the extra grace.
- [ ] Blocked autoplay degrades safely (manual controls still work).
- [ ] **Narrator off:** the host gets manual phase controls and the winner picker. Timers do not run. (Known: timer settings only apply with narration.)
- [ ] A role that does not act in time is skipped and the night continues.

## 13. End-game controls (P2-5)

- [ ] **Vote assistance on:** the host has a winner picker and an End Game button. The confirmation names the chosen winner. The game-over screen matches the choice.
- [ ] **Vote assistance off:** same control, correct wording, correct winner (it used to always say Villagers).
- [ ] "Lovers" appears in the picker only when Cupid is enabled.
- [ ] A non-host sees no end-game controls.

## 14. Regression sweep

- [ ] No red errors in any console during the whole run (note any, with the step).
- [ ] No "permission denied" warnings during normal actions. Each one means a rules/client mismatch, so write down the action.
- [ ] A player who refreshes mid-night keeps their screen and their role, and cannot act twice.
- [ ] A player who loses connection and comes back sees the current phase.
- [ ] Mobile layout: the wolf vote list, the Witch panel and the Fallen list fit without horizontal scrolling.

## Results log

| Section | Pass / Fail | Notes (step, who, what happened) |
|---|---|---|
| 1 Lobby and start | | |
| 2 Privacy | | |
| 3 Night 1 | | |
| 4 Sheriff election | | |
| 5 Werewolf voting | | |
| 6 Little Girl | | |
| 7 Witch | | |
| 8 Deaths and banners | | |
| 9 Hunter / Sheriff / lovers | | |
| 10 Exile ties | | |
| 11 Replay and recovery | | |
| 12 Narrator and timers | | |
| 13 End-game controls | | |
| 14 Regression sweep | | |

## Clean-up

- [ ] Everyone leaves the room. Delete only the test room's records (`rooms/{code}`, `roomPrivate/{code}`, `roomActions/{code}`) after confirming the code.
- [ ] Stop any leftover Firebase emulator if you ran the rules tests (`npm run test:rules` leaves one running on port 9100).
