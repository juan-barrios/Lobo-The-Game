import type { Vote } from '../types/game';

export interface VoteUpdateInput {
  code: string;
  playerId: string;
  actorUid: string;
  gameInstanceId?: string;
  phaseVersion?: number;
  targetId: string;
  vote: Vote;
  actionId: string;
  /** Key for the public vote entry (day votes only). */
  voteKey: string;
}

/**
 * Builds the multi-path update for one vote/night action.
 *
 * Night actions (werewolf vote, Seer, Cupid) must not leave anything under `rooms/` except the
 * `updatedAt` nudge: who acted and whom they chose would reveal hidden roles (P2-6). The vote itself
 * lives in the private `roomActions` receipt, and the actor's "already acted" state in a private marker.
 */
export function buildVoteUpdates(input: VoteUpdateInput, serverStamp: unknown): Record<string, unknown> {
  const { code, playerId, actorUid, gameInstanceId, phaseVersion, targetId, vote, actionId, voteKey } = input;
  const updates: Record<string, unknown> = {};
  if (vote.phase === 'night') {
    updates[`roomPrivate/${code}/players/${playerId}/nightActed`] = { gameInstanceId, phaseVersion };
  } else {
    updates[`rooms/${code}/players/${playerId}/hasVoted`] = true;
    updates[`rooms/${code}/players/${playerId}/votedFor`] = targetId;
    updates[`rooms/${code}/votes/${voteKey}`] = { ...vote, actorUid, gameInstanceId, phaseVersion, actionId };
  }
  updates[`rooms/${code}/updatedAt`] = serverStamp;
  return updates;
}
