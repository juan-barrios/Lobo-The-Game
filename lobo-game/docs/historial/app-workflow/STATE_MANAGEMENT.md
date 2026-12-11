# State Management (GameContext)

The `GameContext` is the heart of the application, bridging the React UI with the Firebase backend.

## The Provider Pattern

The `GameProvider` component wraps the entire application logic. It initializes the `useReducer` hook to manage local state (`isLoading`, `error`, `room`, `currentPlayer`) and exposes functions to modify that state.

```tsx
export function GameProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(gameReducer, initialState);
  // ... logic ...
  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}
```

## State Synchronization

### The `onValue` Listener
Instead of manually fetching data after every action, the app relies on a passive listener.

1.  **Mount:** When a player joins a room, `attachRoomListener(roomCode)` is called.
2.  **Listen:** `onValue(ref(db, 'rooms/CODE'))` subscribes to changes.
3.  **Update:** Every time the JSON tree at that location changes (whether by this user or another), the callback fires.
4.  **Parse:** The callback converts the Firebase object (which uses keys as IDs) into a cleaner Array format for the UI.
5.  **Dispatch:** `dispatch({ type: 'SET_ROOM', payload: room })` updates the React state.

### Optimistic vs. Pessimistic Updates
The application generally uses **pessimistic updates** (or "source of truth" updates).
*   When a user clicks "Vote", the app calls `submitVote`.
*   `submitVote` sends data to Firebase *only*.
*   The app does *not* immediately update the local state to show "Voted".
*   Instead, it waits for the Firebase listener to fire back the new data.
*   **Reason:** This ensures that what the user sees is always the confirmed server state, avoiding desynchronization bugs in a multiplayer environment.

## Context API Interface

The context exposes the `GameContextType` interface, which includes:

*   **State:** `room`, `currentPlayer`.
*   **Actions:** `startGame`, `submitVote`, `changePhase`, etc.
*   **Helpers:** `isCreator` (boolean).

See `src/context/GameContext.tsx` for the detailed JSDoc of each function.
