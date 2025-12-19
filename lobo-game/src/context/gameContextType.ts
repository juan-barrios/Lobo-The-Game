import { createContext } from 'react';
import type { GameRoom, GameConfiguration, GamePhase, NightSubPhase, Player } from '../types/game';

interface GameState {
  room: GameRoom | null;
  currentPlayer: Player | null;
  isLoading: boolean;
  error: string | null;
}

export interface GameContextType extends GameState {
  createRoom: (playerName: string) => void;
  joinRoom: (code: string, playerName: string) => boolean;
  updateConfiguration: (config: Partial<GameConfiguration>) => void;
  startGame: () => void;
  changePhase: (phase: GamePhase) => void;
  setNightSubPhase: (subPhase: NightSubPhase) => void;
  submitVote: (targetId: string) => void;
  killPlayer: (playerId: string) => void;
  endGame: (winner: 'werewolves' | 'villagers' | 'lovers') => void;
  resetGame: () => void;
  leaveRoom: () => void;
  getRoom: (code: string) => GameRoom | undefined;
  isCreator: boolean;
}

export const GameContext = createContext<GameContextType | null>(null);
