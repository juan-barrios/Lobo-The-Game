import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GameProvider } from '../../src/context/GameContext';
import { useGame } from '../../src/hooks/useGame';

async function createTwoClientRoom() {
  const { result: host } = renderHook(() => useGame(), { wrapper: GameProvider });
  let roomCode = '';
  await act(async () => { roomCode = (await host.current.createRoom('Host'))!; });
  sessionStorage.clear();
  const { result: guest } = renderHook(() => useGame(), { wrapper: GameProvider });
  await act(async () => { await guest.current.joinRoom(roomCode, 'Guest'); });
  await waitFor(() => expect(host.current.room?.players).toHaveLength(2));
  return { host, guest };
}

describe('host modes and replay', () => {
  it('keeps the host as a non-playing moderator when narration is disabled', async () => {
    const { host } = await createTwoClientRoom();
    await act(async () => { await host.current.startGame(); });
    await waitFor(() => expect(host.current.room?.phase).toBe('night'));
    expect(host.current.currentPlayer).toMatchObject({ role: undefined, isAlive: false, isCreator: true });
  });

  it('assigns the narrated host a live player role', async () => {
    const { host } = await createTwoClientRoom();
    await act(async () => { await host.current.updateConfiguration({ narratorEnabled: true, werewolfCount: 1 }); });
    await act(async () => { await host.current.startGame(); });
    await waitFor(() => expect(host.current.room?.phase).toBe('night'));
    expect(host.current.currentPlayer?.role).toBeDefined();
    expect(host.current.currentPlayer?.isAlive).toBe(true);
  });

  it('clears Phase 1 role and resolution state on reset for replay', async () => {
    const { host } = await createTwoClientRoom();
    await act(async () => { await host.current.startGame(); });
    await act(async () => { await host.current.resetGame(); });
    await waitFor(() => expect(host.current.room?.phase).toBe('waiting'));
    expect(host.current.room?.roleUseState).toEqual({
      witchHealUsed: false,
      witchPoisonUsed: false,
      hunterShots: {},
      littleGirlObservations: {},
    });
    expect(host.current.room?.activeResolution).toBeUndefined();
    expect(host.current.room?.players.every(player => player.isAlive && !player.role && !player.isSheriff)).toBe(true);
  });
});
