import { describe, it, expect } from 'vitest';
import { checkWinCondition } from './gameLogic';
import type { Player } from '../types/game';

describe('checkWinCondition', () => {
  const createPlayer = (id: string, role: string, isAlive: boolean, loverId?: string): Player => ({
    id,
    name: `Player ${id}`,
    role: role as any,
    isAlive,
    isCreator: false,
    loverId,
  });

  it('should return null if game is ongoing', () => {
    const players = [
      createPlayer('1', 'werewolf', true),
      createPlayer('2', 'villager', true),
      createPlayer('3', 'villager', true),
    ];
    // 1 wolf, 2 villagers. Game continues.
    expect(checkWinCondition(players)).toBe(null);
  });

  it('should return villagers if no werewolves are alive', () => {
    const players = [
      createPlayer('1', 'werewolf', false),
      createPlayer('2', 'villager', true),
      createPlayer('3', 'villager', true),
    ];
    expect(checkWinCondition(players)).toBe('villagers');
  });

  it('should return werewolves if werewolves outnumber or equal villagers', () => {
    const players = [
      createPlayer('1', 'werewolf', true),
      createPlayer('2', 'werewolf', true),
      createPlayer('3', 'villager', true),
    ];
    // 2 wolves, 1 villager. Wolves >= Villagers.
    expect(checkWinCondition(players)).toBe('werewolves');
  });

  it('should return werewolves if counts are equal', () => {
    const players = [
      createPlayer('1', 'werewolf', true),
      createPlayer('2', 'villager', true),
    ];
    expect(checkWinCondition(players)).toBe('werewolves');
  });

  it('should prioritize lovers win if only lovers remain', () => {
    const players = [
      createPlayer('1', 'werewolf', true, '2'),
      createPlayer('2', 'villager', true, '1'),
      createPlayer('3', 'villager', false),
    ];
    // 1 wolf, 1 villager. Normally wolf win. But they are lovers and only ones left.
    expect(checkWinCondition(players)).toBe('lovers');
  });

  it('should handle Cupid logic correctly (Wolf lover + Wolf die -> 0 wolves -> Villagers Win)', () => {
    // Scenario described by user:
    // Wolf (A) and Lover (B) are linked.
    // Wolf A is the only wolf.
    // Both die.
    // Result should be Villagers win (0 wolves).

    // Simulating the state passed to checkWinCondition (isAlive=false for both)
    const players = [
      createPlayer('1', 'werewolf', false, '2'),
      createPlayer('2', 'villager', false, '1'),
      createPlayer('3', 'villager', true),
      createPlayer('4', 'villager', true),
    ];
    expect(checkWinCondition(players)).toBe('villagers');
  });
});
