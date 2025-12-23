# Lobo Game Tests

This directory contains the testing suite for the Lobo Game. It uses **Vitest** for running tests and **React Testing Library** for component interactions.

## Structure

*   **`setup.ts`**: Configures the test environment, specifically mocking the Firebase Realtime Database in-memory. This allows tests to run without connecting to a live backend.
*   **`logic/`**: Granular tests for specific game mechanics.
    *   `game_start.test.ts`: Room creation, joining, and starting requirements.
    *   `voting.test.ts`: Voting process, tie-breaking logic, and player exile.
    *   `roles.test.ts`: Role assignment algorithms and distribution.
*   **`components/`**: Integration tests rendering React components.
    *   `Lobby.test.tsx`: Verifies UI updates (Start button state, player list) based on game state.
*   **`full_simulation.test.ts`**: **The Game Logic File**. A comprehensive end-to-end simulation of a game session (Start -> Night -> Day -> Vote -> End), acting as a primary validation script.

## Running Tests

To run all tests:

```bash
npm test
```

To run a specific test file:

```bash
npx vitest tests/full_simulation.test.ts
```

## Mocks

The `firebase/database` is mocked in `setup.ts`. It simulates:
*   `set`, `update`, `push`, `remove`
*   `onValue` listeners (real-time updates)
*   `sessionStorage` persistence

This ensures tests are fast, deterministic, and isolated.
