// Game Types and Interfaces

export type RoleType = 
  | 'werewolf'
  | 'villager'
  | 'seer'
  | 'witch'
  | 'hunter'
  | 'cupid'
  | 'little_girl'
  | 'sheriff';

export interface Role {
  id: RoleType;
  name: string;
  nameEs: string;
  team: 'werewolves' | 'villagers' | 'lovers';
  emoji: string;
  description: string;
  nightAction: boolean;
  maxCount?: number;
}

export interface Player {
  id: string;
  name: string;
  role?: RoleType;
  isAlive: boolean;
  isCreator: boolean;
  isSheriff?: boolean;
  loverId?: string; // If linked by Cupid
  hasVoted?: boolean;
  votedFor?: string; // Player ID they voted for
}

export interface TimerSettings {
  exile: number;
  sheriff: number;
  werewolves: number;
  werewolvesFirstNight: number;
  witch: number;
  hunter: number;
  cupid: number;
  seer: number;
}

export interface GameConfiguration {
  werewolfCount: number;
  enabledRoles: RoleType[];
  voteAssistance: boolean;
  narratorEnabled: boolean;
  revealRoleOnDeath: boolean;
  timers: TimerSettings;
}

export type GamePhase = 
  | 'waiting' // Pre-room, waiting for players
  | 'night'
  | 'day'
  | 'voting'
  | 'finished';

export type NightSubPhase = 
  | 'cupid'      // First night only
  | 'seer'
  | 'werewolves'
  | 'witch'
  | 'end';

export interface Vote {
  voterId: string;
  targetId: string;
  phase: 'day' | 'night';
  round: number;
}

export interface GameRoom {
  id: string;
  code: string;
  creatorId: string;
  players: Player[];
  configuration: GameConfiguration;
  phase: GamePhase;
  nightSubPhase?: NightSubPhase;
  votingType?: 'sheriff' | 'exile';
  round: number;
  votes: Vote[];
  votingAttempt?: number;
  nightKillTarget?: string;
  witchHealUsed: boolean;
  witchKillUsed: boolean;
  witchKillTarget?: string;
  cupidLinkedPlayers?: [string, string];
  lastKilledPlayer?: string;
  winners?: 'werewolves' | 'villagers' | 'lovers';
  createdAt: Date;
}

export interface GameState {
  room: GameRoom | null;
  currentPlayer: Player | null;
  isLoading: boolean;
  error: string | null;
}
