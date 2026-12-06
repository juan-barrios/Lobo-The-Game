import { describe, expect, it } from 'vitest';
import { buildVoteUpdates } from '../../src/utils/voteUpdates';
import type { Vote } from '../../src/types/game';

const base = { code: 'ROOM', playerId: 'p1', actorUid: 'u1', gameInstanceId: 'g1', phaseVersion: 3, targetId: 't1', actionId: 'a1', voteKey: 'k1' };
const stamp = { '.sv': 'timestamp' };

describe('buildVoteUpdates (P2-6)', () => {
  it('writes nothing public except updatedAt for night actions', () => {
    const vote: Vote = { voterId: 'p1', targetId: 't1', phase: 'night', round: 2 };
    const updates = buildVoteUpdates({ ...base, vote }, stamp);
    const publicKeys = Object.keys(updates).filter(key => key.startsWith('rooms/'));
    expect(publicKeys).toEqual(['rooms/ROOM/updatedAt']);
    expect(updates['roomPrivate/ROOM/players/p1/nightActed']).toEqual({ gameInstanceId: 'g1', phaseVersion: 3 });
  });

  it('publishes the vote and marker for day votes', () => {
    const vote: Vote = { voterId: 'p1', targetId: 't1', phase: 'day', round: 2 };
    const updates = buildVoteUpdates({ ...base, vote }, stamp);
    expect(updates['rooms/ROOM/players/p1/hasVoted']).toBe(true);
    expect(updates['rooms/ROOM/players/p1/votedFor']).toBe('t1');
    expect(updates['rooms/ROOM/votes/k1']).toMatchObject({ voterId: 'p1', targetId: 't1', actionId: 'a1' });
    expect(Object.keys(updates).some(key => key.startsWith('roomPrivate/'))).toBe(false);
  });
});
