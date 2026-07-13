import { renderHook, act, waitFor } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { GameProvider } from '../src/context/GameContext';
import { useGame } from '../src/hooks/useGame';

// This is the "Game Logic File" requested.
// It runs a full end-to-end simulation of a game session.

describe('Full Game Simulation (End-to-End)', () => {
    // Helper to spawn a client (hook instance)
    const spawnClient = async (name: string, roomCode?: string) => {
        // Clear session to ensure fresh client
        sessionStorage.clear();

        const { result } = renderHook(() => useGame(), { wrapper: GameProvider });

        if (roomCode) {
             await act(async () => { await result.current.joinRoom(roomCode, name); });
        } else {
             await act(async () => { await result.current.createRoom(name); });
        }
        return result;
    };

    it('runs a complete game from Lobby to Werewolf Victory', async () => {
        console.log('--- Starting Full Game Simulation ---');

        // 1. Setup Lobby
        // Admin creates room
        const admin = await spawnClient('Admin');
        const roomCode = admin.current.room!.code;
        expect(roomCode).toBeTruthy();

        // Players join
        const p2 = await spawnClient('P2', roomCode);
        const p3 = await spawnClient('P3', roomCode);
        const p4 = await spawnClient('P4', roomCode);

        // Wait for sync
        await waitFor(() => expect(admin.current.room?.players).toHaveLength(4));

        // 2. Configuration
        await act(async () => {
            await admin.current.updateConfiguration({
                werewolfCount: 1, // 1 Wolf, 3 Villagers
                enabledRoles: ['werewolf', 'villager', 'seer'],
<<<<<<< HEAD
                narratorEnabled: true // Narration ON keeps the host in the playing roster.
=======
                narratorEnabled: false // Admin plays
>>>>>>> origin/main
            });
        });

        // 3. Start Game
        await act(async () => { await admin.current.startGame(); });

        await waitFor(() => {
            // room.status is not exposed in GameRoom interface
            expect(admin.current.room?.phase).toBe('night');
        });

        // 4. Identify Roles (Cheating by peeking at Admin's view of everyone)
        // In real app, only Admin/God knows, or each player knows self.
        const players = admin.current.room!.players;
        const wolf = players.find(p => p.role === 'werewolf')!;
        const seer = players.find(p => p.role === 'seer')!;
        const villagers = players.filter(p => p.role === 'villager');

        console.log(`Wolf: ${wolf.name}, Seer: ${seer.name}`);

        // 5. Night Phase
        // Seer wakes (if Seer exists). Logic: Admin/App sets subphase.
        // `GameContext` sets initial subphase to 'seer' (if seer enabled) in `startGame`.
        expect(admin.current.room?.nightSubPhase).toBe('seer');

<<<<<<< HEAD
        // Seer acts through the authenticated, one-shot private inspection path.
        const seerClient = [admin, p2, p3, p4].find(c => c.current.currentPlayer?.id === seer.id)!;
        let inspectedRole: string | null = null;
        await act(async () => { inspectedRole = await seerClient.current.inspectAsSeer(wolf.id); });
        expect(inspectedRole).toBe('werewolf');
        await waitFor(() => expect(admin.current.room?.pendingDecision?.status).toBe('resolved'));

        // Admin moves to Werewolf phase
        // This scenario deliberately overrides the one-wolf first-night skip so it can exercise voting.
        await act(async () => { await admin.current.setNightSubPhase('werewolves'); });
        await waitFor(() => expect(admin.current.room?.nightSubPhase).toBe('werewolves'));
=======
        // Seer acts (Simulation)
        // We need the Seer's client instance.
        const seerClient = [admin, p2, p3, p4].find(c => c.current.currentPlayer?.id === seer.id)!;

        // Seer inspects the Wolf (just a query, doesn't change global state usually unless recorded)
        // The app might record "action taken" to move to next phase.
        // Looking at `GameContext`: there is NO `submitAction` generic.
        // `submitVote` is for voting.
        // Logic for "Next Subphase" usually resides in Admin clicking "Next".

        // Admin moves to Werewolf phase
        await act(async () => { await admin.current.setNightSubPhase('werewolves'); });
>>>>>>> origin/main

        // Werewolves vote to kill a Villager
        const victim = villagers[0];
        const wolfClient = [admin, p2, p3, p4].find(c => c.current.currentPlayer?.id === wolf.id)!;

<<<<<<< HEAD
        await waitFor(() => expect(wolfClient.current.room?.nightSubPhase).toBe('werewolves'));
=======
>>>>>>> origin/main
        await act(async () => { await wolfClient.current.submitVote(victim.id); });

        // Admin finalizes night kill
        // (In a real game, all wolves vote. Here just 1).
        await act(async () => {
            await admin.current.killPlayer(victim.id);
            await admin.current.changePhase('day');
        });

        // 6. Day Phase
        await waitFor(() => {
            expect(admin.current.room?.phase).toBe('day');
            // Victim should be dead
            expect(admin.current.room?.players.find(p => p.id === victim.id)?.isAlive).toBe(false);
        });

        // 7. Voting Phase
        await act(async () => { await admin.current.changePhase('voting'); });

        // Remaining players: Wolf, Seer, Villager[1]
        // They vote out the Seer (Mistake!)

        for (const c of [admin, p2, p3, p4]) {
            const p = c.current.currentPlayer;
            if (p && p.isAlive) { // Only living vote
                await act(async () => { await c.current.submitVote(seer.id); });
            }
        }

        // Admin executes exile
        await act(async () => { await admin.current.killPlayer(seer.id); });

        // 8. End Game Check
        // Remaining: Wolf, Villager[1].
        // 1 Wolf vs 1 Villager = Wolf Win (usually, as Wolf overpowers).
        // Or continues? Usually Wolf Win if Wolf count >= Villager count.
        // Logic for checking win condition is usually manual by Admin or computed.
        // Let's assume Admin declares it.

        await act(async () => { await admin.current.endGame('werewolves'); });

        await waitFor(() => {
            expect(admin.current.room?.phase).toBe('finished');
            expect(admin.current.room?.winners).toBe('werewolves');
        });

        console.log('--- Simulation Complete: Werewolves Win ---');
    });
});
