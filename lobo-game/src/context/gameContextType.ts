import { createContext } from 'react';
import type { DeathCause, GameRoom, GameConfiguration, GamePhase, NightSubPhase, Player } from '../types/game';

/**
 * Represents the current state of the game application.
 * This state is managed by the GameProvider and accessible via the useGame hook.
 */
interface GameState {
  /**
   * The current game room object containing all game data (players, settings, phase, etc.).
   * Is null if the user is not in a room.
   */
  room: GameRoom | null;

  /**
   * The player object representing the current user.
   * Derived from the room's player list using the session's player ID.
   */
  currentPlayer: Player | null;

  /**
   * Indicates if an asynchronous operation (create/join room, etc.) is in progress.
   */
  isLoading: boolean;

  /**
   * Holds the last error message occurred during an operation, or null if no error.
   */
  error: string | null;
}

/**
 * The full context interface including state and actions.
 * @extends GameState
 */
export interface GameContextType extends GameState {
  /**
   * Creates a new game room in Firebase.
   *
   * @param playerName - The display name of the creator.
   * @returns A promise that resolves to the room code if successful, or null if failed.
   */
  createRoom: (playerName: string) => Promise<string | null>;

  /**
   * Joins an existing game room.
   *
   * @param code - The 4-digit room code to join.
   * @param playerName - The display name of the joining player.
   * @returns A promise that resolves to true if join was successful, false otherwise.
   */
  joinRoom: (code: string, playerName: string) => Promise<boolean>;

  /**
   * Updates the game configuration settings in Firebase.
   *
   * @param config - A partial configuration object containing only the settings to update.
   */
  updateConfiguration: (config: Partial<GameConfiguration>) => Promise<void>;

  /**
   * Starts the game, assigning roles and transitioning to the first night phase.
   * Only available to the room creator/admin.
   */
  startGame: () => Promise<void>;

  /**
   * Transitions the game to a new phase (e.g., from 'day' to 'voting').
   * Resets necessary round data (like votes) depending on the transition.
   *
   * @param phase - The target phase to transition to.
   * @param forceVotingType - Optional override for the voting type (e.g. force 'exile' after election).
   */
  changePhase: (phase: GamePhase, forceVotingType?: 'sheriff' | 'exile') => Promise<void>;

  /**
   * Sets the specific sub-phase during the night (e.g., 'seer', 'werewolf', 'witch').
   * Used to orchestrate the order of waking up roles.
   *
   * @param subPhase - The specific night sub-phase.
   */
  setNightSubPhase: (subPhase: NightSubPhase) => Promise<void>;

  /**
   * Advances the night sub-phase (e.g. from Seer to Werewolves) or ends Night.
   */
  advanceNightStage: () => Promise<void>;

  /**
   * Submits a vote or action target for the current player.
   * Used for both day voting (exile) and night actions (werewolf kill, seer check).
   *
   * @param targetId - The ID of the player being voted for or targeted.
   */
  submitVote: (targetId: string) => Promise<void>;
  /** Casts or changes the current werewolf's night vote. */
  submitWerewolfVote: (targetId: string) => Promise<void>;
  /** Live werewolf votes (`voterId -> targetId`); empty unless you are a werewolf or the host. */
  werewolfVotes: Record<string, string>;

  /**
   * Links two players as lovers (Cupid's action).
   *
   * @param player1Id - The ID of the first player.
   * @param player2Id - The ID of the second player.
   */
  linkLovers: (player1Id: string, player2Id: string) => Promise<void>;

  /**
   * Marks a player as dead in the database.
   * Also handles "Lover" death logic (if one dies, the other follows).
   *
   * @param playerId - The ID of the player to kill.
   */
  killPlayer: (playerId: string, cause?: DeathCause, nextPhase?: GamePhase) => Promise<void>;

  submitWitchAction: (heal: boolean, poisonTargetId?: string) => Promise<boolean>;

  submitHunterShot: (targetId: string) => Promise<boolean>;

  submitSheriffSuccessor: (successorId: string) => Promise<boolean>;

  skipPendingAction: (actionId: string) => Promise<boolean>;
  startRoleDecisionDeadline: (expectedType: 'cupid' | 'seer' | 'witch') => Promise<void>;

  requestLittleGirlObservation: () => Promise<string | null>;

  /**
   * Ends the game and declares a winner.
   *
   * @param winner - The winning team ('werewolves', 'villagers', or 'lovers').
   */
  endGame: (winner: 'werewolves' | 'villagers' | 'lovers') => Promise<void>;

  /**
   * Resets the game state to 'lobby' to allow playing again with the same group.
   * Clears roles, votes, and death status.
   */
  resetGame: () => Promise<void>;

  /**
   * Removes the current player from the room and clears local session.
   */
  leaveRoom: () => Promise<void>;

  /**
   * Fetches room data once without setting up a listener.
   * Useful for validating room existence before joining.
   *
   * @param code - The room code to check.
   * @returns The room object or null if not found.
   */
  getRoom: (code: string) => Promise<GameRoom | null>;

  /**
   * Boolean flag indicating if the current player is the creator/admin of the room.
   * Derived helper for UI logic.
   */
  isCreator: boolean;

  /**
   * Sets a player as the Sheriff.
   *
   * @param playerId - The ID of the player to become Sheriff.
   */
  setSheriff: (playerId: string) => Promise<void>;

  inspectAsSeer: (targetId: string) => Promise<string | null>;

  transferHost: (playerId: string) => Promise<boolean>;

  kickPlayer: (playerId: string, reason?: string) => Promise<boolean>;

  closeRoom: (reason?: string) => Promise<boolean>;
}

export const GameContext = createContext<GameContextType | null>(null);
