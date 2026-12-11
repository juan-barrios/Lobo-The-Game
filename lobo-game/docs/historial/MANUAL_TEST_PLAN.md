# Manual Test Plan

## Execution record

No manual browser or physical multi-device scenario in this document was executed during the 2026-07-13 automated environment pass. Executed automation comprised 51 mocked unit/component/simulation tests, 17 Auth/Realtime Database emulator Rules tests, a production build, and 11 temporary remote Rules checks. Record tester, date, browser/device, build hash, and result beside each scenario when executing this plan.

Use only temporary schema-v2 rooms. Never use retained production rooms. Unless noted, cleanup means every browser leaves/closes the temporary room and an administrator removes only test records after confirming the codes.

## Core and multi-client scenarios

| ID | Preconditions / players / configuration | Steps | Expected UI | Expected Firebase state | Cleanup |
| --- | --- | --- | --- | --- | --- |
| M01 Landing and Auth | Fresh normal window; 1 user | Open `/`; reload | Announced secure-session loading, then create/join form; keyboard focus visible | One anonymous Auth identity; no room until create | Close window |
| M02 Create/invite/QR | Normal host window; default config | Create room; copy invite; show QR; scan or type alternate link | Four-digit code, copied status, titled QR and visible URL alternative | Schema 2 room, open lobby, UID-bound host, private session | Close test room |
| M03 Join and duplicate isolation | Host + incognito guest | Join invite; try same guest session refresh; attempt duplicate join in another profile | Guest restores only in original profile; other profile gets its own identity | Distinct UIDs/player/session/connection IDs; no overwritten player | Leave both |
| M04 Waiting room/config/minimum | Host + 3/4 guests; test narrator on/off | Change roles/timers/toggles; attempt early start; meet threshold; start | Disabled/clear minimum, saved config, role reveal at start | Settings update; transactional start claim; new game instance and phase version | Finish/close |
| M05 Host transfer | Host + 2 online guests | Transfer host; old host attempts host control | New host badge/controls; former host controls rejected | Authority host UID/player and admin flags change atomically | New host closes |
| M06 Kick and restore | Host + guest | Kick guest; refresh kicked tab; use saved invite again | Guest redirected/rejected and cannot restore or act | Removal `removed`, removed presence; no later actions | Host closes |
| M07 Voluntary leave | Host + guest | Guest selects Leave; refresh | Guest returns home and cannot restore old participant | Removal `left`; private/public state retained for audit, no actions | Host closes |
| M08 Presence/reconnect | Host + guest; network controls | Disconnect guest network temporarily; restore; refresh | Reconnecting/disconnected then online; no duplicate player | Presence timestamps/status and connection ID transition; same UID/player/session | Close room |
| M09 Host grace return | Host + 2 guests | Close host tab; reopen within 30 seconds | Host shown disconnected then restored; no transfer | Original authority retained | Close room |
| M10 Host grace expiry | Host + 2 guests | Close host tab; wait beyond grace; keep eligible clients active | Deterministic connected replacement becomes host | Authority transfer metadata set once; former host rejected | New host closes |
| M11 Mobile/responsive routes | Phone viewport + tablet + desktop | Direct-load and refresh `/join`, `/room`, `/game`, `/game-over`; rotate mobile | No horizontal clipping; 44px primary targets; long names wrap; loading/error announcements readable | No duplicate listeners/writes from route changes | Close room |

## Gameplay scenarios

| ID | Preconditions / players / configuration | Steps | Expected UI | Expected Firebase state | Cleanup |
| --- | --- | --- | --- | --- | --- |
| G01 Werewolf/Seer/Cupid | 5+ playing users; roles enabled | Start; Cupid selects lovers; Seer inspects; Wolves vote | Only eligible private controls; Seer sees selected role; lovers not public | Roles private; one-shot Cupid/Seer requests; actor/phase/game IDs current | Finish game |
| G02 Witch potions | Witch enabled | Heal victim; later poison a living non-Witch; attempt reuse | Used potions disabled/rejected; both options may be skipped | Private action and role-use state consume each potion once | Finish game |
| G03 Hunter and lover chain | Hunter linked as lover; cause death | Submit shot before deadline; repeat with disconnect and skip after 15s | Resolution pauses; target choice; fallback only after deadline; chained death shown | Stable death IDs, one Hunter action, lover event, completed action IDs | Finish game |
| G04 Sheriff election/succession | Sheriff enabled | Elect; verify double vote; kill Sheriff; select successor; repeat and skip | Badge/weighted count; pending succession; fallback only after 15s | One Sheriff; succession completion or office removed | Finish game |
| G05 Exile ties | Sheriff optional | Force first tie, revote, force second tie | Revote announcement then no exile/night | `votingAttempt` increments then resets; no death on second tie | Finish game |
| G06 Victory priority | Controlled role sets | Produce Village, Werewolf, then cross-team last-two Lovers outcomes | Correct winner screen once; roles revealed per setting | Idempotent victory metadata and winner IDs; lovers precede team wins | Reset between cases |
| G07 Manual end/reset/replay | Active game | Manual end; reset; start again; attempt stale action from old tab | Game over, waiting room, new reveal; stale action rejected | New game-instance ID; old private actions/receipts removed; phase version advances | Close room |
| G08 Little Girl | Role enabled | Observe during Wolves; record screen behavior; refresh immediately | Random active Wolf visible about four seconds only; not restored | Usage recorded; observed identity absent from database | Finish game |
| G09 Narration/timers | Run narrator on, off, and autoplay-blocked | Start phases; let timers expire; disconnect/reconnect host | Audio only on host, manual controls when off, blocked audio degrades safely, no duplicate stale playback | Phase advances once; pending action pauses timer; no audio data stored | Finish game |

## Lifecycle and security scenarios

| ID | Preconditions / players / configuration | Steps | Expected UI | Expected Firebase state | Cleanup |
| --- | --- | --- | --- | --- | --- |
| S01 Closed room | Temporary room; host + guest | Host closes; guest refreshes/joins | Explicit closed message; no gameplay controls | Lifecycle closed; all client writes denied | Admin removes only test room if policy permits |
| S02 Expired room | Emulator/admin-created temporary room with past `expiresAt` | Open invite; refresh saved session; attempt join/action | Explicit expired message; no restoration | Public authenticated read allowed for message; writes/joins denied | Remove emulator/test record |
| S03 Legacy room | Emulator fixture with no schema/UID | Open invite and saved restoration hint | Unavailable/legacy message instructs recreation | Client read/write denied under strict Rules | Remove emulator fixture only |
| S04 Private isolation | Host + two incognito users; emulator/proxy inspection | User A attempts User B private path and forged action | Permission error without data disclosure | Cross-player private read/write denied; valid own action accepted once | Close room |
| S05 Stale/replay attack | Two game instances; retain old tab | Submit old game/phase action after reset | Action rejected; current game unaffected | Game-instance/phase-version mismatch denied | Close room |

## Device/browser matrix

Execute M01–M11 and at least one full G01–G09 game on current Chrome, Edge, Firefox, and Safari where available. Include two normal windows, two incognito/private sessions, two physical devices on separate networks, 320px mobile, tablet portrait/landscape, desktop, temporary offline mode, full refresh in every route, host-tab closure, and audio autoplay blocked. Capture console errors, accessibility tree issues, Firebase state diffs containing no private values, and cleanup confirmation.
