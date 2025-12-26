import { useReducer, type ReactNode, useCallback, useEffect, useRef } from 'react';
import { ref, set, get, onValue, push, update, remove } from 'firebase/database';
import { database } from '../firebase';
import type { GameRoom, Player, GameConfiguration, GamePhase, Vote, NightSubPhase, RoleType } from '../types/game';
import { generateRoomCode, assignRoles } from '../utils/roles';
import { getNextNightSubPhase, checkWinCondition } from '../utils/gameLogic';
import { GameContext, type GameContextType } from './gameContextType';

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
  role?: RoleType;
  isAlive?: boolean;
  hasVoted?: boolean;
  votedFor?: string;
  loverId?: string;
}

const initialState: GameState = {
  room: null,
  currentPlayer: null,
  isLoading: false,
  error: null,
};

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
      clearPlayerSession();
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

  // Ref to store the unsubscribe function for the active Firebase listener
  const roomListenerRef = useRef<(() => void) | null>(null);

  /**
   * Sets up a real-time listener for a specific room code in Firebase.
   * This ensures the UI updates instantly when any data in the room changes.
   *
   * @param roomCode - The room code to listen to.
   * @param playerId - The ID of the current player (to extract their specific data).
   */
  const attachRoomListener = useCallback((roomCode: string, playerId: string) => {
    if (!roomCode || !playerId) return;

    // Clean up existing listener if any
    if (roomListenerRef.current) {
      roomListenerRef.current();
    }

    const roomRef = ref(database, `rooms/${roomCode}`);

    // onValue triggers every time data at 'rooms/{roomCode}' changes
    const unsubscribe = onValue(roomRef, (snapshot) => {
      const roomData = snapshot.val();

      if (roomData) {
        // Transform Firebase object structure (dictionary) into Array for React
        const playersArray = roomData.players
          ? Object.entries(roomData.players as Record<string, FirebasePlayerData>).map(([id, data]) => ({
              id,
              name: data.name,
              isCreator: data.isAdmin || false,
              isAlive: data.isAlive !== undefined ? data.isAlive : true,
              role: data.role,
              hasVoted: data.hasVoted || false,
              votedFor: data.votedFor,
              loverId: data.loverId,
            }))
          : [];

        // Construct the GameRoom object from raw Firebase data
        const room: GameRoom = {
          id: roomData.id || roomCode,
          code: roomData.roomCode || roomCode,
          creatorId: roomData.adminId || roomData.creatorId,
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
          witchKillTarget: roomData.witchKillTarget,
          cupidLinkedPlayers: roomData.cupidLinkedPlayers,
          nightKillTarget: roomData.nightKillTarget,
          lastKilledPlayer: roomData.lastKilledPlayer,
          winners: roomData.winners,
          createdAt: roomData.createdAt ? new Date(roomData.createdAt) : new Date(),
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
        clearPlayerSession();
      }
    });

    roomListenerRef.current = unsubscribe;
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
    }
    // Cleanup listener on unmount
    return () => {
      if (roomListenerRef.current) {
        roomListenerRef.current();
      }
    };
  }, [attachRoomListener]);

  /**
   * Creates a new game room.
   * 1. Generates a unique room code.
   * 2. Pushes the creator's player data.
   * 3. Sets initial room state in Firebase.
   */
  const createRoom = useCallback(async (playerName: string): Promise<string | null> => {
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
      };
      
      // Persist to Firebase
      const roomRef = ref(database, `rooms/${roomCode}`);
      await set(roomRef, roomData);
      
      // Initialize session and listener
      savePlayerToSession(playerId, playerName, roomCode);
      attachRoomListener(roomCode, playerId);
      
      dispatch({ type: 'SET_LOADING', payload: false });
      return roomCode;
    } catch (error) {
      console.error('Error creating room:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to create room' });
      dispatch({ type: 'SET_LOADING', payload: false });
      return null;
    }
  }, [attachRoomListener]);

  /**
   * Joins an existing room.
   * 1. Validates room existence and 'lobby' status.
   * 2. Adds new player to the players list.
   */
  const joinRoom = useCallback(async (code: string, playerName: string): Promise<boolean> => {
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
      
      dispatch({ type: 'SET_LOADING', payload: false });
      return true;
    } catch (error) {
      console.error('Error joining room:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to join room' });
      dispatch({ type: 'SET_LOADING', payload: false });
      return false;
    }
  }, [attachRoomListener]);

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
            isCreator: data.isAdmin || false,
            isAlive: data.isAlive !== undefined ? data.isAlive : true,
            role: data.role,
            hasVoted: data.hasVoted || false,
            votedFor: data.votedFor,
            loverId: data.loverId,
          }))
        : [];
      
      return {
        id: roomData.id || code,
        code: roomData.roomCode || code,
        creatorId: roomData.adminId || roomData.creatorId,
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
        cupidLinkedPlayers: roomData.cupidLinkedPlayers,
        nightKillTarget: roomData.nightKillTarget,
        lastKilledPlayer: roomData.lastKilledPlayer,
        winners: roomData.winners,
        createdAt: roomData.createdAt ? new Date(roomData.createdAt) : new Date(),
      };
    } catch (error) {
      console.error('Error getting room:', error);
      return null;
    }
  }, []);

  /**
   * Updates game settings (e.g., number of werewolves) in Firebase.
   */
  const updateConfiguration = useCallback(async (config: Partial<GameConfiguration>) => {
    if (!state.room) return;
    
    try {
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
    } catch (error) {
      console.error('Error updating configuration:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to update configuration' });
    }
  }, [state.room]);

  /**
   * Initializes the game:
   * 1. Assigns roles randomly based on configuration.
   * 2. Sets status to 'playing'.
   * 3. Transitions to the first night phase.
   */
  const startGame = useCallback(async () => {
    if (!state.room) return;
    
    try {
      const narratorEnabled = state.room.configuration.narratorEnabled;
      const adminId = state.room.creatorId;
      
      // If narrator is OFF, the admin is a non-playing moderator.
      const playerIds = narratorEnabled 
        ? state.room.players.map(p => p.id)
        : state.room.players.filter(p => p.id !== adminId).map(p => p.id);
      
      const roleAssignments = assignRoles(playerIds, {
        werewolfCount: state.room.configuration.werewolfCount,
        enabledRoles: state.room.configuration.enabledRoles,
      });
      
      // Batch update for all player roles
      const updates: Record<string, unknown> = {};
      state.room.players.forEach(p => {
        const role = roleAssignments.get(p.id);
        if (role !== undefined) {
          updates[`rooms/${state.room!.code}/players/${p.id}/role`] = role;
          updates[`rooms/${state.room!.code}/players/${p.id}/isAlive`] = true;
          updates[`rooms/${state.room!.code}/players/${p.id}/hasVoted`] = false;
          updates[`rooms/${state.room!.code}/players/${p.id}/isSheriff`] = false;
        } else if (p.id === adminId && !narratorEnabled) {
          // Admin becomes moderator
          updates[`rooms/${state.room!.code}/players/${p.id}/role`] = null;
          updates[`rooms/${state.room!.code}/players/${p.id}/isAlive`] = false;
          updates[`rooms/${state.room!.code}/players/${p.id}/hasVoted`] = false;
          updates[`rooms/${state.room!.code}/players/${p.id}/isSheriff`] = false;
        } else {
          console.error(`Player ${p.id} (${p.name}) was not assigned a role.`);
        }
      });
      
      // Set initial game state
      updates[`rooms/${state.room.code}/status`] = 'playing';
      updates[`rooms/${state.room.code}/phase`] = 'night';

      // Determine starting sub-phase
      // Use helper to handle logic including skip-werewolf logic if applicable at start
      // Note: getNextNightSubPhase(null, ...) handles the sequence start
      const { nextSubPhase } = getNextNightSubPhase(
        null,
        1,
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

  /**
   * Handles transitions between Day, Night, and Voting phases.
   * Also resets voting data when entering the voting phase.
   */
  const changePhase = useCallback(async (phase: GamePhase, forceVotingType?: 'sheriff' | 'exile') => {
    if (!state.room) return;
    
    try {
      const updates: Record<string, unknown> = {};
      // Increment round only when night starts
      const newRound = phase === 'night' ? state.room.round + 1 : state.room.round;
      const roomCode = state.room.code;
      
      updates[`rooms/${roomCode}/phase`] = phase;
      updates[`rooms/${roomCode}/round`] = newRound;

      // Determine voting type if entering Day
      if (phase === 'day') {
        if (forceVotingType) {
          updates[`rooms/${roomCode}/votingType`] = forceVotingType;
        } else {
          // If it's Day 1 or if the current Sheriff is dead/gone, we must elect a Sheriff.
          const sheriffAlive = state.room.players.some(p => p.isSheriff && p.isAlive);
          if (state.room.round === 1 || !sheriffAlive) {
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
      console.error('Error changing phase:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to change phase' });
    }
  }, [state.room]);

  /**
   * Sets the sheriff for the game.
   * Clears previous sheriff status and sets it for the target player.
   */
  const setSheriff = useCallback(async (playerId: string) => {
    if (!state.room) return;

    try {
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

  /**
   * Advances the night sub-phase or transitions to Day if night ends.
   */
  const advanceNightStage = useCallback(async () => {
    if (!state.room || state.room.phase !== 'night') return;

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
      // Apply updates (like saving the kill target) before killing/changing phase
      if (Object.keys(updates).length > 0) {
        await update(ref(database), updates);
      }

      let winningTeam = null;

      // Process night kills if any before waking up
      if (victimId) {
        // Simulate death locally to check for win condition before transitioning
        // We must account for the victim AND their potential lover
        const victim = state.room.players.find(p => p.id === victimId);
        const deadIds = [victimId];
        if (victim?.loverId) {
           deadIds.push(victim.loverId);
        }

        const simulatedPlayers = state.room.players.map(p => {
           if (deadIds.includes(p.id)) {
             return { ...p, isAlive: false };
           }
           return p;
        });

        winningTeam = checkWinCondition(simulatedPlayers);

        await killPlayer(victimId);
      }

      if (winningTeam) {
        await endGame(winningTeam);
      } else {
        await changePhase('day');
      }
    } else {
      // Advance Sub-phase
      updates[`rooms/${state.room.code}/nightSubPhase`] = nextSubPhase;

      // Reset player vote status for the new sub-phase (so next role can act)
      state.room.players.forEach(p => {
        updates[`rooms/${state.room!.code}/players/${p.id}/hasVoted`] = false;
        updates[`rooms/${state.room!.code}/players/${p.id}/votedFor`] = null;
      });

      await update(ref(database), updates);
    }
  }, [state.room, changePhase, killPlayer]);

  /**
   * Updates the night sub-phase (e.g., used by the moderator or automated logic to wake specific roles).
   */
  const setNightSubPhase = useCallback(async (subPhase: NightSubPhase) => {
    if (!state.room) return;
    
    try {
      const roomRef = ref(database, `rooms/${state.room.code}/nightSubPhase`);
      await set(roomRef, subPhase);
    } catch (error) {
      console.error('Error setting night subphase:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to set night subphase' });
    }
  }, [state.room]);

  /**
   * Submits a vote (Day) or Action (Night) to Firebase.
   */
  const submitVote = useCallback(async (targetId: string) => {
    if (!state.currentPlayer || !state.room) return;
    
    try {
      const vote: Vote = {
        voterId: state.currentPlayer.id,
        targetId,
        phase: state.room.phase === 'voting' ? 'day' : 'night',
        round: state.room.round,
      };
      
      const updates: Record<string, unknown> = {};
      // Mark player as having voted
      updates[`rooms/${state.room.code}/players/${state.currentPlayer.id}/hasVoted`] = true;
      updates[`rooms/${state.room.code}/players/${state.currentPlayer.id}/votedFor`] = targetId;
      
      // Add vote to the votes collection using push() for a unique ID
      const votesRef = ref(database, `rooms/${state.room.code}/votes`);
      const newVoteRef = push(votesRef);
      updates[`rooms/${state.room.code}/votes/${newVoteRef.key}`] = vote;
      
      await update(ref(database), updates);
    } catch (error) {
      console.error('Error submitting vote:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to submit vote' });
    }
  }, [state.currentPlayer, state.room]);

  /**
   * Links two players as lovers (Cupid's action).
   */
  const linkLovers = useCallback(async (player1Id: string, player2Id: string) => {
    if (!state.room) return;

    try {
      const updates: Record<string, unknown> = {};

      // Update room state
      updates[`rooms/${state.room.code}/cupidLinkedPlayers`] = [player1Id, player2Id];

      // Update players individually
      updates[`rooms/${state.room.code}/players/${player1Id}/loverId`] = player2Id;
      updates[`rooms/${state.room.code}/players/${player2Id}/loverId`] = player1Id;

      await update(ref(database), updates);
    } catch (error) {
      console.error('Error linking lovers:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to link lovers' });
    }
  }, [state.room]);


  /**
   * Sets the game state to 'finished' and records the winners.
   */
  const endGame = useCallback(async (winner: 'werewolves' | 'villagers' | 'lovers') => {
    if (!state.room) return;
    
    try {
      const updates: Record<string, unknown> = {};
      updates[`rooms/${state.room.code}/phase`] = 'finished';
      updates[`rooms/${state.room.code}/winners`] = winner;
      
      await update(ref(database), updates);
    } catch (error) {
      console.error('Error ending game:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to end game' });
    }
  }, [state.room]);

  /**
   * Resets the game to 'lobby' state to play again.
   * Cleans up all round-specific data but keeps players in the room.
   */
  const resetGame = useCallback(async () => {
    if (!state.room) return;
    
    try {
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
      updates[`rooms/${state.room.code}/cupidLinkedPlayers`] = null;
      updates[`rooms/${state.room.code}/lastKilledPlayer`] = null;
      updates[`rooms/${state.room.code}/winners`] = null;
      
      // Reset individual player states
      state.room.players.forEach(p => {
        updates[`rooms/${state.room!.code}/players/${p.id}/role`] = null;
        updates[`rooms/${state.room!.code}/players/${p.id}/isAlive`] = true;
        updates[`rooms/${state.room!.code}/players/${p.id}/loverId`] = null;
        updates[`rooms/${state.room!.code}/players/${p.id}/hasVoted`] = false;
        updates[`rooms/${state.room!.code}/players/${p.id}/votedFor`] = null;
      });
      
      await update(ref(database), updates);
    } catch (error) {
      console.error('Error resetting game:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to reset game' });
    }
  }, [state.room]);

  /**
   * Removes a player from the room (e.g., closing the tab or explicit leave).
   */
  const leaveRoom = useCallback(async () => {
    if (!state.room || !state.currentPlayer) return;
    
    try {
      const playerRef = ref(database, `rooms/${state.room.code}/players/${state.currentPlayer.id}`);
      await remove(playerRef);
      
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
  }, [state.room, state.currentPlayer]);

  const isCreator = state.currentPlayer?.isCreator ?? false;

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
    linkLovers,
    killPlayer,
    endGame,
    resetGame,
    leaveRoom,
    isCreator,
    setSheriff,
  };

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}
