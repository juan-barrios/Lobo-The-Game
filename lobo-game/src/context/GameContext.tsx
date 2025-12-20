import { useReducer, type ReactNode, useCallback, useEffect, useRef } from 'react';
import { ref, set, get, onValue, push, update, remove } from 'firebase/database';
import { database } from '../firebase';
import type { GameRoom, Player, GameConfiguration, GamePhase, Vote, NightSubPhase, RoleType } from '../types/game';
import { generateRoomCode, assignRoles } from '../utils/roles';
import { GameContext, type GameContextType } from './gameContextType';

interface GameState {
  room: GameRoom | null;
  currentPlayer: Player | null;
  isLoading: boolean;
  error: string | null;
}

type GameAction =
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'SET_ERROR'; payload: string | null }
  | { type: 'SET_ROOM'; payload: GameRoom | null }
  | { type: 'SET_PLAYER'; payload: Player | null }
  | { type: 'UPDATE_ROOM'; payload: GameRoom }
  | { type: 'LEAVE_ROOM' };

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

// SessionStorage for player info (persists across page refreshes)
const PLAYER_ID_KEY = 'lobo_player_id';
const PLAYER_NAME_KEY = 'lobo_player_name';
const ROOM_CODE_KEY = 'lobo_room_code';

function savePlayerToSession(playerId: string, playerName: string, roomCode: string): void {
  try {
    sessionStorage.setItem(PLAYER_ID_KEY, playerId);
    sessionStorage.setItem(PLAYER_NAME_KEY, playerName);
    sessionStorage.setItem(ROOM_CODE_KEY, roomCode);
  } catch {
    // Ignore storage errors
  }
}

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

function clearPlayerSession(): void {
  try {
    sessionStorage.removeItem(PLAYER_ID_KEY);
    sessionStorage.removeItem(PLAYER_NAME_KEY);
    sessionStorage.removeItem(ROOM_CODE_KEY);
  } catch {
    // Ignore storage errors
  }
}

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

export function GameProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(gameReducer, initialState);
  const roomListenerRef = useRef<(() => void) | null>(null);

  const attachRoomListener = useCallback((roomCode: string, playerId: string) => {
    if (!roomCode || !playerId) return;

    if (roomListenerRef.current) {
      roomListenerRef.current();
    }

    const roomRef = ref(database, `rooms/${roomCode}`);
    const unsubscribe = onValue(roomRef, (snapshot) => {
      const roomData = snapshot.val();
      if (roomData) {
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
          },
          phase: roomData.status === 'lobby' ? 'waiting' : (roomData.phase || 'waiting'),
          nightSubPhase: roomData.nightSubPhase,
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

        const currentPlayer = playersArray.find(p => p.id === playerId);
        if (currentPlayer) {
          dispatch({ type: 'SET_PLAYER', payload: currentPlayer });
        }
      } else {
        dispatch({ type: 'SET_ROOM', payload: null });
        dispatch({ type: 'SET_PLAYER', payload: null });
        clearPlayerSession();
      }
    });

    roomListenerRef.current = unsubscribe;
  }, []);

  // Restore player session on mount
  useEffect(() => {
    const session = loadPlayerFromSession();
    if (session) {
      const { playerId, roomCode } = session;
      attachRoomListener(roomCode, playerId);
    }
    return () => {
      if (roomListenerRef.current) {
        roomListenerRef.current();
      }
    };
  }, [attachRoomListener]);

  const createRoom = useCallback(async (playerName: string): Promise<string | null> => {
    try {
      dispatch({ type: 'SET_LOADING', payload: true });
      
      // Generate unique player ID using Firebase push
      const tempRef = ref(database, 'temp');
      const playerPushRef = push(tempRef);
      const playerId = playerPushRef.key!;
      
      // Generate unique room code
      let roomCode = generateRoomCode();
      let roomExists = true;
      
      // Check if room code already exists
      while (roomExists) {
        const roomRef = ref(database, `rooms/${roomCode}`);
        const snapshot = await get(roomRef);
        if (!snapshot.exists()) {
          roomExists = false;
        } else {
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
        },
      };
      
      // Save room to Firebase
      const roomRef = ref(database, `rooms/${roomCode}`);
      await set(roomRef, roomData);
      
      // Save to session storage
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

  const joinRoom = useCallback(async (code: string, playerName: string): Promise<boolean> => {
    try {
      dispatch({ type: 'SET_LOADING', payload: true });
      
      // Check if room exists
      const roomRef = ref(database, `rooms/${code}`);
      const snapshot = await get(roomRef);
      
      if (!snapshot.exists()) {
        dispatch({ type: 'SET_ERROR', payload: 'Room not found' });
        dispatch({ type: 'SET_LOADING', payload: false });
        return false;
      }
      
      const roomData = snapshot.val();
      
      if (roomData.status !== 'lobby') {
        dispatch({ type: 'SET_ERROR', payload: 'Game already in progress' });
        dispatch({ type: 'SET_LOADING', payload: false });
        return false;
      }
      
      // Generate unique player ID using Firebase push
      const tempRef = ref(database, 'temp');
      const playerPushRef = push(tempRef);
      const playerId = playerPushRef.key!;
      
      // Add player to room
      const playerRef = ref(database, `rooms/${code}/players/${playerId}`);
      await set(playerRef, {
        name: playerName,
        isAdmin: false,
        joinedAt: Date.now(),
      });
      
      // Save to session storage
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

  const getRoom = useCallback(async (code: string): Promise<GameRoom | null> => {
    try {
      const roomRef = ref(database, `rooms/${code}`);
      const snapshot = await get(roomRef);
      
      if (!snapshot.exists()) {
        return null;
      }
      
      const roomData = snapshot.val();
      
      // Convert players object to array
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

  const updateConfiguration = useCallback(async (config: Partial<GameConfiguration>) => {
    if (!state.room) return;
    
    try {
      const roomRef = ref(database, `rooms/${state.room.code}/settings`);
      // Only include defined values to avoid Firebase error with undefined
      const updates: Record<string, unknown> = {};
      if (config.werewolfCount !== undefined) updates.werewolfCount = config.werewolfCount;
      if (config.enabledRoles !== undefined) updates.enabledRoles = config.enabledRoles;
      if (config.voteAssistance !== undefined) updates.voteAssistance = config.voteAssistance;
      if (config.narratorEnabled !== undefined) updates.narratorEnabled = config.narratorEnabled;
      
      await update(roomRef, updates);
    } catch (error) {
      console.error('Error updating configuration:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to update configuration' });
    }
  }, [state.room]);

  const startGame = useCallback(async () => {
    if (!state.room) return;
    
    try {
      // When narrator is OFF, admin acts as moderator and should not get a role
      const narratorEnabled = state.room.configuration.narratorEnabled;
      const adminId = state.room.creatorId;
      
      // Filter out admin if narrator is OFF
      const playerIds = narratorEnabled 
        ? state.room.players.map(p => p.id)
        : state.room.players.filter(p => p.id !== adminId).map(p => p.id);
      
      const roleAssignments = assignRoles(playerIds, {
        werewolfCount: state.room.configuration.werewolfCount,
        enabledRoles: state.room.configuration.enabledRoles,
      });
      
      // Update each player with their role
      const updates: Record<string, unknown> = {};
      state.room.players.forEach(p => {
        const role = roleAssignments.get(p.id);
        if (role !== undefined) {
          // Player gets a role
          updates[`rooms/${state.room!.code}/players/${p.id}/role`] = role;
          updates[`rooms/${state.room!.code}/players/${p.id}/isAlive`] = true;
          updates[`rooms/${state.room!.code}/players/${p.id}/hasVoted`] = false;
        } else if (p.id === adminId && !narratorEnabled) {
          // Admin when narrator is OFF - no role, acts as moderator
          updates[`rooms/${state.room!.code}/players/${p.id}/role`] = null;
          updates[`rooms/${state.room!.code}/players/${p.id}/isAlive`] = false; // Not participating
          updates[`rooms/${state.room!.code}/players/${p.id}/hasVoted`] = false;
        } else {
          // This should never happen - log error
          console.error(`Player ${p.id} (${p.name}) was not assigned a role when they should have been`);
        }
      });
      
      const hasCupid = state.room.configuration.enabledRoles.includes('cupid');
      
      updates[`rooms/${state.room.code}/status`] = 'playing';
      updates[`rooms/${state.room.code}/phase`] = 'night';
      updates[`rooms/${state.room.code}/nightSubPhase`] = hasCupid ? 'cupid' : 'seer';
      updates[`rooms/${state.room.code}/round`] = 1;
      
      await update(ref(database), updates);
    } catch (error) {
      console.error('Error starting game:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to start game' });
    }
  }, [state.room]);

  const changePhase = useCallback(async (phase: GamePhase) => {
    if (!state.room) return;
    
    try {
      const updates: Record<string, unknown> = {};
      const newRound = phase === 'night' ? state.room.round + 1 : state.room.round;
      const roomCode = state.room.code;
      
      updates[`rooms/${roomCode}/phase`] = phase;
      updates[`rooms/${roomCode}/round`] = newRound;
      
      if (phase === 'voting') {
        // If we are already in voting, this is a retry
        const currentAttempt = state.room.phase === 'voting' ? (state.room.votingAttempt || 0) : 0;
        // If we are coming from day, it's the first attempt (0).
        // If we call changePhase('voting') while in 'voting', it means retry, so increment.
        const nextAttempt = state.room.phase === 'voting' ? currentAttempt + 1 : 0;

        updates[`rooms/${roomCode}/votingAttempt`] = nextAttempt;
        updates[`rooms/${roomCode}/votes`] = [];

        state.room.players.forEach(p => {
          updates[`rooms/${roomCode}/players/${p.id}/hasVoted`] = false;
          updates[`rooms/${roomCode}/players/${p.id}/votedFor`] = null;
        });
      } else {
        // Reset attempt count when leaving voting
        updates[`rooms/${roomCode}/votingAttempt`] = 0;
      }
      
      await update(ref(database), updates);
    } catch (error) {
      console.error('Error changing phase:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to change phase' });
    }
  }, [state.room]);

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
      updates[`rooms/${state.room.code}/players/${state.currentPlayer.id}/hasVoted`] = true;
      updates[`rooms/${state.room.code}/players/${state.currentPlayer.id}/votedFor`] = targetId;
      
      // Use push to generate a unique key for the vote to avoid race conditions
      const votesRef = ref(database, `rooms/${state.room.code}/votes`);
      const newVoteRef = push(votesRef);
      updates[`rooms/${state.room.code}/votes/${newVoteRef.key}`] = vote;
      
      await update(ref(database), updates);
    } catch (error) {
      console.error('Error submitting vote:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to submit vote' });
    }
  }, [state.currentPlayer, state.room]);

  const killPlayer = useCallback(async (playerId: string) => {
    if (!state.room) return;
    
    try {
      const killedPlayer = state.room.players.find(p => p.id === playerId);
      const playersToKill = [playerId];
      
      if (killedPlayer?.loverId) {
        playersToKill.push(killedPlayer.loverId);
      }
      
      const updates: Record<string, unknown> = {};
      playersToKill.forEach(pid => {
        updates[`rooms/${state.room!.code}/players/${pid}/isAlive`] = false;
      });
      updates[`rooms/${state.room.code}/lastKilledPlayer`] = playerId;
      
      await update(ref(database), updates);
    } catch (error) {
      console.error('Error killing player:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to kill player' });
    }
  }, [state.room]);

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

  const leaveRoom = useCallback(async () => {
    if (!state.room || !state.currentPlayer) return;
    
    try {
      const playerRef = ref(database, `rooms/${state.room.code}/players/${state.currentPlayer.id}`);
      await remove(playerRef);
      
      dispatch({ type: 'LEAVE_ROOM' });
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
    submitVote,
    killPlayer,
    endGame,
    resetGame,
    leaveRoom,
    isCreator,
  };

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}
