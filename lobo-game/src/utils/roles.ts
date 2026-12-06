import type { Role, RoleType } from '../types/game';

export const ROLES: Record<RoleType, Role> = {
  werewolf: {
    id: 'werewolf',
    name: 'Werewolf',
    nameEs: 'Hombre Lobo',
    team: 'werewolves',
    emoji: '🐺',
    description: 'Every night, you wake up with your fellow werewolves to decide on a villager to eliminate. During the day, pretend to be an innocent villager. Your goal is to eliminate all villagers.',
    nightAction: true,
  },
  villager: {
    id: 'villager',
    name: 'Villager',
    nameEs: 'Aldeano',
    team: 'villagers',
    emoji: '👱',
    description: 'You are a simple villager with no special powers. Use your observation and deduction skills during the day to identify and vote out the werewolves. Your goal is to eliminate all werewolves.',
    nightAction: false,
  },
  seer: {
    id: 'seer',
    name: 'Seer',
    nameEs: 'Vidente',
    team: 'villagers',
    emoji: '🔮',
    description: 'Every night, you can see the true identity of one player. Use this knowledge wisely to help the village, but be careful not to reveal yourself to the werewolves!',
    nightAction: true,
    maxCount: 1,
  },
  witch: {
    id: 'witch',
    name: 'Witch',
    nameEs: 'Bruja',
    team: 'villagers',
    emoji: '🧙‍♀️',
    description: 'You have two potions: one to heal the werewolves\' victim (saving them), and one to kill any player. Each potion can only be used once per game. Use them wisely!',
    nightAction: true,
    maxCount: 1,
  },
  hunter: {
    id: 'hunter',
    name: 'Hunter',
    nameEs: 'Cazador',
    team: 'villagers',
    emoji: '🔫',
    description: 'When you are killed (either by werewolves or by village vote), you can immediately shoot and eliminate one player of your choice. Choose your target wisely!',
    nightAction: false,
    maxCount: 1,
  },
  cupid: {
    id: 'cupid',
    name: 'Cupid',
    nameEs: 'Cupido',
    team: 'villagers',
    emoji: '💘',
    description: 'On the first night only, you choose two players to become lovers. If one lover dies, the other dies immediately of grief. If the lovers are on opposite teams, they must be the last two survivors to win together!',
    nightAction: true,
    maxCount: 1,
  },
  little_girl: {
    id: 'little_girl',
    name: 'Little Girl',
    nameEs: 'Niña Pequeña',
    team: 'villagers',
    emoji: '👧',
    description: 'Once per game while the werewolves are awake, you may privately reveal one randomly selected active werewolf for four seconds.',
    nightAction: true,
    maxCount: 1,
  },
  sheriff: {
    id: 'sheriff',
    name: 'Sheriff',
    nameEs: 'Alguacil',
    team: 'villagers',
    emoji: '🎖️',
    description: 'You are an elected leader of the village. Your vote counts as 2 during the day voting. If you are killed, you must appoint a successor to inherit the sheriff role.',
    nightAction: false,
    maxCount: 1,
  },
};

export const getRole = (roleType: RoleType): Role => {
  return ROLES[roleType];
};

export const getAllRoles = (): Role[] => {
  return Object.values(ROLES);
};

export const getSpecialRoles = (): Role[] => {
  return Object.values(ROLES).filter(role => role.id !== 'villager' && role.id !== 'werewolf');
};

export const getRolesByTeam = (team: 'werewolves' | 'villagers'): Role[] => {
  return Object.values(ROLES).filter(role => role.team === team);
};

// Track used room codes to avoid duplicates
const usedRoomCodes = new Set<string>();

export function generateRoomCode(): string {
  let code: string;
  let attempts = 0;
  const maxAttempts = 100;
  
  do {
    code = Math.floor(1000 + Math.random() * 9000).toString();
    attempts++;
  } while (usedRoomCodes.has(code) && attempts < maxAttempts);
  
  usedRoomCodes.add(code);
  return code;
}

export function releaseRoomCode(code: string): void {
  usedRoomCodes.delete(code);
}

/** Returns a human-readable error if the setup cannot produce a valid game, otherwise null. */
export function validateComposition(
  playingCount: number,
  config: { werewolfCount: number; enabledRoles: RoleType[] },
): string | null {
  const specials = config.enabledRoles.filter(r => r !== 'werewolf' && r !== 'villager' && r !== 'sheriff').length;
  if (config.werewolfCount < 1) return 'At least one werewolf is required.';
  // The lobby enforces a 4-player minimum; the checks below apply from that size up.
  if (playingCount < 4) return null;
  if (config.werewolfCount * 2 >= playingCount) {
    return 'Werewolves must be fewer than the villagers. Lower the werewolf count.';
  }
  if (config.werewolfCount + specials > playingCount) {
    return `Not enough players for ${config.werewolfCount} werewolves and ${specials} special roles (${playingCount} playing). Remove roles or add players.`;
  }
  return null;
}

export function assignRoles(players: string[], config: { werewolfCount: number; enabledRoles: RoleType[] }): Map<string, RoleType> {
  const assignments = new Map<string, RoleType>();
  // Fisher–Yates: an unbiased shuffle.
  const shuffledPlayers = [...players];
  for (let i = shuffledPlayers.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffledPlayers[i], shuffledPlayers[j]] = [shuffledPlayers[j], shuffledPlayers[i]];
  }
  let playerIndex = 0;

  // Assign werewolves
  for (let i = 0; i < config.werewolfCount && playerIndex < shuffledPlayers.length; i++) {
    assignments.set(shuffledPlayers[playerIndex], 'werewolf');
    playerIndex++;
  }

  // Assign special roles
  const specialRoles = config.enabledRoles.filter(
    r => r !== 'werewolf' && r !== 'villager' && r !== 'sheriff'
  );
  for (const role of specialRoles) {
    if (playerIndex < shuffledPlayers.length) {
      assignments.set(shuffledPlayers[playerIndex], role);
      playerIndex++;
    }
  }

  // Remaining players are villagers
  while (playerIndex < shuffledPlayers.length) {
    assignments.set(shuffledPlayers[playerIndex], 'villager');
    playerIndex++;
  }

  return assignments;
}
