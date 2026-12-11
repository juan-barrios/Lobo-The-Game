import { useReducer, useState, type ReactNode, useCallback, useEffect, useRef } from 'react';
import { ref, set, get, onValue, push, update, runTransaction, serverTimestamp } from 'firebase/database';
import { v4 as uuidv4 } from 'uuid';
import { auth, database } from '../firebase';
import type { DeathCause, DeathEvent, GameRoom, Player, GameConfiguration, GamePhase, Vote, NightSubPhase, RoleType, PlayerPrivateState, RolePendingDecision, PendingAction } from '../types/game';
import { generateRoomCode, assignRoles, validateComposition } from '../utils/roles';
import { getNextNightSubPhase } from '../utils/gameLogic';
import { buildVoteUpdates } from '../utils/voteUpdates';
import { buildPendingDecisionUpdates } from '../utils/pendingDecision';
import {
  applyWitchConsumption,
  createDeathResolution,
  createRoleUseState,
  isActivePlayer,
  makeDeathEventId,
  observeAsLittleGirl,
  processDeathResolution,
  skipPendingAction as skipRulePendingAction,
  submitHunterShot as submitRuleHunterShot,
  submitSheriffSuccession,
  tallyWerewolfVotes,
  validateWitchAction,
  PENDING_ACTION_FALLBACK_MS,
  type ResolutionResult,
} from '../utils/gameRules';
import { GameContext, type GameContextType } from './gameContextType';
import { useAuth } from './AuthContext';
import { clearSessionHint, createSessionId, loadSessionHint, saveSessionHint } from '../services/session';
import { hasAuthority, requireAuthenticatedActor, validateRoleActor, type ActorContext } from '../services/identity';
import {
  ROOM_EXPIRATION_MS,
  ROOM_SCHEMA_VERSION,
  RESOLUTION_LEASE_MS,
  claimPendingFallback,
  claimPendingActionForActor,
  claimRoleDecisionFallback,
  resolveRoleDecision,
  claimDisconnectedHost,
  claimNewResolution,
  completeResolutionClaim,
  closeRoomAtomically,
  joinRoomAtomically,
  kickPlayerAtomically,
  registerPresence,
  reserveRoomCode,
  transferHostAtomically,
  type PresenceRegistration,
} from '../services/firebaseOperations';

/**
 * Internal state interface for the reducer.
 */
interface GameState {
  room: GameRoom | null;
  currentPlayer: Player | null;
  isLoading: boolean;
  error: string | null;
}

/**
 * Reducer actions types.
 */
type GameAction =
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'SET_ERROR'; payload: string | null }
  | { type: 'SET_ROOM'; payload: GameRoom | null }
  | { type: 'SET_PLAYER'; payload: Player | null }
  | { type: 'UPDATE_ROOM'; payload: GameRoom }
  | { type: 'LEAVE_ROOM' };

/**
 * Raw data structure for a player as stored in Firebase Realtime Database.
 * Needs to be mapped to the `Player` interface for use in the app.
 */
interface FirebasePlayerData {
  name: string;
  isAdmin: boolean;
  joinedAt: number;
  uid?: string;
  sessionId?: string;
  role?: RoleType;
  isAlive?: boolean;
  hasVoted?: boolean;
  votedFor?: string;
  loverId?: string;
  isSheriff?: boolean;
  presence?: Player['presence'];
  removal?: Player['removal'];
}

const initialState: GameState = {
  room: null,
  currentPlayer: null,
  isLoading: false,
  error: null,
};

/** Safety margin covering narrator audio before a role is woken; the host tightens it once the audio ends. */

/**
 * Reducer function to handle local state updates.
 */
function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'SET_LOADING':
      return { ...state, isLoading: action.payload };
    
    case 'SET_ERROR':
      return { ...state, error: action.payload };
    
    case 'SET_ROOM':
      return { ...state, room: action.payload };
    
    case 'SET_PLAYER':
      return { ...state, currentPlayer: action.payload };
    
    case 'UPDATE_ROOM':
      return { ...state, room: action.payload };
    
    case 'LEAVE_ROOM':
      clearSessionHint();
      return { ...initialState };
    
    default:
      return state;
  }
}

/**
 * GameProvider Component.
 * Wraps the application to provide global game state and actions via Context.
 * Manages Firebase listeners and synchronizes state.
 */
export function GameProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(gameReducer, initialState);
  const { user: contextUser } = useAuth();
  const user = contextUser ?? auth.currentUser;

  // Ref to store the unsubscribe function for the active Firebase listener
  const roomListenerRef = useRef<(() => void) | null>(null);
  const presenceDisconnectRef = useRef<PresenceRegistration | null>(null);
  const activeSessionIdRef = useRef<string | null>(null);

  /**
   * Sets up a real-time listener for a specific room code in Firebase.
   * This ensures the UI updates instantly when any data in the room changes.
   *
   * @param roomCode - The room code to listen to.
   * @param playerId - The ID of the current player (to extract their specific data).
   */
  const attachRoomListener = useCallback((roomCode: string, playerId: string) => {
    if (!roomCode || !playerId || !user) return;

    // Clean up existing listener if any
    if (roomListenerRef.current) {
      roomListenerRef.current();
    }

    const roomRef = ref(database, `rooms/${roomCode}`);

    // onValue triggers every time data at 'rooms/{roomCode}' changes
    const unsubscribe = onValue(roomRef, async (snapshot) => {
      const roomData = snapshot.val();

      if (roomData) {
        const publicPlayer = roomData.players?.[playerId] as FirebasePlayerData | undefined;
        if (!publicPlayer) {
          dispatch({ type: 'SET_ERROR', payload: 'Your player record no longer exists in this room.' });
          dispatch({ type: 'SET_ROOM', payload: null });
          dispatch({ type: 'SET_PLAYER', payload: null });
          clearSessionHint();
          return;
        }
        if (publicPlayer.uid && publicPlayer.uid !== user.uid) {
          dispatch({ type: 'SET_ERROR', payload: 'This restored player belongs to a different authenticated session.' });
          dispatch({ type: 'SET_ROOM', payload: null });
          dispatch({ type: 'SET_PLAYER', payload: null });
          clearSessionHint();
          return;
        }
        if (publicPlayer.removal && publicPlayer.removal.status !== 'active') {
          dispatch({ type: 'SET_ERROR', payload: publicPlayer.removal.reason || 'You were removed from this room.' });
          dispatch({ type: 'SET_ROOM', payload: null });
          dispatch({ type: 'SET_PLAYER', payload: null });
          clearSessionHint();
          return;
        }

        let privatePlayers: Record<string, PlayerPrivateState> = {};
        let privateGame: Record<string, unknown> = {};
        if ((roomData.schemaVersion ?? 1) >= ROOM_SCHEMA_VERSION) {
          const isAuthority = roomData.authority?.hostUid === user.uid || roomData.authority?.moderatorUid === user.uid;
          if (isAuthority) {
            const [playersSnapshot, gameSnapshot] = await Promise.all([
              get(ref(database, `roomPrivate/${roomCode}/players`)),
              get(ref(database, `roomPrivate/${roomCode}/game`)),
            ]);
            privatePlayers = playersSnapshot.val() || {};
            privateGame = gameSnapshot.val() || {};
          } else {
            const privateSnapshot = await get(ref(database, `roomPrivate/${roomCode}/players/${playerId}`));
            if (privateSnapshot.exists()) privatePlayers[playerId] = privateSnapshot.val();
          }
        }
        const ownPrivate = privatePlayers[playerId];
        const ownKnownRoles = ownPrivate?.knownRoles || ownPrivate?.seerDiscoveries || {};
        // Transform Firebase object structure (dictionary) into Array for React
        const playersArray = roomData.players
          ? Object.entries(roomData.players as Record<string, FirebasePlayerData>).map(([id, data]) => ({
              id,
              name: data.name,
              uid: data.uid,
              sessionId: data.sessionId ?? privatePlayers[id]?.sessionId,
              joinedAt: data.joinedAt,
              isCreator: data.isAdmin || false,
              isAlive: data.isAlive !== undefined ? data.isAlive : true,
              role: data.role ?? privatePlayers[id]?.role ?? ownKnownRoles[id],
              hasVoted: data.hasVoted || (id === playerId
                && ownPrivate?.nightActed?.gameInstanceId === roomData.gameInstanceId
                && ownPrivate?.nightActed?.phaseVersion === roomData.phaseVersion) || false,
              votedFor: data.votedFor,
              loverId: data.loverId ?? privatePlayers[id]?.loverId,
              isSheriff: data.isSheriff || false,
              presence: data.presence,
              removal: data.removal ?? { status: 'active' },
              knownRoles: id === playerId ? ownKnownRoles : undefined,
            }))
          : [];

        // Construct the GameRoom object from raw Firebase data
        const room: GameRoom = {
          id: roomData.id || roomCode,
          code: roomData.roomCode || roomCode,
          creatorId: roomData.adminId || roomData.creatorId,
          hostUid: roomData.hostUid,
          authority: roomData.authority,
          players: playersArray,
          configuration: roomData.settings || roomData.configuration || {
            werewolfCount: 1,
            enabledRoles: ['werewolf', 'villager', 'seer'],
            voteAssistance: true,
            narratorEnabled: false,
            revealRoleOnDeath: false,
            timers: {
              exile: 90,
              sheriff: 60,
              werewolves: 10,
              werewolvesFirstNight: 15,
              witch: 5,
              hunter: 10,
              cupid: 10,
              seer: 10,
            },
          },
          phase: roomData.status === 'lobby' ? 'waiting' : (roomData.phase || 'waiting'),
          nightSubPhase: roomData.nightSubPhase,
          votingType: roomData.votingType,
          round: roomData.round || 0,
          votes: roomData.votes ? Object.values(roomData.votes) : [],
          votingAttempt: roomData.votingAttempt || 0,
          witchHealUsed: roomData.witchHealUsed || false,
          witchKillUsed: roomData.witchKillUsed || false,
           witchKillTarget: roomData.witchKillTarget,
          witchAction: roomData.witchAction ?? privateGame.witchAction ?? ownPrivate?.witchAction,
          // The authoritative game copy (readable only by the host) wins over the role holder's mirror.
          roleUseState: ((): GameRoom['roleUseState'] => {
            const gameCopy = privateGame.roleUseState as Partial<GameRoom['roleUseState']> | undefined;
            const sources = [gameCopy, ownPrivate?.roleUseState, roomData.roleUseState];
            const pick = <K extends keyof GameRoom['roleUseState']>(key: K): GameRoom['roleUseState'][K] | undefined =>
              sources.map(source => source?.[key]).find(value => value !== undefined) as GameRoom['roleUseState'][K] | undefined;
            const base = createRoleUseState();
            return {
              ...base,
              witchHealUsed: pick('witchHealUsed') ?? roomData.witchHealUsed ?? false,
              witchPoisonUsed: pick('witchPoisonUsed') ?? roomData.witchKillUsed ?? false,
              hunterShots: pick('hunterShots') ?? {},
              littleGirlObservations: pick('littleGirlObservations') ?? {},
            };
          })(),
          activeResolution: roomData.activeResolution ? {
            ...roomData.activeResolution,
            events: roomData.activeResolution.events || [],
            processedEventIds: roomData.activeResolution.processedEventIds || [],
            completedActionIds: roomData.activeResolution.completedActionIds || [],
            pendingActions: roomData.activeResolution.pendingActions || [],
          } : undefined,
          pendingDecision: roomData.pendingDecision,
          cupidLinkedPlayers: roomData.cupidLinkedPlayers ?? privateGame.cupidLinkedPlayers,
          // P2-6: the kill target is private. The host reads the game copy; the Witch gets a per-night copy.
          nightKillTarget: roomData.nightKillTarget
            ?? (privateGame.nightKillTarget as string | undefined)
            ?? (ownPrivate?.nightVictim
              && ownPrivate.nightVictim.gameInstanceId === roomData.gameInstanceId
              && ownPrivate.nightVictim.round === roomData.round
              ? ownPrivate.nightVictim.victimId
              : undefined),
          lastKilledPlayer: roomData.lastKilledPlayer,
          lastNightDeaths: roomData.lastNightDeaths ?? [],
          lastExile: roomData.lastExile,
          revealedRoles: roomData.revealedRoles ?? {},
          winners: roomData.winners,
          victoryType: roomData.victoryType,
          winnerPlayerIds: roomData.winnerPlayerIds,
          createdAt: roomData.createdAt ? new Date(roomData.createdAt) : new Date(),
          updatedAt: roomData.updatedAt,
          expiresAt: roomData.expiresAt,
          closedAt: roomData.closedAt,
          closedReason: roomData.closedReason,
          schemaVersion: roomData.schemaVersion ?? 1,
          roomVersion: roomData.roomVersion ?? 0,
          phaseVersion: roomData.phaseVersion ?? 0,
          gameInstanceId: roomData.gameInstanceId,
          lifecycleStatus: roomData.lifecycleStatus ?? (roomData.status === 'lobby' ? 'open' : 'playing'),
        };

        dispatch({ type: 'SET_ROOM', payload: room });

        // Identify the current user within the players list
        const currentPlayer = playersArray.find(p => p.id === playerId);
        if (currentPlayer) {
          dispatch({ type: 'SET_PLAYER', payload: currentPlayer });
        }
      } else {
        // Room data doesn't exist (e.g., room deleted)
        dispatch({ type: 'SET_ROOM', payload: null });
        dispatch({ type: 'SET_PLAYER', payload: null });
        clearSessionHint();
      }
    });

    roomListenerRef.current = unsubscribe;
  }, [user]);

  const activateSession = useCallback(async (roomCode: string, playerId: string, sessionId: string) => {
    if (!user) throw new Error('Authentication is still initializing.');
    const playerSnapshot = await get(ref(database, `rooms/${roomCode}/players/${playerId}`));
    if (!playerSnapshot.exists()) throw new Error('Your saved player no longer exists.');
    const playerData = playerSnapshot.val() as FirebasePlayerData;
    if (!playerData.uid) throw new Error('This legacy room cannot be restored securely. Rejoin or create a new room.');
    if (playerData.uid !== user.uid) throw new Error('This saved player belongs to a different anonymous account.');
    const privateSnapshot = await get(ref(database, `roomPrivate/${roomCode}/players/${playerId}`));
    const privatePlayer = privateSnapshot.val() as PlayerPrivateState | null;
    if (!privatePlayer || privatePlayer.uid !== user.uid) throw new Error('Your private player session is unavailable.');
    if (privatePlayer.sessionId && privatePlayer.sessionId !== sessionId) throw new Error('This player is active in another browser session.');
    if (playerData.removal && playerData.removal.status !== 'active') throw new Error(playerData.removal.reason || 'This player was removed.');
    const roomSnapshot = await get(ref(database, `rooms/${roomCode}`));
    if (!roomSnapshot.exists()) throw new Error('The saved room no longer exists.');
    const roomData = roomSnapshot.val();
    if (roomData.schemaVersion !== ROOM_SCHEMA_VERSION) {
      throw new Error('This legacy room cannot be restored securely. Create a new room.');
    }
    if (roomData.expiresAt && roomData.expiresAt <= Date.now()) {
      throw new Error('This room expired. Create a new room to continue.');
    }
    if (roomData.lifecycleStatus === 'closed' || roomData.lifecycleStatus === 'expired' || roomData.lifecycleStatus === 'abandoned') {
      throw new Error(roomData.lifecycleStatus === 'closed' ? 'This room was closed.' : 'This room expired.');
    }
    activeSessionIdRef.current = sessionId;
    if (presenceDisconnectRef.current) await presenceDisconnectRef.current.cancel();
    presenceDisconnectRef.current = await registerPresence(roomCode, {
      uid: user.uid,
      playerId,
      sessionId,
      gameInstanceId: roomData.gameInstanceId,
      phaseVersion: roomData.phaseVersion,
    }, uuidv4());
    attachRoomListener(roomCode, playerId);
  }, [attachRoomListener, user]);

  useEffect(() => {
    const session = loadSessionHint();
    if (session && user) {
      dispatch({ type: 'SET_LOADING', payload: true });
      void activateSession(session.roomCode, session.playerId, session.sessionId)
        .catch(error => {
          clearSessionHint();
          dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Unable to restore the saved session.' });
        })
        .finally(() => dispatch({ type: 'SET_LOADING', payload: false }));
    }
    // Cleanup listener on unmount
    return () => {
      if (roomListenerRef.current) {
        roomListenerRef.current();
      }
      if (presenceDisconnectRef.current) void presenceDisconnectRef.current.cancel();
    };
  }, [activateSession, user]);

  /**
   * Creates a new game room.
   * 1. Generates a unique room code.
   * 2. Pushes the creator's player data.
   * 3. Sets initial room state in Firebase.
   */
  const createRoom = useCallback(async (playerName: string): Promise<string | null> => {
    if (!user) {
      dispatch({ type: 'SET_ERROR', payload: 'Authentication is still initializing.' });
      return null;
    }
    try {
      dispatch({ type: 'SET_LOADING', payload: true });
      dispatch({ type: 'SET_ERROR', payload: null });
      const playerPushRef = push(ref(database, 'playerIds'));
      const playerId = playerPushRef.key!;
      const sessionId = createSessionId();
      const now = Date.now();
      const player: FirebasePlayerData = {
        name: playerName,
        uid: user.uid,
        isAdmin: true,
        joinedAt: now,
        isAlive: true,
        removal: { status: 'active' },
        presence: { status: 'reconnecting', lastSeen: now },
      };

      const roomCode = await reserveRoomCode(code => ({
        schemaVersion: ROOM_SCHEMA_VERSION,
        roomVersion: 1,
        phaseVersion: 0,
        roomCode: code,
        status: 'lobby',
        lifecycleStatus: 'open',
        adminId: playerId,
        hostUid: user.uid,
        authority: { hostPlayerId: playerId, hostUid: user.uid },
        createdAt: now,
        updatedAt: now,
        expiresAt: now + ROOM_EXPIRATION_MS,
        players: { [playerId]: player },
        settings: {
          language: 'en',
          werewolfCount: 1,
          enabledRoles: ['werewolf', 'villager', 'seer'],
          voteAssistance: true,
          narratorEnabled: false,
          revealRoleOnDeath: false,
          timers: {
            exile: 90,
            sheriff: 60,
            werewolves: 10,
            werewolvesFirstNight: 15,
            witch: 5,
            hunter: 10,
            cupid: 10,
            seer: 10,
          },
        },
      }), generateRoomCode);

      await update(ref(database), {
        [`roomPrivate/${roomCode}/players/${playerId}`]: { uid: user.uid, sessionId },
        [`roomPrivate/${roomCode}/actorIndex/${user.uid}`]: playerId,
      });
      saveSessionHint({ playerId, roomCode, sessionId });
      await activateSession(roomCode, playerId, sessionId);
      dispatch({ type: 'SET_LOADING', payload: false });
      return roomCode;
    } catch (error) {
      console.error('Error creating room:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to create room' });
      dispatch({ type: 'SET_LOADING', payload: false });
      return null;
    }
  }, [activateSession, user]);

  /**
   * Joins an existing room.
   * 1. Validates room existence and 'lobby' status.
   * 2. Adds new player to the players list.
   */
  const joinRoom = useCallback(async (code: string, playerName: string): Promise<boolean> => {
    if (!user) {
      dispatch({ type: 'SET_ERROR', payload: 'Authentication is still initializing.' });
      return false;
    }
    try {
      dispatch({ type: 'SET_LOADING', payload: true });
      dispatch({ type: 'SET_ERROR', payload: null });
      const playerPushRef = push(ref(database, 'playerIds'));
      const playerId = playerPushRef.key!;
      const sessionId = createSessionId();
      const now = Date.now();
      await joinRoomAtomically(code, playerId, {
        name: playerName,
        uid: user.uid,
        isAdmin: false,
        joinedAt: now,
        isAlive: true,
        removal: { status: 'active' },
        presence: { status: 'reconnecting', lastSeen: now },
      });
      await update(ref(database), {
        [`roomPrivate/${code}/players/${playerId}`]: { uid: user.uid, sessionId },
        [`roomPrivate/${code}/actorIndex/${user.uid}`]: playerId,
      });
      saveSessionHint({ playerId, roomCode: code, sessionId });
      await activateSession(code, playerId, sessionId);
      dispatch({ type: 'SET_LOADING', payload: false });
      return true;
    } catch (error) {
      console.error('Error joining room:', error);
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Failed to join room' });
      dispatch({ type: 'SET_LOADING', payload: false });
      return false;
    }
  }, [activateSession, user]);

  /**
   * Reads room data once. Helper for pre-validation.
   */
  const getRoom = useCallback(async (code: string): Promise<GameRoom | null> => {
    try {
      const roomRef = ref(database, `rooms/${code}`);
      const snapshot = await get(roomRef);
      
      if (!snapshot.exists()) {
        return null;
      }
      
      const roomData = snapshot.val();
      
      const playersArray = roomData.players 
        ? Object.entries(roomData.players as Record<string, FirebasePlayerData>).map(([id, data]) => ({
             id,
             name: data.name,
             uid: data.uid,
             sessionId: data.sessionId,
             joinedAt: data.joinedAt,
             isCreator: data.isAdmin || false,
            isAlive: data.isAlive !== undefined ? data.isAlive : true,
            role: data.role,
            hasVoted: data.hasVoted || false,
            votedFor: data.votedFor,
            loverId: data.loverId,
             isSheriff: data.isSheriff || false,
             presence: data.presence,
             removal: data.removal ?? { status: 'active' },
          }))
        : [];
      
      return {
        id: roomData.id || code,
        code: roomData.roomCode || code,
        creatorId: roomData.adminId || roomData.creatorId,
        hostUid: roomData.hostUid,
        authority: roomData.authority,
        players: playersArray,
        configuration: roomData.settings || {
          werewolfCount: 1,
          enabledRoles: ['werewolf', 'villager', 'seer'],
          voteAssistance: true,
          narratorEnabled: false,
          revealRoleOnDeath: false,
          timers: {
            exile: 90,
            sheriff: 60,
            werewolves: 10,
            werewolvesFirstNight: 15,
            witch: 5,
            hunter: 10,
            cupid: 10,
            seer: 10,
          },
        },
        phase: roomData.status === 'lobby' ? 'waiting' : (roomData.phase || 'waiting'),
        nightSubPhase: roomData.nightSubPhase,
        round: roomData.round || 0,
        votes: roomData.votes ? Object.values(roomData.votes) : [],
        witchHealUsed: roomData.witchHealUsed || false,
        witchKillUsed: roomData.witchKillUsed || false,
        witchKillTarget: roomData.witchKillTarget,
        witchAction: roomData.witchAction,
        roleUseState: {
          ...createRoleUseState(),
          ...roomData.roleUseState,
          witchHealUsed: roomData.roleUseState?.witchHealUsed ?? roomData.witchHealUsed ?? false,
          witchPoisonUsed: roomData.roleUseState?.witchPoisonUsed ?? roomData.witchKillUsed ?? false,
          hunterShots: roomData.roleUseState?.hunterShots || {},
          littleGirlObservations: roomData.roleUseState?.littleGirlObservations || {},
        },
        activeResolution: roomData.activeResolution ? {
          ...roomData.activeResolution,
          events: roomData.activeResolution.events || [],
          processedEventIds: roomData.activeResolution.processedEventIds || [],
          completedActionIds: roomData.activeResolution.completedActionIds || [],
          pendingActions: roomData.activeResolution.pendingActions || [],
        } : undefined,
        pendingDecision: roomData.pendingDecision,
        cupidLinkedPlayers: roomData.cupidLinkedPlayers,
        nightKillTarget: roomData.nightKillTarget,
        lastKilledPlayer: roomData.lastKilledPlayer,
        lastNightDeaths: roomData.lastNightDeaths ?? [],
        lastExile: roomData.lastExile,
        revealedRoles: roomData.revealedRoles ?? {},
        winners: roomData.winners,
        victoryType: roomData.victoryType,
        winnerPlayerIds: roomData.winnerPlayerIds,
        createdAt: roomData.createdAt ? new Date(roomData.createdAt) : new Date(),
        updatedAt: roomData.updatedAt,
        expiresAt: roomData.expiresAt,
        closedAt: roomData.closedAt,
        closedReason: roomData.closedReason,
        schemaVersion: roomData.schemaVersion ?? 1,
        roomVersion: roomData.roomVersion ?? 0,
        phaseVersion: roomData.phaseVersion ?? 0,
        gameInstanceId: roomData.gameInstanceId,
        lifecycleStatus: roomData.lifecycleStatus ?? (roomData.status === 'lobby' ? 'open' : 'playing'),
      };
    } catch (error) {
      console.error('Error getting room:', error);
      return null;
    }
  }, []);

  const getActor = useCallback(() => requireAuthenticatedActor(
    user,
    state.currentPlayer,
    state.room,
    activeSessionIdRef.current,
  ), [state.currentPlayer, state.room, user]);

  /**
   * Updates game settings (e.g., number of werewolves) in Firebase.
   */
  const updateConfiguration = useCallback(async (config: Partial<GameConfiguration>) => {
    if (!state.room) return;
    
    try {
      const actor = getActor();
      if (!hasAuthority(actor, state.room)) throw new Error('Only the current host may change room settings.');
      const result = await runTransaction(ref(database, `rooms/${state.room.code}`), current => {
        if (!current || current.authority?.hostPlayerId !== actor.playerId || current.authority?.hostUid !== actor.uid) return;
        if (current.status !== 'lobby' || current.lifecycleStatus !== 'open') return;
        return {
          ...current,
          settings: { ...current.settings, ...config },
          updatedAt: Date.now(),
          roomVersion: (current.roomVersion ?? 0) + 1,
        };
      }, { applyLocally: false });
      if (!result.committed) throw new Error('Settings changed elsewhere or host authority was transferred.');
    } catch (error) {
      console.error('Error updating configuration:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to update configuration' });
    }
  }, [getActor, state.room]);

  /**
   * Initializes the game:
   * 1. Assigns roles randomly based on configuration.
   * 2. Sets status to 'playing'.
   * 3. Transitions to the first night phase.
   */
  const startGame = useCallback(async () => {
    if (!state.room) return;
    let transitionId: string | null = null;
    try {
      const actor = getActor();
      if (!hasAuthority(actor, state.room)) throw new Error('Only the current host may start the game.');
      transitionId = uuidv4();
      const claim = await runTransaction(ref(database, `rooms/${state.room.code}`), current => {
        if (!current || current.status !== 'lobby' || current.lifecycleStatus !== 'open') return;
        if (current.authority?.hostPlayerId !== actor.playerId || current.authority?.hostUid !== actor.uid) return;
        return { ...current, status: 'starting', lifecycleStatus: 'starting', startTransitionId: transitionId, updatedAt: Date.now() };
      }, { applyLocally: false });
      if (!claim.committed) throw new Error('The game was already started or host authority changed.');

      const claimedRoom = claim.snapshot.val();
      const startConfiguration = claimedRoom.settings as GameConfiguration;
      const narratorEnabled = startConfiguration.narratorEnabled;
      const adminId = claimedRoom.adminId as string;
      
      // If narrator is OFF, the admin is a non-playing moderator.
      const activePlayers = state.room.players.filter(isActivePlayer);
      const playerIds = narratorEnabled 
        ? activePlayers.map(p => p.id)
        : activePlayers.filter(p => p.id !== adminId).map(p => p.id);
      
      const compositionError = validateComposition(playerIds.length, startConfiguration);
      if (compositionError) throw new Error(compositionError);

      const roleAssignments = assignRoles(playerIds, {
        werewolfCount: startConfiguration.werewolfCount,
        enabledRoles: startConfiguration.enabledRoles,
      });
      
      // Batch update for all player roles
      const updates: Record<string, unknown> = {};
      const gameInstanceId = uuidv4();
      const newRoleUseState = createRoleUseState();
      const werewolfIds = [...roleAssignments.entries()].filter(([, role]) => role === 'werewolf').map(([id]) => id);
      const assignedPlayers = state.room.players.map(player => ({ ...player, role: roleAssignments.get(player.id) }));
      const nextPhaseVersion = (state.room.phaseVersion ?? 0) + 1;
      state.room.players.forEach(p => {
        const role = roleAssignments.get(p.id);
        if (role !== undefined) {
          updates[`rooms/${state.room!.code}/players/${p.id}/role`] = null;
          updates[`rooms/${state.room!.code}/players/${p.id}/isAlive`] = true;
          updates[`rooms/${state.room!.code}/players/${p.id}/hasVoted`] = false;
          updates[`rooms/${state.room!.code}/players/${p.id}/isSheriff`] = false;
          updates[`roomPrivate/${state.room!.code}/players/${p.id}/role`] = role;
          updates[`roomPrivate/${state.room!.code}/players/${p.id}/uid`] = p.uid;
          updates[`roomPrivate/${state.room!.code}/players/${p.id}/knownRoles`] = role === 'werewolf'
            ? Object.fromEntries(werewolfIds.map(id => [id, 'werewolf']))
            : { [p.id]: role };
          updates[`roomPrivate/${state.room!.code}/players/${p.id}/seerDiscoveries`] = {};
          updates[`roomPrivate/${state.room!.code}/players/${p.id}/roleUseState`] = role === 'witch' || role === 'hunter' || role === 'little_girl'
            ? newRoleUseState
            : null;
        } else if (p.id === adminId && !narratorEnabled) {
          // Admin becomes moderator
          updates[`rooms/${state.room!.code}/players/${p.id}/role`] = null;
          updates[`rooms/${state.room!.code}/players/${p.id}/isAlive`] = false;
          updates[`rooms/${state.room!.code}/players/${p.id}/hasVoted`] = false;
          updates[`rooms/${state.room!.code}/players/${p.id}/isSheriff`] = false;
          updates[`roomPrivate/${state.room!.code}/players/${p.id}/role`] = null;
        } else {
          console.error(`Player ${p.id} (${p.name}) was not assigned a role.`);
        }
      });
      
      // Set initial game state
      updates[`rooms/${state.room.code}/status`] = 'playing';
      updates[`rooms/${state.room.code}/lifecycleStatus`] = 'playing';
      updates[`rooms/${state.room.code}/phase`] = 'night';
      updates[`rooms/${state.room.code}/phaseVersion`] = nextPhaseVersion;
      updates[`rooms/${state.room.code}/gameInstanceId`] = gameInstanceId;
      updates[`rooms/${state.room.code}/startTransitionId`] = null;
      updates[`rooms/${state.room.code}/updatedAt`] = serverTimestamp();
      updates[`rooms/${state.room.code}/roomVersion`] = (state.room.roomVersion ?? 0) + 1;

      // Determine starting sub-phase
      // Use helper to handle logic including skip-werewolf logic if applicable at start
      // Note: getNextNightSubPhase(null, ...) handles the sequence start
      const { nextSubPhase } = getNextNightSubPhase(
        null,
        1,
        startConfiguration.enabledRoles,
        startConfiguration.werewolfCount
      );

      updates[`rooms/${state.room.code}/nightSubPhase`] = nextSubPhase;
      Object.assign(updates, buildPendingDecisionUpdates(state.room.code,
        nextSubPhase,
        assignedPlayers,
        startConfiguration,
        gameInstanceId,
        nextPhaseVersion,
      ));
      updates[`rooms/${state.room.code}/round`] = 1;
      updates[`rooms/${state.room.code}/roleUseState`] = null;
      updates[`roomPrivate/${state.room.code}/game/roleUseState`] = newRoleUseState;
      updates[`roomPrivate/${state.room.code}/game/gameInstanceId`] = gameInstanceId;
      if (!narratorEnabled) {
        updates[`rooms/${state.room.code}/authority/moderatorPlayerId`] = adminId;
        updates[`rooms/${state.room.code}/authority/moderatorUid`] = actor.uid;
      }
      updates[`rooms/${state.room.code}/activeResolution`] = null;
      updates[`rooms/${state.room.code}/witchAction`] = null;
      updates[`rooms/${state.room.code}/victoryType`] = null;
      updates[`rooms/${state.room.code}/winnerPlayerIds`] = null;
      
      await update(ref(database), updates);
    } catch (error) {
      if (transitionId && state.room && user) {
        await runTransaction(ref(database, `rooms/${state.room.code}`), current => {
          if (!current || current.startTransitionId !== transitionId || current.authority?.hostUid !== user.uid) return;
          return { ...current, status: 'lobby', lifecycleStatus: 'open', startTransitionId: null };
        }, { applyLocally: false }).catch(() => undefined);
      }
      console.error('Error starting game:', error);
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Failed to start game' });
    }
  }, [getActor, state.room, user]);

  /**
   * Handles transitions between Day, Night, and Voting phases.
   * Also resets voting data when entering the voting phase.
   */
  const changePhase = useCallback(async (phase: GamePhase, forceVotingType?: 'sheriff' | 'exile') => {
    if (!state.room) return;
    let transitionId: string | null = null;
    try {
      const actor = getActor();
      if (!hasAuthority(actor, state.room)) throw new Error('Only the current host may advance the game.');
      transitionId = uuidv4();
      const claim = await runTransaction(ref(database, `rooms/${state.room.code}/phaseTransition`), current => {
        // A claim whose lease has lapsed (crashed tab) can be taken over.
        const leaseEnd = current?.leaseExpiresAt ?? ((current?.claimedAt ?? 0) + RESOLUTION_LEASE_MS);
        if (current && current.status === 'claimed' && Date.now() < leaseEnd) return;
        return {
          id: transitionId,
          status: 'claimed',
          ownerUid: actor.uid,
          ownerPlayerId: actor.playerId,
          expectedPhase: state.room?.phase,
          expectedPhaseVersion: state.room?.phaseVersion ?? 0,
          targetPhase: phase,
          claimedAt: Date.now(),
          leaseExpiresAt: Date.now() + RESOLUTION_LEASE_MS,
        };
      }, { applyLocally: false });
      if (!claim.committed) throw new Error('Another client is already advancing this phase.');
      const fresh = await get(ref(database, `rooms/${state.room.code}`));
      const freshRoom = fresh.val();
      if (!freshRoom || freshRoom.phase !== state.room.phase || (freshRoom.phaseVersion ?? 0) !== (state.room.phaseVersion ?? 0)
        || freshRoom.authority?.hostUid !== actor.uid || freshRoom.authority?.hostPlayerId !== actor.playerId) {
        throw new Error('The phase changed before this transition could be applied.');
      }
      const updates: Record<string, unknown> = {};
      // Increment round only when night starts
      const newRound = phase === 'night' ? state.room.round + 1 : state.room.round;
      const roomCode = state.room.code;
      
      updates[`rooms/${roomCode}/phase`] = phase;
      updates[`rooms/${roomCode}/round`] = newRound;
      updates[`rooms/${roomCode}/phaseVersion`] = (state.room.phaseVersion ?? 0) + 1;
      updates[`rooms/${roomCode}/phaseTransition`] = null;
      updates[`rooms/${roomCode}/updatedAt`] = serverTimestamp();

      // Determine voting type if entering Day
      if (phase === 'day') {
        updates[`rooms/${roomCode}/pendingDecision`] = null;
        if (forceVotingType) {
          updates[`rooms/${roomCode}/votingType`] = forceVotingType;
        } else {
          // The first Sheriff is elected once. Later deaths use direct succession.
          if (state.room.round === 1 && state.room.configuration.enabledRoles.includes('sheriff')) {
            updates[`rooms/${roomCode}/votingType`] = 'sheriff';
          } else {
            updates[`rooms/${roomCode}/votingType`] = 'exile';
          }
        }
      } else if (phase === 'night') {
        // Reset voting type for night (though not used)
        updates[`rooms/${roomCode}/votingType`] = null;
      }
      
      if (phase === 'voting') {
        // Handle Voting Logic:
        // If we transition to 'voting' while ALREADY in 'voting', it implies a Tie/Revote.
        const currentAttempt = state.room.phase === 'voting' ? (state.room.votingAttempt || 0) : 0;
        const nextAttempt = state.room.phase === 'voting' ? currentAttempt + 1 : 0;

        updates[`rooms/${roomCode}/votingAttempt`] = nextAttempt;
        updates[`rooms/${roomCode}/votes`] = []; // Clear previous votes

        // Reset player vote status
        state.room.players.forEach(p => {
          updates[`rooms/${roomCode}/players/${p.id}/hasVoted`] = false;
          updates[`rooms/${roomCode}/players/${p.id}/votedFor`] = null;
        });
      } else if (phase === 'night') {
        // Initialize night phase
        const { nextSubPhase } = getNextNightSubPhase(
          null,
          newRound,
          state.room.configuration.enabledRoles,
          state.room.configuration.werewolfCount
        );
        updates[`rooms/${roomCode}/nightSubPhase`] = nextSubPhase;
        Object.assign(updates, buildPendingDecisionUpdates(roomCode,
          nextSubPhase,
          state.room.players,
          state.room.configuration,
          state.room.gameInstanceId!,
          (state.room.phaseVersion ?? 0) + 1,
        ));

        // Reset votes for night
        state.room.players.forEach(p => {
          updates[`rooms/${roomCode}/players/${p.id}/hasVoted`] = false;
          updates[`rooms/${roomCode}/players/${p.id}/votedFor`] = null;
        });

        // Also reset voting attempts when entering night
        updates[`rooms/${roomCode}/votingAttempt`] = 0;
      } else {
        // Reset voting attempts when leaving voting phase
        updates[`rooms/${roomCode}/votingAttempt`] = 0;
      }
      
      await update(ref(database), updates);
    } catch (error) {
      if (transitionId && state.room) {
        await runTransaction(ref(database, `rooms/${state.room.code}/phaseTransition`), current => current?.id === transitionId ? null : undefined)
          .catch(() => undefined);
      }
      console.error('Error changing phase:', error);
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Failed to change phase' });
    }
  }, [getActor, state.room]);

  /**
   * Sets the sheriff for the game.
   * Clears previous sheriff status and sets it for the target player.
   */
  const setSheriff = useCallback(async (playerId: string) => {
    if (!state.room) return;

    try {
      const actor = getActor();
      if (!hasAuthority(actor, state.room)) throw new Error('Only the current host may finalize the Sheriff election.');
      const updates: Record<string, unknown> = {};

      // Clear sheriff status from all players
      state.room.players.forEach(p => {
        updates[`rooms/${state.room!.code}/players/${p.id}/isSheriff`] = (p.id === playerId);
      });

      await update(ref(database), updates);
    } catch (error) {
      console.error('Error setting sheriff:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to set sheriff' });
    }
  }, [getActor, state.room]);

  const persistResolutionResult = useCallback(async (result: ResolutionResult) => {
    if (!state.room || !state.currentPlayer) return;
    getActor(); // throws unless authenticated
    const roomCode = state.room.code;
    const updates: Record<string, unknown> = {};
    result.players.forEach(player => {
      updates[`rooms/${roomCode}/players/${player.id}/isAlive`] = player.isAlive;
      updates[`rooms/${roomCode}/players/${player.id}/isSheriff`] = player.isSheriff || false;
    });
    if ((state.room.schemaVersion ?? 1) >= ROOM_SCHEMA_VERSION) {
      updates[`roomPrivate/${roomCode}/game/roleUseState`] = result.roleUseState;
      // `roomPrivate/game/roleUseState` is the single authoritative copy. Mirror it only into the
      // private records of the role holders that read it, never into the acting host's own record.
      result.players
        .filter(player => player.role === 'witch' || player.role === 'hunter' || player.role === 'little_girl')
        .forEach(player => {
          updates[`roomPrivate/${roomCode}/players/${player.id}/roleUseState`] = result.roleUseState;
        });
      updates[`rooms/${roomCode}/roleUseState`] = null;
      updates[`rooms/${roomCode}/witchHealUsed`] = null;
      updates[`rooms/${roomCode}/witchKillUsed`] = null;
    } else {
      updates[`rooms/${roomCode}/roleUseState`] = result.roleUseState;
      updates[`rooms/${roomCode}/witchHealUsed`] = result.roleUseState.witchHealUsed;
      updates[`rooms/${roomCode}/witchKillUsed`] = result.roleUseState.witchPoisonUsed;
    }
    updates[`rooms/${roomCode}/updatedAt`] = serverTimestamp();

    const lastDeath = [...result.resolution.events]
      .reverse()
      .find(event => !result.players.find(player => player.id === event.playerId)?.isAlive);
    if (lastDeath) updates[`rooms/${roomCode}/lastKilledPlayer`] = lastDeath.playerId;

    const deadIds = new Set(result.players.filter(player => !player.isAlive).map(player => player.id));
    // P1-8b: publish roles of the dead when the room reveals roles on death.
    if (state.room.configuration.revealRoleOnDeath) {
      result.players.forEach(player => {
        if (!player.isAlive && player.role) updates[`rooms/${roomCode}/revealedRoles/${player.id}`] = player.role;
      });
    }
    // P2-1: every finished night resolution overwrites the list (null when nobody died).
    if (result.resolution.status !== 'pending' && result.resolution.id.includes(':night:')) {
      const nightDeaths = [...new Set(result.resolution.events.map(event => event.playerId))].filter(id => deadIds.has(id));
      updates[`rooms/${roomCode}/lastNightDeaths`] = nightDeaths.length > 0 ? nightDeaths : null;
    }
    // P2-2: a dedicated exile marker so the animation does not depend on the phase.
    const exileEvent = result.resolution.events.find(event => event.cause === 'exile' && deadIds.has(event.playerId));
    if (exileEvent) updates[`rooms/${roomCode}/lastExile`] = { playerId: exileEvent.playerId, round: state.room.round };

    if (result.resolution.status === 'pending') {
      updates[`rooms/${roomCode}/activeResolution`] = {
        ...result.resolution,
        pendingActions: result.resolution.pendingActions.map(action => ({
          ...action,
          createdAt: action.createdAt || Date.now(),
          deadlineAt: action.deadlineAt || Date.now() + PENDING_ACTION_FALLBACK_MS,
          status: action.status || 'waiting',
          fallbackAuthority: action.fallbackAuthority || 'host_or_moderator',
          gameInstanceId: state.room?.gameInstanceId,
        })),
        gameInstanceId: state.room.gameInstanceId,
      };
    } else {
      updates[`rooms/${roomCode}/activeResolution`] = null;
      if (result.victory) {
        updates[`rooms/${roomCode}/phase`] = 'finished';
        updates[`rooms/${roomCode}/lifecycleStatus`] = 'finished';
        updates[`rooms/${roomCode}/finishedAt`] = Date.now();
        updates[`rooms/${roomCode}/phaseVersion`] = (state.room.phaseVersion ?? 0) + 1;
        updates[`rooms/${roomCode}/winners`] = result.victory.type;
        updates[`rooms/${roomCode}/victoryType`] = result.victory.type;
        updates[`rooms/${roomCode}/winnerPlayerIds`] = result.victory.winnerPlayerIds;
        // Reveal every role once the game is over so all players see the real final standings.
        result.players.forEach(player => {
          if (player.role) updates[`rooms/${roomCode}/revealedRoles/${player.id}`] = player.role;
        });
      } else if (result.resolution.nextPhase !== state.room.phase) {
        updates[`rooms/${roomCode}/phase`] = result.resolution.nextPhase;
        if (result.resolution.nextPhase === 'day') {
          updates[`rooms/${roomCode}/votingType`] = state.room.round === 1 && state.room.configuration.enabledRoles.includes('sheriff') ? 'sheriff' : 'exile';
          updates[`rooms/${roomCode}/nightKillTarget`] = null;
          updates[`roomPrivate/${roomCode}/game/nightKillTarget`] = null;
          updates[`rooms/${roomCode}/witchAction`] = null;
          updates[`roomPrivate/${roomCode}/game/witchAction`] = null;
          state.room.players.filter(player => player.role === 'witch').forEach(witch => {
            updates[`roomPrivate/${roomCode}/players/${witch.id}/witchAction`] = null;
          });
        } else if (result.resolution.nextPhase === 'night') {
          const nextRound = state.room.round + 1;
          const { nextSubPhase } = getNextNightSubPhase(
            null,
            nextRound,
            state.room.configuration.enabledRoles,
            state.room.configuration.werewolfCount,
          );
          updates[`rooms/${roomCode}/round`] = nextRound;
          updates[`rooms/${roomCode}/nightSubPhase`] = nextSubPhase;
          const nextPhaseVersion = (state.room.phaseVersion ?? 0) + 1;
          updates[`rooms/${roomCode}/phaseVersion`] = nextPhaseVersion;
          Object.assign(updates, buildPendingDecisionUpdates(roomCode,
            nextSubPhase,
            result.players,
            state.room.configuration,
            state.room.gameInstanceId!,
            nextPhaseVersion,
          ));
          updates[`rooms/${roomCode}/nightKillTarget`] = null;
          updates[`roomPrivate/${roomCode}/game/nightKillTarget`] = null;
          updates[`rooms/${roomCode}/witchAction`] = null;
          updates[`roomPrivate/${roomCode}/game/witchAction`] = null;
          updates[`rooms/${roomCode}/votingType`] = null;
          updates[`rooms/${roomCode}/votes`] = [];
          updates[`rooms/${roomCode}/votingAttempt`] = 0;
          result.players.forEach(player => {
            updates[`rooms/${roomCode}/players/${player.id}/hasVoted`] = false;
            updates[`rooms/${roomCode}/players/${player.id}/votedFor`] = null;
          });
        }
      }
    }
    await update(ref(database), updates);
  }, [getActor, state.currentPlayer, state.room]);

  /** Starts the centralized, idempotent death/trigger pipeline. */
  const killPlayer = useCallback(async (
    playerId: string,
    cause: DeathCause = 'role_action',
    nextPhase?: GamePhase,
  ) => {
    if (!state.room) return;
    try {
      const actor = getActor();
      if (!hasAuthority(actor, state.room)) throw new Error('Only the current host may resolve a death.');
      const resolutionId = `${state.room.gameInstanceId}:${cause}:${state.room.round}:${playerId}`;
      const resolutionNow = Date.now();
      await claimNewResolution(state.room.code, actor, resolutionId, resolutionNow);
      const event: DeathEvent = {
        id: makeDeathEventId(resolutionId, cause, playerId),
        playerId,
        cause,
      };
      const resolution = createDeathResolution(
        resolutionId,
        [event],
        nextPhase ?? state.room.phase,
      );
      resolution.gameInstanceId = state.room.gameInstanceId;
      resolution.ownerPlayerId = actor.playerId;
      resolution.ownerUid = actor.uid;
      resolution.claimedAt = resolutionNow;
      resolution.lastProgressAt = resolutionNow;
      resolution.leaseExpiresAt = resolutionNow + RESOLUTION_LEASE_MS;
      resolution.attempt = 1;
      const result = processDeathResolution(
        state.room.players,
        resolution,
        state.room.roleUseState,
      );
      await persistResolutionResult(result);
      await completeResolutionClaim(state.room.code, actor, resolutionId, Date.now());
    } catch (error) {
      console.error('Error resolving player death:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to resolve player death' });
    }
  }, [getActor, state.room, persistResolutionResult]);

  /**
   * Advances the night sub-phase or transitions to Day if night ends.
   */
  const advanceNightStage = useCallback(async () => {
    if (!state.room || state.room.phase !== 'night' || state.room.activeResolution?.status === 'pending') return;
    let coordinator: ActorContext;
    try {
      coordinator = getActor();
      if (!hasAuthority(coordinator, state.room)) throw new Error('Only the current host may advance the night.');
      const decisionSnapshot = await get(ref(database, `rooms/${state.room.code}/pendingDecision`));
      const pendingDecision = decisionSnapshot.val() as RolePendingDecision | null;
      if (pendingDecision && pendingDecision.status !== 'resolved' && pendingDecision.status !== 'fallback_claimed') {
        if (Date.now() < pendingDecision.deadlineAt) {
          throw new Error('The current role decision is still waiting for its eligible player.');
        }
        await claimRoleDecisionFallback(state.room.code, coordinator, Date.now());
      }
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Unable to advance the night.' });
      return;
    }

    const { nextSubPhase, isEnd } = getNextNightSubPhase(
      state.room.nightSubPhase,
      state.room.round,
      state.room.configuration.enabledRoles,
      state.room.configuration.werewolfCount
    );

    // Calculate Night Kill Target (Werewolves Vote)
    // We do this when transitioning OUT of the 'werewolves' phase.
    let calculatedKillTarget: string | null = null;

    if (state.room.nightSubPhase === 'werewolves') {
      // The werewolves' live votes are private (`roomPrivate/.../wolfVotes`). One vote per wolf,
      // changeable until the sub-phase ends; a tie is decided at random.
      let wolfVotes: Record<string, string> = {};
      try {
        const snapshot = await get(ref(database, `roomPrivate/${state.room.code}/wolfVotes/${state.room.gameInstanceId}/${state.room.round}`));
        const raw = (snapshot.val() ?? {}) as Record<string, { targetId?: string }>;
        wolfVotes = Object.fromEntries(
          Object.entries(raw).filter(([, vote]) => typeof vote?.targetId === 'string').map(([voterId, vote]) => [voterId, vote.targetId as string]),
        );
      } catch (error) {
        dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Unable to read the werewolf votes.' });
        return;
      }
      calculatedKillTarget = tallyWerewolfVotes(wolfVotes, state.room.players).targetId;
    }

    // Determine the final victim for this night
    // If we just calculated a target, use it. Otherwise use existing (e.g. from Witch phase logic if implemented later)
    const victimId = calculatedKillTarget || state.room.nightKillTarget;

    const updates: Record<string, unknown> = {};
    if (calculatedKillTarget !== null) {
      // Never published in `rooms/`: host copy plus a per-night copy for the Witch only.
      updates[`roomPrivate/${state.room.code}/game/nightKillTarget`] = calculatedKillTarget;
      state.room.players.filter(player => player.role === 'witch').forEach(witch => {
        updates[`roomPrivate/${state.room!.code}/players/${witch.id}/nightVictim`] = {
          gameInstanceId: state.room!.gameInstanceId,
          round: state.room!.round,
          victimId: calculatedKillTarget,
        };
      });
    }

    if (isEnd) {
      await set(ref(database, `rooms/${state.room.code}/pendingDecision`), null);
      const resolutionId = `${state.room.gameInstanceId}:night:${state.room.round}`;
      const resolutionNow = Date.now();
      // Only a Witch action recorded for this exact night may affect its resolution.
      const nightWitchAction = state.room.witchAction
        && state.room.witchAction.round === state.room.round
        && (!state.room.witchAction.gameInstanceId || state.room.witchAction.gameInstanceId === state.room.gameInstanceId)
        ? state.room.witchAction
        : undefined;
      try {
        await claimNewResolution(state.room.code, coordinator, resolutionId, resolutionNow);
      } catch (error) {
        dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Unable to resolve the night.' });
        return;
      }
      const events: DeathEvent[] = [];
      if (victimId) {
        events.push({
          id: makeDeathEventId(resolutionId, 'werewolf_attack', victimId),
          playerId: victimId,
          cause: 'werewolf_attack',
        });
      }
      if (nightWitchAction?.poisonTargetId) {
        events.push({
          id: makeDeathEventId(
            resolutionId,
            'witch_poison',
            nightWitchAction.poisonTargetId,
            nightWitchAction.actorId,
          ),
          playerId: nightWitchAction.poisonTargetId,
          cause: 'witch_poison',
          sourcePlayerId: nightWitchAction.actorId,
        });
      }
      // A Little Girl caught peeking tonight dies with the other victims.
      try {
        const caught = (await get(ref(database, `roomPrivate/${state.room.code}/game/littleGirlCaught`))).val() as
          { gameInstanceId?: string; round?: number; playerId?: string } | null;
        if (caught?.playerId && caught.gameInstanceId === state.room.gameInstanceId && caught.round === state.room.round
          && state.room.players.some(player => player.id === caught.playerId && player.isAlive)) {
          events.push({
            id: makeDeathEventId(resolutionId, 'werewolf_attack', caught.playerId),
            playerId: caught.playerId,
            cause: 'werewolf_attack',
          });
        }
      } catch (error) {
        console.error('Could not read the Little Girl catch record:', error);
      }
      const resolution = createDeathResolution(resolutionId, events, 'day');
      resolution.gameInstanceId = state.room.gameInstanceId;
      resolution.ownerPlayerId = coordinator.playerId;
      resolution.ownerUid = coordinator.uid;
      resolution.claimedAt = resolutionNow;
      resolution.lastProgressAt = resolutionNow;
      resolution.leaseExpiresAt = resolutionNow + RESOLUTION_LEASE_MS;
      resolution.attempt = 1;
      const result = processDeathResolution(
        state.room.players,
        resolution,
        state.room.roleUseState,
        nightWitchAction?.heal ? victimId ?? undefined : undefined,
      );
      await persistResolutionResult(result);
      await completeResolutionClaim(state.room.code, coordinator, resolutionId, Date.now());
    } else {
      // Advance Sub-phase
      updates[`rooms/${state.room.code}/nightSubPhase`] = nextSubPhase;
      const nextPhaseVersion = (state.room.phaseVersion ?? 0) + 1;
      updates[`rooms/${state.room.code}/phaseVersion`] = nextPhaseVersion;
      Object.assign(updates, buildPendingDecisionUpdates(state.room.code,
        nextSubPhase,
        state.room.players,
        state.room.configuration,
        state.room.gameInstanceId!,
        nextPhaseVersion,
      ));
      updates[`rooms/${state.room.code}/updatedAt`] = serverTimestamp();

      // Reset player vote status for the new sub-phase (so next role can act)
      state.room.players.forEach(p => {
        updates[`rooms/${state.room!.code}/players/${p.id}/hasVoted`] = false;
        updates[`rooms/${state.room!.code}/players/${p.id}/votedFor`] = null;
      });

      await update(ref(database), updates);
    }
  }, [getActor, state.room, persistResolutionResult]);

  /**
   * Updates the night sub-phase (e.g., used by the moderator or automated logic to wake specific roles).
   */
  const setNightSubPhase = useCallback(async (subPhase: NightSubPhase) => {
    if (!state.room) return;
    
    try {
      const actor = getActor();
      if (!hasAuthority(actor, state.room)) throw new Error('Only the current host may set the night stage.');
      const decisionSnapshot = await get(ref(database, `rooms/${state.room.code}/pendingDecision`));
      const pendingDecision = decisionSnapshot.val() as RolePendingDecision | null;
      if (pendingDecision && pendingDecision.status !== 'resolved' && pendingDecision.status !== 'fallback_claimed') {
        if (Date.now() < pendingDecision.deadlineAt) throw new Error('The current role decision is still pending.');
        await claimRoleDecisionFallback(state.room.code, actor, Date.now());
      }
      const nextPhaseVersion = (state.room.phaseVersion ?? 0) + 1;
      await update(ref(database), {
        [`rooms/${state.room.code}/nightSubPhase`]: subPhase,
        [`rooms/${state.room.code}/phaseVersion`]: nextPhaseVersion,
        ...buildPendingDecisionUpdates(
          state.room.code,
          subPhase,
          state.room.players,
          state.room.configuration,
          state.room.gameInstanceId!,
          nextPhaseVersion,
        ),
        [`rooms/${state.room.code}/updatedAt`]: serverTimestamp(),
      });
    } catch (error) {
      console.error('Error setting night subphase:', error);
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Failed to set night subphase' });
    }
  }, [getActor, state.room]);

  /**
   * Submits a vote (Day) or Action (Night) to Firebase.
   */
  const submitVote = useCallback(async (targetId: string) => {
    if (!state.currentPlayer || !state.room) return;
    if ((!state.currentPlayer.isAlive && !state.currentPlayer.isCreator) || state.currentPlayer.hasVoted) {
      dispatch({ type: 'SET_ERROR', payload: 'This action was already submitted or is no longer valid' });
      return;
    }
    if (!state.room.players.some(player => player.id === targetId && player.isAlive)) {
      dispatch({ type: 'SET_ERROR', payload: 'Choose a living target' });
      return;
    }
    
    try {
      const actor = getActor();
      if (actor.gameInstanceId !== state.room.gameInstanceId || actor.phaseVersion !== state.room.phaseVersion) {
        throw new Error('The game advanced before this action was submitted.');
      }
      if (state.room.phase === 'night') {
        // Werewolf votes go through submitWerewolfVote (live, changeable, visible to the pack).
        const allowedRole = state.room.nightSubPhase === 'seer' ? 'seer'
            : state.room.nightSubPhase === 'cupid' ? 'cupid' : null;
        if (!allowedRole || state.currentPlayer.role !== allowedRole) throw new Error('Your role is not eligible during this night stage.');
      } else if (state.room.phase !== 'voting') {
        throw new Error('Voting is not open in the current phase.');
      }
      const vote: Vote = {
        voterId: state.currentPlayer.id,
        targetId,
        phase: state.room.phase === 'voting' ? 'day' : 'night',
        round: state.room.round,
      };
      const actionId = `${state.room.gameInstanceId}:${state.room.phaseVersion}:${state.room.nightSubPhase ?? state.room.votingType ?? state.room.phase}:${actor.playerId}`;
      const actionResult = await runTransaction(ref(database, `roomActions/${state.room.code}/${state.room.gameInstanceId}/${actionId}`), current => {
        if (current) return;
        return {
          ...vote,
          id: actionId,
          actorPlayerId: actor.playerId,
          actorUid: actor.uid,
          sessionId: actor.sessionId,
          gameInstanceId: actor.gameInstanceId,
          phaseVersion: actor.phaseVersion,
          resolutionId: state.room?.activeResolution?.id ?? null,
          submittedAt: Date.now(),
        };
      }, { applyLocally: false });
      if (!actionResult.committed) throw new Error('This action was already submitted.');
      
      const updates = buildVoteUpdates({
        code: state.room.code,
        playerId: state.currentPlayer.id,
        actorUid: actor.uid,
        gameInstanceId: actor.gameInstanceId,
        phaseVersion: actor.phaseVersion,
        targetId,
        vote,
        actionId,
        voteKey: push(ref(database, `rooms/${state.room.code}/votes`)).key!,
      }, serverTimestamp());

      await update(ref(database), updates);
    } catch (error) {
      console.error('Error submitting vote:', error);
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Failed to submit vote' });
    }
  }, [getActor, state.currentPlayer, state.room]);

  /**
   * A werewolf casts or changes their night vote. Votes are private to the pack (and the host/moderator)
   * so wolves can coordinate and avoid ties; the latest vote of each wolf is the one that counts.
   */
  const submitWerewolfVote = useCallback(async (targetId: string) => {
    if (!state.currentPlayer || !state.room) return;
    try {
      const actor = getActor();
      validateRoleActor(actor, state.currentPlayer, state.room, 'werewolf', { phase: 'night', nightSubPhase: 'werewolves' });
      if (!state.room.players.some(player => player.id === targetId && player.isAlive)) throw new Error('Choose a living target');
      if (state.room.players.some(player => player.id === targetId && player.role === 'werewolf')) throw new Error('Werewolves cannot target their own pack.');
      await update(ref(database), {
        [`roomPrivate/${state.room.code}/wolfVotes/${state.room.gameInstanceId}/${state.room.round}/${actor.playerId}`]: {
          targetId,
          actorUid: actor.uid,
          gameInstanceId: actor.gameInstanceId,
          round: state.room.round,
          phaseVersion: actor.phaseVersion,
          votedAt: Date.now(),
        },
        [`rooms/${state.room.code}/updatedAt`]: serverTimestamp(),
      });
    } catch (error) {
      console.error('Error submitting werewolf vote:', error);
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Failed to submit vote' });
    }
  }, [getActor, state.currentPlayer, state.room]);

  // Live view of the pack's votes for werewolves (and the host/moderator).
  const [werewolfVotes, setWerewolfVotes] = useState<Record<string, string>>({});
  const wolfRoom = state.room;
  const canSeeWolfVotes = Boolean(wolfRoom && state.currentPlayer
    && (state.currentPlayer.role === 'werewolf' || state.currentPlayer.isCreator));
  const wolfVoteCode = wolfRoom?.code;
  const wolfVoteGame = wolfRoom?.gameInstanceId;
  const wolfVoteRound = wolfRoom?.round;
  const wolfVoteActive = wolfRoom?.phase === 'night' && wolfRoom.nightSubPhase === 'werewolves';
  useEffect(() => {
    if (!canSeeWolfVotes || !wolfVoteActive || !wolfVoteCode || !wolfVoteGame) {
      setWerewolfVotes({});
      return;
    }
    return onValue(ref(database, `roomPrivate/${wolfVoteCode}/wolfVotes/${wolfVoteGame}/${wolfVoteRound}`), snapshot => {
      const raw = (snapshot.val() ?? {}) as Record<string, { targetId?: string }>;
      setWerewolfVotes(Object.fromEntries(
        Object.entries(raw).filter(([, vote]) => typeof vote?.targetId === 'string').map(([voterId, vote]) => [voterId, vote.targetId as string]),
      ));
    }, () => setWerewolfVotes({}));
  }, [canSeeWolfVotes, wolfVoteActive, wolfVoteCode, wolfVoteGame, wolfVoteRound]);

  const inspectAsSeer = useCallback(async (targetId: string): Promise<string | null> => {
    if (!state.room || !state.currentPlayer) return null;
    try {
      const actor = getActor();
      validateRoleActor(actor, state.currentPlayer, state.room, 'seer', { phase: 'night', nightSubPhase: 'seer' });
      if (!state.room.players.some(player => player.id === targetId && player.isAlive && player.id !== actor.playerId)) {
        throw new Error('Choose another living player to inspect.');
      }
      const actionId = `seer:${state.room.gameInstanceId}:${state.room.round}:${actor.playerId}`;
      await resolveRoleDecision(state.room.code, actor, 'seer', Date.now());
      const actionRef = ref(database, `roomPrivate/${state.room.code}/seerRequests/${state.room.gameInstanceId}/${state.room.round}/${actor.uid}`);
      const claim = await runTransaction(actionRef, current => current ? undefined : {
        id: actionId,
        actorPlayerId: actor.playerId,
        actorUid: actor.uid,
        targetPlayerId: targetId,
        round: state.room!.round,
        gameInstanceId: actor.gameInstanceId,
        phaseVersion: actor.phaseVersion,
        submittedAt: Date.now(),
      }, { applyLocally: false });
      if (!claim.committed) throw new Error('The Seer inspection was already submitted this round.');
      const roleSnapshot = await get(ref(database, `roomPrivate/${state.room.code}/players/${targetId}/role`));
      if (!roleSnapshot.exists()) throw new Error('The inspected role is unavailable.');
      const role = roleSnapshot.val() as RoleType;
      await update(ref(database), {
        [`roomPrivate/${state.room.code}/players/${actor.playerId}/seerDiscoveries/${targetId}`]: role,
        [`roomPrivate/${state.room.code}/players/${actor.playerId}/knownRoles/${targetId}`]: role,
        [`rooms/${state.room.code}/updatedAt`]: serverTimestamp(),
      });
      await submitVote(targetId);
      return role;
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'The Seer inspection failed.' });
      return null;
    }
  }, [getActor, state.currentPlayer, state.room, submitVote]);

  const submitWitchAction = useCallback(async (heal: boolean, poisonTargetId?: string): Promise<boolean> => {
    if (!state.room || !state.currentPlayer || state.room.phase !== 'night' || state.room.nightSubPhase !== 'witch') return false;
    if (state.room.witchAction?.round === state.room.round && state.room.witchAction.submitted) {
      dispatch({ type: 'SET_ERROR', payload: 'The Witch action was already submitted' });
      return false;
    }
    let actor;
    try {
      actor = getActor();
      validateRoleActor(actor, state.currentPlayer, state.room, 'witch', { phase: 'night', nightSubPhase: 'witch' });
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Invalid Witch action' });
      return false;
    }
    const checked = validateWitchAction({
      id: `witch:${state.room.round}:${state.currentPlayer.id}`,
      round: state.room.round,
      actorId: state.currentPlayer.id,
      heal,
      poisonTargetId,
    }, state.room.players, state.room.roleUseState, state.room.round, state.room.nightKillTarget);
    if (!checked.ok || !checked.value) {
      dispatch({ type: 'SET_ERROR', payload: checked.error ?? 'Invalid Witch action' });
      return false;
    }
    // validateWitchAction allows at most one potion per night.
    const roleUseState = applyWitchConsumption(state.room.roleUseState, checked.value);
    try {
      await resolveRoleDecision(state.room.code, actor, 'witch', Date.now());
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'The Witch decision expired.' });
      return false;
    }
    // Realtime Database rejects undefined values, so drop the poison target when the Witch skips it.
    const { poisonTargetId: checkedPoisonTarget, ...witchDecision } = checked.value;
    const privateAction = {
      ...witchDecision,
      ...(checkedPoisonTarget ? { poisonTargetId: checkedPoisonTarget } : {}),
      actorUid: actor.uid,
      gameInstanceId: actor.gameInstanceId,
      phaseVersion: actor.phaseVersion,
      resolutionId: state.room.activeResolution?.id ?? null,
      submittedAt: Date.now(),
    };
    const claim = await runTransaction(
      ref(database, `roomPrivate/${state.room.code}/actions/${state.room.gameInstanceId}/${checked.value.id}`),
      current => current ? undefined : privateAction,
      { applyLocally: false },
    );
    if (!claim.committed) {
      dispatch({ type: 'SET_ERROR', payload: 'The Witch action was already submitted.' });
      return false;
    }
    await update(ref(database), {
      [`roomPrivate/${state.room.code}/game/witchAction`]: privateAction,
      [`roomPrivate/${state.room.code}/game/roleUseState`]: roleUseState,
      [`roomPrivate/${state.room.code}/players/${actor.playerId}/witchAction`]: privateAction,
      [`roomPrivate/${state.room.code}/players/${actor.playerId}/roleUseState`]: roleUseState,
      [`rooms/${state.room.code}/updatedAt`]: serverTimestamp(),
    });
    return true;
  }, [getActor, state.room, state.currentPlayer]);

  /** Non-host actor path: records a one-time intent that the host validates (it alone knows every role). */
  const submitPendingActionIntent = useCallback(async (
    room: GameRoom,
    actor: ActorContext,
    action: PendingAction,
    targetId: string,
  ) => {
    if (action.deadlineAt <= Date.now()) throw new Error('This action is stale, expired, or already resolved.');
    const target = room.players.find(player => player.id === targetId);
    if (!target?.isAlive || target.id === actor.playerId) throw new Error('Choose a living target other than yourself.');
    const intentRef = ref(database, `roomPrivate/${room.code}/actions/${room.gameInstanceId}/${action.id}`);
    const claim = await runTransaction(intentRef, current => current ? undefined : {
      id: action.id,
      type: action.type,
      actorPlayerId: actor.playerId,
      actorUid: actor.uid,
      targetId,
      gameInstanceId: actor.gameInstanceId,
      phaseVersion: actor.phaseVersion,
      submittedAt: Date.now(),
    }, { applyLocally: false });
    if (!claim.committed) throw new Error('This action was already submitted.');
    // Nudge the host's room listener so it re-reads the private intent.
    await update(ref(database), { [`rooms/${room.code}/updatedAt`]: serverTimestamp() });
  }, []);

  const submitHunterShot = useCallback(async (targetId: string): Promise<boolean> => {
    if (!state.room?.activeResolution || !state.currentPlayer) return false;
    try {
      const actor = getActor();
      validateRoleActor(actor, state.currentPlayer, state.room, 'hunter', { alive: false });
      const action = state.room.activeResolution.pendingActions.find(item => item.type === 'hunter_shot' && item.actorId === actor.playerId);
      if (!action) throw new Error('The Hunter action is no longer pending.');
      if (!hasAuthority(actor, state.room)) {
        // Non-host clients cannot see other roles or write game state: send an intent for the host to resolve.
        await submitPendingActionIntent(state.room, actor, action, targetId);
        return true;
      }
      await claimPendingActionForActor(state.room.code, actor, action.id, Date.now());
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Invalid Hunter shot' });
      return false;
    }
    const current: ResolutionResult = {
      players: state.room.players,
      resolution: state.room.activeResolution,
      roleUseState: state.room.roleUseState,
      victory: null,
    };
    const submitted = submitRuleHunterShot(current, state.currentPlayer.id, targetId);
    if (!submitted.ok || !submitted.value) {
      dispatch({ type: 'SET_ERROR', payload: submitted.error ?? 'Invalid Hunter shot' });
      return false;
    }
    await persistResolutionResult(submitted.value);
    return true;
  }, [getActor, state.room, state.currentPlayer, persistResolutionResult, submitPendingActionIntent]);

  const submitSheriffSuccessor = useCallback(async (successorId: string): Promise<boolean> => {
    if (!state.room?.activeResolution || !state.currentPlayer) return false;
    try {
      const actor = getActor();
      if (actor.playerId !== state.currentPlayer.id || actor.uid !== state.currentPlayer.uid || !state.currentPlayer.isSheriff) {
        throw new Error('Only the authenticated outgoing Sheriff may choose a successor.');
      }
      const action = state.room.activeResolution.pendingActions.find(item => item.type === 'sheriff_succession' && item.actorId === actor.playerId);
      if (!action) throw new Error('Sheriff succession is no longer pending.');
      if (!hasAuthority(actor, state.room)) {
        await submitPendingActionIntent(state.room, actor, action, successorId);
        return true;
      }
      await claimPendingActionForActor(state.room.code, actor, action.id, Date.now());
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Invalid Sheriff successor' });
      return false;
    }
    const current: ResolutionResult = {
      players: state.room.players,
      resolution: state.room.activeResolution,
      roleUseState: state.room.roleUseState,
      victory: null,
    };
    const submitted = submitSheriffSuccession(current, state.currentPlayer.id, successorId);
    if (!submitted.ok || !submitted.value) {
      dispatch({ type: 'SET_ERROR', payload: submitted.error ?? 'Invalid Sheriff successor' });
      return false;
    }
    await persistResolutionResult(submitted.value);
    return true;
  }, [getActor, state.room, state.currentPlayer, persistResolutionResult, submitPendingActionIntent]);

  /** Host-only: restarts the current role's timer once the narrator has finished waking that role. */
  const startRoleDecisionDeadline = useCallback(async (expectedType: RolePendingDecision['type']): Promise<void> => {
    if (!state.room) return;
    try {
      const actor = getActor();
      if (!hasAuthority(actor, state.room)) return;
      const timers = state.room.configuration.timers;
      await runTransaction(ref(database, `rooms/${state.room.code}/pendingDecision`), (current: RolePendingDecision | null) => {
        if (!current || current.type !== expectedType || current.status !== 'waiting') return;
        if (current.gameInstanceId !== actor.gameInstanceId) return;
        return { ...current, deadlineAt: Date.now() + timers[expectedType] * 1_000 };
      }, { applyLocally: false });
    } catch (error) {
      console.error('Error starting role decision timer:', error);
    }
  }, [getActor, state.room]);

  const skipPendingAction = useCallback(async (actionId: string): Promise<boolean> => {
    if (!state.room?.activeResolution || !state.currentPlayer?.isCreator) return false;
    try {
      const actor = getActor();
      if (!hasAuthority(actor, state.room)) throw new Error('Only the current host or moderator may resolve a timed-out action.');
      await claimPendingFallback(state.room.code, actor, actionId, Date.now());
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Fallback is not available.' });
      return false;
    }
    const current: ResolutionResult = {
      players: state.room.players,
      resolution: state.room.activeResolution,
      roleUseState: state.room.roleUseState,
      victory: null,
    };
    const skipped = skipRulePendingAction(current, actionId);
    if (!skipped.ok || !skipped.value) return false;
    await persistResolutionResult(skipped.value);
    return true;
  }, [getActor, state.room, state.currentPlayer, persistResolutionResult]);

  // Host side of the intent flow: resolve Hunter/Sheriff choices written by other players.
  const roomRef = useRef(state.room);
  useEffect(() => { roomRef.current = state.room; }, [state.room]);
  const handledIntentsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const room = state.room;
    if (!room?.activeResolution || room.activeResolution.status !== 'pending' || !user || !state.currentPlayer) return;
    let actor: ActorContext;
    try {
      actor = getActor();
    } catch {
      return;
    }
    if (!hasAuthority(actor, room)) return;
    for (const action of room.activeResolution.pendingActions) {
      if (action.status !== 'waiting' || action.actorId === actor.playerId) continue;
      const key = `${room.gameInstanceId}:${action.id}`;
      if (handledIntentsRef.current.has(key)) continue;
      const intentRef = ref(database, `roomPrivate/${room.code}/actions/${room.gameInstanceId}/${action.id}`);
      void get(intentRef).then(async snapshot => {
        const latest = roomRef.current;
        if (!snapshot.exists() || !latest?.activeResolution || handledIntentsRef.current.has(key)) return;
        handledIntentsRef.current.add(key);
        const intent = snapshot.val() as { actorUid?: string; actorPlayerId?: string; targetId?: string; gameInstanceId?: string };
        const pending = latest.activeResolution.pendingActions.find(item => item.id === action.id);
        const owner = latest.players.find(player => player.id === action.actorId);
        const current: ResolutionResult = {
          players: latest.players,
          resolution: latest.activeResolution,
          roleUseState: latest.roleUseState,
          victory: null,
        };
        const valid = pending && owner && intent.actorUid === owner.uid && intent.actorPlayerId === action.actorId
          && intent.gameInstanceId === latest.gameInstanceId && typeof intent.targetId === 'string';
        const outcome = valid
          ? action.type === 'hunter_shot'
            ? submitRuleHunterShot(current, action.actorId, intent.targetId!)
            : submitSheriffSuccession(current, action.actorId, intent.targetId!)
          : null;
        if (outcome?.ok && outcome.value) {
          await persistResolutionResult(outcome.value);
        } else {
          // Rejected intent: clear it so the player can choose again.
          handledIntentsRef.current.delete(key);
          await set(intentRef, null).catch(() => undefined);
        }
      }).catch(error => console.error('Error processing pending action intent:', error));
    }
  }, [state.room, state.currentPlayer, user, getActor, persistResolutionResult]);

  const requestLittleGirlObservation = useCallback(async (): Promise<string | null> => {
    if (!state.room || !state.currentPlayer) return null;
    let actor;
    try {
      actor = getActor();
      validateRoleActor(actor, state.currentPlayer, state.room, 'little_girl', { phase: 'night', nightSubPhase: 'werewolves' });
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Observation unavailable' });
      return null;
    }
    // The client knows no other roles, so it only files a request. The host/moderator picks the wolf.
    if (state.room.roleUseState.littleGirlObservations[actor.playerId] === state.room.round) {
      dispatch({ type: 'SET_ERROR', payload: 'You already peeked tonight.' });
      return null;
    }
    const gameId = state.room.gameInstanceId;
    const round = state.room.round;
    const actionId = `little-girl:${gameId}:${round}:${actor.playerId}`;
    const claim = await runTransaction(ref(database, `roomPrivate/${state.room.code}/actions/${gameId}/${actionId}`), current => {
      if (current) return;
      return {
        id: actionId,
        kind: 'little_girl_observation',
        actorPlayerId: actor.playerId,
        actorUid: actor.uid,
        gameInstanceId: actor.gameInstanceId,
        phaseVersion: actor.phaseVersion,
        round,
        submittedAt: Date.now(),
      };
    }, { applyLocally: false });
    if (!claim.committed) {
      dispatch({ type: 'SET_ERROR', payload: 'The Little Girl observation was already used.' });
      return null;
    }
    await update(ref(database), { [`rooms/${state.room.code}/updatedAt`]: serverTimestamp() }).catch(() => undefined);
    // Wait for the host's answer in this player's own private record.
    const resultRef = ref(database, `roomPrivate/${state.room.code}/players/${actor.playerId}/littleGirlResult`);
    return new Promise<string | null>(resolve => {
      let done = false;
      let unsubscribe: () => void = () => undefined;
      const finish = (value: string | null, error?: string) => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        unsubscribe();
        if (error) dispatch({ type: 'SET_ERROR', payload: error });
        resolve(value);
      };
      const timer = window.setTimeout(() => finish(null, 'The host did not answer the observation in time.'), 15_000);
      unsubscribe = onValue(resultRef, snapshot => {
        const result = snapshot.val() as { gameInstanceId?: string; round?: number; observedPlayerId?: string | null; error?: string } | null;
        if (!result || result.gameInstanceId !== gameId || result.round !== round) return;
        if (result.observedPlayerId) finish(result.observedPlayerId);
        else finish(null, result.error ?? 'Observation unavailable');
      }, () => finish(null, 'Could not read the observation result.'));
    });
  }, [getActor, state.room, state.currentPlayer]);

  // Host side of the Little Girl flow: the host knows the roles, so it answers observation requests.
  const handledObservationsRef = useRef<Set<string>>(new Set());
  const observationRoom = state.room;
  useEffect(() => {
    const room = observationRoom;
    if (!room || room.phase !== 'night' || room.nightSubPhase !== 'werewolves' || !user || !state.currentPlayer) return;
    let actor: ActorContext;
    try {
      actor = getActor();
    } catch {
      return;
    }
    if (!hasAuthority(actor, room)) return;
    const prefix = `little-girl:${room.gameInstanceId}:${room.round}:`;
    const unsubscribe = onValue(ref(database, `roomPrivate/${room.code}/actions/${room.gameInstanceId}`), snapshot => {
      const requests = (snapshot.val() ?? {}) as Record<string, { actorUid?: string; actorPlayerId?: string; gameInstanceId?: string; round?: number }>;
      for (const [id, request] of Object.entries(requests)) {
        if (!id.startsWith(prefix) || handledObservationsRef.current.has(id)) continue;
        const latest = roomRef.current;
        if (!latest || latest.phase !== 'night' || latest.nightSubPhase !== 'werewolves') continue;
        handledObservationsRef.current.add(id);
        const owner = latest.players.find(player => player.id === request.actorPlayerId);
        const outcome = owner && owner.uid === request.actorUid && request.gameInstanceId === latest.gameInstanceId && request.round === latest.round
          ? observeAsLittleGirl(latest.players, owner.id, latest.phase, latest.nightSubPhase, latest.roleUseState, latest.round)
          : { ok: false as const, error: 'Invalid observation request.', value: undefined };
        const base = `roomPrivate/${latest.code}/players/${request.actorPlayerId}`;
        const updates: Record<string, unknown> = { [`rooms/${latest.code}/updatedAt`]: serverTimestamp() };
        if (outcome.ok && outcome.value) {
          updates[`${base}/littleGirlResult`] = { gameInstanceId: latest.gameInstanceId, round: latest.round, observedPlayerId: outcome.value.observedPlayerId };
          updates[`${base}/roleUseState`] = outcome.value.roleUseState;
          updates[`${base}/littleGirlObservationUsed`] = true;
          updates[`roomPrivate/${latest.code}/game/roleUseState`] = outcome.value.roleUseState;
          // The werewolves may catch her; she is not told, and dies when the night resolves.
          if (outcome.value.caught) {
            updates[`roomPrivate/${latest.code}/game/littleGirlCaught`] = { gameInstanceId: latest.gameInstanceId, round: latest.round, playerId: owner!.id };
          }
        } else {
          updates[`${base}/littleGirlResult`] = { gameInstanceId: latest.gameInstanceId, round: latest.round, observedPlayerId: null, error: outcome.error ?? 'Observation unavailable' };
        }
        void update(ref(database), updates).catch(error => {
          handledObservationsRef.current.delete(id);
          console.error('Error answering Little Girl observation:', error);
        });
      }
    });
    return unsubscribe;
  }, [observationRoom?.code, observationRoom?.gameInstanceId, observationRoom?.round, observationRoom?.phase, observationRoom?.nightSubPhase, observationRoom, user, state.currentPlayer, getActor]);

  /**
   * Links two players as lovers (Cupid's action).
   */
  const linkLovers = useCallback(async (player1Id: string, player2Id: string) => {
    if (!state.room || !state.currentPlayer) return;

    try {
      const actor = getActor();
      validateRoleActor(actor, state.currentPlayer, state.room, 'cupid', { phase: 'night', nightSubPhase: 'cupid' });
      if (player1Id === player2Id || !state.room.players.some(player => player.id === player1Id && player.isAlive)
        || !state.room.players.some(player => player.id === player2Id && player.isAlive)) {
        throw new Error('Cupid must choose two distinct living players.');
      }
      const actionId = `cupid:${state.room.gameInstanceId}:${actor.playerId}`;
      await resolveRoleDecision(state.room.code, actor, 'cupid', Date.now());
      const claim = await runTransaction(ref(database, `roomPrivate/${state.room.code}/cupidRequests/${state.room.gameInstanceId}/${actor.uid}`), current => {
        if (current) return;
        return { id: actionId, actorPlayerId: actor.playerId, actorUid: actor.uid, player1Id, player2Id, gameInstanceId: actor.gameInstanceId, phaseVersion: actor.phaseVersion, submittedAt: Date.now() };
      }, { applyLocally: false });
      if (!claim.committed) throw new Error('Cupid already linked the lovers for this game.');
      const updates: Record<string, unknown> = {};

      updates[`roomPrivate/${state.room.code}/game/cupidLinkedPlayers`] = [player1Id, player2Id];
      updates[`roomPrivate/${state.room.code}/players/${player1Id}/loverId`] = player2Id;
      updates[`roomPrivate/${state.room.code}/players/${player2Id}/loverId`] = player1Id;
      updates[`rooms/${state.room.code}/updatedAt`] = serverTimestamp();

      await update(ref(database), updates);
    } catch (error) {
      console.error('Error linking lovers:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to link lovers' });
    }
  }, [getActor, state.currentPlayer, state.room]);


  /**
   * Sets the game state to 'finished' and records the winners.
   */
  const endGame = useCallback(async (winner: 'werewolves' | 'villagers' | 'lovers') => {
    if (!state.room) return;
    
    try {
      const actor = getActor();
      if (!hasAuthority(actor, state.room)) throw new Error('Only the current host may end the game.');
      const winnerPlayerIds = state.room.players
        .filter(player => winner === 'lovers'
          ? Boolean(player.loverId)
          : winner === 'werewolves'
            ? player.role === 'werewolf'
            : Boolean(player.role && player.role !== 'werewolf'))
        .map(player => player.id);
      const finalRoles = Object.fromEntries(
        state.room.players.filter(player => player.role).map(player => [player.id, player.role as RoleType]),
      );
      const result = await runTransaction(ref(database, `rooms/${state.room.code}`), current => {
        if (!current || current.authority?.hostUid !== actor.uid || current.authority?.hostPlayerId !== actor.playerId) return;
        if (current.phase === 'finished') return current.winners === winner ? current : undefined;
        if (current.gameInstanceId !== actor.gameInstanceId) return;
        return {
          ...current,
          phase: 'finished',
          lifecycleStatus: 'finished',
          phaseVersion: (current.phaseVersion ?? 0) + 1,
          winners: winner,
          victoryType: 'manual',
          winnerPlayerIds,
          revealedRoles: { ...(current.revealedRoles ?? {}), ...finalRoles },
          finishedAt: Date.now(),
          updatedAt: Date.now(),
        };
      }, { applyLocally: false });
      if (!result.committed) throw new Error('The winner was already finalized or the game instance changed.');
    } catch (error) {
      console.error('Error ending game:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to end game' });
    }
  }, [getActor, state.room]);

  /**
   * Resets the game to 'lobby' state to play again.
   * Cleans up all round-specific data but keeps players in the room.
   */
  const resetGame = useCallback(async () => {
    if (!state.room) return;
    
    try {
      const actor = getActor();
      if (!hasAuthority(actor, state.room)) throw new Error('Only the current host may reset the room.');
      const resetId = uuidv4();
      const claim = await runTransaction(ref(database, `rooms/${state.room.code}/resetTransition`), current => current ? undefined : {
        id: resetId,
        ownerUid: actor.uid,
        ownerPlayerId: actor.playerId,
        expectedGameInstanceId: state.room?.gameInstanceId ?? null,
        claimedAt: Date.now(),
      }, { applyLocally: false });
      if (!claim.committed) throw new Error('Another reset is already in progress.');
      const updates: Record<string, unknown> = {};
      updates[`rooms/${state.room.code}/status`] = 'lobby';
      updates[`rooms/${state.room.code}/phase`] = 'waiting';
      updates[`rooms/${state.room.code}/nightSubPhase`] = null;
      updates[`rooms/${state.room.code}/round`] = 0;
      updates[`rooms/${state.room.code}/votes`] = [];
      updates[`rooms/${state.room.code}/nightKillTarget`] = null;
      updates[`roomPrivate/${state.room.code}/game/nightKillTarget`] = null;
      updates[`rooms/${state.room.code}/witchHealUsed`] = false;
      updates[`rooms/${state.room.code}/witchKillUsed`] = false;
      updates[`rooms/${state.room.code}/witchKillTarget`] = null;
      updates[`rooms/${state.room.code}/witchAction`] = null;
      updates[`rooms/${state.room.code}/roleUseState`] = createRoleUseState();
      updates[`rooms/${state.room.code}/activeResolution`] = null;
      updates[`rooms/${state.room.code}/cupidLinkedPlayers`] = null;
      updates[`rooms/${state.room.code}/lastKilledPlayer`] = null;
      updates[`rooms/${state.room.code}/lastNightDeaths`] = null;
      updates[`rooms/${state.room.code}/lastExile`] = null;
      updates[`rooms/${state.room.code}/revealedRoles`] = null;
      updates[`rooms/${state.room.code}/winners`] = null;
      updates[`rooms/${state.room.code}/victoryType`] = null;
      updates[`rooms/${state.room.code}/winnerPlayerIds`] = null;
      updates[`rooms/${state.room.code}/lifecycleStatus`] = 'open';
      updates[`rooms/${state.room.code}/gameInstanceId`] = null;
      updates[`rooms/${state.room.code}/phaseVersion`] = (state.room.phaseVersion ?? 0) + 1;
      updates[`rooms/${state.room.code}/resetTransition`] = null;
      updates[`rooms/${state.room.code}/updatedAt`] = serverTimestamp();
      updates[`roomPrivate/${state.room.code}/game`] = null;
      updates[`roomPrivate/${state.room.code}/actions`] = null;
      updates[`roomPrivate/${state.room.code}/seerRequests`] = null;
      updates[`roomPrivate/${state.room.code}/wolfVotes`] = null;
      updates[`roomPrivate/${state.room.code}/cupidRequests`] = null;
      updates[`roomActions/${state.room.code}`] = null;
      updates[`rooms/${state.room.code}/resolutionClaims`] = null;
      
      // Reset individual player states
      state.room.players.forEach(p => {
        updates[`rooms/${state.room!.code}/players/${p.id}/role`] = null;
        updates[`rooms/${state.room!.code}/players/${p.id}/isAlive`] = true;
        updates[`rooms/${state.room!.code}/players/${p.id}/loverId`] = null;
        updates[`rooms/${state.room!.code}/players/${p.id}/hasVoted`] = false;
        updates[`rooms/${state.room!.code}/players/${p.id}/votedFor`] = null;
        updates[`rooms/${state.room!.code}/players/${p.id}/isSheriff`] = false;
        updates[`roomPrivate/${state.room!.code}/players/${p.id}/role`] = null;
        updates[`roomPrivate/${state.room!.code}/players/${p.id}/loverId`] = null;
        updates[`roomPrivate/${state.room!.code}/players/${p.id}/knownRoles`] = null;
        updates[`roomPrivate/${state.room!.code}/players/${p.id}/seerDiscoveries`] = null;
        updates[`roomPrivate/${state.room!.code}/players/${p.id}/witchAction`] = null;
        updates[`roomPrivate/${state.room!.code}/players/${p.id}/roleUseState`] = null;
        updates[`roomPrivate/${state.room!.code}/players/${p.id}/nightVictim`] = null;
        updates[`roomPrivate/${state.room!.code}/players/${p.id}/nightActed`] = null;
        updates[`roomPrivate/${state.room!.code}/players/${p.id}/littleGirlResult`] = null;
      });
      
      await update(ref(database), updates);
    } catch (error) {
      console.error('Error resetting game:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to reset game' });
    }
  }, [getActor, state.room]);

  const transferHost = useCallback(async (playerId: string): Promise<boolean> => {
    if (!state.room) return false;
    try {
      const actor = getActor();
      await transferHostAtomically(state.room.code, actor, playerId, 'manual', Date.now());
      return true;
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Host transfer failed.' });
      return false;
    }
  }, [getActor, state.room]);

  const kickPlayer = useCallback(async (playerId: string, reason = 'Removed by the host'): Promise<boolean> => {
    if (!state.room) return false;
    try {
      const actor = getActor();
      await kickPlayerAtomically(state.room.code, actor, playerId, reason, Date.now());
      return true;
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Player removal failed.' });
      return false;
    }
  }, [getActor, state.room]);

  const closeRoom = useCallback(async (reason = 'Closed by the host'): Promise<boolean> => {
    if (!state.room) return false;
    try {
      const actor = getActor();
      await closeRoomAtomically(state.room.code, actor, reason, Date.now());
      return true;
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Room closure failed.' });
      return false;
    }
  }, [getActor, state.room]);

  /** Marks an explicit departure without destroying gameplay or identity state. */
  const leaveRoom = useCallback(async () => {
    if (!state.room || !state.currentPlayer) return;
    
    try {
      const actor = getActor();
      if (hasAuthority(actor, state.room)) {
        const successor = state.room.players
          .filter(player => player.id !== actor.playerId && player.presence?.status === 'connected' && player.removal?.status !== 'removed')
          .sort((left, right) => (left.joinedAt ?? 0) - (right.joinedAt ?? 0))[0];
        if (successor) await transferHostAtomically(state.room.code, actor, successor.id, 'host_removed', Date.now());
        else await closeRoomAtomically(state.room.code, actor, 'Host left with no eligible successor', Date.now());
      }
      await update(ref(database, `rooms/${state.room.code}/players/${state.currentPlayer.id}`), {
        removal: { status: 'left', removedAt: Date.now(), reason: 'left_room', actorPlayerId: actor.playerId, actorUid: actor.uid },
        presence: { status: 'left', lastSeen: serverTimestamp(), reason: 'left_room' },
      });
      if (presenceDisconnectRef.current) {
        await presenceDisconnectRef.current.cancel();
        presenceDisconnectRef.current = null;
      }
      
      dispatch({ type: 'LEAVE_ROOM' });
      // Clean up listener
      if (roomListenerRef.current) {
        roomListenerRef.current();
        roomListenerRef.current = null;
      }
    } catch (error) {
      console.error('Error leaving room:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to leave room' });
    }
  }, [getActor, state.room, state.currentPlayer]);

  const isCreator = state.currentPlayer?.isCreator ?? false;

  useEffect(() => {
    const decision = state.room?.pendingDecision;
    if (!state.room || !decision || !isCreator) return;
    // The host knows every role; the public decision no longer names its actor.
    const actor = state.room.players.find(player => player.role === decision.type && player.isAlive);
    const disconnected = ['disconnected', 'reconnecting', 'removed', 'left', 'abandoned'].includes(actor?.presence?.status ?? 'disconnected');
    const nextStatus = disconnected ? 'actor_disconnected' : 'waiting';
    if ((decision.status !== 'waiting' && decision.status !== 'actor_disconnected') || decision.status === nextStatus) return;
    void runTransaction(ref(database, `rooms/${state.room.code}/pendingDecision`), current => {
      if (!current || current.id !== decision.id || (current.status !== 'waiting' && current.status !== 'actor_disconnected')) return;
      return { ...current, status: nextStatus };
    }, { applyLocally: false });
  }, [isCreator, state.room]);

  useEffect(() => {
    if (!state.room || !state.currentPlayer || state.currentPlayer.presence?.status !== 'connected') return;
    const host = state.room.players.find(player => player.id === state.room?.authority?.hostPlayerId);
    if (!host || !['disconnected', 'abandoned'].includes(host.presence?.status ?? 'connected')) return;
    const timer = window.setInterval(() => {
      try {
        const actor = getActor();
        void claimDisconnectedHost(state.room!.code, actor, Date.now());
      } catch {
        // A session change simply makes this client ineligible to claim authority.
      }
    }, 5_000);
    return () => window.clearInterval(timer);
  }, [getActor, state.currentPlayer, state.room]);

  const value: GameContextType = {
    ...state,
    createRoom,
    joinRoom,
    getRoom,
    updateConfiguration,
    startGame,
    changePhase,
    setNightSubPhase,
    advanceNightStage,
    submitVote,
    submitWerewolfVote,
    werewolfVotes,
    submitWitchAction,
    submitHunterShot,
    submitSheriffSuccessor,
    skipPendingAction,
    startRoleDecisionDeadline,
    requestLittleGirlObservation,
    inspectAsSeer,
    linkLovers,
    killPlayer,
    endGame,
    resetGame,
    leaveRoom,
    isCreator,
    setSheriff,
    transferHost,
    kickPlayer,
    closeRoom,
  };

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}
