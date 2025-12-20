# Game Logic & Rules Implementation

This document details how the game rules are translated into code, specifically focusing on the voting system, win conditions, and role interactions.

## Phase Cycle

The game acts as a finite state machine controlled by the `phase` property in the Room object.

1.  **Lobby (`waiting`)**: Players join, admin configures settings.
2.  **Night (`night`)**: Werewolves vote to kill; Special roles (Seer, Witch) perform actions.
3.  **Day (`day`)**: Discussion phase. Narrator announces deaths.
4.  **Voting (`voting`)**: Players vote to exile someone.
5.  **Game Over (`finished`)**: Win condition met.

## Voting System

The voting logic is primarily handled in `GameRoom.tsx` during the `voting` phase transition.

### Tie-Breaker Logic
The application enforces specific rules for tied votes:

1.  **First Tie:**
    *   **Trigger:** Two or more players receive the same highest number of votes.
    *   **Action:** The voting phase restarts immediately (`votingAttempt` increments).
    *   **UI:** Alert "Tie in votes! Revoting...".

2.  **Second Consecutive Tie:**
    *   **Trigger:** A tie occurs again after a revote.
    *   **Action:** The phase ends without any exile.
    *   **Next Phase:** Night.
    *   **UI:** Alert "Another tie! No one is exiled today."

### Code Reference
The logic resides in `handlePhaseChange` in `src/pages/GameRoom.tsx`:

```typescript
if (candidates.length > 1) {
  const attempt = room.votingAttempt || 0;
  if (attempt === 0) {
    // First tie -> Retry
    changePhase('voting');
  } else {
    // Second tie -> Night (No death)
    changePhase('night');
  }
}
```

## Win Conditions

Win conditions are checked after every death (exile or night kill).

1.  **Villagers Win:**
    *   **Condition:** All Werewolves are dead (`remainingWolves === 0`).
2.  **Werewolves Win:**
    *   **Condition:** Werewolves outnumber or equal the Villagers (`remainingWolves >= remainingVillagers`).
3.  **Lovers Win:**
    *   **Condition:** The Lovers are the last two surviving players, and they are on opposite teams (implied by surviving until the end as a pair).

## Role Logic

### Werewolves
*   **Night Action:** Vote for a target.
*   **Mechanic:** All werewolves see the same target list. The application currently supports a simple voting mechanism where the last submitted vote (or a consensus logic) could be used, but generally, they agree verbally (if in person) or via the UI selection.

### Cupid & Lovers
*   **Setup:** Cupid chooses two players Night 1.
*   **Link:** The chosen players have `loverId` set to each other's ID in Firebase.
*   **Death Chain:** When `killPlayer(id)` is called:
    ```typescript
    if (killedPlayer?.loverId) {
      playersToKill.push(killedPlayer.loverId);
    }
    ```
    This ensures that if one lover dies, the other immediately dies ("dies of grief").

### Witch
*   **Potions:** Has `witchHealUsed` and `witchKillUsed` boolean flags in the room state.
*   **Mechanic:** Can save the `nightKillTarget` or select a new target to kill.

## Player State Management

*   **`isAlive`**: Boolean. Determines if a player can vote or speak.
*   **`role`**: Enum string. Determines team and abilities.
*   **`hasVoted`**: Boolean. Prevents double voting per phase. Resets on phase change.
