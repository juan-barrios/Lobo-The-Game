import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { get, ref, set, update } from 'firebase/database';

const PROJECT_ID = 'demo-lobo-the-game';
const ROOM = '1234';
const GAME = 'game-1';
const HOST_UID = 'host-uid';
const GUEST_UID = 'guest-uid';

let env: RulesTestEnvironment;

function player(uid: string, name: string, isAdmin = false) {
  return {
    name,
    uid,
    isAdmin,
    joinedAt: 1,
    isAlive: true,
    removal: { status: 'active' },
    presence: { status: 'connected', lastSeen: Date.now() },
  };
}

function room(overrides: Record<string, unknown> = {}) {
  const now = Date.now();
  return {
    schemaVersion: 2,
    roomVersion: 1,
    phaseVersion: 1,
    roomCode: ROOM,
    status: 'playing',
    lifecycleStatus: 'playing',
    adminId: 'p-host',
    hostUid: HOST_UID,
    authority: { hostPlayerId: 'p-host', hostUid: HOST_UID },
    createdAt: now,
    expiresAt: now + 60_000,
    gameInstanceId: GAME,
    phase: 'night',
    nightSubPhase: 'seer',
    round: 1,
    players: {
      'p-host': player(HOST_UID, 'Host', true),
      'p-guest': player(GUEST_UID, 'Guest'),
    },
    settings: {
      werewolfCount: 1,
      enabledRoles: ['werewolf', 'villager', 'seer'],
      voteAssistance: true,
      narratorEnabled: true,
      revealRoleOnDeath: false,
      timers: { exile: 90, sheriff: 60, werewolves: 10, werewolvesFirstNight: 15, witch: 5, hunter: 10, cupid: 10, seer: 10 },
    },
    ...overrides,
  };
}

async function seed(overrides: Record<string, unknown> = {}) {
  await env.withSecurityRulesDisabled(async context => {
    await set(ref(context.database()), {
      rooms: { [ROOM]: room(overrides) },
      roomPrivate: {
        [ROOM]: {
          actorIndex: { [HOST_UID]: 'p-host', [GUEST_UID]: 'p-guest' },
          players: {
            'p-host': { uid: HOST_UID, sessionId: 'host-session', role: 'werewolf' },
            'p-guest': { uid: GUEST_UID, sessionId: 'guest-session', role: 'seer' },
          },
          game: { gameInstanceId: GAME },
        },
      },
    });
  });
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    database: { rules: readFileSync(resolve('database.rules.json'), 'utf8') },
  });
});

beforeEach(async () => {
  await env.clearDatabase();
  await seed();
});

afterAll(async () => {
  await env.cleanup();
});

describe('public room and authority rules', () => {
  it('denies unauthenticated reads and allows authenticated public reads', async () => {
    await assertFails(get(ref(env.unauthenticatedContext().database(), `rooms/${ROOM}`)));
    await assertSucceeds(get(ref(env.authenticatedContext(GUEST_UID).database(), `rooms/${ROOM}`)));
  });

  it('allows the current host to advance but rejects a guest', async () => {
    await assertSucceeds(set(ref(env.authenticatedContext(HOST_UID).database(), `rooms/${ROOM}/phase`), 'day'));
    await assertFails(set(ref(env.authenticatedContext(GUEST_UID).database(), `rooms/${ROOM}/phase`), 'voting'));
  });

  it('rejects winner and Sheriff edits by a non-host', async () => {
    const guestDb = env.authenticatedContext(GUEST_UID).database();
    await assertFails(set(ref(guestDb, `rooms/${ROOM}/winners`), 'werewolves'));
    await assertFails(set(ref(guestDb, `rooms/${ROOM}/players/p-host/isSheriff`), true));
  });

  it('allows only the eligible actor to resolve a current role decision', async () => {
    const now = Date.now();
    await env.withSecurityRulesDisabled(async context => set(ref(context.database(), `rooms/${ROOM}/pendingDecision`), {
      id: 'decision-1', type: 'seer', actorId: 'p-guest', gameInstanceId: GAME, phaseVersion: 1,
      createdAt: now, deadlineAt: now + 10_000, status: 'waiting', fallbackAuthority: 'host_or_moderator',
    }));
    await assertSucceeds(update(ref(env.authenticatedContext(GUEST_UID).database(), `rooms/${ROOM}/pendingDecision`), {
      status: 'resolved', submittedAt: now + 1, resolvedAt: now + 1,
    }));
    await env.withSecurityRulesDisabled(async context => set(ref(context.database(), `rooms/${ROOM}/pendingDecision/status`), 'waiting'));
    await assertFails(set(ref(env.authenticatedContext('attacker').database(), `rooms/${ROOM}/pendingDecision/status`), 'resolved'));
  });

  it('transfers host atomically and rejects the former host afterward', async () => {
    const hostDb = env.authenticatedContext(HOST_UID).database();
    await assertSucceeds(update(ref(hostDb, `rooms/${ROOM}`), {
      adminId: 'p-guest',
      hostUid: GUEST_UID,
      authority: { hostPlayerId: 'p-guest', hostUid: GUEST_UID, previousHostPlayerId: 'p-host', transferredAt: Date.now() },
      'players/p-host/isAdmin': false,
      'players/p-guest/isAdmin': true,
    }));
    await assertFails(set(ref(hostDb, `rooms/${ROOM}/phase`), 'day'));
    await assertSucceeds(set(ref(env.authenticatedContext(GUEST_UID).database(), `rooms/${ROOM}/phase`), 'day'));
  });
});

describe('identity, joining, presence, and removal', () => {
  it('allows only the player UID to update active presence', async () => {
    const own = ref(env.authenticatedContext(GUEST_UID).database(), `rooms/${ROOM}/players/p-guest/presence`);
    await assertSucceeds(set(own, { status: 'reconnecting', lastSeen: Date.now() }));
    await assertFails(set(ref(env.authenticatedContext('attacker').database(), `rooms/${ROOM}/players/p-guest/presence`), { status: 'connected', lastSeen: Date.now() }));
  });

  it('allows joining an open unexpired lobby and rejects closed or expired rooms', async () => {
    await seed({ status: 'lobby', lifecycleStatus: 'open', phase: 'waiting' });
    const newcomer = env.authenticatedContext('new-uid').database();
    await assertSucceeds(set(ref(newcomer, `rooms/${ROOM}/players/p-new`), player('new-uid', 'New')));

    await env.withSecurityRulesDisabled(async context => update(ref(context.database(), `rooms/${ROOM}`), { lifecycleStatus: 'closed', status: 'closed' }));
    await assertFails(set(ref(newcomer, `rooms/${ROOM}/players/p-late`), player('new-uid', 'Late')));

    await env.withSecurityRulesDisabled(async context => update(ref(context.database(), `rooms/${ROOM}`), { lifecycleStatus: 'open', status: 'lobby', expiresAt: Date.now() - 1 }));
    await assertFails(set(ref(newcomer, `rooms/${ROOM}/players/p-expired`), player('new-uid', 'Expired')));
  });

  it('prevents removed players from presence and action writes', async () => {
    await env.withSecurityRulesDisabled(async context => set(ref(context.database(), `rooms/${ROOM}/players/p-guest/removal/status`), 'removed'));
    const guestDb = env.authenticatedContext(GUEST_UID).database();
    await assertFails(set(ref(guestDb, `rooms/${ROOM}/players/p-guest/presence`), { status: 'connected', lastSeen: Date.now() }));
    await assertFails(set(ref(guestDb, `roomActions/${ROOM}/${GAME}/a1`), {
      actorUid: GUEST_UID, actorPlayerId: 'p-guest', gameInstanceId: GAME, phaseVersion: 1,
    }));
  });
});

describe('private role and action isolation', () => {
  it('allows own private reads and denies another player private record', async () => {
    const guestDb = env.authenticatedContext(GUEST_UID).database();
    await assertSucceeds(get(ref(guestDb, `roomPrivate/${ROOM}/players/p-guest`)));
    await assertFails(get(ref(guestDb, `roomPrivate/${ROOM}/players/p-host`)));
  });

  it('denies role assignment edits by a player', async () => {
    await assertFails(set(ref(env.authenticatedContext(GUEST_UID).database(), `roomPrivate/${ROOM}/players/p-guest/role`), 'werewolf'));
  });

  it('permits one Seer request and only the selected role read', async () => {
    const guestDb = env.authenticatedContext(GUEST_UID).database();
    await assertSucceeds(set(ref(guestDb, `roomPrivate/${ROOM}/seerRequests/${GAME}/${GUEST_UID}`), {
      id: 'seer-action', actorUid: GUEST_UID, actorPlayerId: 'p-guest', targetPlayerId: 'p-host', gameInstanceId: GAME, phaseVersion: 1,
    }));
    await assertSucceeds(get(ref(guestDb, `roomPrivate/${ROOM}/players/p-host/role`)));
    await assertFails(set(ref(guestDb, `roomPrivate/${ROOM}/seerRequests/${GAME}/${GUEST_UID}/targetPlayerId`), 'p-guest'));
  });

  it('isolates Witch action payloads from other players', async () => {
    await env.withSecurityRulesDisabled(async context => set(ref(context.database(), `roomPrivate/${ROOM}/players/p-guest/role`), 'witch'));
    const guestDb = env.authenticatedContext(GUEST_UID).database();
    const payload = { actorUid: GUEST_UID, actorPlayerId: 'p-guest', actorId: 'p-guest', gameInstanceId: GAME, phaseVersion: 1, heal: true };
    await assertSucceeds(set(ref(guestDb, `roomPrivate/${ROOM}/actions/${GAME}/witch-1`), payload));
    await assertSucceeds(get(ref(guestDb, `roomPrivate/${ROOM}/actions/${GAME}/witch-1`)));
    await assertFails(get(ref(env.authenticatedContext('other-uid').database(), `roomPrivate/${ROOM}/actions/${GAME}/witch-1`)));
  });
});
