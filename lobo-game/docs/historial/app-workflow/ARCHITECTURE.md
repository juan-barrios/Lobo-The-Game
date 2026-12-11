# Architecture & Project Structure

## Technology Stack

*   **Frontend Framework:** React 18
*   **Language:** TypeScript
*   **Build Tool:** Vite
*   **Backend / Database:** Firebase Realtime Database
*   **Styling:** CSS Modules / Standard CSS
*   **State Management:** React Context API + `useReducer`

## Folder Structure

The project follows a feature-based and type-based organization standard in React applications.

```
lobo-game/src/
├── assets/         # Static assets (images, audio)
├── components/     # Reusable UI components (Modals, Buttons)
├── context/        # Global state management (GameContext)
├── hooks/          # Custom React hooks (useGame)
├── pages/          # Main route components (GameRoom, LandingPage)
├── types/          # TypeScript interfaces and type definitions
├── utils/          # Helper functions (Roles, Narrator, Game Logic)
├── firebase.ts     # Firebase configuration and initialization
└── main.tsx        # Application entry point
```

## Data Flow Architecture

The application uses a **centralized state management** approach powered by React Context and Firebase listeners.

```mermaid
graph TD
    Firebase[(Firebase Realtime DB)] <--> |onValue listener| GameProvider
    GameProvider --> |State + Actions| GameContext
    GameContext --> |useGame Hook| Components
    Components --> |Actions e.g. submitVote| GameProvider
```

1.  **Single Source of Truth:** Firebase Realtime Database holds the definitive state of the game (rooms, players, votes).
2.  **Real-time Synchronization:** The `GameContext` sets up an `onValue` listener on the specific room node (`rooms/{roomCode}`).
3.  **State Propagation:** When Firebase data changes, the listener triggers a `dispatch` to update the local React state.
4.  **Component Updates:** Components subscribed via `useGame` re-render automatically with the new data.

## Key Design Decisions

### Why Firebase Realtime Database?
*   **Low Latency:** Essential for a game where voting and phase changes need to happen instantly for all players.
*   **JSON Tree Structure:** Fits the hierarchical data model of a Game Room containing Players, which contain attributes.
*   **Serverless:** Removes the need to manage a WebSocket server manually.

### Why Context API?
*   **Simplicity:** For the scale of this application, Redux would be overkill. Context provides sufficient tools to share state between the `GameRoom`, `Lobby`, and `Voting` components.
*   **Coupling:** The `GameContext` is tightly coupled with the Firebase logic, abstracting the database complexity away from the UI components.

### Session Persistence
*   **SessionStorage:** Player ID and Room Code are stored in `sessionStorage` to allow users to refresh the page without losing their spot in the game. `localStorage` was avoided to prevent stale state issues if multiple tabs are opened.
