import { describe, expect, it } from 'vitest';
import { get, ref, set } from 'firebase/database';
import type { User } from 'firebase/auth';
import { database } from '../../src/firebase';
import {
  ROOM_CODE_RETRY_LIMIT,
  claimPendingActionForActor,
  claimPendingFallback,
  claimNewResolution,
  claimResolution,
  claimRoleDecisionFallback,
  reserveRoomCode,
  resolveRoleDecision,
  completeResolutionClaim,
} from '../../src/services/firebaseOperations';
import { requireAuthenticatedActor, validateRoleActor } from '../../src/services/identity';
import type { GameRoom, Player } from '../../src/types/game';

const user = (uid: string) => ({ uid } as User);

function player(overrides: Partial<Player> = {}): Player {
  return {
    id: 'p1', name: 'Player', uid: 'uid-1', sessionId: 'session-1', role: 'witch',
    isAlive: true, isCreator: false, removal: { status: 'active' }, ...overrides,
  };
}

function room(overrides: Partial<GameRoom> = {}): GameRoom {
  return {
    id: '1234', code: '1234', creatorId: 'host', players: [], phase: 'night', nightSubPhase: 'witch',
    round: 1, votes: [], witchHealUsed: false, witchKillUsed: false,
    roleUseState: { witchHealUsed: false, witchPoisonUsed: false, hunterShots: {}, littleGirlObservations: {} },
    configuration: {
      werewolfCount: 1, enabledRoles: ['werewolf', 'villager'], voteAssistance: true,
      narratorEnabled: true, revealRoleOnDeath: false,
      timers: { exile: 90, sheriff: 60, werewolves: 10, werewolvesFirstNight: 15, witch: 5, hunter: 10, cupid: 10, seer: 10 },
    },
    createdAt: new Date(), schemaVersion: 2, lifecycleStatus: 'playing',
    expiresAt: Date.now() + 60_000, gameInstanceId: 'game-1', phaseVersion: 2, ...overrides,
  };
}

describe('Phase 2 identity validation', () => {
  it('separates UID, logical player, and browser session identity', () => {
    const actor = requireAuthenticatedActor(user('uid-1'), player(), room(), 'session-1');
    expect(actor).toMatchObject({ uid: 'uid-1', playerId: 'p1', sessionId: 'session-1', gameInstanceId: 'game-1', phaseVersion: 2 });
  });

  it('rejects UID mismatch, replaced sessions, and removed players', () => {
    expect(() => requireAuthenticatedActor(user('attacker'), player(), room(), 'session-1')).toThrow(/different authenticated session/i);
    expect(() => requireAuthenticatedActor(user('uid-1'), player(), room(), 'other-session')).toThrow(/another browser session/i);
    expect(() => requireAuthenticatedActor(user('uid-1'), player({ removal: { status: 'removed' } }), room(), 'session-1')).toThrow(/no longer active/i);
  });

  it('rejects stale phase and wrong-role actions', () => {
    const actor = requireAuthenticatedActor(user('uid-1'), player(), room(), 'session-1');
    expect(() => validateRoleActor(actor, player(), room({ phaseVersion: 3 }), 'witch')).toThrow(/advanced/i);
    expect(() => validateRoleActor(actor, player(), room(), 'seer')).toThrow(/role/i);
  });
});

describe('atomic room reservation', () => {
  it('retries collisions without overwriting the existing room', async () => {
    await set(ref(database, 'rooms/1111'), { marker: 'existing' });
    const codes = ['1111', '2222'];
    const reserved = await reserveRoomCode(code => ({ roomCode: code }), () => codes.shift()!);
    expect(reserved).toBe('2222');
    expect((await get(ref(database, 'rooms/1111'))).val()).toEqual({ marker: 'existing' });
  });

  it('reserves distinct codes for concurrent creators', async () => {
    const candidatesA = ['3333', '4444'];
    const candidatesB = ['3333', '5555'];
    const [a, b] = await Promise.all([
      reserveRoomCode(code => ({ roomCode: code, owner: 'a' }), () => candidatesA.shift()!),
      reserveRoomCode(code => ({ roomCode: code, owner: 'b' }), () => candidatesB.shift()!),
    ]);
    expect(new Set([a, b]).size).toBe(2);
  });

  it('fails cleanly after bounded retry exhaustion', async () => {
    await set(ref(database, 'rooms/9999'), { marker: 'existing' });
    let calls = 0;
    await expect(reserveRoomCode(code => ({ roomCode: code }), () => {
      calls += 1;
      return '9999';
    })).rejects.toThrow(/several collisions/i);
    expect(calls).toBe(ROOM_CODE_RETRY_LIMIT);
  });

  it('does not create a partial room when initialization throws', async () => {
    await expect(reserveRoomCode(() => { throw new Error('initialization failed'); }, () => '7777')).rejects.toThrow('initialization failed');
    expect((await get(ref(database, 'rooms/7777'))).exists()).toBe(false);
  });
});

describe('resolution and pending-action claims', () => {
  const pendingResolution = (now: number) => ({
    id: 'resolution-1', gameInstanceId: 'game-1', events: [], processedEventIds: [], completedActionIds: [],
    nextPhase: 'day', status: 'pending', pendingActions: [{
      id: 'action-1', resolutionId: 'resolution-1', type: 'hunter_shot', actorId: 'hunter', createdAt: now - 1_000,
      deadlineAt: now + 5_000, status: 'waiting', fallbackAuthority: 'host_or_moderator', gameInstanceId: 'game-1',
    }],
  });

  it('keeps an active resolution lease exclusive and permits expiry takeover', async () => {
    const now = Date.now();
    await set(ref(database, 'rooms/1234/activeResolution'), pendingResolution(now));
    await claimResolution('1234', { uid: 'owner-1', playerId: 'host-1', sessionId: 's1', gameInstanceId: 'game-1' }, 'resolution-1', now);
    await expect(claimResolution('1234', { uid: 'owner-2', playerId: 'host-2', sessionId: 's2', gameInstanceId: 'game-1' }, 'resolution-1', now + 1)).rejects.toThrow(/owns this resolution/i);
    const claimed = await claimResolution('1234', { uid: 'owner-2', playerId: 'host-2', sessionId: 's2', gameInstanceId: 'game-1' }, 'resolution-1', now + 20_000);
    expect(claimed.ownerUid).toBe('owner-2');
  });

  it('atomically initializes and completes a stable resolution ID', async () => {
    const now = Date.now();
    const first = { uid: 'host-1', playerId: 'p1', sessionId: 's1', gameInstanceId: 'game-1' };
    const second = { uid: 'host-2', playerId: 'p2', sessionId: 's2', gameInstanceId: 'game-1' };
    await claimNewResolution('1234', first, 'night:1', now);
    await expect(claimNewResolution('1234', second, 'night:1', now + 1)).rejects.toThrow(/owns this resolution/i);
    await completeResolutionClaim('1234', first, 'night:1', now + 2);
    await expect(claimNewResolution('1234', second, 'night:1', now + 20_000)).rejects.toThrow(/completed/i);
  });

  it('makes actor submission and fallback mutually exclusive', async () => {
    const now = Date.now();
    await set(ref(database, 'rooms/1234/activeResolution'), pendingResolution(now));
    await claimPendingActionForActor('1234', { uid: 'hunter-uid', playerId: 'hunter', sessionId: 's', gameInstanceId: 'game-1' }, 'action-1', now);
    await expect(claimPendingFallback('1234', { uid: 'host', playerId: 'host', sessionId: 's', gameInstanceId: 'game-1' }, 'action-1', now + 10_000)).rejects.toThrow(/not available/i);
  });

  it('rejects early fallback and accepts it after the deadline', async () => {
    const now = Date.now();
    await set(ref(database, 'rooms/1234/activeResolution'), pendingResolution(now));
    const host = { uid: 'host', playerId: 'host', sessionId: 's', gameInstanceId: 'game-1' };
    await expect(claimPendingFallback('1234', host, 'action-1', now)).rejects.toThrow(/not available/i);
    await expect(claimPendingFallback('1234', host, 'action-1', now + 6_000)).resolves.toBeUndefined();
  });

  it('keeps a role actor and timeout fallback mutually exclusive', async () => {
    const now = Date.now();
    await set(ref(database, 'rooms/1234/pendingDecision'), {
      id: 'game-1:2:witch:witch', type: 'witch', actorId: 'witch', gameInstanceId: 'game-1', phaseVersion: 2,
      createdAt: now - 1_000, deadlineAt: now + 5_000, status: 'waiting', fallbackAuthority: 'host_or_moderator',
    });
    const witch = { uid: 'witch-uid', playerId: 'witch', sessionId: 's', gameInstanceId: 'game-1', phaseVersion: 2 };
    await resolveRoleDecision('1234', witch, 'witch', now);
    await expect(claimRoleDecisionFallback('1234', { uid: 'host', playerId: 'host', sessionId: 'h', gameInstanceId: 'game-1' }, now + 10_000)).resolves.toBeUndefined();
    expect((await get(ref(database, 'rooms/1234/pendingDecision/status'))).val()).toBe('resolved');
  });
});
