import type { NightSubPhase, RoleType, Player } from '../types/game';

interface NightProgress {
  nextSubPhase: NightSubPhase;
  isEnd: boolean;
}

/**
 * Determines the next sub-phase of the night based on current state and enabled roles.
 * Order: Cupid (Round 1) -> Seer -> Werewolves -> Witch -> End
 */
export function getNextNightSubPhase(
  currentSubPhase: NightSubPhase | undefined | null,
  round: number,
  enabledRoles: RoleType[],
  werewolfCount: number = 2
): NightProgress {
  // Helper to determine if we should skip werewolves phase
  // Skip if it's round 1 and there is only 1 werewolf (no need to meet)
  const skipWerewolves = round === 1 && werewolfCount === 1;

  // Helper to get phase after werewolves
  const getPhaseAfterWerewolves = (): NightProgress => {
    if (enabledRoles.includes('witch')) {
      return { nextSubPhase: 'witch', isEnd: false };
    }
    return { nextSubPhase: 'end', isEnd: true };
  };

  // If not started, start at beginning
  if (!currentSubPhase) {
    if (round === 1 && enabledRoles.includes('cupid')) {
      return { nextSubPhase: 'cupid', isEnd: false };
    }
    if (enabledRoles.includes('seer')) {
      return { nextSubPhase: 'seer', isEnd: false };
    }

    // Check Werewolves
    if (skipWerewolves) {
      return getPhaseAfterWerewolves();
    }
    return { nextSubPhase: 'werewolves', isEnd: false };
  }

  switch (currentSubPhase) {
    case 'cupid':
      if (enabledRoles.includes('seer')) {
        return { nextSubPhase: 'seer', isEnd: false };
      }
      if (skipWerewolves) {
        return getPhaseAfterWerewolves();
      }
      return { nextSubPhase: 'werewolves', isEnd: false };

    case 'seer':
      if (skipWerewolves) {
        return getPhaseAfterWerewolves();
      }
      return { nextSubPhase: 'werewolves', isEnd: false };

    case 'werewolves':
      if (enabledRoles.includes('witch')) {
        return { nextSubPhase: 'witch', isEnd: false };
      }
      return { nextSubPhase: 'end', isEnd: true };

    case 'witch':
      return { nextSubPhase: 'end', isEnd: true };

    default:
      return { nextSubPhase: 'end', isEnd: true };
  }
}

/**
 * Checks if a winning condition has been met based on the current list of players.
 * Should be called after any death occurs.
 */
export function checkWinCondition(players: Player[]): 'werewolves' | 'villagers' | 'lovers' | null {
  const alive = players.filter(p => p.isAlive);

  // Check for Lovers Win
  // Lovers win if they are the only two remaining players and are linked
  // (Usually implies they are on opposite teams, but technically any lovers pair wins if they are last standing)
  if (alive.length === 2 && alive[0].loverId === alive[1].id) {
    return 'lovers';
  }

  const wolves = alive.filter(p => p.role === 'werewolf');
  // Villagers team includes everyone who is NOT a werewolf (Seer, Witch, Hunter, Villager, etc.)
  const villagers = alive.filter(p => p.role !== 'werewolf');

  // Villagers Win: No werewolves left
  if (wolves.length === 0) {
    return 'villagers';
  }

  // Werewolves Win: Werewolves outnumber or equal villagers
  if (wolves.length >= villagers.length) {
    return 'werewolves';
  }

  return null;
}
