import type { User } from 'firebase/auth';
import type { GameRoom, Player, RoleType } from '../types/game';

export interface ActorContext {
  uid: string;
  playerId: string;
  sessionId: string;
  gameInstanceId?: string;
  phaseVersion?: number;
}

export function requireAuthenticatedActor(
  user: User | null,
  player: Player | null,
  room: GameRoom | null,
  sessionId: string | null,
): ActorContext {
  if (!user || !player || !room || !sessionId) throw new Error('Your authenticated game session is unavailable.');
  if (room.schemaVersion !== 2) throw new Error('Legacy rooms cannot accept secure game actions.');
  if (room.lifecycleStatus === 'closed' || room.lifecycleStatus === 'expired' || room.lifecycleStatus === 'abandoned') {
    throw new Error('This room is no longer active.');
  }
  if (room.expiresAt && room.expiresAt <= Date.now()) throw new Error('This room has expired.');
  if (player.uid !== user.uid) throw new Error('This player belongs to a different authenticated session.');
  if (player.sessionId && player.sessionId !== sessionId) throw new Error('This player is active in another browser session.');
  if (player.removal && player.removal.status !== 'active') throw new Error('This player is no longer active in the room.');
  return {
    uid: user.uid,
    playerId: player.id,
    sessionId,
    gameInstanceId: room.gameInstanceId,
    phaseVersion: room.phaseVersion,
  };
}

export function validateRoleActor(
  actor: ActorContext,
  player: Player,
  room: GameRoom,
  role: RoleType,
  options: { alive?: boolean; phase?: GameRoom['phase']; nightSubPhase?: GameRoom['nightSubPhase'] } = {},
): void {
  if (actor.playerId !== player.id || actor.uid !== player.uid) throw new Error('Action actor identity does not match.');
  if (player.role !== role) throw new Error('This role cannot submit that action.');
  if (options.alive !== false && !player.isAlive) throw new Error('Only a living player may submit this action.');
  if (options.phase && room.phase !== options.phase) throw new Error('That action targets a stale game phase.');
  if (options.nightSubPhase && room.nightSubPhase !== options.nightSubPhase) throw new Error('That action targets a stale night phase.');
  if (actor.gameInstanceId !== room.gameInstanceId || actor.phaseVersion !== room.phaseVersion) {
    throw new Error('The game advanced before this action was submitted.');
  }
}

export function hasAuthority(actor: ActorContext, room: GameRoom): boolean {
  return room.authority?.hostPlayerId === actor.playerId && room.authority.hostUid === actor.uid;
}
