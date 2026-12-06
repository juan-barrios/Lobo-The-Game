import { describe, expect, it } from 'vitest';
import type { DeathCause, Player, RoleType } from '../../src/types/game';
import {
  LITTLE_GIRL_CAUGHT_CHANCE,
  tallyWerewolfVotes,
  applyWitchConsumption,
  createDeathResolution,
  createRoleUseState,
  evaluateVictory,
  makeDeathEventId,
  observeAsLittleGirl,
  processDeathResolution,
  skipPendingAction,
  submitHunterShot,
  submitSheriffSuccession,
  validateWitchAction,
  type ResolutionResult,
} from '../../src/utils/gameRules';

const player = (id: string, role: RoleType, extra: Partial<Player> = {}): Player => ({
  id,
  name: id,
  role,
  isAlive: true,
  isCreator: false,
  ...extra,
});

const resolve = (
  players: Player[],
  deaths: Array<[string, DeathCause]>,
  id = 'resolution-1',
  healedPlayerId?: string,
): ResolutionResult => processDeathResolution(
  players,
  createDeathResolution(id, deaths.map(([playerId, cause]) => ({
    id: makeDeathEventId(id, cause, playerId),
    playerId,
    cause,
  })), 'day'),
  createRoleUseState(),
  healedPlayerId,
);

describe('Witch rules', () => {
  const players = [player('witch', 'witch'), player('victim', 'villager'), player('wolf', 'werewolf')];

  it('heals the Werewolf victim', () => {
    const result = resolve(players, [['victim', 'werewolf_attack']], 'night-2', 'victim');
    expect(result.players.find(item => item.id === 'victim')?.isAlive).toBe(true);
  });

  it('poisons a living player and supports multiple night deaths', () => {
    const result = resolve(players, [['victim', 'werewolf_attack'], ['wolf', 'witch_poison']]);
    expect(result.players.filter(item => !item.isAlive).map(item => item.id).sort()).toEqual(['victim', 'wolf']);
  });

  it('allows only one potion per night, and each potion once per game', () => {
    const both = validateWitchAction({
      id: 'witch-2', round: 2, actorId: 'witch', heal: true, poisonTargetId: 'wolf',
    }, players, createRoleUseState(), 2, 'victim');
    expect(both.ok).toBe(false);
    const heal = validateWitchAction({ id: 'w3', round: 2, actorId: 'witch', heal: true }, players, createRoleUseState(), 2, 'victim');
    expect(heal.ok).toBe(true);
    const afterHeal = applyWitchConsumption(createRoleUseState(), heal.value!);
    expect(afterHeal).toMatchObject({ witchHealUsed: true, witchPoisonUsed: false });
    // The poison can still be used on a later night.
    const poison = validateWitchAction({ id: 'w4', round: 3, actorId: 'witch', heal: false, poisonTargetId: 'wolf' }, players, afterHeal, 3, 'victim');
    expect(poison.ok).toBe(true);
    expect(applyWitchConsumption(afterHeal, poison.value!)).toMatchObject({ witchHealUsed: true, witchPoisonUsed: true });
  });

  it('rejects healing when nobody was attacked, without consuming the potion', () => {
    const noVictim = validateWitchAction({ id: 'h', round: 2, actorId: 'witch', heal: true }, players, createRoleUseState(), 2, null);
    expect(noVictim.ok).toBe(false);
    expect(validateWitchAction({ id: 'h2', round: 2, actorId: 'witch', heal: true }, players, createRoleUseState(), 2).ok).toBe(false);
    // Poison alone is still allowed on a quiet night.
    expect(validateWitchAction({ id: 'p', round: 2, actorId: 'witch', heal: false, poisonTargetId: 'wolf' }, players, createRoleUseState(), 2, null).ok).toBe(true);
  });

  it('supports skipping without consuming a potion', () => {
    const checked = validateWitchAction({ id: 'witch-2', round: 2, actorId: 'witch', heal: false }, players, createRoleUseState(), 2);
    expect(applyWitchConsumption(createRoleUseState(), checked.value!)).toMatchObject({
      witchHealUsed: false,
      witchPoisonUsed: false,
    });
  });

  it('rejects consumed potions, invalid targets, and duplicate-equivalent actions', () => {
    const used = { ...createRoleUseState(), witchHealUsed: true, witchPoisonUsed: true };
    expect(validateWitchAction({ id: 'a', round: 2, actorId: 'witch', heal: true }, players, used, 2).ok).toBe(false);
    expect(validateWitchAction({ id: 'b', round: 2, actorId: 'witch', heal: false, poisonTargetId: 'victim' }, players, used, 2).ok).toBe(false);
    expect(validateWitchAction({ id: 'c', round: 2, actorId: 'witch', heal: false, poisonTargetId: 'missing' }, players, createRoleUseState(), 2).ok).toBe(false);
    expect(validateWitchAction({ id: 'd', round: 2, actorId: 'witch', heal: false, poisonTargetId: 'witch' }, players, createRoleUseState(), 2).ok).toBe(false);
  });
});

describe('Hunter and chained death resolution', () => {
  const base = [
    player('hunter', 'hunter'),
    player('wolf', 'werewolf'),
    player('v1', 'villager'),
    player('v2', 'villager'),
  ];

  it.each(['werewolf_attack', 'witch_poison', 'exile'] as DeathCause[])('pauses for a Hunter killed by %s', cause => {
    const result = resolve(base, [['hunter', cause]]);
    expect(result.resolution.status).toBe('pending');
    expect(result.resolution.pendingActions[0]).toMatchObject({ type: 'hunter_shot', actorId: 'hunter' });
    expect(result.victory).toBeNull();
  });

  it('triggers a Hunter killed by lover chain', () => {
    const linked = base.map(item => item.id === 'hunter'
      ? { ...item, loverId: 'v1' }
      : item.id === 'v1' ? { ...item, loverId: 'hunter' } : item);
    const result = resolve(linked, [['v1', 'exile']]);
    expect(result.resolution.pendingActions.some(action => action.actorId === 'hunter')).toBe(true);
  });

  it('processes a shot, its lover death, and resulting victory before completing', () => {
    const linked = base.map(item => item.id === 'wolf'
      ? { ...item, loverId: 'v1' }
      : item.id === 'v1' ? { ...item, loverId: 'wolf' } : item);
    const pending = resolve(linked, [['hunter', 'exile']]);
    const shot = submitHunterShot(pending, 'hunter', 'v1');
    expect(shot.ok).toBe(true);
    expect(shot.value?.players.find(item => item.id === 'wolf')?.isAlive).toBe(false);
    expect(shot.value?.victory?.type).toBe('villagers');
  });

  it('prevents duplicate shots and duplicate death events', () => {
    const pending = resolve(base, [['hunter', 'exile']]);
    const shot = submitHunterShot(pending, 'hunter', 'v1').value!;
    expect(submitHunterShot(shot, 'hunter', 'wolf').ok).toBe(false);
    const repeated = processDeathResolution(shot.players, shot.resolution, shot.roleUseState);
    expect(repeated.resolution.processedEventIds).toEqual(shot.resolution.processedEventIds);
  });

  it('supports the moderator no-shot fallback', () => {
    const pending = resolve(base, [['hunter', 'exile']]);
    const skipped = skipPendingAction(pending, pending.resolution.pendingActions[0].id);
    expect(skipped.value?.resolution.status).toBe('complete');
  });
});

describe('Lovers victory', () => {
  it('keeps same-team lovers on their original faction', () => {
    const players = [
      player('v1', 'villager', { loverId: 'v2' }),
      player('v2', 'seer', { loverId: 'v1' }),
    ];
    expect(evaluateVictory(players)?.type).toBe('villagers');
  });

  it('gives cross-team lovers priority when they alone survive', () => {
    const players = [
      player('wolf', 'werewolf', { loverId: 'seer' }),
      player('seer', 'seer', { loverId: 'wolf' }),
      player('dead', 'villager', { isAlive: false }),
    ];
    expect(evaluateVictory(players)).toEqual({ type: 'lovers', winnerPlayerIds: ['seer', 'wolf'] });
  });

  it('does not award lovers when either lover is dead', () => {
    const players = [
      player('wolf', 'werewolf', { loverId: 'seer' }),
      player('seer', 'seer', { loverId: 'wolf', isAlive: false }),
      player('v1', 'villager'),
      player('v2', 'villager'),
    ];
    expect(evaluateVictory(players)?.type).not.toBe('lovers');
  });
});

describe('Sheriff succession', () => {
  const base = [
    player('sheriff', 'villager', { isSheriff: true }),
    player('hunter', 'hunter'),
    player('wolf', 'werewolf'),
    player('v1', 'villager'),
    player('v2', 'villager'),
  ];

  it('transfers the badge exactly once to a living successor', () => {
    const pending = resolve(base, [['sheriff', 'exile']]);
    const result = submitSheriffSuccession(pending, 'sheriff', 'v1');
    expect(result.ok).toBe(true);
    expect(result.value?.players.filter(item => item.isSheriff).map(item => item.id)).toEqual(['v1']);
    expect(submitSheriffSuccession(result.value!, 'sheriff', 'v2').ok).toBe(false);
  });

  it('rejects invalid successors', () => {
    const pending = resolve(base, [['sheriff', 'exile']]);
    expect(submitSheriffSuccession(pending, 'sheriff', 'missing').ok).toBe(false);
    expect(submitSheriffSuccession(pending, 'sheriff', 'sheriff').ok).toBe(false);
  });

  it('queues Hunter before succession when both die in a chain', () => {
    const linked = base.map(item => item.id === 'sheriff'
      ? { ...item, loverId: 'hunter' }
      : item.id === 'hunter' ? { ...item, loverId: 'sheriff' } : item);
    const result = resolve(linked, [['sheriff', 'exile']]);
    expect(result.resolution.pendingActions.map(action => action.type)).toContain('hunter_shot');
    expect(result.resolution.pendingActions.map(action => action.type)).toContain('sheriff_succession');
  });

  it('does not require succession after a stable victory', () => {
    const result = resolve([
      player('sheriff', 'villager', { isSheriff: true }),
      player('wolf', 'werewolf'),
      player('v1', 'villager'),
    ], [['sheriff', 'exile']]);
    expect(result.victory?.type).toBe('werewolves');
    expect(result.resolution.pendingActions).toHaveLength(0);
  });
});

describe('Little Girl observation', () => {
  const players = [
    player('girl', 'little_girl'),
    player('wolf-b', 'werewolf'),
    player('wolf-a', 'werewolf'),
    player('v1', 'villager'),
  ];

  it('returns one deterministic private observation per night', () => {
    const result = observeAsLittleGirl(players, 'girl', 'night', 'werewolves', createRoleUseState(), 2, () => 0.99, () => 0.99);
    expect(result.value?.observedPlayerId).toBe('wolf-b');
    expect(result.value?.caught).toBe(false);
    expect(result.value?.roleUseState.littleGirlObservations.girl).toBe(2);
    // Same night: refused. Next night: allowed again.
    expect(observeAsLittleGirl(players, 'girl', 'night', 'werewolves', result.value!.roleUseState, 2).ok).toBe(false);
    expect(observeAsLittleGirl(players, 'girl', 'night', 'werewolves', result.value!.roleUseState, 3).ok).toBe(true);
  });

  it('can be caught by the werewolves with a fixed chance', () => {
    const caught = observeAsLittleGirl(players, 'girl', 'night', 'werewolves', createRoleUseState(), 2, () => 0, () => LITTLE_GIRL_CAUGHT_CHANCE - 0.01);
    expect(caught.value?.caught).toBe(true);
    const safe = observeAsLittleGirl(players, 'girl', 'night', 'werewolves', createRoleUseState(), 2, () => 0, () => LITTLE_GIRL_CAUGHT_CHANCE);
    expect(safe.value?.caught).toBe(false);
  });

  it('rejects observation outside the Werewolf phase or by a dead Little Girl', () => {
    expect(observeAsLittleGirl(players, 'girl', 'day', undefined, createRoleUseState(), 2).ok).toBe(false);
    const dead = players.map(item => item.id === 'girl' ? { ...item, isAlive: false } : item);
    expect(observeAsLittleGirl(dead, 'girl', 'night', 'werewolves', createRoleUseState(), 2).ok).toBe(false);
  });
});

describe('existing faction victories and replay state', () => {
  it('detects Village and Werewolf victories', () => {
    expect(evaluateVictory([player('v1', 'villager'), player('wolf', 'werewolf', { isAlive: false })])?.type).toBe('villagers');
    expect(evaluateVictory([player('v1', 'villager'), player('wolf', 'werewolf')])?.type).toBe('werewolves');
  });

  it('returns fresh role-use state for reset and replay', () => {
    expect(createRoleUseState()).toEqual({
      witchHealUsed: false,
      witchPoisonUsed: false,
      hunterShots: {},
      littleGirlObservations: {},
    });
  });
});

describe('tallyWerewolfVotes (P2-7)', () => {
  const mk = (id: string, role: string, isAlive = true) => ({ id, name: id, role, isAlive } as never);
  const players = [mk('w1', 'werewolf'), mk('w2', 'werewolf'), mk('v1', 'villager'), mk('v2', 'villager'), mk('dead', 'werewolf', false)];

  it('picks the majority target', () => {
    const result = tallyWerewolfVotes({ w1: 'v1', w2: 'v1' }, players);
    expect(result.targetId).toBe('v1');
    expect(result.counts).toEqual({ v1: 2 });
  });

  it('breaks a tie at random among the tied targets', () => {
    expect(tallyWerewolfVotes({ w1: 'v1', w2: 'v2' }, players, () => 0).targetId).toBe('v1');
    expect(tallyWerewolfVotes({ w1: 'v1', w2: 'v2' }, players, () => 0.99).targetId).toBe('v2');
    expect(tallyWerewolfVotes({ w1: 'v1', w2: 'v2' }, players, () => 0.5).tiedIds).toEqual(['v1', 'v2']);
  });

  it('ignores dead or non-wolf voters and dead targets, and returns null with no valid votes', () => {
    expect(tallyWerewolfVotes({ dead: 'v1', v1: 'v2' }, players).targetId).toBeNull();
    expect(tallyWerewolfVotes({ w1: 'dead' }, players).targetId).toBeNull();
    expect(tallyWerewolfVotes({}, players).targetId).toBeNull();
  });
});
