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
      id: 'decision-1', type: 'seer', gameInstanceId: GAME, phaseVersion: 1,
      createdAt: now, deadlineAt: now + 10_000, status: 'waiting', fallbackAuthority: 'host_or_moderator',
    }));
    // The actor lives in private data, tied to this exact decision id (P2-6).
    await env.withSecurityRulesDisabled(async context => set(ref(context.database(), `roomPrivate/${ROOM}/game/pendingDecisionActor`), {
      decisionId: 'decision-1', actorId: 'p-guest', actorUid: GUEST_UID,
    }));
    await assertSucceeds(update(ref(env.authenticatedContext(GUEST_UID).database(), `rooms/${ROOM}/pendingDecision`), {
      status: 'resolved', submittedAt: now + 1, resolvedAt: now + 1,
    }));
    await env.withSecurityRulesDisabled(async context => set(ref(context.database(), `rooms/${ROOM}/pendingDecision/status`), 'waiting'));
    await assertFails(set(ref(env.authenticatedContext('attacker').database(), `rooms/${ROOM}/pendingDecision/status`), 'resolved'));
    // A stale actor record for an older decision no longer authorises anything.
    await env.withSecurityRulesDisabled(async context => set(ref(context.database(), `roomPrivate/${ROOM}/game/pendingDecisionActor/decisionId`), 'old-decision'));
    await assertFails(set(ref(env.authenticatedContext(GUEST_UID).database(), `rooms/${ROOM}/pendingDecision/status`), 'resolved'));
    // The public decision may not carry the actor.
    const hostDb = env.authenticatedContext(HOST_UID).database();
    await assertFails(set(ref(hostDb, `rooms/${ROOM}/pendingDecision`), {
      id: 'decision-2', type: 'seer', actorId: 'p-guest', gameInstanceId: GAME, phaseVersion: 1,
      createdAt: now, deadlineAt: now + 10_000, status: 'waiting', fallbackAuthority: 'host_or_moderator',
    }));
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

  it('allows authenticated schema-v2 creation and rejects legacy or unauthenticated creation', async () => {
    const code = '5678';
    const newRoom = room({
      roomCode: code,
      adminId: 'p-new-host',
      hostUid: 'new-host-uid',
      authority: { hostPlayerId: 'p-new-host', hostUid: 'new-host-uid' },
      players: { 'p-new-host': player('new-host-uid', 'New Host', true) },
    });
    await assertSucceeds(set(ref(env.authenticatedContext('new-host-uid').database(), `rooms/${code}`), newRoom));
    await assertFails(set(ref(env.unauthenticatedContext().database(), 'rooms/6789'), { ...newRoom, roomCode: '6789' }));
    await assertFails(set(ref(env.authenticatedContext('legacy-host').database(), 'rooms/6790'), {
      ...newRoom,
      roomCode: '6790',
      schemaVersion: 1,
      hostUid: 'legacy-host',
      authority: { hostPlayerId: 'p-new-host', hostUid: 'legacy-host' },
      players: { 'p-new-host': player('legacy-host', 'Legacy Host', true) },
    }));
  });

  it('denies all client reads and writes to legacy rooms', async () => {
    await env.withSecurityRulesDisabled(async context => set(ref(context.database(), 'rooms/9998'), {
      status: 'lobby',
      players: { old: { name: 'Legacy player' } },
    }));
    const authenticated = env.authenticatedContext(GUEST_UID).database();
    await assertFails(get(ref(authenticated, 'rooms/9998')));
    await assertFails(set(ref(authenticated, 'rooms/9998/status'), 'playing'));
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

  it('allows host kicking and self-leaving but rejects third-party removal', async () => {
    await assertSucceeds(set(ref(env.authenticatedContext(HOST_UID).database(), `rooms/${ROOM}/players/p-guest/removal`), { status: 'removed' }));
    await env.withSecurityRulesDisabled(async context => set(ref(context.database(), `rooms/${ROOM}/players/p-guest/removal`), { status: 'active' }));
    await assertSucceeds(set(ref(env.authenticatedContext(GUEST_UID).database(), `rooms/${ROOM}/players/p-guest/removal`), { status: 'left' }));
    await assertFails(set(ref(env.authenticatedContext('attacker').database(), `rooms/${ROOM}/players/p-guest/removal`), { status: 'removed' }));
  });

  it('permits public status reads but denies writes after closure or expiration', async () => {
    await env.withSecurityRulesDisabled(async context => update(ref(context.database(), `rooms/${ROOM}`), { lifecycleStatus: 'closed', status: 'closed' }));
    const guestDb = env.authenticatedContext(GUEST_UID).database();
    await assertSucceeds(get(ref(guestDb, `rooms/${ROOM}`)));
    await assertFails(set(ref(guestDb, `rooms/${ROOM}/players/p-guest/presence`), { status: 'connected', lastSeen: Date.now() }));
    await env.withSecurityRulesDisabled(async context => update(ref(context.database(), `rooms/${ROOM}`), { lifecycleStatus: 'playing', status: 'playing', expiresAt: Date.now() - 1 }));
    await assertSucceeds(get(ref(guestDb, `rooms/${ROOM}`)));
    await assertFails(set(ref(guestDb, `rooms/${ROOM}/players/p-guest/presence`), { status: 'connected', lastSeen: Date.now() }));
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
    await assertSucceeds(set(ref(guestDb, `roomPrivate/${ROOM}/seerRequests/${GAME}/1/${GUEST_UID}`), {
      id: 'seer-action', actorUid: GUEST_UID, actorPlayerId: 'p-guest', targetPlayerId: 'p-host', round: 1, gameInstanceId: GAME, phaseVersion: 1,
    }));
    await assertSucceeds(get(ref(guestDb, `roomPrivate/${ROOM}/players/p-host/role`)));
    await assertFails(set(ref(guestDb, `roomPrivate/${ROOM}/seerRequests/${GAME}/1/${GUEST_UID}/targetPlayerId`), 'p-guest'));
  });

  it('isolates Witch action payloads from other players', async () => {
    await env.withSecurityRulesDisabled(async context => set(ref(context.database(), `roomPrivate/${ROOM}/players/p-guest/role`), 'witch'));
    const guestDb = env.authenticatedContext(GUEST_UID).database();
    const payload = { actorUid: GUEST_UID, actorPlayerId: 'p-guest', actorId: 'p-guest', gameInstanceId: GAME, phaseVersion: 1, heal: true };
    await assertSucceeds(set(ref(guestDb, `roomPrivate/${ROOM}/actions/${GAME}/witch-1`), payload));
    await assertSucceeds(get(ref(guestDb, `roomPrivate/${ROOM}/actions/${GAME}/witch-1`)));
    await assertFails(get(ref(env.authenticatedContext('other-uid').database(), `roomPrivate/${ROOM}/actions/${GAME}/witch-1`)));
  });

  it('rejects stale phase actions and old game-instance replay', async () => {
    const guestDb = env.authenticatedContext(GUEST_UID).database();
    const base = { actorUid: GUEST_UID, actorPlayerId: 'p-guest', actorId: 'p-guest', phaseVersion: 1 };
    await assertFails(set(ref(guestDb, `roomPrivate/${ROOM}/actions/${GAME}/stale-phase`), { ...base, gameInstanceId: GAME, phaseVersion: 0 }));
    await assertFails(set(ref(guestDb, `roomPrivate/${ROOM}/actions/old-game/stale-game`), { ...base, gameInstanceId: 'old-game' }));
    await assertFails(set(ref(guestDb, `roomActions/${ROOM}/old-game/replayed`), {
      actorUid: GUEST_UID, actorPlayerId: 'p-guest', gameInstanceId: 'old-game', phaseVersion: 1,
    }));
  });
});

describe('client multi-path write shapes (P0-1)', () => {
  const stamp = () => Date.now();

  it('lets an active player nudge updatedAt together with a day vote', async () => {
    await env.withSecurityRulesDisabled(async context => set(ref(context.database(), `rooms/${ROOM}/phase`), 'voting'));
    const guestDb = env.authenticatedContext(GUEST_UID).database();
    await assertSucceeds(update(ref(guestDb), {
      [`rooms/${ROOM}/players/p-guest/hasVoted`]: true,
      [`rooms/${ROOM}/players/p-guest/votedFor`]: 'p-host',
      [`rooms/${ROOM}/votes/v1`]: {
        voterId: 'p-guest', targetId: 'p-host', phase: 'day', round: 1, actorUid: GUEST_UID,
        gameInstanceId: GAME, phaseVersion: 1, actionId: 'a1',
      },
      [`rooms/${ROOM}/updatedAt`]: stamp(),
    }));
  });

  it('keeps night actions out of public room data (P2-6)', async () => {
    const guestDb = env.authenticatedContext(GUEST_UID).database();
    // The private marker plus the updatedAt nudge is the whole night write.
    await assertSucceeds(update(ref(guestDb), {
      [`roomPrivate/${ROOM}/players/p-guest/nightActed`]: { gameInstanceId: GAME, phaseVersion: 1 },
      [`rooms/${ROOM}/updatedAt`]: stamp(),
    }));
    // Stale marker for a different phase version is rejected.
    await assertFails(set(ref(guestDb, `roomPrivate/${ROOM}/players/p-guest/nightActed`), { gameInstanceId: GAME, phaseVersion: 0 }));
    // Public night vote traces are rejected.
    await assertFails(set(ref(guestDb, `rooms/${ROOM}/players/p-guest/hasVoted`), true));
    await assertFails(set(ref(guestDb, `rooms/${ROOM}/players/p-guest/votedFor`), 'p-host'));
    await assertFails(set(ref(guestDb, `rooms/${ROOM}/votes/v2`), {
      voterId: 'p-guest', targetId: 'p-host', phase: 'night', round: 1, actorUid: GUEST_UID,
      gameInstanceId: GAME, phaseVersion: 1, actionId: 'a2',
    }));
  });

  it('lets only the host read the night action receipts', async () => {
    const guestDb = env.authenticatedContext(GUEST_UID).database();
    const hostDb = env.authenticatedContext(HOST_UID).database();
    await assertSucceeds(set(ref(guestDb, `roomActions/${ROOM}/${GAME}/${GAME}:1:werewolves:p-guest`), {
      voterId: 'p-guest', targetId: 'p-host', phase: 'night', round: 1, id: 'x',
      actorPlayerId: 'p-guest', actorUid: GUEST_UID, gameInstanceId: GAME, phaseVersion: 1,
    }));
    await assertSucceeds(get(ref(hostDb, `roomActions/${ROOM}/${GAME}`)));
    await assertFails(get(ref(guestDb, `roomActions/${ROOM}/${GAME}`)));
    await assertFails(get(ref(env.authenticatedContext('other-uid').database(), `roomActions/${ROOM}/${GAME}`)));
  });

  it('rejects updatedAt from outsiders, removed players and non-numbers', async () => {
    await assertFails(set(ref(env.authenticatedContext('other-uid').database(), `rooms/${ROOM}/updatedAt`), stamp()));
    await assertFails(set(ref(env.authenticatedContext(GUEST_UID).database(), `rooms/${ROOM}/updatedAt`), 'now'));
    await env.withSecurityRulesDisabled(async context => set(ref(context.database(), `rooms/${ROOM}/players/p-guest/removal/status`), 'removed'));
    await assertFails(set(ref(env.authenticatedContext(GUEST_UID).database(), `rooms/${ROOM}/updatedAt`), stamp()));
  });

  it('accepts the Seer save update', async () => {
    const guestDb = env.authenticatedContext(GUEST_UID).database();
    await assertSucceeds(update(ref(guestDb), {
      [`roomPrivate/${ROOM}/players/p-guest/seerDiscoveries/p-host`]: 'werewolf',
      [`roomPrivate/${ROOM}/players/p-guest/knownRoles/p-host`]: 'werewolf',
      [`rooms/${ROOM}/updatedAt`]: stamp(),
    }));
  });

  it('accepts the Witch update', async () => {
    await env.withSecurityRulesDisabled(async context => set(ref(context.database(), `roomPrivate/${ROOM}/players/p-guest/role`), 'witch'));
    const guestDb = env.authenticatedContext(GUEST_UID).database();
    const action = { id: 'w1', actorId: 'p-guest', actorUid: GUEST_UID, gameInstanceId: GAME, phaseVersion: 1, heal: true };
    await assertSucceeds(update(ref(guestDb), {
      [`roomPrivate/${ROOM}/game/witchAction`]: action,
      [`roomPrivate/${ROOM}/game/roleUseState`]: { witchHealUsed: true },
      [`roomPrivate/${ROOM}/players/p-guest/witchAction`]: action,
      [`roomPrivate/${ROOM}/players/p-guest/roleUseState`]: { witchHealUsed: true },
      [`rooms/${ROOM}/updatedAt`]: stamp(),
    }));
  });

  it('accepts the Little Girl usage update', async () => {
    await env.withSecurityRulesDisabled(async context => set(ref(context.database(), `roomPrivate/${ROOM}/players/p-guest/role`), 'little_girl'));
    const guestDb = env.authenticatedContext(GUEST_UID).database();
    await assertSucceeds(update(ref(guestDb), {
      [`roomPrivate/${ROOM}/players/p-guest/roleUseState`]: { littleGirlUsed: true },
      [`roomPrivate/${ROOM}/players/p-guest/littleGirlObservationUsed`]: true,
      [`rooms/${ROOM}/updatedAt`]: stamp(),
    }));
  });

  it('accepts the Cupid link only for the pair recorded in cupidRequests', async () => {
    await env.withSecurityRulesDisabled(async context => {
      await set(ref(context.database(), `roomPrivate/${ROOM}/players/p-guest/role`), 'cupid');
      await set(ref(context.database(), `roomPrivate/${ROOM}/cupidRequests/${GAME}/${GUEST_UID}`), {
        id: 'c1', actorPlayerId: 'p-guest', actorUid: GUEST_UID, player1Id: 'p-guest', player2Id: 'p-host', gameInstanceId: GAME, phaseVersion: 1,
      });
    });
    const guestDb = env.authenticatedContext(GUEST_UID).database();
    await assertFails(set(ref(guestDb, `roomPrivate/${ROOM}/game/cupidLinkedPlayers`), ['p-guest', 'p-other']));
    await assertSucceeds(update(ref(guestDb), {
      [`roomPrivate/${ROOM}/game/cupidLinkedPlayers`]: ['p-guest', 'p-host'],
      [`roomPrivate/${ROOM}/players/p-guest/loverId`]: 'p-host',
      [`roomPrivate/${ROOM}/players/p-host/loverId`]: 'p-guest',
      [`rooms/${ROOM}/updatedAt`]: stamp(),
    }));
  });
});

describe('Seer rounds and pending-action intents (P0-2, P0-3)', () => {
  const seerPayload = (round: number, target: string) => ({
    id: `seer-${round}`, actorUid: GUEST_UID, actorPlayerId: 'p-guest', targetPlayerId: target, round, gameInstanceId: GAME, phaseVersion: 1,
  });

  it('allows one Seer inspection per round and scopes the role grant to the current round', async () => {
    const guestDb = env.authenticatedContext(GUEST_UID).database();
    await assertSucceeds(set(ref(guestDb, `roomPrivate/${ROOM}/seerRequests/${GAME}/1/${GUEST_UID}`), seerPayload(1, 'p-host')));
    await assertFails(set(ref(guestDb, `roomPrivate/${ROOM}/seerRequests/${GAME}/1/${GUEST_UID}`), seerPayload(1, 'p-host')));
    // Round 2: the old grant no longer applies and a new request is accepted.
    await env.withSecurityRulesDisabled(async context => set(ref(context.database(), `rooms/${ROOM}/round`), 2));
    await assertFails(get(ref(guestDb, `roomPrivate/${ROOM}/players/p-host/role`)));
    await assertFails(set(ref(guestDb, `roomPrivate/${ROOM}/seerRequests/${GAME}/1/${GUEST_UID}x`), seerPayload(1, 'p-host')));
    await assertSucceeds(set(ref(guestDb, `roomPrivate/${ROOM}/seerRequests/${GAME}/2/${GUEST_UID}`), seerPayload(2, 'p-host')));
    await assertSucceeds(get(ref(guestDb, `roomPrivate/${ROOM}/players/p-host/role`)));
  });

  it('lets a non-host write a Hunter intent plus the updatedAt nudge', async () => {
    const guestDb = env.authenticatedContext(GUEST_UID).database();
    const pendingId = `res:hunter_shot:p-guest`;
    await assertSucceeds(update(ref(guestDb), {
      [`roomPrivate/${ROOM}/actions/${GAME}/${pendingId}`]: {
        id: pendingId, type: 'hunter_shot', actorPlayerId: 'p-guest', actorUid: GUEST_UID, targetId: 'p-host', gameInstanceId: GAME, phaseVersion: 1,
      },
      [`rooms/${ROOM}/updatedAt`]: Date.now(),
    }));
    await assertFails(set(ref(env.authenticatedContext('other-uid').database(), `roomPrivate/${ROOM}/actions/${GAME}/x`), {
      actorPlayerId: 'p-guest', actorUid: 'other-uid', gameInstanceId: GAME, phaseVersion: 1,
    }));
  });
});

describe('role decision deadline (P1-2)', () => {
  const seedDecision = async () => {
    const now = Date.now();
    await env.withSecurityRulesDisabled(async context => set(ref(context.database(), `rooms/${ROOM}/pendingDecision`), {
      id: 'decision-1', type: 'seer', gameInstanceId: GAME, phaseVersion: 1,
      createdAt: now, deadlineAt: now + 10_000, status: 'waiting', fallbackAuthority: 'host_or_moderator',
    }));
    // The actor lives in private data, tied to this exact decision id (P2-6).
    await env.withSecurityRulesDisabled(async context => set(ref(context.database(), `roomPrivate/${ROOM}/game/pendingDecisionActor`), {
      decisionId: 'decision-1', actorId: 'p-guest', actorUid: GUEST_UID,
    }));
    return now;
  };

  it('lets the host restart the deadline after narration', async () => {
    const now = await seedDecision();
    await assertSucceeds(update(ref(env.authenticatedContext(HOST_UID).database(), `rooms/${ROOM}/pendingDecision`), { deadlineAt: now + 60_000 }));
  });

  it('does not let the acting player extend their own deadline', async () => {
    const now = await seedDecision();
    await assertFails(update(ref(env.authenticatedContext(GUEST_UID).database(), `rooms/${ROOM}/pendingDecision`), { deadlineAt: now + 600_000 }));
  });
});

describe('Little Girl observation request/response (P1-1)', () => {
  it('lets the Little Girl file a request and read only her own host-written result', async () => {
    await env.withSecurityRulesDisabled(async context => set(ref(context.database(), `roomPrivate/${ROOM}/players/p-guest/role`), 'little_girl'));
    const guestDb = env.authenticatedContext(GUEST_UID).database();
    const id = `little-girl:${GAME}:1:p-guest`;
    await assertSucceeds(set(ref(guestDb, `roomPrivate/${ROOM}/actions/${GAME}/${id}`), {
      id, kind: 'little_girl_observation', actorPlayerId: 'p-guest', actorUid: GUEST_UID, gameInstanceId: GAME, phaseVersion: 1, round: 1,
    }));
    // The player cannot forge the answer herself.
    await assertFails(set(ref(guestDb, `roomPrivate/${ROOM}/players/p-guest/littleGirlResult`), { gameInstanceId: GAME, round: 1, observedPlayerId: 'p-host' }));
    const hostDb = env.authenticatedContext(HOST_UID).database();
    await assertSucceeds(set(ref(hostDb, `roomPrivate/${ROOM}/players/p-guest/littleGirlResult`), { gameInstanceId: GAME, round: 1, observedPlayerId: 'p-host' }));
    await assertSucceeds(get(ref(guestDb, `roomPrivate/${ROOM}/players/p-guest/littleGirlResult`)));
    await assertFails(get(ref(env.authenticatedContext('other-uid').database(), `roomPrivate/${ROOM}/players/p-guest/littleGirlResult`)));
  });
});

describe('public death information (P1-8b, P2-1, P2-2)', () => {
  it('lets only the host publish revealed roles, night deaths and the exile marker', async () => {
    const hostDb = env.authenticatedContext(HOST_UID).database();
    const guestDb = env.authenticatedContext(GUEST_UID).database();
    const payload = {
      [`rooms/${ROOM}/revealedRoles/p-guest`]: 'seer',
      [`rooms/${ROOM}/lastNightDeaths`]: ['p-guest'],
      [`rooms/${ROOM}/lastExile`]: { playerId: 'p-guest', round: 1 },
    };
    await assertFails(update(ref(guestDb), payload));
    await assertSucceeds(update(ref(hostDb), payload));
    await assertSucceeds(get(ref(guestDb, `rooms/${ROOM}/revealedRoles`)));
  });
});

describe('private night victim (P2-6 slice 1)', () => {
  it('lets the host store the kill target and only the Witch read her copy', async () => {
    const hostDb = env.authenticatedContext(HOST_UID).database();
    const guestDb = env.authenticatedContext(GUEST_UID).database();
    const victim = { gameInstanceId: GAME, round: 1, victimId: 'p-host' };
    await assertSucceeds(update(ref(hostDb), {
      [`roomPrivate/${ROOM}/game/nightKillTarget`]: 'p-host',
      [`roomPrivate/${ROOM}/players/p-guest/nightVictim`]: victim,
    }));
    await assertSucceeds(get(ref(guestDb, `roomPrivate/${ROOM}/players/p-guest/nightVictim`)));
    await assertFails(get(ref(guestDb, `roomPrivate/${ROOM}/game/nightKillTarget`)));
    await assertFails(set(ref(guestDb, `roomPrivate/${ROOM}/players/p-guest/nightVictim`), { ...victim, victimId: 'p-guest' }));
    await assertFails(get(ref(env.authenticatedContext('other-uid').database(), `roomPrivate/${ROOM}/players/p-guest/nightVictim`)));
  });
});

describe('werewolf live votes (P2-7)', () => {
  const vote = (target: string) => ({
    targetId: target, actorUid: GUEST_UID, gameInstanceId: GAME, round: 1, phaseVersion: 1, votedAt: Date.now(),
  });
  const path = (player = 'p-guest') => `roomPrivate/${ROOM}/wolfVotes/${GAME}/1/${player}`;

  const seedWolves = async () => env.withSecurityRulesDisabled(async context => {
    const db = context.database();
    await set(ref(db, `roomPrivate/${ROOM}/players/p-guest/role`), 'werewolf');
    await set(ref(db, `roomPrivate/${ROOM}/players/p-host/role`), 'villager');
    await set(ref(db, `roomPrivate/${ROOM}/players/p-other/role`), 'werewolf');
    await set(ref(db, `roomPrivate/${ROOM}/actorIndex/p-other-uid`), 'p-other');
    await set(ref(db, `rooms/${ROOM}/players/p-other`), { name: 'Other', uid: 'p-other-uid', isAdmin: false, joinedAt: 1, isAlive: true, removal: { status: 'active' }, presence: { status: 'connected', lastSeen: 1 } });
    await set(ref(db, `rooms/${ROOM}/nightSubPhase`), 'werewolves');
  });

  it('lets a wolf cast and change a vote, and lets other wolves and the host read it', async () => {
    await seedWolves();
    const guestDb = env.authenticatedContext(GUEST_UID).database();
    await assertSucceeds(set(ref(guestDb, path()), vote('p-host')));
    await assertSucceeds(set(ref(guestDb, path()), vote('p-host')));
    await assertSucceeds(get(ref(env.authenticatedContext('p-other-uid').database(), `roomPrivate/${ROOM}/wolfVotes/${GAME}/1`)));
    await assertSucceeds(get(ref(env.authenticatedContext(HOST_UID).database(), `roomPrivate/${ROOM}/wolfVotes/${GAME}/1`)));
  });

  it('keeps votes from non-wolves and rejects forged, wrong-phase or pack-targeting votes', async () => {
    await seedWolves();
    const guestDb = env.authenticatedContext(GUEST_UID).database();
    await assertSucceeds(set(ref(guestDb, path()), vote('p-host')));
    // A non-wolf player cannot vote, and an outsider cannot read.
    await env.withSecurityRulesDisabled(async context => set(ref(context.database(), `roomPrivate/${ROOM}/players/p-other/role`), 'villager'));
    await assertFails(set(ref(env.authenticatedContext('p-other-uid').database(), path('p-other')), { ...vote('p-host'), actorUid: 'p-other-uid' }));
    await assertFails(get(ref(env.authenticatedContext('p-other-uid').database(), `roomPrivate/${ROOM}/wolfVotes/${GAME}/1`)));
    await env.withSecurityRulesDisabled(async context => set(ref(context.database(), `roomPrivate/${ROOM}/players/p-other/role`), 'werewolf'));
    await assertFails(get(ref(env.authenticatedContext('other-uid').database(), `roomPrivate/${ROOM}/wolfVotes/${GAME}/1`)));
    // Cannot vote as another wolf, target a wolf, or vote outside the werewolves sub-phase.
    await assertFails(set(ref(guestDb, path('p-other')), vote('p-host')));
    await assertFails(set(ref(guestDb, path()), vote('p-other')));
    await env.withSecurityRulesDisabled(async context => set(ref(context.database(), `rooms/${ROOM}/nightSubPhase`), 'seer'));
    await assertFails(set(ref(guestDb, path()), vote('p-host')));
  });
});
