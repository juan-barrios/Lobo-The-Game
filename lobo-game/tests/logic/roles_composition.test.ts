import { describe, it, expect } from 'vitest';
import { assignRoles, validateComposition } from '../../src/utils/roles';
import { evaluateVictory } from '../../src/utils/gameRules';
import type { Player, RoleType } from '../../src/types/game';

const roles: RoleType[] = ['werewolf', 'villager', 'seer'];

describe('validateComposition', () => {
  it('rejects wolves that are not strictly fewer than the village', () => {
    expect(validateComposition(4, { werewolfCount: 2, enabledRoles: roles })).toMatch(/fewer than the villagers/);
    expect(validateComposition(4, { werewolfCount: 1, enabledRoles: roles })).toBeNull();
    expect(validateComposition(5, { werewolfCount: 2, enabledRoles: roles })).toBeNull();
  });

  it('rejects setups with more special roles than players', () => {
    const many: RoleType[] = ['werewolf', 'villager', 'seer', 'witch', 'hunter', 'cupid'];
    expect(validateComposition(4, { werewolfCount: 1, enabledRoles: many })).toMatch(/Not enough players/);
  });
});

describe('assignRoles', () => {
  it('assigns every player exactly one role with the requested counts', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
    const result = assignRoles(ids, { werewolfCount: 2, enabledRoles: ['werewolf', 'villager', 'seer', 'witch'] });
    expect(result.size).toBe(6);
    const all = [...result.values()];
    expect(all.filter(r => r === 'werewolf')).toHaveLength(2);
    expect(all.filter(r => r === 'seer')).toHaveLength(1);
    expect(all.filter(r => r === 'witch')).toHaveLength(1);
    expect(all.filter(r => r === 'villager')).toHaveLength(2);
  });

  it('does not always give the first-listed player the same role', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      seen.add(assignRoles(['a', 'b', 'c', 'd'], { werewolfCount: 1, enabledRoles: roles }).get('a')!);
    }
    expect(seen.size).toBeGreaterThan(1);
  });
});

describe('evaluateVictory and removed players', () => {
  const p = (id: string, role: RoleType, extra: Partial<Player> = {}): Player => ({
    id, name: id, role, isAlive: true, isAdmin: false, isCreator: false, hasVoted: false, ...extra,
  } as Player);

  it('does not count removed players as living', () => {
    const players = [
      p('w', 'werewolf'),
      p('v1', 'villager'),
      p('v2', 'villager', { removal: { status: 'removed' } } as Partial<Player>),
    ];
    expect(evaluateVictory(players)?.type).toBe('werewolves');
  });
});
