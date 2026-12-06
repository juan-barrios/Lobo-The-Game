import type { GameConfiguration, NightSubPhase, Player, RolePendingDecision } from '../types/game';

/** Extra time before a role's deadline when narration plays the wake-up audio first. */
export const ROLE_AUDIO_GRACE_MS = 30_000;

/**
 * Builds the public decision (no actor!) and the private actor record that authorises the actor's write.
 * Both paths are root-relative so they can go into one atomic multi-path update (P2-6).
 */
export function buildPendingDecisionUpdates(
  code: string,
  subPhase: NightSubPhase | null,
  players: Player[],
  configuration: GameConfiguration,
  gameInstanceId: string,
  phaseVersion: number,
  now = Date.now(),
): Record<string, unknown> {
  const publicPath = `rooms/${code}/pendingDecision`;
  const privatePath = `roomPrivate/${code}/game/pendingDecisionActor`;
  if (subPhase !== 'cupid' && subPhase !== 'seer' && subPhase !== 'witch') {
    return { [publicPath]: null, [privatePath]: null };
  }
  const actor = players.find(player => player.role === subPhase && player.isAlive);
  if (!actor) return { [publicPath]: null, [privatePath]: null };
  const id = `${gameInstanceId}:${phaseVersion}:${subPhase}`;
  const decision: RolePendingDecision = {
    id,
    type: subPhase,
    gameInstanceId,
    phaseVersion,
    createdAt: now,
    deadlineAt: now + configuration.timers[subPhase] * 1_000 + (configuration.narratorEnabled ? ROLE_AUDIO_GRACE_MS : 0),
    status: 'waiting',
    fallbackAuthority: 'host_or_moderator',
  };
  return {
    [publicPath]: decision,
    [privatePath]: { decisionId: id, actorId: actor.id, actorUid: actor.uid },
  };
}
