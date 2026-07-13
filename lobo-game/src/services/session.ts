import { v4 as uuidv4 } from 'uuid';

const PLAYER_ID_KEY = 'lobo_player_id';
const ROOM_CODE_KEY = 'lobo_room_code';
const SESSION_ID_KEY = 'lobo_session_id';

export interface SessionHint {
  playerId: string;
  roomCode: string;
  sessionId: string;
}

export function createSessionId(): string {
  return uuidv4();
}

export function saveSessionHint(hint: SessionHint): void {
  try {
    sessionStorage.setItem(PLAYER_ID_KEY, hint.playerId);
    sessionStorage.setItem(ROOM_CODE_KEY, hint.roomCode);
    sessionStorage.setItem(SESSION_ID_KEY, hint.sessionId);
  } catch {
    // Browser storage is a restoration hint only; Firebase Auth is authoritative.
  }
}

export function loadSessionHint(): SessionHint | null {
  try {
    const playerId = sessionStorage.getItem(PLAYER_ID_KEY);
    const roomCode = sessionStorage.getItem(ROOM_CODE_KEY);
    const sessionId = sessionStorage.getItem(SESSION_ID_KEY);
    return playerId && roomCode && sessionId ? { playerId, roomCode, sessionId } : null;
  } catch {
    return null;
  }
}

export function clearSessionHint(): void {
  try {
    sessionStorage.removeItem(PLAYER_ID_KEY);
    sessionStorage.removeItem(ROOM_CODE_KEY);
    sessionStorage.removeItem(SESSION_ID_KEY);
  } catch {
    // Nothing else can be done when browser storage is unavailable.
  }
}
