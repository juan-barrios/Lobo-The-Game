import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
<<<<<<< HEAD
import { describe, it, expect } from 'vitest';
=======
import { describe, it, expect, vi } from 'vitest';
>>>>>>> origin/main
import React from 'react';
import { GameProvider } from '../../src/context/GameContext';
import { useGame } from '../../src/hooks/useGame';

// Simplified Component to test logic integration
const TestLobby = () => {
    const { room, createRoom, startGame, joinRoom } = useGame();

    if (!room) {
        return (
            <div>
                <button onClick={() => createRoom('Admin')}>Create Room</button>
                <button onClick={() => joinRoom('1234', 'Player')}>Join Room</button>
            </div>
        );
    }

    return (
        <div>
            <h1>Room: {room.code}</h1>
            {/* GameRoom has 'phase', not 'status' */}
            <p>Status: {room.phase}</p>
            <ul>
                {room.players.map(p => <li key={p.id}>{p.name}</li>)}
            </ul>
            <button onClick={() => startGame()} disabled={room.players.length < 2}>Start Game</button>
        </div>
    );
};

describe('Lobby Component Integration', () => {
    it('updates UI when creating a room and adding players', async () => {
        render(
            <GameProvider>
                <TestLobby />
            </GameProvider>
        );

        // 1. Click Create
        const createBtn = screen.getByText('Create Room');
        fireEvent.click(createBtn);

        // 2. Wait for Room Code
        await waitFor(() => {
            expect(screen.getByText(/Room:/)).toBeInTheDocument();
        });

        // 3. Check Admin in list
        expect(screen.getByText('Admin')).toBeInTheDocument();

        // 4. Check Status
        // In GameContext, status 'lobby' maps to phase 'waiting'
        expect(screen.getByText('Status: waiting')).toBeInTheDocument();
    });

    it('enables Start button only when enough players join', async () => {
        // We need to manipulate the hook state from outside or simulate the DB update
        // Since we are inside a component, we can just rely on the UI.

        // This test is tricky because we need to simulate *other* players joining.
        // We can do this by using our global mock DB helper directly!

        render(
            <GameProvider>
                <TestLobby />
            </GameProvider>
        );

        fireEvent.click(screen.getByText('Create Room'));

        await waitFor(() => screen.getByText(/Room:/));

        // Extract room code from UI "Room: 1234"
        const roomCodeText = screen.getByRole('heading').textContent; // "Room: 1234"
        const roomCode = roomCodeText?.split(' ')[1];

        expect(roomCode).toBeTruthy();

        // Check Start Button Disabled (1 player)
        const startBtn = screen.getByText('Start Game');
        expect(startBtn).toBeDisabled();

        // Inject Player 2 directly into Mock DB
<<<<<<< HEAD
=======
        const { set } = await import('firebase/database'); // This gets the Mocked version
>>>>>>> origin/main
        const { database } = await import('../../src/firebase'); // Mocked db instance

        // We need the `ref` mock to work correctly.
        // In our setup.ts, `ref` returns the path string.
        // `set` takes (path, value).

        // We need to generate an ID.
        const p2Id = 'p2-id';
        const p2Data = { name: 'Player2', joinedAt: Date.now() };

        // Use the mocked `update` or `set` to add player
        // Path: `rooms/${roomCode}/players/${p2Id}`

        // Note: vitest `vi.mock` creates the mock. We need to import the mocked functions to call them
        // essentially acting as the "Backend" or "Second Client".

        // Actually, we can just call the mock logic from setup.ts if we exposed it,
        // but importing the module works because the mock is hoisted.

        // However, `import` is static.
        // Let's just use `vi.importActual` logic or `await import`.
        const { update, ref } = await import('firebase/database');

        await act(async () => {
<<<<<<< HEAD
=======
            // @ts-ignore
>>>>>>> origin/main
            await update(ref(database, `rooms/${roomCode}/players`), {
                [p2Id]: p2Data
            });
        });

        // Wait for UI to update (listener fires -> state updates -> re-render)
        await waitFor(() => {
            expect(screen.getByText('Player2')).toBeInTheDocument();
        });

        // Start Button should now be enabled
        expect(startBtn).not.toBeDisabled();

        // Click Start
        fireEvent.click(startBtn);

        // Verify Status changes
        // When game starts, status becomes 'playing', which maps to phase 'night' (or 'day', etc)
        // Usually transitions to 'night' immediately.
        await waitFor(() => {
             expect(screen.getByText('Status: night')).toBeInTheDocument();
        });
    });
});
