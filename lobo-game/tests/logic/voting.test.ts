import { renderHook, act, waitFor } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { GameProvider } from '../../src/context/GameContext';
import { useGame } from '../../src/hooks/useGame';

describe('Voting Logic', () => {
    it('handles voting, ties, and exile', async () => {
        // Setup: Admin creates room, 3 players join (Total 4)
        const { result: admin } = renderHook(() => useGame(), { wrapper: GameProvider });
        let roomCode = '';
        await act(async () => { roomCode = (await admin.current.createRoom('Admin'))!; });

        // Helper to add player
        const addPlayer = async (name: string) => {
            sessionStorage.clear();
            const { result } = renderHook(() => useGame(), { wrapper: GameProvider });
            await act(async () => { await result.current.joinRoom(roomCode, name); });
            return result;
        };

        const p2 = await addPlayer('P2');
        const p3 = await addPlayer('P3');
        const p4 = await addPlayer('P4');

        await waitFor(() => expect(admin.current.room?.players).toHaveLength(4));

        // Start Game
        await act(async () => { await admin.current.startGame(); });

        // Skip to Day/Voting
        // Admin manually changes phase (dev tool style or game flow)
        await act(async () => { await admin.current.changePhase('voting'); });

        await waitFor(() => expect(admin.current.room?.phase).toBe('voting'));

        // Everyone votes for P2
        const p2Id = p2.current.currentPlayer!.id;

        await act(async () => { await admin.current.submitVote(p2Id); });
        await act(async () => { await p2.current.submitVote(p2Id); }); // Self vote allowed? Usually yes.
        await act(async () => { await p3.current.submitVote(p2Id); });
        await act(async () => { await p4.current.submitVote(p2Id); });

        // Check votes recorded
        await waitFor(() => {
            expect(admin.current.room?.votes).toHaveLength(4);
        });

        // "Processing" votes usually happens when everyone has voted or timer ends.
        // In this app, does it happen automatically?
        // Checking `GameContext.tsx`... it doesn't seem to have a `useEffect` that watches vote count
        // and auto-exiles. It seems the UI or a "Game Master" / "Next Phase" button triggers it?
        // Wait, looking at `GameContext.tsx`, `submitVote` just pushes data.
        // There is NO logic that says "If all voted, calculate result".
        // This implies the Frontend (Admin) calculates it and calls `killPlayer`?
        // OR the backend (Firebase Functions) handles it?
        // Since this is a pure Firebase Realtime DB app (no Functions mentioned),
        // the Admin client usually runs the logic.

        // Let's assume the test needs to simulate the Admin calculating the result
        // and calling `killPlayer` or `changePhase`.

        // Let's Verify the votes are visible
        const votes = admin.current.room?.votes || [];
        const p2Votes = votes.filter(v => v.targetId === p2Id).length;
        expect(p2Votes).toBe(4);

        // Simulate Admin Exiling P2
        await act(async () => { await admin.current.killPlayer(p2Id); });

        await waitFor(() => {
            expect(admin.current.room?.players.find(p => p.id === p2Id)?.isAlive).toBe(false);
            expect(admin.current.room?.lastKilledPlayer).toBe(p2Id);
        });
    });

    it('handles a tie correctly (revote then night)', async () => {
         // Setup: Admin + 3 players (4 total). 2 vote A, 2 vote B.
        const { result: admin } = renderHook(() => useGame(), { wrapper: GameProvider });
        let roomCode = '';
        await act(async () => { roomCode = (await admin.current.createRoom('Admin'))!; });

        const addPlayer = async (name: string) => {
            sessionStorage.clear();
            const { result } = renderHook(() => useGame(), { wrapper: GameProvider });
            await act(async () => { await result.current.joinRoom(roomCode, name); });
            return result;
        };

        const p2 = await addPlayer('P2');
        const p3 = await addPlayer('P3');
        const p4 = await addPlayer('P4');

        await waitFor(() => expect(admin.current.room?.players).toHaveLength(4));
        await act(async () => { await admin.current.startGame(); });
        await act(async () => { await admin.current.changePhase('voting'); });

        const p2Id = p2.current.currentPlayer!.id;
        const p3Id = p3.current.currentPlayer!.id;

        // Tie: 2 votes for P2, 2 votes for P3
        await act(async () => { await admin.current.submitVote(p2Id); });
        await act(async () => { await p2.current.submitVote(p2Id); });
        await act(async () => { await p3.current.submitVote(p3Id); });
        await act(async () => { await p4.current.submitVote(p3Id); });

        // Admin detects tie (in UI logic) and triggers Re-Vote (calling changePhase('voting') again)
        // Memory says: "A tie results in a re-vote. A second consecutive tie results in no exile and a transition to the night phase."

        // First Tie -> Re-Vote
        await act(async () => { await admin.current.changePhase('voting'); });

        await waitFor(() => {
            expect(admin.current.room?.votingAttempt).toBe(1); // 0-indexed? Code says: nextAttempt = current + 1. Default 0. So 1.
            expect(admin.current.room?.votes).toHaveLength(0); // Votes cleared
        });

        // Second Tie
        await act(async () => { await admin.current.submitVote(p2Id); });
        await act(async () => { await p2.current.submitVote(p2Id); });
        await act(async () => { await p3.current.submitVote(p3Id); });
        await act(async () => { await p4.current.submitVote(p3Id); });

        // Admin detects second tie -> Night Phase (No death)
        // This logic (checking attempt count) would be in the component, so here we simulate the result of that check
        // calling changePhase('night').

        await act(async () => { await admin.current.changePhase('night'); });

        await waitFor(() => {
            expect(admin.current.room?.phase).toBe('night');
            expect(admin.current.room?.votingAttempt).toBe(0); // Resets on phase change
            // No one died (except potentially admin if narrator is disabled, but p2, p3, p4 should be alive)
            // By default narratorEnabled is false, so Admin is dead/spectator.
            // We check only players who are playing.
            const playingPlayers = admin.current.room?.players.filter(p => !p.isCreator) || [];
            expect(playingPlayers.length).toBe(3);
            expect(playingPlayers.every(p => p.isAlive)).toBe(true);
        });
    });
});
