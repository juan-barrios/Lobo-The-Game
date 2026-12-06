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
  team: RoleTeam;
  emoji: string;
  description: string;
  nightAction: boolean;
  maxCount?: number;
}

export interface Player {
  id: string;
  name: string;
  uid?: string;
  sessionId?: string;
  role?: RoleType;
  isAlive: boolean;
  isCreator: boolean;
  isSheriff?: boolean;
  loverId?: string; // If linked by Cupid
  hasVoted?: boolean;
  votedFor?: string; // Player ID they voted for
  joinedAt?: number;
  presence?: PlayerPresence;
  removal?: PlayerRemoval;
  knownRoles?: Record<string, RoleType>;
}

export type PresenceStatus = 'connected' | 'reconnecting' | 'disconnected' | 'removed' | 'left' | 'abandoned';

export interface PlayerPresence {
  status: PresenceStatus;
  connectionId?: string;
  sessionId?: string;
  connectedAt?: number;
  disconnectedAt?: number;
  lastSeen: number;
  reason?: string;
}

export interface PlayerRemoval {
  status: 'active' | 'removed' | 'left' | 'abandoned';
  removedAt?: number;
  reason?: string;
  actorPlayerId?: string;
  actorUid?: string;
}

export type RoleTeam = 'werewolves' | 'villagers';
export type VictoryType = RoleTeam | 'lovers' | 'manual';

export type DeathCause =
  | 'werewolf_attack'
  | 'witch_poison'
  | 'exile'
  | 'hunter_shot'
  | 'lover_chain'
  | 'role_action';

export interface DeathEvent {
  id: string;
  playerId: string;
  cause: DeathCause;
  sourcePlayerId?: string;
}

export type PendingActionType = 'hunter_shot' | 'sheriff_succession';

export interface RolePendingDecision {
  id: string;
  type: 'cupid' | 'seer' | 'witch';
  actorId: string;
  gameInstanceId: string;
  phaseVersion: number;
  createdAt: number;
  deadlineAt: number;
  status: 'waiting' | 'actor_disconnected' | 'fallback_claimed' | 'resolved';
  fallbackAuthority: 'host_or_moderator';
  submittedAt?: number;
  resolvedAt?: number;
}

export interface PendingAction {
  id: string;
  resolutionId: string;
  type: PendingActionType;
  actorId: string;
  createdAt: number;
  deadlineAt: number;
  status: 'waiting' | 'actor_disconnected' | 'fallback_available' | 'fallback_claimed' | 'resolved';
  fallbackAuthority: 'host_or_moderator';
  gameInstanceId?: string;
  submittedAt?: number;
  resolvedAt?: number;
}

export interface DeathResolution {
  id: string;
  events: DeathEvent[];
  processedEventIds: string[];
  completedActionIds: string[];
  pendingActions: PendingAction[];
  nextPhase: GamePhase;
  status: 'resolving' | 'pending' | 'complete';
  gameInstanceId?: string;
  ownerPlayerId?: string;
  ownerUid?: string;
  claimedAt?: number;
  leaseExpiresAt?: number;
  lastProgressAt?: number;
  attempt?: number;
  completedAt?: number;
}

export interface WitchAction {
  id: string;
  round: number;
  actorId: string;
  heal: boolean;
  poisonTargetId?: string;
  submitted: boolean;
  actorUid?: string;
  gameInstanceId?: string;
  phaseVersion?: number;
  resolutionId?: string;
}

export interface RoleUseState {
  witchHealUsed: boolean;
  witchPoisonUsed: boolean;
  hunterShots: Record<string, boolean>;
  littleGirlObservations: Record<string, number>;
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
  hostUid?: string;
  authority?: RoomAuthority;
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
  witchAction?: WitchAction;
  roleUseState: RoleUseState;
  activeResolution?: DeathResolution;
  pendingDecision?: RolePendingDecision;
  cupidLinkedPlayers?: [string, string];
  lastKilledPlayer?: string;
  /** Players who died in the most recent night resolution (empty/missing = quiet night). */
  lastNightDeaths?: string[];
  /** Most recent exile, used to trigger the exile animation. */
  lastExile?: { playerId: string; round: number };
  /** Roles revealed on death when `revealRoleOnDeath` is on. */
  revealedRoles?: Record<string, RoleType>;
  winners?: Exclude<VictoryType, 'manual'>;
  victoryType?: VictoryType;
  winnerPlayerIds?: string[];
  createdAt: Date;
  updatedAt?: number;
  expiresAt?: number;
  closedAt?: number;
  closedReason?: string;
  schemaVersion?: number;
  roomVersion?: number;
  phaseVersion?: number;
  gameInstanceId?: string;
  lifecycleStatus?: 'open' | 'starting' | 'playing' | 'finished' | 'closed' | 'expired' | 'abandoned';
}

export interface RoomAuthority {
  hostPlayerId: string;
  hostUid: string;
  moderatorPlayerId?: string;
  moderatorUid?: string;
  previousHostPlayerId?: string;
  newHostPlayerId?: string;
  transferredAt?: number;
  transferReason?: 'manual' | 'host_disconnected' | 'host_removed';
  gameInstanceId?: string;
}

export interface PlayerPrivateState {
  uid: string;
  sessionId?: string;
  role?: RoleType;
  loverId?: string;
  knownRoles?: Record<string, RoleType>;
  seerDiscoveries?: Record<string, RoleType>;
  witchAction?: WitchAction;
  roleUseState?: RoleUseState;
  littleGirlObservationUsed?: boolean;
  /** Written by the player after a night action so their own UI knows they already acted. */
  nightActed?: { gameInstanceId?: string; phaseVersion?: number };
  /** Written by the host for the Witch only: tonight's werewolf victim. */
  nightVictim?: { gameInstanceId?: string; round: number; victimId: string };
}

export interface GameState {
  room: GameRoom | null;
  currentPlayer: Player | null;
  isLoading: boolean;
  error: string | null;
}
