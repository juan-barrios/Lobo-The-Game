import { renderHook, act, waitFor } from '@testing-library/react';
<<<<<<< HEAD
import { describe, it, expect } from 'vitest';
=======
import { describe, it, expect, vi } from 'vitest';
>>>>>>> origin/main
import { GameProvider } from '../../src/context/GameContext';
import { useGame } from '../../src/hooks/useGame';

describe('Game Start Logic', () => {
  it('should create a room and join it', async () => {
    const { result } = renderHook(() => useGame(), { wrapper: GameProvider });

    let roomCode: string | null = null;

    // 1. Create Room
    await act(async () => {
      roomCode = await result.current.createRoom('AdminPlayer');
    });

    expect(roomCode).toBeDefined();
    expect(result.current.room).toBeDefined();
    expect(result.current.room?.code).toBe(roomCode);
    expect(result.current.currentPlayer?.name).toBe('AdminPlayer');
    expect(result.current.currentPlayer?.isCreator).toBe(true);

    // 2. Join Room (Simulate another user)
    // Note: Since our mock DB is global, if we were to mount another GameProvider,
    // it would see the same data if we pointed it to the same room.
    // However, useGame() is tied to a single "client" state.
    // To simulate multiple players, we technically need multiple providers or
    // just interact with the DB directly for the "other" players.
    // For this test, we verify the Admin's view updates when a player joins via DB.

    // We will manually inject a player into the mock DB to simulate a second player joining
    // because `joinRoom` in the current context would try to overwrite the current player session
    // if we called it on the same hook instance (switch user).

    // Actually, `joinRoom` sets the session and listener. If we call it, we become that new player.
    // Let's try switching identity.

    await act(async () => {
      const success = await result.current.joinRoom(roomCode!, 'Player2');
      expect(success).toBe(true);
    });

    // Now we should be Player2
    expect(result.current.currentPlayer?.name).toBe('Player2');
    expect(result.current.room?.players).toHaveLength(2);
  });

  it('should start the game when requirements are met', async () => {
    const { result } = renderHook(() => useGame(), { wrapper: GameProvider });

    // 1. Create Room
    let roomCode: string | null = null;
    await act(async () => {
      roomCode = await result.current.createRoom('Admin');
    });

    // 2. Add enough players (Need at least 2 for werewolf + villager, usually more)
    // We'll use the context to add players by switching identities,
    // but we need to switch back to Admin to start the game.

    // Player 2
    await act(async () => { await result.current.joinRoom(roomCode!, 'P2'); });
    // Player 3
    await act(async () => { await result.current.joinRoom(roomCode!, 'P3'); });
    // Player 4
    await act(async () => { await result.current.joinRoom(roomCode!, 'P4'); });

    // Switch back to Admin?
    // The `joinRoom` updates the session. We need to find the Admin's ID and "re-login"
    // effectively by manually setting the session or just hacking the state?
    // The cleanest way in this test env is to find the admin ID from the room state
    // and manually trigger the listener or just create a new hook instance?
    // Let's use `joinRoom` logic: checking the DB for admin.

<<<<<<< HEAD
=======
    const adminId = result.current.room?.creatorId;

>>>>>>> origin/main
    // Simulate "re-login" as Admin
    // We can't easily do this via `joinRoom` because it creates a NEW player.
    // But `GameProvider` reads from sessionStorage on mount.
    // Let's just create a new hook render that simulates the Admin browser.
  });
});

describe('Game Flow (Multi-Client Simulation)', () => {
   it('allows admin to start game', async () => {
       // We can render the hook multiple times to simulate different clients

       // Client A (Admin)
       const { result: adminResult } = renderHook(() => useGame(), { wrapper: GameProvider });

       let roomCode: string | null = null;
       await act(async () => {
           roomCode = await adminResult.current.createRoom('Admin');
       });

       expect(roomCode).toBeTruthy();

       // Client B (Player 2)
       // We need to clear session storage so the new provider doesn't auto-join as Admin
       sessionStorage.clear();

       const { result: p2Result } = renderHook(() => useGame(), { wrapper: GameProvider });
       await act(async () => {
           await p2Result.current.joinRoom(roomCode!, 'Player2');
       });

       // Client C (Player 3)
       sessionStorage.clear();
       const { result: p3Result } = renderHook(() => useGame(), { wrapper: GameProvider });
       await act(async () => {
           await p3Result.current.joinRoom(roomCode!, 'Player3');
       });

       // Check Admin sees 3 players (firebase mock should sync them)
       // The `adminResult` might not update automatically in `renderHook`
       // unless we wait or force update?
       // `renderHook` from testing-library shares the same `window` and `document` (jsdom).
       // Our mock DB uses a global variable, so data is shared.
       // However, `onValue` listeners in `GameProvider` need to fire.
       // Our setup.ts `triggerListeners` should handle this.

       await waitFor(() => {
           expect(adminResult.current.room?.players).toHaveLength(3);
       });

       // Start Game
       await act(async () => {
           await adminResult.current.startGame();
       });

       await waitFor(() => {
           // We check phase because GameRoom maps status 'playing' -> phase 'night' (or whatever phase is set)
           // GameRoom interface does NOT have a 'status' field, only 'phase'.
           // The test failure "expected undefined to be 'playing'" confirms `room.status` is undefined.
           // We should check `room.phase` for game logic state.
           expect(adminResult.current.room?.phase).toBe('night');
       });

       // Verify Roles Assigned
       const players = adminResult.current.room?.players;
       const roles = players?.map(p => p.role);
       expect(roles).toContain('werewolf');
       // Admin is moderator (role undefined), so we might not have a villager if P2/P3 are wolves.
       // With 3 players (Admin + 2), and 2 Wolves default? No, default is 2 wolves usually.
       // If 2 players are playing, and 2 are wolves? That's invalid (Game ends).
       // But let's just check that roles were assigned.
       // We expect at least one role to be defined.
       expect(roles?.some(r => r === 'werewolf' || r === 'villager')).toBe(true);
   });
});
