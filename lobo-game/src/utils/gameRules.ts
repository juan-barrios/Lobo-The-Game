import type {
  DeathEvent,
  DeathResolution,
  GamePhase,
  PendingAction,
  Player,
  RoleUseState,
  VictoryType,
  Vote,
  WitchAction,
} from '../types/game';

/** Chance, per peek, that the werewolves catch the Little Girl (she dies at dawn). */
export const LITTLE_GIRL_CAUGHT_CHANCE = 0.25;
export const LITTLE_GIRL_OBSERVATION_DURATION_MS = 4_000;
export const PENDING_ACTION_FALLBACK_MS = 15_000;
export const RESOLUTION_LEASE_MS = 15_000;

export interface VictoryResult {
  type: Exclude<VictoryType, 'manual'>;
  winnerPlayerIds: string[];
}

export interface ResolutionResult {
  players: Player[];
  resolution: DeathResolution;
  roleUseState: RoleUseState;
  victory: VictoryResult | null;
}

export interface WitchActionInput {
  id: string;
  round: number;
  actorId: string;
  heal: boolean;
  poisonTargetId?: string;
}

export interface RuleResult<T> {
  ok: boolean;
  value?: T;
  error?: string;
}

export const createRoleUseState = (): RoleUseState => ({
  witchHealUsed: false,
  witchPoisonUsed: false,
  hunterShots: {},
  littleGirlObservations: {},
});

export function makeDeathEventId(
  resolutionId: string,
  cause: DeathEvent['cause'],
  playerId: string,
  sourcePlayerId?: string,
): string {
  return `${resolutionId}:${cause}:${sourcePlayerId ?? 'game'}:${playerId}`;
}

export function createDeathResolution(
  id: string,
  events: DeathEvent[],
  nextPhase: GamePhase,
): DeathResolution {
  return {
    id,
    events,
    processedEventIds: [],
    completedActionIds: [],
    pendingActions: [],
    nextPhase,
    status: 'resolving',
  };
}

export function getValidTargets(
  players: Player[],
  actorId: string,
  purpose: 'werewolf_attack' | 'witch_poison' | 'hunter_shot' | 'sheriff_succession',
): Player[] {
  return players.filter(player => {
    if (!player.isAlive || !player.role) return false;
    if (purpose === 'werewolf_attack') return player.role !== 'werewolf';
    if (purpose === 'sheriff_succession') return player.id !== actorId;
    return player.id !== actorId;
  });
}

export function calculateVoteResult(
  votes: Vote[],
  players: Player[],
  sheriffWeighted: boolean,
): { winnerId: string | null; tiedIds: string[]; totals: Record<string, number> } {
  const totals: Record<string, number> = {};
  for (const vote of votes) {
    const voter = players.find(player => player.id === vote.voterId);
    const target = players.find(player => player.id === vote.targetId);
    if (!voter?.isAlive || !target?.isAlive) continue;
    const weight = sheriffWeighted && voter.isSheriff ? 2 : 1;
    totals[vote.targetId] = (totals[vote.targetId] ?? 0) + weight;
  }

  const max = Math.max(0, ...Object.values(totals));
  const tiedIds = Object.entries(totals)
    .filter(([, count]) => count === max && max > 0)
    .map(([playerId]) => playerId)
    .sort();
  return { winnerId: tiedIds.length === 1 ? tiedIds[0] : null, tiedIds, totals };
}

/**
 * Tallies the werewolves' night votes (`voterPlayerId -> targetPlayerId`, one live vote each).
 * Only living werewolves count and only living targets can be chosen. A tie is broken at random.
 */
export function tallyWerewolfVotes(
  votes: Record<string, string>,
  players: Player[],
  random: () => number = Math.random,
): { targetId: string | null; tiedIds: string[]; counts: Record<string, number> } {
  const counts: Record<string, number> = {};
  for (const [voterId, targetId] of Object.entries(votes)) {
    const voter = players.find(player => player.id === voterId);
    const target = players.find(player => player.id === targetId);
    if (!voter?.isAlive || voter.role !== 'werewolf' || !target?.isAlive) continue;
    counts[targetId] = (counts[targetId] ?? 0) + 1;
  }
  const max = Math.max(0, ...Object.values(counts));
  const tiedIds = Object.entries(counts)
    .filter(([, count]) => count === max && max > 0)
    .map(([playerId]) => playerId)
    .sort();
  if (tiedIds.length === 0) return { targetId: null, tiedIds, counts };
  const index = Math.min(tiedIds.length - 1, Math.floor(Math.max(0, random()) * tiedIds.length));
  return { targetId: tiedIds[index], tiedIds, counts };
}

/** A player still taking part in the room (not kicked, left or abandoned). */
export function isActivePlayer(player: Player): boolean {
  return (player.removal?.status ?? 'active') === 'active';
}

export function evaluateVictory(players: Player[]): VictoryResult | null {
  const playingPlayers = players.filter(player => Boolean(player.role));
  const living = playingPlayers.filter(player => player.isAlive && isActivePlayer(player));

  if (living.length === 2) {
    const [first, second] = living;
    const linked = first.loverId === second.id && second.loverId === first.id;
    const crossTeam = first.role === 'werewolf' !== (second.role === 'werewolf');
    if (linked && crossTeam) {
      return { type: 'lovers', winnerPlayerIds: living.map(player => player.id).sort() };
    }
  }

  const livingWolves = living.filter(player => player.role === 'werewolf');
  const livingVillage = living.filter(player => player.role !== 'werewolf');
  if (livingWolves.length === 0 && playingPlayers.length > 0) {
    return {
      type: 'villagers',
      winnerPlayerIds: playingPlayers
        .filter(player => player.role !== 'werewolf')
        .map(player => player.id)
        .sort(),
    };
  }
  if (livingWolves.length > 0 && livingWolves.length >= livingVillage.length) {
    return {
      type: 'werewolves',
      winnerPlayerIds: playingPlayers
        .filter(player => player.role === 'werewolf')
        .map(player => player.id)
        .sort(),
    };
  }
  return null;
}

export function validateWitchAction(
  input: WitchActionInput,
  players: Player[],
  roleUseState: RoleUseState,
  expectedRound: number,
  nightKillTarget?: string | null,
): RuleResult<WitchAction> {
  const witch = players.find(player => player.id === input.actorId);
  if (!witch?.isAlive || witch.role !== 'witch') return { ok: false, error: 'Only the living Witch may act.' };
  if (input.round !== expectedRound) return { ok: false, error: 'This Witch action is for another night.' };
  if (input.heal && input.poisonTargetId) return { ok: false, error: 'Only one potion may be used per night.' };
  if (input.heal && !nightKillTarget) return { ok: false, error: 'There is no victim to heal tonight.' };
  if (input.heal && roleUseState.witchHealUsed) return { ok: false, error: 'The healing potion has already been used.' };
  if (input.poisonTargetId && roleUseState.witchPoisonUsed) return { ok: false, error: 'The poison potion has already been used.' };
  if (input.poisonTargetId) {
    const valid = getValidTargets(players, input.actorId, 'witch_poison').some(
      player => player.id === input.poisonTargetId,
    );
    if (!valid) return { ok: false, error: 'Choose a living poison target other than the Witch.' };
  }
  return { ok: true, value: { ...input, submitted: true } };
}

export function applyWitchConsumption(roleUseState: RoleUseState, action: WitchAction): RoleUseState {
  return {
    ...roleUseState,
    witchHealUsed: roleUseState.witchHealUsed || action.heal,
    witchPoisonUsed: roleUseState.witchPoisonUsed || Boolean(action.poisonTargetId),
  };
}

function pendingAction(
  resolution: DeathResolution,
  type: PendingAction['type'],
  actorId: string,
): PendingAction {
  return {
    id: `${resolution.id}:${type}:${actorId}`,
    resolutionId: resolution.id,
    type,
    actorId,
    createdAt: 0,
    deadlineAt: 0,
    status: 'waiting',
    fallbackAuthority: 'host_or_moderator',
  };
}

export function processDeathResolution(
  playersInput: Player[],
  resolutionInput: DeathResolution,
  roleUseStateInput: RoleUseState,
  healedPlayerId?: string,
): ResolutionResult {
  const players = playersInput.map(player => ({ ...player }));
  const resolution: DeathResolution = {
    ...resolutionInput,
    events: [...resolutionInput.events],
    processedEventIds: [...resolutionInput.processedEventIds],
    completedActionIds: [...resolutionInput.completedActionIds],
    pendingActions: [...resolutionInput.pendingActions],
    status: 'resolving',
  };
  const roleUseState: RoleUseState = {
    ...roleUseStateInput,
    hunterShots: { ...roleUseStateInput.hunterShots },
    littleGirlObservations: { ...roleUseStateInput.littleGirlObservations },
  };
  const seenEventIds = new Set(resolution.processedEventIds);
  const pendingIds = new Set(resolution.pendingActions.map(action => action.id));
  const completedIds = new Set(resolution.completedActionIds);

  for (let index = 0; index < resolution.events.length; index += 1) {
    const event = resolution.events[index];
    if (seenEventIds.has(event.id)) continue;
    seenEventIds.add(event.id);
    resolution.processedEventIds.push(event.id);

    if (event.cause === 'werewolf_attack' && event.playerId === healedPlayerId) continue;
    const player = players.find(candidate => candidate.id === event.playerId);
    if (!player?.role || !player.isAlive) continue;

    player.isAlive = false;
    if (player.role === 'hunter' && !roleUseState.hunterShots[player.id]) {
      const action = pendingAction(resolution, 'hunter_shot', player.id);
      if (!pendingIds.has(action.id) && !completedIds.has(action.id) && getValidTargets(players, player.id, 'hunter_shot').length > 0) {
        resolution.pendingActions.push(action);
        pendingIds.add(action.id);
      }
    }
    if (player.isSheriff) {
      const action = pendingAction(resolution, 'sheriff_succession', player.id);
      if (!pendingIds.has(action.id) && !completedIds.has(action.id) && getValidTargets(players, player.id, 'sheriff_succession').length > 0) {
        resolution.pendingActions.push(action);
        pendingIds.add(action.id);
      }
    }
    if (player.loverId) {
      const loverEvent: DeathEvent = {
        id: makeDeathEventId(resolution.id, 'lover_chain', player.loverId, player.id),
        playerId: player.loverId,
        cause: 'lover_chain',
        sourcePlayerId: player.id,
      };
      if (!seenEventIds.has(loverEvent.id) && !resolution.events.some(item => item.id === loverEvent.id)) {
        resolution.events.push(loverEvent);
      }
    }
  }

  resolution.pendingActions.sort((left, right) => {
    if (left.type === right.type) return left.actorId.localeCompare(right.actorId);
    return left.type === 'hunter_shot' ? -1 : 1;
  });
  const hunterPending = resolution.pendingActions.some(action => action.type === 'hunter_shot');
  const stableVictory = hunterPending ? null : evaluateVictory(players);
  if (stableVictory) {
    resolution.pendingActions = resolution.pendingActions.filter(action => action.type === 'hunter_shot');
  }
  resolution.status = resolution.pendingActions.length > 0 ? 'pending' : 'complete';
  return { players, resolution, roleUseState, victory: resolution.status === 'complete' ? stableVictory : null };
}

export function submitHunterShot(
  state: ResolutionResult,
  actorId: string,
  targetId: string,
): RuleResult<ResolutionResult> {
  const action = state.resolution.pendingActions.find(
    item => item.type === 'hunter_shot' && item.actorId === actorId,
  );
  if (!action) return { ok: false, error: 'No Hunter shot is pending for this player.' };
  if (state.resolution.completedActionIds.includes(action.id) || state.roleUseState.hunterShots[actorId]) {
    return { ok: false, error: 'The Hunter shot was already submitted.' };
  }
  if (!getValidTargets(state.players, actorId, 'hunter_shot').some(player => player.id === targetId)) {
    return { ok: false, error: 'Choose a living target.' };
  }

  const resolution: DeathResolution = {
    ...state.resolution,
    pendingActions: state.resolution.pendingActions.filter(item => item.id !== action.id),
    completedActionIds: [...state.resolution.completedActionIds, action.id],
    events: [
      ...state.resolution.events,
      {
        id: makeDeathEventId(state.resolution.id, 'hunter_shot', targetId, actorId),
        playerId: targetId,
        cause: 'hunter_shot',
        sourcePlayerId: actorId,
      },
    ],
  };
  const roleUseState = {
    ...state.roleUseState,
    hunterShots: { ...state.roleUseState.hunterShots, [actorId]: true },
  };
  return { ok: true, value: processDeathResolution(state.players, resolution, roleUseState) };
}

export function submitSheriffSuccession(
  state: ResolutionResult,
  actorId: string,
  successorId: string,
): RuleResult<ResolutionResult> {
  const action = state.resolution.pendingActions.find(
    item => item.type === 'sheriff_succession' && item.actorId === actorId,
  );
  if (!action) return { ok: false, error: 'No Sheriff succession is pending for this player.' };
  if (!getValidTargets(state.players, actorId, 'sheriff_succession').some(player => player.id === successorId)) {
    return { ok: false, error: 'Choose an eligible living successor.' };
  }
  const players = state.players.map(player => ({
    ...player,
    isSheriff: player.id === successorId,
  }));
  const resolution = {
    ...state.resolution,
    pendingActions: state.resolution.pendingActions.filter(item => item.id !== action.id),
    completedActionIds: [...state.resolution.completedActionIds, action.id],
  };
  return { ok: true, value: processDeathResolution(players, resolution, state.roleUseState) };
}

export function skipPendingAction(
  state: ResolutionResult,
  actionId: string,
): RuleResult<ResolutionResult> {
  const action = state.resolution.pendingActions.find(item => item.id === actionId);
  if (!action) return { ok: false, error: 'This pending action is already resolved.' };
  const players = state.players.map(player =>
    action.type === 'sheriff_succession' && player.id === action.actorId
      ? { ...player, isSheriff: false }
      : { ...player },
  );
  const roleUseState = action.type === 'hunter_shot'
    ? { ...state.roleUseState, hunterShots: { ...state.roleUseState.hunterShots, [action.actorId]: true } }
    : state.roleUseState;
  const resolution = {
    ...state.resolution,
    pendingActions: state.resolution.pendingActions.filter(item => item.id !== actionId),
    completedActionIds: [...state.resolution.completedActionIds, actionId],
  };
  return { ok: true, value: processDeathResolution(players, resolution, roleUseState) };
}

export function observeAsLittleGirl(
  players: Player[],
  actorId: string,
  phase: GamePhase,
  nightSubPhase: string | undefined,
  roleUseState: RoleUseState,
  round: number,
  random: () => number = Math.random,
  caughtRandom: () => number = Math.random,
): RuleResult<{ observedPlayerId: string; caught: boolean; roleUseState: RoleUseState }> {
  const actor = players.find(player => player.id === actorId);
  if (!actor?.isAlive || actor.role !== 'little_girl') return { ok: false, error: 'Only the living Little Girl may observe.' };
  if (phase !== 'night' || nightSubPhase !== 'werewolves') return { ok: false, error: 'Observation is only available while Werewolves are awake.' };
  // She may peek once every night; the value stored is the round of her last peek.
  if (roleUseState.littleGirlObservations[actorId] === round) return { ok: false, error: 'You already peeked tonight.' };
  const wolves = players.filter(player => player.isAlive && player.role === 'werewolf').sort((a, b) => a.id.localeCompare(b.id));
  if (wolves.length === 0) return { ok: false, error: 'There is nothing to observe.' };
  const index = Math.min(wolves.length - 1, Math.floor(Math.max(0, random()) * wolves.length));
  return {
    ok: true,
    value: {
      observedPlayerId: wolves[index].id,
      caught: caughtRandom() < LITTLE_GIRL_CAUGHT_CHANCE,
      roleUseState: {
        ...roleUseState,
        littleGirlObservations: { ...roleUseState.littleGirlObservations, [actorId]: round },
      },
    },
  };
}
