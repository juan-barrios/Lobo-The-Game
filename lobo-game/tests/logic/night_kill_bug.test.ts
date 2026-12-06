import { renderHook, act, waitFor } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { GameProvider } from '../../src/context/GameContext';
import { useGame } from '../../src/hooks/useGame';

describe('Night Kill Logic', () => {
    it('tallies werewolf votes and kills the target', async () => {
        // Setup: Admin creates room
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
        const p5 = await addPlayer('P5');
        const p6 = await addPlayer('P6');
        const p7 = await addPlayer('P7');
        await act(async () => { await admin.current.updateConfiguration({ werewolfCount: 2 }); });

        // Admin starts Game
        // Default config: 5 players (Admin host + 4 players).
        // 2 Werewolves, 1 Seer, 3 Villagers (6 playing; admin moderates).
        await act(async () => { await admin.current.startGame(); });

        await waitFor(() => expect(admin.current.room?.phase).toBe('night'));

        // Identify Players & Roles
        const players = admin.current.room!.players;
        const wolves = players.filter(p => p.role === 'werewolf');
        expect(wolves.length).toBeGreaterThan(0);

        const hooks = [admin, p2, p3, p4, p5, p6, p7];

        // Find hooks for wolves
        const wolfHooks = wolves.map(w => hooks.find(h => h.current.currentPlayer?.id === w.id)!);

        // Target a villager (or Seer)
        const victim = players.find(p => p.role !== 'werewolf' && p.isAlive && !p.isCreator)!;

        // Default start: Seer wakes first
        await waitFor(() => expect(admin.current.room?.nightSubPhase).toBe('seer'));

        // Resolve the Seer's authenticated pending decision before advancing.
        const seer = players.find(p => p.role === 'seer')!;
        const seerHook = hooks.find(h => h.current.currentPlayer?.id === seer.id)!;
        await act(async () => { await seerHook.current.inspectAsSeer(wolves[0].id); });
        await act(async () => { await admin.current.advanceNightStage(); });
        await waitFor(() => expect(admin.current.room?.nightSubPhase).toBe('werewolves'));

        // Wolves Vote
        for (const hook of wolfHooks) {
            await act(async () => { await hook.current.submitVote(victim.id); });
        }

        // Check votes are recorded
        await waitFor(() => {
             // Filter for current round/phase votes
             const votes = admin.current.room?.votes.filter(v => v.phase === 'night' && v.round === admin.current.room?.round) || [];
             expect(votes.length).toBeGreaterThanOrEqual(wolfHooks.length);
        });

        // Admin advances from Werewolves
        // Since Witch is NOT enabled by default in createRoom (only ['werewolf', 'villager', 'seer']),
        // this should transition to Day and process the kill.
        await act(async () => { await admin.current.advanceNightStage(); });

        await waitFor(() => {
             // 2 wolves vs 3 remaining villagers: the game continues into the day.
             expect(admin.current.room?.phase).toBe('day');
             expect(admin.current.room?.winners).toBeUndefined();
        });

        // Verify victim is dead
        const victimState = admin.current.room!.players.find(p => p.id === victim.id);
        expect(victimState?.isAlive).toBe(false);
        expect(admin.current.room?.lastKilledPlayer).toBe(victim.id);
    });
});
