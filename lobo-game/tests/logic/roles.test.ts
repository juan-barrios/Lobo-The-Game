import { renderHook, act, waitFor } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { GameProvider } from '../../src/context/GameContext';
import { useGame } from '../../src/hooks/useGame';

describe('Role Assignment Logic', () => {
  it('correctly assigns roles based on configuration', async () => {
    const { result } = renderHook(() => useGame(), { wrapper: GameProvider });

    // Create Room with specific config
    let roomCode = '';
    await act(async () => { roomCode = (await result.current.createRoom('Admin'))!; });

    // Update config: 5 players, 2 werewolves, 1 seer
    await act(async () => {
        await result.current.updateConfiguration({
            werewolfCount: 2,
            enabledRoles: ['werewolf', 'villager', 'seer']
        });
    });

    // Add 4 more players (Total 5)
    for (let i = 0; i < 4; i++) {
<<<<<<< HEAD
=======
        const sessionStore = { ...sessionStorage }; // Mock session doesn't persist across our hacky re-renders unless we help it?
>>>>>>> origin/main
        // actually our mock setup clears session per test.
        // We need to simulate distinct players.

        // Just directly push to mock DB to save time/complexity of hook switching?
        // No, let's use the hook for consistency.
        sessionStorage.clear();
        const { result: p } = renderHook(() => useGame(), { wrapper: GameProvider });
        await act(async () => { await p.current.joinRoom(roomCode, `P${i}`); });
    }

    // Switch back to Admin
    // (We need to find Admin ID from DB manually or just assume `result` still holds reference?
    // `result` holds the hook state. The hook listens to DB.
    // If we updated DB via other hooks, `result` (Admin) should update via `onValue`.

    await waitFor(() => {
        expect(result.current.room?.players).toHaveLength(5);
    });

    // Start Game
    await act(async () => { await result.current.startGame(); });

    await waitFor(() => {
        // Checking phase 'night' because startGame transitions to night and sets status to playing.
        // room.status does not exist on GameRoom interface.
        expect(result.current.room?.phase).toBe('night');
    });

    const players = result.current.room?.players || [];
    const roles = players.map(p => p.role);

    // Check distribution
    const wolves = roles.filter(r => r === 'werewolf').length;
    const seers = roles.filter(r => r === 'seer').length;
    const villagers = roles.filter(r => r === 'villager').length;

    expect(wolves).toBe(2);
    expect(seers).toBe(1);
    // Total 5 players. 1 Admin (Moderator). 4 Playing.
    // 4 Playing - 2 Wolves - 1 Seer = 1 Villager.
    expect(villagers).toBe(1);
  });
});
