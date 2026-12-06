import { describe, expect, it } from 'vitest';
import { createRoleUseState, observeAsLittleGirl } from '../../src/utils/gameRules';
import type { Player } from '../../src/types/game';

const player = (id: string, role?: Player['role']): Player => ({
  id, name: id, isAlive: true, isCreator: false, hasVoted: false, role,
} as Player);

describe('Little Girl observation (P1-1)', () => {
  it('finds a werewolf when the caller knows all roles (host view)', () => {
    const players = [player('lg', 'little_girl'), player('w1', 'werewolf'), player('v1', 'villager')];
    const result = observeAsLittleGirl(players, 'lg', 'night', 'werewolves', createRoleUseState(), 2, () => 0);
    expect(result.ok).toBe(true);
    expect(result.value?.observedPlayerId).toBe('w1');
    expect(result.value?.roleUseState.littleGirlObservations.lg).toBe(2);
  });

  it('cannot work from a non-host view that only knows its own role', () => {
    const players = [player('lg', 'little_girl'), player('w1'), player('v1')];
    const result = observeAsLittleGirl(players, 'lg', 'night', 'werewolves', createRoleUseState(), 2);
    expect(result.ok).toBe(false);
  });

  it('allows only one observation per night and only while wolves are awake', () => {
    const players = [player('lg', 'little_girl'), player('w1', 'werewolf')];
    const used = { ...createRoleUseState(), littleGirlObservations: { lg: 2 } };
    expect(observeAsLittleGirl(players, 'lg', 'night', 'werewolves', used, 2).ok).toBe(false);
    expect(observeAsLittleGirl(players, 'lg', 'night', 'seer', createRoleUseState(), 2).ok).toBe(false);
  });
});
