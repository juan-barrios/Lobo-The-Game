import { describe, expect, it } from 'vitest';
import { buildPendingDecisionUpdates } from '../../src/utils/pendingDecision';
import { createDefaultTimersForTest } from './_timers';
import type { GameConfiguration, Player } from '../../src/types/game';

const players = [
  { id: 'p1', uid: 'u1', name: 'A', role: 'seer', isAlive: true },
  { id: 'p2', uid: 'u2', name: 'B', role: 'werewolf', isAlive: true },
] as Player[];

describe('buildPendingDecisionUpdates (P2-6)', () => {
  const config = { narratorEnabled: false, timers: createDefaultTimersForTest() } as unknown as GameConfiguration;

  it('keeps the actor out of the public decision, including its id', () => {
    const updates = buildPendingDecisionUpdates('ROOM', 'seer', players, config, 'g1', 4, 1_000);
    const publicDecision = updates['rooms/ROOM/pendingDecision'] as Record<string, unknown>;
    expect(JSON.stringify(publicDecision)).not.toContain('p1');
    expect(JSON.stringify(publicDecision)).not.toContain('u1');
    expect(publicDecision.actorId).toBeUndefined();
    expect(updates['roomPrivate/ROOM/game/pendingDecisionActor']).toEqual({ decisionId: publicDecision.id, actorId: 'p1', actorUid: 'u1' });
  });

  it('clears both paths for sub-phases without a decision', () => {
    const updates = buildPendingDecisionUpdates('ROOM', 'werewolves', players, config, 'g1', 4);
    expect(updates).toEqual({ 'rooms/ROOM/pendingDecision': null, 'roomPrivate/ROOM/game/pendingDecisionActor': null });
  });
});
