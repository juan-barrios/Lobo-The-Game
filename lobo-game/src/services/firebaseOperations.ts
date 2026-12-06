import {
  onDisconnect,
  onValue,
  get,
  ref,
  runTransaction,
  serverTimestamp,
  update,
  type OnDisconnect,
} from 'firebase/database';
import { database } from '../firebase';
import type { ActorContext } from './identity';
import type { DeathResolution, PlayerPresence, RolePendingDecision } from '../types/game';

export const ROOM_SCHEMA_VERSION = 2;
export const ROOM_EXPIRATION_MS = 24 * 60 * 60 * 1_000;
export const HOST_DISCONNECT_GRACE_MS = 30_000;
export const RESOLUTION_LEASE_MS = 15_000;
export const ROOM_CODE_RETRY_LIMIT = 20;
export const LEGACY_ROOM_ERROR = 'This legacy room cannot be joined or restored securely. Create a new room to continue.';
export const EXPIRED_ROOM_ERROR = 'This room has expired. Create a new room to continue.';

export interface PresenceRegistration {
  cancel: () => Promise<void>;
}

export async function reserveRoomCode(
  createInitialRoom: (code: string) => Record<string, unknown>,
  generateCode: () => string,
): Promise<string> {
  for (let attempt = 0; attempt < ROOM_CODE_RETRY_LIMIT; attempt += 1) {
    const code = generateCode();
    const result = await runTransaction(ref(database, `rooms/${code}`), current => {
      if (current !== null) return;
      return createInitialRoom(code);
    }, { applyLocally: false });
    if (result.committed) return code;
  }
  throw new Error('Could not reserve a room code after several collisions. Please try again.');
}

export async function joinRoomAtomically(
  code: string,
  playerId: string,
  player: Record<string, unknown>,
): Promise<void> {
  const roomSnapshot = await get(ref(database, `rooms/${code}`));
  const room = roomSnapshot.val();
  const now = Date.now();
  if (!room) throw new Error('This room does not exist.');
  if (room.schemaVersion !== ROOM_SCHEMA_VERSION) throw new Error(LEGACY_ROOM_ERROR);
  if (room.expiresAt && room.expiresAt <= now) throw new Error(EXPIRED_ROOM_ERROR);
  if (room.status !== 'lobby' || room.lifecycleStatus !== 'open') {
    throw new Error('This room is closed, expired, or already in progress.');
  }
  const result = await runTransaction(ref(database, `rooms/${code}/players/${playerId}`), current => {
    if (current !== null) return;
    return player;
  }, { applyLocally: false });
  if (!result.committed) throw new Error('This room is closed, expired, or already in progress.');
}

export async function registerPresence(
  roomCode: string,
  actor: ActorContext,
  connectionId: string,
): Promise<PresenceRegistration> {
  const presenceRef = ref(database, `rooms/${roomCode}/players/${actor.playerId}/presence`);
  let disconnect: OnDisconnect | null = null;
  const unsubscribe = onValue(ref(database, '.info/connected'), snapshot => {
    if (snapshot.val() !== true) {
      if (disconnect) {
        void update(presenceRef, { status: 'reconnecting', lastSeen: Date.now(), reason: 'connection_interrupted' });
      }
      return;
    }
    void (async () => {
      if (disconnect) await disconnect.cancel();
      disconnect = onDisconnect(presenceRef);
      const disconnectedPresence = {
        status: 'disconnected',
        connectionId,
        lastSeen: serverTimestamp(),
        disconnectedAt: serverTimestamp(),
        reason: 'connection_lost',
      } satisfies Omit<PlayerPresence, 'lastSeen' | 'disconnectedAt'> & { lastSeen: object; disconnectedAt: object };
      await disconnect.set(disconnectedPresence);
      await update(presenceRef, {
        status: 'connected',
        connectionId,
        connectedAt: serverTimestamp(),
        lastSeen: serverTimestamp(),
        disconnectedAt: null,
        reason: null,
      });
    })();
  });
  return {
    cancel: async () => {
      unsubscribe();
      if (disconnect) await disconnect.cancel();
    },
  };
}

export async function claimResolution(
  roomCode: string,
  actor: ActorContext,
  expectedResolutionId: string,
  now: number,
): Promise<DeathResolution> {
  const resolutionRef = ref(database, `rooms/${roomCode}/activeResolution`);
  const result = await runTransaction(resolutionRef, (current: DeathResolution | null) => {
    if (!current || current.id !== expectedResolutionId || current.status === 'complete') return;
    const leaseActive = current.ownerUid && current.leaseExpiresAt && current.leaseExpiresAt > now;
    if (leaseActive && current.ownerUid !== actor.uid) return;
    return {
      ...current,
      gameInstanceId: actor.gameInstanceId,
      ownerPlayerId: actor.playerId,
      ownerUid: actor.uid,
      claimedAt: current.ownerUid === actor.uid ? current.claimedAt ?? now : now,
      leaseExpiresAt: now + RESOLUTION_LEASE_MS,
      lastProgressAt: now,
      attempt: (current.attempt ?? 0) + (current.ownerUid === actor.uid ? 0 : 1),
    };
  }, { applyLocally: false });
  if (!result.committed) throw new Error('Another client owns this resolution or it has already completed.');
  return result.snapshot.val() as DeathResolution;
}

export async function claimNewResolution(
  roomCode: string,
  actor: ActorContext,
  resolutionId: string,
  now: number,
): Promise<void> {
  const claimRef = ref(database, `rooms/${roomCode}/resolutionClaims/${resolutionId}`);
  const result = await runTransaction(claimRef, current => {
    if (current?.status === 'complete') return;
    if (current?.leaseExpiresAt && current.leaseExpiresAt > now) return;
    return {
      resolutionId,
      gameInstanceId: actor.gameInstanceId,
      ownerPlayerId: actor.playerId,
      ownerUid: actor.uid,
      ownerSessionId: actor.sessionId,
      claimedAt: now,
      lastProgressAt: now,
      leaseExpiresAt: now + RESOLUTION_LEASE_MS,
      attempt: (current?.attempt ?? 0) + 1,
      status: 'claimed',
    };
  }, { applyLocally: false });
  if (!result.committed) throw new Error('Another client owns this resolution or it already completed.');
}

export async function completeResolutionClaim(
  roomCode: string,
  actor: ActorContext,
  resolutionId: string,
  now: number,
): Promise<void> {
  const claimRef = ref(database, `rooms/${roomCode}/resolutionClaims/${resolutionId}`);
  const result = await runTransaction(claimRef, current => {
    if (!current || current.ownerUid !== actor.uid || current.ownerSessionId !== actor.sessionId || current.resolutionId !== resolutionId) return;
    return { ...current, status: 'complete', completedAt: now, lastProgressAt: now, leaseExpiresAt: now };
  }, { applyLocally: false });
  if (!result.committed) throw new Error('Resolution ownership changed before completion.');
}

export async function claimPendingFallback(
  roomCode: string,
  actor: ActorContext,
  actionId: string,
  now: number,
): Promise<void> {
  const resolutionRef = ref(database, `rooms/${roomCode}/activeResolution`);
  const result = await runTransaction(resolutionRef, (current: DeathResolution | null) => {
    if (!current || current.gameInstanceId && current.gameInstanceId !== actor.gameInstanceId) return;
    const index = current.pendingActions?.findIndex(action => action.id === actionId) ?? -1;
    if (index < 0) return;
    const action = current.pendingActions[index];
    if (action.deadlineAt > now || action.status === 'resolved' || action.status === 'fallback_claimed') return;
    const pendingActions = [...current.pendingActions];
    pendingActions[index] = { ...action, status: 'fallback_claimed' };
    return { ...current, pendingActions, ownerPlayerId: actor.playerId, ownerUid: actor.uid, lastProgressAt: now };
  }, { applyLocally: false });
  if (!result.committed) throw new Error('The fallback is not available or was already claimed.');
}

export async function claimPendingActionForActor(
  roomCode: string,
  actor: ActorContext,
  actionId: string,
  now: number,
): Promise<void> {
  const resolutionRef = ref(database, `rooms/${roomCode}/activeResolution`);
  const result = await runTransaction(resolutionRef, (current: DeathResolution | null) => {
    if (!current || current.gameInstanceId && current.gameInstanceId !== actor.gameInstanceId) return;
    const index = current.pendingActions?.findIndex(action => action.id === actionId) ?? -1;
    if (index < 0) return;
    const action = current.pendingActions[index];
    if (action.actorId !== actor.playerId || action.status === 'resolved' || action.status === 'fallback_claimed' || action.deadlineAt <= now) return;
    const pendingActions = [...current.pendingActions];
    pendingActions[index] = { ...action, status: 'resolved', submittedAt: now, resolvedAt: now };
    return { ...current, pendingActions, lastProgressAt: now };
  }, { applyLocally: false });
  if (!result.committed) throw new Error('This action is stale, expired, or already resolved.');
}

export async function resolveRoleDecision(
  roomCode: string,
  actor: ActorContext,
  expectedType: RolePendingDecision['type'],
  now: number,
): Promise<void> {
  const result = await runTransaction(ref(database, `rooms/${roomCode}/pendingDecision`), (current: RolePendingDecision | null) => {
    // Actor identity is enforced by the database rules via the private decision-actor record.
    if (!current || current.type !== expectedType) return;
    if (current.gameInstanceId !== actor.gameInstanceId || current.phaseVersion !== actor.phaseVersion) return;
    if (current.status === 'resolved') return current;
    if (current.status === 'fallback_claimed' || current.deadlineAt <= now) return;
    return { ...current, status: 'resolved', submittedAt: now, resolvedAt: now };
  }, { applyLocally: false });
  if (!result.committed) throw new Error('This role decision is stale, expired, or already resolved by fallback.');
}

export async function claimRoleDecisionFallback(
  roomCode: string,
  actor: ActorContext,
  now: number,
): Promise<void> {
  const result = await runTransaction(ref(database, `rooms/${roomCode}/pendingDecision`), (current: RolePendingDecision | null) => {
    if (!current || current.gameInstanceId !== actor.gameInstanceId || current.deadlineAt > now) return;
    if (current.status === 'resolved') return current;
    if (current.status === 'fallback_claimed') return current;
    return { ...current, status: 'fallback_claimed', resolvedAt: now };
  }, { applyLocally: false });
  if (!result.committed) throw new Error('The role-decision fallback is not available yet.');
}

export async function transferHostAtomically(
  roomCode: string,
  actor: ActorContext,
  nextPlayerId: string,
  reason: 'manual' | 'host_disconnected' | 'host_removed',
  now: number,
): Promise<void> {
  const result = await runTransaction(ref(database, `rooms/${roomCode}`), current => {
    if (!current || current.authority?.hostPlayerId !== actor.playerId || current.authority?.hostUid !== actor.uid) return;
    const next = current.players?.[nextPlayerId];
    if (!next || next.removal?.status && next.removal.status !== 'active' || next.presence?.status !== 'connected') return;
    const players = { ...current.players };
    players[actor.playerId] = { ...players[actor.playerId], isAdmin: false };
    players[nextPlayerId] = { ...next, isAdmin: true };
    return {
      ...current,
      adminId: nextPlayerId,
      hostUid: next.uid,
      players,
      roomVersion: (current.roomVersion ?? 0) + 1,
      authority: {
        ...current.authority,
        hostPlayerId: nextPlayerId,
        hostUid: next.uid,
        previousHostPlayerId: actor.playerId,
        newHostPlayerId: nextPlayerId,
        transferredAt: now,
        transferReason: reason,
        gameInstanceId: current.gameInstanceId ?? null,
      },
    };
  }, { applyLocally: false });
  if (!result.committed) throw new Error('Host transfer was rejected because authority or eligibility changed.');
}

export async function claimDisconnectedHost(
  roomCode: string,
  actor: ActorContext,
  now: number,
): Promise<boolean> {
  type RawPlayer = {
    uid?: string;
    joinedAt?: number;
    isAdmin?: boolean;
    presence?: { status?: string; lastSeen?: number };
    removal?: { status?: string };
  };
  const result = await runTransaction(ref(database, `rooms/${roomCode}`), current => {
    if (!current || current.lifecycleStatus === 'closed' || current.lifecycleStatus === 'expired') return;
    const hostId = current.authority?.hostPlayerId;
    const host = hostId ? current.players?.[hostId] : null;
    if (!host || !['disconnected', 'abandoned'].includes(host.presence?.status)) return;
    if ((host.presence?.lastSeen ?? now) + HOST_DISCONNECT_GRACE_MS > now) return;
    const players = (current.players ?? {}) as Record<string, RawPlayer>;
    const eligible = Object.entries(players)
      .filter(([id, value]) => id !== hostId && value.presence?.status === 'connected'
        && (!value.removal?.status || value.removal.status === 'active'))
      .sort(([, left], [, right]) => (left.joinedAt ?? 0) - (right.joinedAt ?? 0));
    const [nextId, next] = eligible[0] ?? [];
    if (!nextId || nextId !== actor.playerId || next?.uid !== actor.uid) return;
    const updatedPlayers = { ...current.players };
    updatedPlayers[hostId] = { ...host, isAdmin: false };
    updatedPlayers[nextId] = { ...next, isAdmin: true };
    return {
      ...current,
      adminId: nextId,
      hostUid: actor.uid,
      players: updatedPlayers,
      roomVersion: (current.roomVersion ?? 0) + 1,
      authority: {
        ...current.authority,
        hostPlayerId: nextId,
        hostUid: actor.uid,
        previousHostPlayerId: hostId,
        newHostPlayerId: nextId,
        transferredAt: now,
        transferReason: 'host_disconnected',
        gameInstanceId: current.gameInstanceId ?? null,
      },
    };
  }, { applyLocally: false });
  return result.committed;
}

export async function kickPlayerAtomically(
  roomCode: string,
  actor: ActorContext,
  targetPlayerId: string,
  reason: string,
  now: number,
): Promise<void> {
  const result = await runTransaction(ref(database, `rooms/${roomCode}`), current => {
    if (!current || current.authority?.hostPlayerId !== actor.playerId || current.authority?.hostUid !== actor.uid) return;
    if (targetPlayerId === actor.playerId || !current.players?.[targetPlayerId]) return;
    const target = current.players[targetPlayerId];
    if (target.removal?.status && target.removal.status !== 'active') return;
    const players = { ...current.players, [targetPlayerId]: {
      ...target,
      presence: { ...(target.presence ?? {}), status: 'removed', lastSeen: now, reason },
      removal: { status: 'removed', removedAt: now, reason, actorPlayerId: actor.playerId, actorUid: actor.uid },
    } };
    return { ...current, players, roomVersion: (current.roomVersion ?? 0) + 1, updatedAt: now };
  }, { applyLocally: false });
  if (!result.committed) throw new Error('Player removal was rejected because authority or player state changed.');
}

export async function closeRoomAtomically(roomCode: string, actor: ActorContext, reason: string, now: number): Promise<void> {
  const result = await runTransaction(ref(database, `rooms/${roomCode}`), current => {
    if (!current || current.authority?.hostPlayerId !== actor.playerId || current.authority?.hostUid !== actor.uid) return;
    if (current.lifecycleStatus === 'closed' || current.lifecycleStatus === 'expired') return current;
    return { ...current, lifecycleStatus: 'closed', status: 'closed', closedAt: now, closedReason: reason, updatedAt: now };
  }, { applyLocally: false });
  if (!result.committed) throw new Error('Room closure was rejected because authority changed.');
}
