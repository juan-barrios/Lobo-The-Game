import { useReducer, type ReactNode, useCallback, useEffect, useRef } from 'react';
<<<<<<< HEAD
import { ref, set, get, onValue, push, update, runTransaction, serverTimestamp } from 'firebase/database';
import { v4 as uuidv4 } from 'uuid';
import { auth, database } from '../firebase';
import type { DeathCause, DeathEvent, GameRoom, Player, GameConfiguration, GamePhase, Vote, NightSubPhase, RoleType, PlayerPrivateState, RolePendingDecision } from '../types/game';
import { generateRoomCode, assignRoles } from '../utils/roles';
import { getNextNightSubPhase } from '../utils/gameLogic';
import {
  applyWitchConsumption,
  createDeathResolution,
  createRoleUseState,
  makeDeathEventId,
  observeAsLittleGirl,
  processDeathResolution,
  skipPendingAction as skipRulePendingAction,
  submitHunterShot as submitRuleHunterShot,
  submitSheriffSuccession,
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
=======
import { ref, set, get, onValue, push, update, remove } from 'firebase/database';
import { database } from '../firebase';
import type { GameRoom, Player, GameConfiguration, GamePhase, Vote, NightSubPhase, RoleType } from '../types/game';
import { generateRoomCode, assignRoles } from '../utils/roles';
import { getNextNightSubPhase } from '../utils/gameLogic';
import { GameContext, type GameContextType } from './gameContextType';
>>>>>>> origin/main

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
<<<<<<< HEAD
  uid?: string;
  sessionId?: string;
=======
>>>>>>> origin/main
  role?: RoleType;
  isAlive?: boolean;
  hasVoted?: boolean;
  votedFor?: string;
  loverId?: string;
<<<<<<< HEAD
  isSheriff?: boolean;
  presence?: Player['presence'];
  removal?: Player['removal'];
=======
>>>>>>> origin/main
}

const initialState: GameState = {
  room: null,
  currentPlayer: null,
  isLoading: false,
  error: null,
};

<<<<<<< HEAD
function createRolePendingDecision(
  subPhase: NightSubPhase | null,
  players: Player[],
  configuration: GameConfiguration,
  gameInstanceId: string,
  phaseVersion: number,
  now = Date.now(),
): RolePendingDecision | null {
  if (subPhase !== 'cupid' && subPhase !== 'seer' && subPhase !== 'witch') return null;
  const actor = players.find(player => player.role === subPhase && player.isAlive);
  if (!actor) return null;
  return {
    id: `${gameInstanceId}:${phaseVersion}:${subPhase}:${actor.id}`,
    type: subPhase,
    actorId: actor.id,
    gameInstanceId,
    phaseVersion,
    createdAt: now,
    deadlineAt: now + configuration.timers[subPhase] * 1_000,
    status: 'waiting',
    fallbackAuthority: 'host_or_moderator',
  };
}

=======
// SessionStorage keys for persistence
const PLAYER_ID_KEY = 'lobo_player_id';
const PLAYER_NAME_KEY = 'lobo_player_name';
const ROOM_CODE_KEY = 'lobo_room_code';

/**
 * Saves player identification to SessionStorage to allow page refreshes without losing context.
 */
function savePlayerToSession(playerId: string, playerName: string, roomCode: string): void {
  try {
    sessionStorage.setItem(PLAYER_ID_KEY, playerId);
    sessionStorage.setItem(PLAYER_NAME_KEY, playerName);
    sessionStorage.setItem(ROOM_CODE_KEY, roomCode);
  } catch {
    // Ignore storage errors (e.g., incognito mode restrictions)
  }
}

/**
 * Retrieves player identification from SessionStorage.
 */
function loadPlayerFromSession(): { playerId: string; playerName: string; roomCode: string } | null {
  try {
    const playerId = sessionStorage.getItem(PLAYER_ID_KEY);
    const playerName = sessionStorage.getItem(PLAYER_NAME_KEY);
    const roomCode = sessionStorage.getItem(ROOM_CODE_KEY);
    if (playerId && playerName && roomCode) {
      return { playerId, playerName, roomCode };
    }
  } catch {
    // Ignore errors
  }
  return null;
}

/**
 * Clears player session data from storage.
 */
function clearPlayerSession(): void {
  try {
    sessionStorage.removeItem(PLAYER_ID_KEY);
    sessionStorage.removeItem(PLAYER_NAME_KEY);
    sessionStorage.removeItem(ROOM_CODE_KEY);
  } catch {
    // Ignore storage errors
  }
}
>>>>>>> origin/main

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
<<<<<<< HEAD
      clearSessionHint();
=======
      clearPlayerSession();
>>>>>>> origin/main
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
<<<<<<< HEAD
  const { user: contextUser } = useAuth();
  const user = contextUser ?? auth.currentUser;

  // Ref to store the unsubscribe function for the active Firebase listener
  const roomListenerRef = useRef<(() => void) | null>(null);
  const presenceDisconnectRef = useRef<PresenceRegistration | null>(null);
  const activeSessionIdRef = useRef<string | null>(null);
=======

  // Ref to store the unsubscribe function for the active Firebase listener
  const roomListenerRef = useRef<(() => void) | null>(null);
>>>>>>> origin/main

  /**
   * Sets up a real-time listener for a specific room code in Firebase.
   * This ensures the UI updates instantly when any data in the room changes.
   *
   * @param roomCode - The room code to listen to.
   * @param playerId - The ID of the current player (to extract their specific data).
   */
  const attachRoomListener = useCallback((roomCode: string, playerId: string) => {
<<<<<<< HEAD
    if (!roomCode || !playerId || !user) return;
=======
    if (!roomCode || !playerId) return;
>>>>>>> origin/main

    // Clean up existing listener if any
    if (roomListenerRef.current) {
      roomListenerRef.current();
    }

    const roomRef = ref(database, `rooms/${roomCode}`);

    // onValue triggers every time data at 'rooms/{roomCode}' changes
<<<<<<< HEAD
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
=======
    const unsubscribe = onValue(roomRef, (snapshot) => {
      const roomData = snapshot.val();

      if (roomData) {
>>>>>>> origin/main
        // Transform Firebase object structure (dictionary) into Array for React
        const playersArray = roomData.players
          ? Object.entries(roomData.players as Record<string, FirebasePlayerData>).map(([id, data]) => ({
              id,
              name: data.name,
<<<<<<< HEAD
              uid: data.uid,
              sessionId: data.sessionId ?? privatePlayers[id]?.sessionId,
              joinedAt: data.joinedAt,
              isCreator: data.isAdmin || false,
              isAlive: data.isAlive !== undefined ? data.isAlive : true,
              role: data.role ?? privatePlayers[id]?.role ?? ownKnownRoles[id],
              hasVoted: data.hasVoted || false,
              votedFor: data.votedFor,
              loverId: data.loverId ?? privatePlayers[id]?.loverId,
              isSheriff: data.isSheriff || false,
              presence: data.presence,
              removal: data.removal ?? { status: 'active' },
              knownRoles: id === playerId ? ownKnownRoles : undefined,
=======
              isCreator: data.isAdmin || false,
              isAlive: data.isAlive !== undefined ? data.isAlive : true,
              role: data.role,
              hasVoted: data.hasVoted || false,
              votedFor: data.votedFor,
              loverId: data.loverId,
>>>>>>> origin/main
            }))
          : [];

        // Construct the GameRoom object from raw Firebase data
        const room: GameRoom = {
          id: roomData.id || roomCode,
          code: roomData.roomCode || roomCode,
          creatorId: roomData.adminId || roomData.creatorId,
<<<<<<< HEAD
          hostUid: roomData.hostUid,
          authority: roomData.authority,
=======
>>>>>>> origin/main
          players: playersArray,
          configuration: roomData.settings || roomData.configuration || {
            werewolfCount: 2,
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
<<<<<<< HEAD
           witchKillTarget: roomData.witchKillTarget,
          witchAction: roomData.witchAction ?? privateGame.witchAction ?? ownPrivate?.witchAction,
          roleUseState: {
            ...createRoleUseState(),
            ...roomData.roleUseState,
            ...(privateGame.roleUseState as object | undefined),
            ...ownPrivate?.roleUseState,
            witchHealUsed: ownPrivate?.roleUseState?.witchHealUsed ?? (privateGame.roleUseState as GameRoom['roleUseState'] | undefined)?.witchHealUsed ?? roomData.roleUseState?.witchHealUsed ?? roomData.witchHealUsed ?? false,
            witchPoisonUsed: ownPrivate?.roleUseState?.witchPoisonUsed ?? (privateGame.roleUseState as GameRoom['roleUseState'] | undefined)?.witchPoisonUsed ?? roomData.roleUseState?.witchPoisonUsed ?? roomData.witchKillUsed ?? false,
            hunterShots: ownPrivate?.roleUseState?.hunterShots ?? (privateGame.roleUseState as GameRoom['roleUseState'] | undefined)?.hunterShots ?? (roomData.roleUseState?.hunterShots || {}),
            littleGirlObservations: ownPrivate?.roleUseState?.littleGirlObservations ?? (privateGame.roleUseState as GameRoom['roleUseState'] | undefined)?.littleGirlObservations ?? (roomData.roleUseState?.littleGirlObservations || {}),
          },
          activeResolution: roomData.activeResolution ? {
            ...roomData.activeResolution,
            events: roomData.activeResolution.events || [],
            processedEventIds: roomData.activeResolution.processedEventIds || [],
            completedActionIds: roomData.activeResolution.completedActionIds || [],
            pendingActions: roomData.activeResolution.pendingActions || [],
          } : undefined,
          pendingDecision: roomData.pendingDecision,
          cupidLinkedPlayers: roomData.cupidLinkedPlayers ?? privateGame.cupidLinkedPlayers,
          nightKillTarget: roomData.nightKillTarget,
          lastKilledPlayer: roomData.lastKilledPlayer,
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
=======
          witchKillTarget: roomData.witchKillTarget,
          cupidLinkedPlayers: roomData.cupidLinkedPlayers,
          nightKillTarget: roomData.nightKillTarget,
          lastKilledPlayer: roomData.lastKilledPlayer,
          winners: roomData.winners,
          createdAt: roomData.createdAt ? new Date(roomData.createdAt) : new Date(),
>>>>>>> origin/main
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
<<<<<<< HEAD
        clearSessionHint();
=======
        clearPlayerSession();
>>>>>>> origin/main
      }
    });

    roomListenerRef.current = unsubscribe;
<<<<<<< HEAD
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
    if (roomData.lifecycleStatus === 'closed' || roomData.lifecycleStatus === 'expired') {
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
=======
  }, []);

  /**
   * Effect to restore session on page load/refresh.
   * Checks sessionStorage and re-attaches the Firebase listener if valid data is found.
   */
  useEffect(() => {
    const session = loadPlayerFromSession();
    if (session) {
      const { playerId, roomCode } = session;
      attachRoomListener(roomCode, playerId);
>>>>>>> origin/main
    }
    // Cleanup listener on unmount
    return () => {
      if (roomListenerRef.current) {
        roomListenerRef.current();
      }
<<<<<<< HEAD
      if (presenceDisconnectRef.current) void presenceDisconnectRef.current.cancel();
    };
  }, [activateSession, user]);
=======
    };
  }, [attachRoomListener]);
>>>>>>> origin/main

  /**
   * Creates a new game room.
   * 1. Generates a unique room code.
   * 2. Pushes the creator's player data.
   * 3. Sets initial room state in Firebase.
   */
  const createRoom = useCallback(async (playerName: string): Promise<string | null> => {
<<<<<<< HEAD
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
=======
    try {
      dispatch({ type: 'SET_LOADING', payload: true });
      
      // Use Firebase push to generate a time-based unique key for the player ID
      const tempRef = ref(database, 'temp');
      const playerPushRef = push(tempRef);
      const playerId = playerPushRef.key!;
      
      // Generate unique room code and verify availability
      let roomCode = generateRoomCode();
      let roomExists = true;
      
      while (roomExists) {
        const roomRef = ref(database, `rooms/${roomCode}`);
        const snapshot = await get(roomRef);
        if (!snapshot.exists()) {
          roomExists = false;
        } else {
          // Collision detected, try again
          roomCode = generateRoomCode();
        }
      }
      
      const player = {
        name: playerName,
        isAdmin: true,
        joinedAt: Date.now(),
      };
      
      const roomData = {
        roomCode,
        status: 'lobby',
        adminId: playerId,
        createdAt: Date.now(),
        players: {
          [playerId]: player,
        },
        game: null,
>>>>>>> origin/main
        settings: {
          language: 'en',
          werewolfCount: 2,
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
<<<<<<< HEAD
      }), generateRoomCode);

      await update(ref(database), {
        [`roomPrivate/${roomCode}/players/${playerId}`]: { uid: user.uid, sessionId },
        [`roomPrivate/${roomCode}/actorIndex/${user.uid}`]: playerId,
      });
      saveSessionHint({ playerId, roomCode, sessionId });
      await activateSession(roomCode, playerId, sessionId);
=======
      };
      
      // Persist to Firebase
      const roomRef = ref(database, `rooms/${roomCode}`);
      await set(roomRef, roomData);
      
      // Initialize session and listener
      savePlayerToSession(playerId, playerName, roomCode);
      attachRoomListener(roomCode, playerId);
      
>>>>>>> origin/main
      dispatch({ type: 'SET_LOADING', payload: false });
      return roomCode;
    } catch (error) {
      console.error('Error creating room:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to create room' });
      dispatch({ type: 'SET_LOADING', payload: false });
      return null;
    }
<<<<<<< HEAD
  }, [activateSession, user]);
=======
  }, [attachRoomListener]);
>>>>>>> origin/main

  /**
   * Joins an existing room.
   * 1. Validates room existence and 'lobby' status.
   * 2. Adds new player to the players list.
   */
  const joinRoom = useCallback(async (code: string, playerName: string): Promise<boolean> => {
<<<<<<< HEAD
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
=======
    try {
      dispatch({ type: 'SET_LOADING', payload: true });
      
      const roomRef = ref(database, `rooms/${code}`);
      const snapshot = await get(roomRef);
      
      if (!snapshot.exists()) {
        dispatch({ type: 'SET_ERROR', payload: 'Room not found' });
        dispatch({ type: 'SET_LOADING', payload: false });
        return false;
      }
      
      const roomData = snapshot.val();
      
      // Prevent joining if game has already started
      if (roomData.status !== 'lobby') {
        dispatch({ type: 'SET_ERROR', payload: 'Game already in progress' });
        dispatch({ type: 'SET_LOADING', payload: false });
        return false;
      }
      
      // Generate unique player ID
      const tempRef = ref(database, 'temp');
      const playerPushRef = push(tempRef);
      const playerId = playerPushRef.key!;
      
      // Add player to room in Firebase
      const playerRef = ref(database, `rooms/${code}/players/${playerId}`);
      await set(playerRef, {
        name: playerName,
        isAdmin: false,
        joinedAt: Date.now(),
      });
      
      // Initialize session and listener
      savePlayerToSession(playerId, playerName, code);
      attachRoomListener(code, playerId);
      
>>>>>>> origin/main
      dispatch({ type: 'SET_LOADING', payload: false });
      return true;
    } catch (error) {
      console.error('Error joining room:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to join room' });
      dispatch({ type: 'SET_LOADING', payload: false });
      return false;
    }
<<<<<<< HEAD
  }, [activateSession, user]);
=======
  }, [attachRoomListener]);
>>>>>>> origin/main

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
<<<<<<< HEAD
             id,
             name: data.name,
             uid: data.uid,
             sessionId: data.sessionId,
             joinedAt: data.joinedAt,
             isCreator: data.isAdmin || false,
=======
            id,
            name: data.name,
            isCreator: data.isAdmin || false,
>>>>>>> origin/main
            isAlive: data.isAlive !== undefined ? data.isAlive : true,
            role: data.role,
            hasVoted: data.hasVoted || false,
            votedFor: data.votedFor,
            loverId: data.loverId,
<<<<<<< HEAD
             isSheriff: data.isSheriff || false,
             presence: data.presence,
             removal: data.removal ?? { status: 'active' },
=======
>>>>>>> origin/main
          }))
        : [];
      
      return {
        id: roomData.id || code,
        code: roomData.roomCode || code,
        creatorId: roomData.adminId || roomData.creatorId,
<<<<<<< HEAD
        hostUid: roomData.hostUid,
        authority: roomData.authority,
=======
>>>>>>> origin/main
        players: playersArray,
        configuration: roomData.settings || {
          werewolfCount: 2,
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
<<<<<<< HEAD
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
=======
>>>>>>> origin/main
        cupidLinkedPlayers: roomData.cupidLinkedPlayers,
        nightKillTarget: roomData.nightKillTarget,
        lastKilledPlayer: roomData.lastKilledPlayer,
        winners: roomData.winners,
<<<<<<< HEAD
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
=======
        createdAt: roomData.createdAt ? new Date(roomData.createdAt) : new Date(),
>>>>>>> origin/main
      };
    } catch (error) {
      console.error('Error getting room:', error);
      return null;
    }
  }, []);

<<<<<<< HEAD
  const getActor = useCallback(() => requireAuthenticatedActor(
    user,
    state.currentPlayer,
    state.room,
    activeSessionIdRef.current,
  ), [state.currentPlayer, state.room, user]);

=======
>>>>>>> origin/main
  /**
   * Updates game settings (e.g., number of werewolves) in Firebase.
   */
  const updateConfiguration = useCallback(async (config: Partial<GameConfiguration>) => {
    if (!state.room) return;
    
    try {
<<<<<<< HEAD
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
=======
      const roomRef = ref(database, `rooms/${state.room.code}/settings`);
      const updates: Record<string, unknown> = {};

      // Update only provided fields
      if (config.werewolfCount !== undefined) updates.werewolfCount = config.werewolfCount;
      if (config.enabledRoles !== undefined) updates.enabledRoles = config.enabledRoles;
      if (config.voteAssistance !== undefined) updates.voteAssistance = config.voteAssistance;
      if (config.narratorEnabled !== undefined) updates.narratorEnabled = config.narratorEnabled;
      if (config.revealRoleOnDeath !== undefined) updates.revealRoleOnDeath = config.revealRoleOnDeath;
      if (config.timers !== undefined) updates.timers = config.timers;
      
      await update(roomRef, updates);
>>>>>>> origin/main
    } catch (error) {
      console.error('Error updating configuration:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to update configuration' });
    }
<<<<<<< HEAD
  }, [getActor, state.room]);
=======
  }, [state.room]);
>>>>>>> origin/main

  /**
   * Initializes the game:
   * 1. Assigns roles randomly based on configuration.
   * 2. Sets status to 'playing'.
   * 3. Transitions to the first night phase.
   */
  const startGame = useCallback(async () => {
    if (!state.room) return;
<<<<<<< HEAD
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
=======
    
    try {
      const narratorEnabled = state.room.configuration.narratorEnabled;
      const adminId = state.room.creatorId;
>>>>>>> origin/main
      
      // If narrator is OFF, the admin is a non-playing moderator.
      const playerIds = narratorEnabled 
        ? state.room.players.map(p => p.id)
        : state.room.players.filter(p => p.id !== adminId).map(p => p.id);
      
      const roleAssignments = assignRoles(playerIds, {
<<<<<<< HEAD
        werewolfCount: startConfiguration.werewolfCount,
        enabledRoles: startConfiguration.enabledRoles,
=======
        werewolfCount: state.room.configuration.werewolfCount,
        enabledRoles: state.room.configuration.enabledRoles,
>>>>>>> origin/main
      });
      
      // Batch update for all player roles
      const updates: Record<string, unknown> = {};
<<<<<<< HEAD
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
=======
      state.room.players.forEach(p => {
        const role = roleAssignments.get(p.id);
        if (role !== undefined) {
          updates[`rooms/${state.room!.code}/players/${p.id}/role`] = role;
          updates[`rooms/${state.room!.code}/players/${p.id}/isAlive`] = true;
          updates[`rooms/${state.room!.code}/players/${p.id}/hasVoted`] = false;
          updates[`rooms/${state.room!.code}/players/${p.id}/isSheriff`] = false;
>>>>>>> origin/main
        } else if (p.id === adminId && !narratorEnabled) {
          // Admin becomes moderator
          updates[`rooms/${state.room!.code}/players/${p.id}/role`] = null;
          updates[`rooms/${state.room!.code}/players/${p.id}/isAlive`] = false;
          updates[`rooms/${state.room!.code}/players/${p.id}/hasVoted`] = false;
          updates[`rooms/${state.room!.code}/players/${p.id}/isSheriff`] = false;
<<<<<<< HEAD
          updates[`roomPrivate/${state.room!.code}/players/${p.id}/role`] = null;
=======
>>>>>>> origin/main
        } else {
          console.error(`Player ${p.id} (${p.name}) was not assigned a role.`);
        }
      });
      
      // Set initial game state
      updates[`rooms/${state.room.code}/status`] = 'playing';
<<<<<<< HEAD
      updates[`rooms/${state.room.code}/lifecycleStatus`] = 'playing';
      updates[`rooms/${state.room.code}/phase`] = 'night';
      updates[`rooms/${state.room.code}/phaseVersion`] = nextPhaseVersion;
      updates[`rooms/${state.room.code}/gameInstanceId`] = gameInstanceId;
      updates[`rooms/${state.room.code}/startTransitionId`] = null;
      updates[`rooms/${state.room.code}/updatedAt`] = serverTimestamp();
      updates[`rooms/${state.room.code}/roomVersion`] = (state.room.roomVersion ?? 0) + 1;
=======
      updates[`rooms/${state.room.code}/phase`] = 'night';
>>>>>>> origin/main

      // Determine starting sub-phase
      // Use helper to handle logic including skip-werewolf logic if applicable at start
      // Note: getNextNightSubPhase(null, ...) handles the sequence start
      const { nextSubPhase } = getNextNightSubPhase(
        null,
        1,
<<<<<<< HEAD
        startConfiguration.enabledRoles,
        startConfiguration.werewolfCount
      );

      updates[`rooms/${state.room.code}/nightSubPhase`] = nextSubPhase;
      updates[`rooms/${state.room.code}/pendingDecision`] = createRolePendingDecision(
        nextSubPhase,
        assignedPlayers,
        startConfiguration,
        gameInstanceId,
        nextPhaseVersion,
      );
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
=======
        state.room.configuration.enabledRoles,
        state.room.configuration.werewolfCount
      );

      updates[`rooms/${state.room.code}/nightSubPhase`] = nextSubPhase;
      updates[`rooms/${state.room.code}/round`] = 1;
      
      await update(ref(database), updates);
    } catch (error) {
      console.error('Error starting game:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to start game' });
    }
  }, [state.room]);
>>>>>>> origin/main

  /**
   * Handles transitions between Day, Night, and Voting phases.
   * Also resets voting data when entering the voting phase.
   */
  const changePhase = useCallback(async (phase: GamePhase, forceVotingType?: 'sheriff' | 'exile') => {
    if (!state.room) return;
<<<<<<< HEAD
    let transitionId: string | null = null;
    try {
      const actor = getActor();
      if (!hasAuthority(actor, state.room)) throw new Error('Only the current host may advance the game.');
      transitionId = uuidv4();
      const claim = await runTransaction(ref(database, `rooms/${state.room.code}/phaseTransition`), current => {
        if (current && current.status === 'claimed') return;
        return {
          id: transitionId,
          status: 'claimed',
          ownerUid: actor.uid,
          ownerPlayerId: actor.playerId,
          expectedPhase: state.room?.phase,
          expectedPhaseVersion: state.room?.phaseVersion ?? 0,
          targetPhase: phase,
          claimedAt: Date.now(),
        };
      }, { applyLocally: false });
      if (!claim.committed) throw new Error('Another client is already advancing this phase.');
      const fresh = await get(ref(database, `rooms/${state.room.code}`));
      const freshRoom = fresh.val();
      if (!freshRoom || freshRoom.phase !== state.room.phase || (freshRoom.phaseVersion ?? 0) !== (state.room.phaseVersion ?? 0)
        || freshRoom.authority?.hostUid !== actor.uid || freshRoom.authority?.hostPlayerId !== actor.playerId) {
        throw new Error('The phase changed before this transition could be applied.');
      }
=======
    
    try {
>>>>>>> origin/main
      const updates: Record<string, unknown> = {};
      // Increment round only when night starts
      const newRound = phase === 'night' ? state.room.round + 1 : state.room.round;
      const roomCode = state.room.code;
      
      updates[`rooms/${roomCode}/phase`] = phase;
      updates[`rooms/${roomCode}/round`] = newRound;
<<<<<<< HEAD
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
          if (state.room.round === 1) {
=======

      // Determine voting type if entering Day
      if (phase === 'day') {
        if (forceVotingType) {
          updates[`rooms/${roomCode}/votingType`] = forceVotingType;
        } else {
          // If it's Day 1 or if the current Sheriff is dead/gone, we must elect a Sheriff.
          const sheriffAlive = state.room.players.some(p => p.isSheriff && p.isAlive);
          if (state.room.round === 1 || !sheriffAlive) {
>>>>>>> origin/main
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
<<<<<<< HEAD
        updates[`rooms/${roomCode}/pendingDecision`] = createRolePendingDecision(
          nextSubPhase,
          state.room.players,
          state.room.configuration,
          state.room.gameInstanceId!,
          (state.room.phaseVersion ?? 0) + 1,
        );
=======
>>>>>>> origin/main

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
<<<<<<< HEAD
      if (transitionId && state.room) {
        await runTransaction(ref(database, `rooms/${state.room.code}/phaseTransition`), current => current?.id === transitionId ? null : undefined)
          .catch(() => undefined);
      }
      console.error('Error changing phase:', error);
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Failed to change phase' });
    }
  }, [getActor, state.room]);
=======
      console.error('Error changing phase:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to change phase' });
    }
  }, [state.room]);
>>>>>>> origin/main

  /**
   * Sets the sheriff for the game.
   * Clears previous sheriff status and sets it for the target player.
   */
  const setSheriff = useCallback(async (playerId: string) => {
    if (!state.room) return;

    try {
<<<<<<< HEAD
      const actor = getActor();
      if (!hasAuthority(actor, state.room)) throw new Error('Only the current host may finalize the Sheriff election.');
=======
>>>>>>> origin/main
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
<<<<<<< HEAD
  }, [getActor, state.room]);

  const persistResolutionResult = useCallback(async (result: ResolutionResult) => {
    if (!state.room || !state.currentPlayer) return;
    const actor = getActor();
    const roomCode = state.room.code;
    const updates: Record<string, unknown> = {};
    result.players.forEach(player => {
      updates[`rooms/${roomCode}/players/${player.id}/isAlive`] = player.isAlive;
      updates[`rooms/${roomCode}/players/${player.id}/isSheriff`] = player.isSheriff || false;
    });
    if ((state.room.schemaVersion ?? 1) >= ROOM_SCHEMA_VERSION) {
      updates[`roomPrivate/${roomCode}/game/roleUseState`] = result.roleUseState;
      updates[`roomPrivate/${roomCode}/players/${actor.playerId}/roleUseState`] = result.roleUseState;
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
        updates[`rooms/${roomCode}/winners`] = result.victory.type;
        updates[`rooms/${roomCode}/victoryType`] = result.victory.type;
        updates[`rooms/${roomCode}/winnerPlayerIds`] = result.victory.winnerPlayerIds;
      } else if (result.resolution.nextPhase !== state.room.phase) {
        updates[`rooms/${roomCode}/phase`] = result.resolution.nextPhase;
        if (result.resolution.nextPhase === 'day') {
          updates[`rooms/${roomCode}/votingType`] = state.room.round === 1 ? 'sheriff' : 'exile';
          updates[`rooms/${roomCode}/nightKillTarget`] = null;
          updates[`rooms/${roomCode}/witchAction`] = null;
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
      const resolutionId = `${cause}:${state.room.round}:${playerId}`;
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
=======
  }, [state.room]);

  /**
   * Kills a player and handles the chain reaction for Lovers.
   */
  const killPlayer = useCallback(async (playerId: string) => {
    if (!state.room) return;

    try {
      const killedPlayer = state.room.players.find(p => p.id === playerId);
      const playersToKill = [playerId];

      // If the player is a lover, their partner must also die
      if (killedPlayer?.loverId) {
        playersToKill.push(killedPlayer.loverId);
      }

      const updates: Record<string, unknown> = {};
      playersToKill.forEach(pid => {
        updates[`rooms/${state.room!.code}/players/${pid}/isAlive`] = false;
      });
      // Track last killed for UI announcements
      updates[`rooms/${state.room.code}/lastKilledPlayer`] = playerId;

      await update(ref(database), updates);
    } catch (error) {
      console.error('Error killing player:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to kill player' });
    }
  }, [state.room]);
>>>>>>> origin/main

  /**
   * Advances the night sub-phase or transitions to Day if night ends.
   */
  const advanceNightStage = useCallback(async () => {
<<<<<<< HEAD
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
=======
    if (!state.room || state.room.phase !== 'night') return;
>>>>>>> origin/main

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
      const votes = state.room.votes || [];
      const currentRound = state.room.round;

      // Filter votes: Night phase, current round, from Werewolves
      const werewolfVotes = votes.filter(v =>
        v.phase === 'night' &&
        v.round === currentRound &&
        state.room!.players.find(p => p.id === v.voterId)?.role === 'werewolf'
      );

      // Tally votes
      const voteCounts: Record<string, number> = {};
      werewolfVotes.forEach(v => {
        voteCounts[v.targetId] = (voteCounts[v.targetId] || 0) + 1;
      });

      let maxVotes = 0;
      let candidates: string[] = [];

      Object.entries(voteCounts).forEach(([targetId, count]) => {
        if (count > maxVotes) {
          maxVotes = count;
          candidates = [targetId];
        } else if (count === maxVotes) {
          candidates.push(targetId);
        }
      });

      // Tie-breaking: If tie, no kill.
      if (candidates.length === 1) {
        calculatedKillTarget = candidates[0];
      }
      // Else (0 votes or tie) -> null
    }

    // Determine the final victim for this night
    // If we just calculated a target, use it. Otherwise use existing (e.g. from Witch phase logic if implemented later)
    const victimId = calculatedKillTarget || state.room.nightKillTarget;

    const updates: Record<string, unknown> = {};
    if (calculatedKillTarget !== null) {
       updates[`rooms/${state.room.code}/nightKillTarget`] = calculatedKillTarget;
    }

    if (isEnd) {
<<<<<<< HEAD
      await set(ref(database, `rooms/${state.room.code}/pendingDecision`), null);
      const resolutionId = `night:${state.room.round}`;
      const resolutionNow = Date.now();
      await claimNewResolution(state.room.code, coordinator, resolutionId, resolutionNow);
      const events: DeathEvent[] = [];
      if (victimId) {
        events.push({
          id: makeDeathEventId(resolutionId, 'werewolf_attack', victimId),
          playerId: victimId,
          cause: 'werewolf_attack',
        });
      }
      if (state.room.witchAction?.poisonTargetId) {
        events.push({
          id: makeDeathEventId(
            resolutionId,
            'witch_poison',
            state.room.witchAction.poisonTargetId,
            state.room.witchAction.actorId,
          ),
          playerId: state.room.witchAction.poisonTargetId,
          cause: 'witch_poison',
          sourcePlayerId: state.room.witchAction.actorId,
        });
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
        state.room.witchAction?.heal ? victimId ?? undefined : undefined,
      );
      await persistResolutionResult(result);
      await completeResolutionClaim(state.room.code, coordinator, resolutionId, Date.now());
    } else {
      // Advance Sub-phase
      updates[`rooms/${state.room.code}/nightSubPhase`] = nextSubPhase;
      const nextPhaseVersion = (state.room.phaseVersion ?? 0) + 1;
      updates[`rooms/${state.room.code}/phaseVersion`] = nextPhaseVersion;
      updates[`rooms/${state.room.code}/pendingDecision`] = createRolePendingDecision(
        nextSubPhase,
        state.room.players,
        state.room.configuration,
        state.room.gameInstanceId!,
        nextPhaseVersion,
      );
      updates[`rooms/${state.room.code}/updatedAt`] = serverTimestamp();
=======
      // Apply updates (like saving the kill target) before killing/changing phase
      if (Object.keys(updates).length > 0) {
        await update(ref(database), updates);
      }

      // Process night kills if any before waking up
      if (victimId) {
        await killPlayer(victimId);
      }
      await changePhase('day');
    } else {
      // Advance Sub-phase
      updates[`rooms/${state.room.code}/nightSubPhase`] = nextSubPhase;
>>>>>>> origin/main

      // Reset player vote status for the new sub-phase (so next role can act)
      state.room.players.forEach(p => {
        updates[`rooms/${state.room!.code}/players/${p.id}/hasVoted`] = false;
        updates[`rooms/${state.room!.code}/players/${p.id}/votedFor`] = null;
      });

      await update(ref(database), updates);
    }
<<<<<<< HEAD
  }, [getActor, state.room, persistResolutionResult]);
=======
  }, [state.room, changePhase, killPlayer]);
>>>>>>> origin/main

  /**
   * Updates the night sub-phase (e.g., used by the moderator or automated logic to wake specific roles).
   */
  const setNightSubPhase = useCallback(async (subPhase: NightSubPhase) => {
    if (!state.room) return;
    
    try {
<<<<<<< HEAD
      const actor = getActor();
      if (!hasAuthority(actor, state.room)) throw new Error('Only the current host may set the night stage.');
      const decisionSnapshot = await get(ref(database, `rooms/${state.room.code}/pendingDecision`));
      const pendingDecision = decisionSnapshot.val() as RolePendingDecision | null;
      if (pendingDecision && pendingDecision.status !== 'resolved' && pendingDecision.status !== 'fallback_claimed') {
        if (Date.now() < pendingDecision.deadlineAt) throw new Error('The current role decision is still pending.');
        await claimRoleDecisionFallback(state.room.code, actor, Date.now());
      }
      const nextPhaseVersion = (state.room.phaseVersion ?? 0) + 1;
      await update(ref(database, `rooms/${state.room.code}`), {
        nightSubPhase: subPhase,
        phaseVersion: nextPhaseVersion,
        pendingDecision: createRolePendingDecision(
          subPhase,
          state.room.players,
          state.room.configuration,
          state.room.gameInstanceId!,
          nextPhaseVersion,
        ),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      console.error('Error setting night subphase:', error);
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Failed to set night subphase' });
    }
  }, [getActor, state.room]);
=======
      const roomRef = ref(database, `rooms/${state.room.code}/nightSubPhase`);
      await set(roomRef, subPhase);
    } catch (error) {
      console.error('Error setting night subphase:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to set night subphase' });
    }
  }, [state.room]);
>>>>>>> origin/main

  /**
   * Submits a vote (Day) or Action (Night) to Firebase.
   */
  const submitVote = useCallback(async (targetId: string) => {
    if (!state.currentPlayer || !state.room) return;
<<<<<<< HEAD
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
        const allowedRole = state.room.nightSubPhase === 'werewolves' ? 'werewolf'
          : state.room.nightSubPhase === 'seer' ? 'seer'
            : state.room.nightSubPhase === 'cupid' ? 'cupid' : null;
        if (!allowedRole || state.currentPlayer.role !== allowedRole) throw new Error('Your role is not eligible during this night stage.');
      } else if (state.room.phase !== 'voting') {
        throw new Error('Voting is not open in the current phase.');
      }
=======
    
    try {
>>>>>>> origin/main
      const vote: Vote = {
        voterId: state.currentPlayer.id,
        targetId,
        phase: state.room.phase === 'voting' ? 'day' : 'night',
        round: state.room.round,
      };
<<<<<<< HEAD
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
=======
>>>>>>> origin/main
      
      const updates: Record<string, unknown> = {};
      // Mark player as having voted
      updates[`rooms/${state.room.code}/players/${state.currentPlayer.id}/hasVoted`] = true;
      updates[`rooms/${state.room.code}/players/${state.currentPlayer.id}/votedFor`] = targetId;
      
      // Add vote to the votes collection using push() for a unique ID
      const votesRef = ref(database, `rooms/${state.room.code}/votes`);
      const newVoteRef = push(votesRef);
<<<<<<< HEAD
      updates[`rooms/${state.room.code}/votes/${newVoteRef.key}`] = {
        ...vote,
        actorUid: actor.uid,
        gameInstanceId: actor.gameInstanceId,
        phaseVersion: actor.phaseVersion,
        actionId,
      };
      updates[`rooms/${state.room.code}/updatedAt`] = serverTimestamp();
=======
      updates[`rooms/${state.room.code}/votes/${newVoteRef.key}`] = vote;
>>>>>>> origin/main
      
      await update(ref(database), updates);
    } catch (error) {
      console.error('Error submitting vote:', error);
<<<<<<< HEAD
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Failed to submit vote' });
    }
  }, [getActor, state.currentPlayer, state.room]);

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
      const actionRef = ref(database, `roomPrivate/${state.room.code}/seerRequests/${state.room.gameInstanceId}/${actor.uid}`);
      const claim = await runTransaction(actionRef, current => current ? undefined : {
        id: actionId,
        actorPlayerId: actor.playerId,
        actorUid: actor.uid,
        targetPlayerId: targetId,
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
    }, state.room.players, state.room.roleUseState, state.room.round);
    if (!checked.ok || !checked.value) {
      dispatch({ type: 'SET_ERROR', payload: checked.error ?? 'Invalid Witch action' });
      return false;
    }
    // This ruleset intentionally permits using both one-use potions on the same night.
    const roleUseState = applyWitchConsumption(state.room.roleUseState, checked.value);
    try {
      await resolveRoleDecision(state.room.code, actor, 'witch', Date.now());
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'The Witch decision expired.' });
      return false;
    }
    const privateAction = {
      ...checked.value,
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

  const submitHunterShot = useCallback(async (targetId: string): Promise<boolean> => {
    if (!state.room?.activeResolution || !state.currentPlayer) return false;
    try {
      const actor = getActor();
      validateRoleActor(actor, state.currentPlayer, state.room, 'hunter', { alive: false });
      const action = state.room.activeResolution.pendingActions.find(item => item.type === 'hunter_shot' && item.actorId === actor.playerId);
      if (!action) throw new Error('The Hunter action is no longer pending.');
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
  }, [getActor, state.room, state.currentPlayer, persistResolutionResult]);

  const submitSheriffSuccessor = useCallback(async (successorId: string): Promise<boolean> => {
    if (!state.room?.activeResolution || !state.currentPlayer) return false;
    try {
      const actor = getActor();
      if (actor.playerId !== state.currentPlayer.id || actor.uid !== state.currentPlayer.uid || !state.currentPlayer.isSheriff) {
        throw new Error('Only the authenticated outgoing Sheriff may choose a successor.');
      }
      const action = state.room.activeResolution.pendingActions.find(item => item.type === 'sheriff_succession' && item.actorId === actor.playerId);
      if (!action) throw new Error('Sheriff succession is no longer pending.');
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
  }, [getActor, state.room, state.currentPlayer, persistResolutionResult]);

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
    const observed = observeAsLittleGirl(
      state.room.players,
      state.currentPlayer.id,
      state.room.phase,
      state.room.nightSubPhase,
      state.room.roleUseState,
    );
    if (!observed.ok || !observed.value) {
      dispatch({ type: 'SET_ERROR', payload: observed.error ?? 'Observation unavailable' });
      return null;
    }
    const actionId = `little-girl:${state.room.gameInstanceId}:${state.room.round}:${actor.playerId}`;
    const claim = await runTransaction(ref(database, `roomPrivate/${state.room.code}/actions/${state.room.gameInstanceId}/${actionId}`), current => {
      if (current) return;
      return {
        id: actionId,
        actorPlayerId: actor.playerId,
        actorUid: actor.uid,
        gameInstanceId: actor.gameInstanceId,
        phaseVersion: actor.phaseVersion,
        submittedAt: Date.now(),
        observationUsed: true,
      };
    }, { applyLocally: false });
    if (!claim.committed) {
      dispatch({ type: 'SET_ERROR', payload: 'The Little Girl observation was already used.' });
      return null;
    }
    // Only usage metadata is persisted. The observed identity remains in this caller's memory.
    await update(ref(database), {
      [`roomPrivate/${state.room.code}/players/${actor.playerId}/roleUseState`]: observed.value.roleUseState,
      [`roomPrivate/${state.room.code}/players/${actor.playerId}/littleGirlObservationUsed`]: true,
      [`rooms/${state.room.code}/updatedAt`]: serverTimestamp(),
    });
    return observed.value.observedPlayerId;
  }, [getActor, state.room, state.currentPlayer]);
=======
      dispatch({ type: 'SET_ERROR', payload: 'Failed to submit vote' });
    }
  }, [state.currentPlayer, state.room]);
>>>>>>> origin/main

  /**
   * Links two players as lovers (Cupid's action).
   */
  const linkLovers = useCallback(async (player1Id: string, player2Id: string) => {
<<<<<<< HEAD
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
=======
    if (!state.room) return;

    try {
      const updates: Record<string, unknown> = {};

      // Update room state
      updates[`rooms/${state.room.code}/cupidLinkedPlayers`] = [player1Id, player2Id];

      // Update players individually
      updates[`rooms/${state.room.code}/players/${player1Id}/loverId`] = player2Id;
      updates[`rooms/${state.room.code}/players/${player2Id}/loverId`] = player1Id;
>>>>>>> origin/main

      await update(ref(database), updates);
    } catch (error) {
      console.error('Error linking lovers:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to link lovers' });
    }
<<<<<<< HEAD
  }, [getActor, state.currentPlayer, state.room]);
=======
  }, [state.room]);
>>>>>>> origin/main


  /**
   * Sets the game state to 'finished' and records the winners.
   */
  const endGame = useCallback(async (winner: 'werewolves' | 'villagers' | 'lovers') => {
    if (!state.room) return;
    
    try {
<<<<<<< HEAD
      const actor = getActor();
      if (!hasAuthority(actor, state.room)) throw new Error('Only the current host may end the game.');
      const winnerPlayerIds = state.room.players
        .filter(player => winner === 'lovers'
          ? Boolean(player.loverId)
          : winner === 'werewolves'
            ? player.role === 'werewolf'
            : Boolean(player.role && player.role !== 'werewolf'))
        .map(player => player.id);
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
          finishedAt: Date.now(),
          updatedAt: Date.now(),
        };
      }, { applyLocally: false });
      if (!result.committed) throw new Error('The winner was already finalized or the game instance changed.');
=======
      const updates: Record<string, unknown> = {};
      updates[`rooms/${state.room.code}/phase`] = 'finished';
      updates[`rooms/${state.room.code}/winners`] = winner;
      
      await update(ref(database), updates);
>>>>>>> origin/main
    } catch (error) {
      console.error('Error ending game:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to end game' });
    }
<<<<<<< HEAD
  }, [getActor, state.room]);
=======
  }, [state.room]);
>>>>>>> origin/main

  /**
   * Resets the game to 'lobby' state to play again.
   * Cleans up all round-specific data but keeps players in the room.
   */
  const resetGame = useCallback(async () => {
    if (!state.room) return;
    
    try {
<<<<<<< HEAD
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
=======
>>>>>>> origin/main
      const updates: Record<string, unknown> = {};
      updates[`rooms/${state.room.code}/status`] = 'lobby';
      updates[`rooms/${state.room.code}/phase`] = 'waiting';
      updates[`rooms/${state.room.code}/nightSubPhase`] = null;
      updates[`rooms/${state.room.code}/round`] = 0;
      updates[`rooms/${state.room.code}/votes`] = [];
      updates[`rooms/${state.room.code}/nightKillTarget`] = null;
      updates[`rooms/${state.room.code}/witchHealUsed`] = false;
      updates[`rooms/${state.room.code}/witchKillUsed`] = false;
      updates[`rooms/${state.room.code}/witchKillTarget`] = null;
<<<<<<< HEAD
      updates[`rooms/${state.room.code}/witchAction`] = null;
      updates[`rooms/${state.room.code}/roleUseState`] = createRoleUseState();
      updates[`rooms/${state.room.code}/activeResolution`] = null;
      updates[`rooms/${state.room.code}/cupidLinkedPlayers`] = null;
      updates[`rooms/${state.room.code}/lastKilledPlayer`] = null;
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
      updates[`roomPrivate/${state.room.code}/cupidRequests`] = null;
      updates[`roomActions/${state.room.code}`] = null;
=======
      updates[`rooms/${state.room.code}/cupidLinkedPlayers`] = null;
      updates[`rooms/${state.room.code}/lastKilledPlayer`] = null;
      updates[`rooms/${state.room.code}/winners`] = null;
>>>>>>> origin/main
      
      // Reset individual player states
      state.room.players.forEach(p => {
        updates[`rooms/${state.room!.code}/players/${p.id}/role`] = null;
        updates[`rooms/${state.room!.code}/players/${p.id}/isAlive`] = true;
        updates[`rooms/${state.room!.code}/players/${p.id}/loverId`] = null;
        updates[`rooms/${state.room!.code}/players/${p.id}/hasVoted`] = false;
        updates[`rooms/${state.room!.code}/players/${p.id}/votedFor`] = null;
<<<<<<< HEAD
        updates[`rooms/${state.room!.code}/players/${p.id}/isSheriff`] = false;
        updates[`roomPrivate/${state.room!.code}/players/${p.id}/role`] = null;
        updates[`roomPrivate/${state.room!.code}/players/${p.id}/loverId`] = null;
        updates[`roomPrivate/${state.room!.code}/players/${p.id}/knownRoles`] = null;
        updates[`roomPrivate/${state.room!.code}/players/${p.id}/seerDiscoveries`] = null;
        updates[`roomPrivate/${state.room!.code}/players/${p.id}/witchAction`] = null;
        updates[`roomPrivate/${state.room!.code}/players/${p.id}/roleUseState`] = null;
=======
>>>>>>> origin/main
      });
      
      await update(ref(database), updates);
    } catch (error) {
      console.error('Error resetting game:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to reset game' });
    }
<<<<<<< HEAD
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
=======
  }, [state.room]);

  /**
   * Removes a player from the room (e.g., closing the tab or explicit leave).
   */
>>>>>>> origin/main
  const leaveRoom = useCallback(async () => {
    if (!state.room || !state.currentPlayer) return;
    
    try {
<<<<<<< HEAD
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
=======
      const playerRef = ref(database, `rooms/${state.room.code}/players/${state.currentPlayer.id}`);
      await remove(playerRef);
>>>>>>> origin/main
      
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
<<<<<<< HEAD
  }, [getActor, state.room, state.currentPlayer]);

  const isCreator = state.currentPlayer?.isCreator ?? false;

  useEffect(() => {
    const decision = state.room?.pendingDecision;
    if (!state.room || !decision || !isCreator) return;
    const actor = state.room.players.find(player => player.id === decision.actorId);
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

=======
  }, [state.room, state.currentPlayer]);

  const isCreator = state.currentPlayer?.isCreator ?? false;

>>>>>>> origin/main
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
<<<<<<< HEAD
    submitWitchAction,
    submitHunterShot,
    submitSheriffSuccessor,
    skipPendingAction,
    requestLittleGirlObservation,
    inspectAsSeer,
=======
>>>>>>> origin/main
    linkLovers,
    killPlayer,
    endGame,
    resetGame,
    leaveRoom,
    isCreator,
    setSheriff,
<<<<<<< HEAD
    transferHost,
    kickPlayer,
    closeRoom,
=======
>>>>>>> origin/main
  };

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}
