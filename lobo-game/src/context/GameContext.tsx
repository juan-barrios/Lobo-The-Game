import { useReducer, type ReactNode, useCallback } from 'react';
import { v4 as uuidv4 } from 'uuid';
import type { GameRoom, Player, GameConfiguration, GamePhase, Vote, NightSubPhase } from '../types/game';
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
  | { type: 'CREATE_ROOM'; payload: { room: GameRoom; player: Player } }
  | { type: 'JOIN_ROOM'; payload: { room: GameRoom; player: Player } }
  | { type: 'UPDATE_ROOM'; payload: GameRoom }
  | { type: 'ADD_PLAYER'; payload: Player }
  | { type: 'REMOVE_PLAYER'; payload: string }
  | { type: 'UPDATE_CONFIGURATION'; payload: Partial<GameConfiguration> }
  | { type: 'START_GAME' }
  | { type: 'CHANGE_PHASE'; payload: GamePhase }
  | { type: 'SET_NIGHT_SUBPHASE'; payload: NightSubPhase }
  | { type: 'SUBMIT_VOTE'; payload: Vote }
  | { type: 'KILL_PLAYER'; payload: string }
  | { type: 'END_GAME'; payload: 'werewolves' | 'villagers' | 'lovers' }
  | { type: 'RESET_GAME' }
  | { type: 'LEAVE_ROOM' };

const initialState: GameState = {
  room: null,
  currentPlayer: null,
  isLoading: false,
  error: null,
};

// Storage for rooms (simulating backend - will be replaced with Firebase)
const roomsStorage = new Map<string, GameRoom>();

function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'SET_LOADING':
      return { ...state, isLoading: action.payload };
    
    case 'SET_ERROR':
      return { ...state, error: action.payload };
    
    case 'CREATE_ROOM':
      roomsStorage.set(action.payload.room.code, action.payload.room);
      return {
        ...state,
        room: action.payload.room,
        currentPlayer: action.payload.player,
        isLoading: false,
        error: null,
      };
    
    case 'JOIN_ROOM':
      roomsStorage.set(action.payload.room.code, action.payload.room);
      return {
        ...state,
        room: action.payload.room,
        currentPlayer: action.payload.player,
        isLoading: false,
        error: null,
      };
    
    case 'UPDATE_ROOM':
      roomsStorage.set(action.payload.code, action.payload);
      return { ...state, room: action.payload };
    
    case 'ADD_PLAYER': {
      if (!state.room) return state;
      const updatedRoom = {
        ...state.room,
        players: [...state.room.players, action.payload],
      };
      roomsStorage.set(updatedRoom.code, updatedRoom);
      return { ...state, room: updatedRoom };
    }
    
    case 'REMOVE_PLAYER': {
      if (!state.room) return state;
      const updatedRoom = {
        ...state.room,
        players: state.room.players.filter(p => p.id !== action.payload),
      };
      roomsStorage.set(updatedRoom.code, updatedRoom);
      return { ...state, room: updatedRoom };
    }
    
    case 'UPDATE_CONFIGURATION': {
      if (!state.room) return state;
      const updatedRoom = {
        ...state.room,
        configuration: { ...state.room.configuration, ...action.payload },
      };
      roomsStorage.set(updatedRoom.code, updatedRoom);
      return { ...state, room: updatedRoom };
    }
    
    case 'START_GAME': {
      if (!state.room) return state;
      
      const playerIds = state.room.players.map(p => p.id);
      const roleAssignments = assignRoles(playerIds, {
        werewolfCount: state.room.configuration.werewolfCount,
        enabledRoles: state.room.configuration.enabledRoles,
      });
      
      const playersWithRoles = state.room.players.map(p => ({
        ...p,
        role: roleAssignments.get(p.id),
        isAlive: true,
        hasVoted: false,
      }));
      
      const hasCupid = state.room.configuration.enabledRoles.includes('cupid');
      
      const updatedRoom: GameRoom = {
        ...state.room,
        players: playersWithRoles,
        phase: 'night',
        nightSubPhase: hasCupid ? 'cupid' : 'seer',
        round: 1,
      };
      
      roomsStorage.set(updatedRoom.code, updatedRoom);
      
      // Update current player with their role
      const updatedCurrentPlayer = playersWithRoles.find(p => p.id === state.currentPlayer?.id) ?? null;
      
      return { ...state, room: updatedRoom, currentPlayer: updatedCurrentPlayer };
    }
    
    case 'CHANGE_PHASE': {
      if (!state.room) return state;
      const newRound = action.payload === 'night' ? state.room.round + 1 : state.room.round;
      const updatedRoom = {
        ...state.room,
        phase: action.payload,
        round: newRound,
        votes: action.payload === 'voting' ? [] : state.room.votes,
        players: state.room.players.map(p => ({ ...p, hasVoted: false, votedFor: undefined })),
      };
      roomsStorage.set(updatedRoom.code, updatedRoom);
      return { ...state, room: updatedRoom };
    }
    
    case 'SET_NIGHT_SUBPHASE': {
      if (!state.room) return state;
      const updatedRoom = { ...state.room, nightSubPhase: action.payload };
      roomsStorage.set(updatedRoom.code, updatedRoom);
      return { ...state, room: updatedRoom };
    }
    
    case 'SUBMIT_VOTE': {
      if (!state.room || !state.currentPlayer) return state;
      const updatedPlayers = state.room.players.map(p =>
        p.id === state.currentPlayer?.id
          ? { ...p, hasVoted: true, votedFor: action.payload.targetId }
          : p
      );
      const updatedRoom = {
        ...state.room,
        players: updatedPlayers,
        votes: [...state.room.votes, action.payload],
      };
      roomsStorage.set(updatedRoom.code, updatedRoom);
      
      const updatedCurrentPlayer = updatedPlayers.find(p => p.id === state.currentPlayer?.id) ?? null;
      
      return { ...state, room: updatedRoom, currentPlayer: updatedCurrentPlayer };
    }
    
    case 'KILL_PLAYER': {
      if (!state.room) return state;
      const killedPlayer = state.room.players.find(p => p.id === action.payload);
      
      const playersToKill = [action.payload];
      
      // Check for lovers death
      if (killedPlayer?.loverId) {
        playersToKill.push(killedPlayer.loverId);
      }
      
      const updatedPlayers = state.room.players.map(p =>
        playersToKill.includes(p.id) ? { ...p, isAlive: false } : p
      );
      
      const updatedRoom = {
        ...state.room,
        players: updatedPlayers,
        lastKilledPlayer: action.payload,
      };
      roomsStorage.set(updatedRoom.code, updatedRoom);
      
      const updatedCurrentPlayer = updatedPlayers.find(p => p.id === state.currentPlayer?.id) ?? null;
      
      return { ...state, room: updatedRoom, currentPlayer: updatedCurrentPlayer };
    }
    
    case 'END_GAME': {
      if (!state.room) return state;
      const updatedRoom = {
        ...state.room,
        phase: 'finished' as GamePhase,
        winners: action.payload,
      };
      roomsStorage.set(updatedRoom.code, updatedRoom);
      return { ...state, room: updatedRoom };
    }
    
    case 'RESET_GAME': {
      if (!state.room) return state;
      const updatedRoom: GameRoom = {
        ...state.room,
        phase: 'waiting',
        nightSubPhase: undefined,
        round: 0,
        votes: [],
        nightKillTarget: undefined,
        witchHealUsed: false,
        witchKillUsed: false,
        witchKillTarget: undefined,
        cupidLinkedPlayers: undefined,
        lastKilledPlayer: undefined,
        winners: undefined,
        players: state.room.players.map(p => ({
          ...p,
          role: undefined,
          isAlive: true,
          loverId: undefined,
          hasVoted: false,
          votedFor: undefined,
        })),
      };
      roomsStorage.set(updatedRoom.code, updatedRoom);
      
      const updatedCurrentPlayer = updatedRoom.players.find(p => p.id === state.currentPlayer?.id) ?? null;
      
      return { ...state, room: updatedRoom, currentPlayer: updatedCurrentPlayer };
    }
    
    case 'LEAVE_ROOM':
      return { ...initialState };
    
    default:
      return state;
  }
}

export function GameProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(gameReducer, initialState);

  const createRoom = useCallback((playerName: string) => {
    const playerId = uuidv4();
    const roomCode = generateRoomCode();
    
    const player: Player = {
      id: playerId,
      name: playerName,
      isAlive: true,
      isCreator: true,
    };
    
    const room: GameRoom = {
      id: uuidv4(),
      code: roomCode,
      creatorId: playerId,
      players: [player],
      configuration: {
        werewolfCount: 2,
        enabledRoles: ['werewolf', 'villager', 'seer'],
        voteAssistance: true,
        narratorEnabled: false,
      },
      phase: 'waiting',
      round: 0,
      votes: [],
      witchHealUsed: false,
      witchKillUsed: false,
      createdAt: new Date(),
    };
    
    dispatch({ type: 'CREATE_ROOM', payload: { room, player } });
  }, []);

  const joinRoom = useCallback((code: string, playerName: string): boolean => {
    const existingRoom = roomsStorage.get(code);
    if (!existingRoom) {
      dispatch({ type: 'SET_ERROR', payload: 'Room not found' });
      return false;
    }
    
    if (existingRoom.phase !== 'waiting') {
      dispatch({ type: 'SET_ERROR', payload: 'Game already in progress' });
      return false;
    }
    
    const playerId = uuidv4();
    const player: Player = {
      id: playerId,
      name: playerName,
      isAlive: true,
      isCreator: false,
    };
    
    const updatedRoom = {
      ...existingRoom,
      players: [...existingRoom.players, player],
    };
    
    dispatch({ type: 'JOIN_ROOM', payload: { room: updatedRoom, player } });
    return true;
  }, []);

  const updateConfiguration = useCallback((config: Partial<GameConfiguration>) => {
    dispatch({ type: 'UPDATE_CONFIGURATION', payload: config });
  }, []);

  const startGame = useCallback(() => {
    dispatch({ type: 'START_GAME' });
  }, []);

  const changePhase = useCallback((phase: GamePhase) => {
    dispatch({ type: 'CHANGE_PHASE', payload: phase });
  }, []);

  const setNightSubPhase = useCallback((subPhase: NightSubPhase) => {
    dispatch({ type: 'SET_NIGHT_SUBPHASE', payload: subPhase });
  }, []);

  const submitVote = useCallback((targetId: string) => {
    if (!state.currentPlayer || !state.room) return;
    
    const vote: Vote = {
      voterId: state.currentPlayer.id,
      targetId,
      phase: state.room.phase === 'voting' ? 'day' : 'night',
      round: state.room.round,
    };
    
    dispatch({ type: 'SUBMIT_VOTE', payload: vote });
  }, [state.currentPlayer, state.room]);

  const killPlayer = useCallback((playerId: string) => {
    dispatch({ type: 'KILL_PLAYER', payload: playerId });
  }, []);

  const endGame = useCallback((winner: 'werewolves' | 'villagers' | 'lovers') => {
    dispatch({ type: 'END_GAME', payload: winner });
  }, []);

  const resetGame = useCallback(() => {
    dispatch({ type: 'RESET_GAME' });
  }, []);

  const leaveRoom = useCallback(() => {
    dispatch({ type: 'LEAVE_ROOM' });
  }, []);

  const getRoom = useCallback((code: string) => {
    return roomsStorage.get(code);
  }, []);

  const isCreator = state.currentPlayer?.isCreator ?? false;

  const value: GameContextType = {
    ...state,
    createRoom,
    joinRoom,
    updateConfiguration,
    startGame,
    changePhase,
    setNightSubPhase,
    submitVote,
    killPlayer,
    endGame,
    resetGame,
    leaveRoom,
    getRoom,
    isCreator,
  };

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}
