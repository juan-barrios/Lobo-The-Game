import type { NightSubPhase, RoleType } from '../types/game';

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
