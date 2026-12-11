# Database Integration (Firebase)

## Schema Overview

The database is a NoSQL JSON tree. The root node `rooms` contains all active game sessions.

```json
{
  "rooms": {
    "1234": {
      "status": "playing",
      "phase": "day",
      "round": 2,
      "players": {
        "-Mz123abc": {
          "name": "Juan",
          "role": "werewolf",
          "isAlive": true,
          "hasVoted": false
        },
        "-Mz456def": {
          "name": "Maria",
          "role": "villager",
          "isAlive": true
        }
      },
      "votes": {
        "-VoteId1": {
          "voterId": "-Mz123abc",
          "targetId": "-Mz456def"
        }
      }
    }
  }
}
```

## Connection Setup

The connection is initialized in `src/firebase.ts`.

```typescript
import { initializeApp } from "firebase/app";
import { getDatabase } from "firebase/database";

const app = initializeApp(firebaseConfig);
export const database = getDatabase(app);
```

## Critical Operations

### Creating a Room
*   **Method:** `set` on `rooms/{code}`.
*   **ID Generation:** Room codes are 4-digit integers. Player IDs are Firebase push IDs (`-Mz...`) generated via `push(ref(db, 'temp'))`.

### Submitting a Vote
*   **Method:** `push` to `rooms/{code}/votes`.
*   **Concurrency:** Using `push()` generates a unique key for every vote. This prevents race conditions where two players voting simultaneously might overwrite each other if we used a simple array or fixed keys.

### Updating Game State
*   **Method:** `update`.
*   **Efficiency:** We often use multi-path updates to change multiple nodes atomically.
    *   *Example:* Killing a player updates their `isAlive` status AND sets `lastKilledPlayer` in the room root simultaneously.

## Security Rules (Implicit)

Currently, the application operates with "Test Mode" rules (read/write true). For production, rules should be implemented to:
1.  Prevent players from modifying other players' data.
2.  Prevent non-admin players from changing game settings.
3.  Validate that votes are only cast by alive players.

See `docs/FIREBASE_REALTIME_DATABASE_SETUP.md` for details.
