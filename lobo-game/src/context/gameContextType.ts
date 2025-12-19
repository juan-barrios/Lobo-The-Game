import { createContext } from 'react';
import type { GameRoom, GameConfiguration, GamePhase, NightSubPhase, Player } from '../types/game';

interface GameState {
  room: GameRoom | null;
  currentPlayer: Player | null;
  isLoading: boolean;
  error: string | null;
}

export interface GameContextType extends GameState {
  createRoom: (playerName: string) => Promise<string | null>;
  joinRoom: (code: string, playerName: string) => Promise<boolean>;
  updateConfiguration: (config: Partial<GameConfiguration>) => Promise<void>;
  startGame: () => Promise<void>;
  changePhase: (phase: GamePhase) => Promise<void>;
  setNightSubPhase: (subPhase: NightSubPhase) => Promise<void>;
  submitVote: (targetId: string) => Promise<void>;
  killPlayer: (playerId: string) => Promise<void>;
  endGame: (winner: 'werewolves' | 'villagers' | 'lovers') => Promise<void>;
  resetGame: () => Promise<void>;
  leaveRoom: () => Promise<void>;
  getRoom: (code: string) => Promise<GameRoom | null>;
  isCreator: boolean;
}

export const GameContext = createContext<GameContextType | null>(null);
