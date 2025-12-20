/**
 * Validates a player name.
 * Rules:
 * - Must be a string.
 * - Length between 1 and 20 characters after trimming.
 * - Must not contain HTML characters (<, >) to prevent injection.
 */
export const isValidPlayerName = (name: string): boolean => {
  if (!name || typeof name !== 'string') return false;
  const trimmed = name.trim();
  if (trimmed.length < 1 || trimmed.length > 20) return false;
  // Prevent HTML injection characters
  if (/[<>]/.test(trimmed)) return false;
  return true;
};

/**
 * Validates a room code.
 * Rules:
 * - Must be a string.
 * - Must be exactly 4 digits.
 */
export const isValidRoomCode = (code: string): boolean => {
  if (!code || typeof code !== 'string') return false;
  return /^\d{4}$/.test(code);
};
