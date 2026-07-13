import { useState, useEffect, useRef } from 'react';
import type { GameRoom } from '../types/game';

interface UseGameTimerProps {
  room: GameRoom | null;
  isCreator: boolean;
  onTimerEnd: () => void;
  narratorEnabled: boolean;
  narratorPlaying: boolean;
}

export function useGameTimer({ room, isCreator, onTimerEnd, narratorEnabled, narratorPlaying }: UseGameTimerProps) {
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [totalTime, setTotalTime] = useState<number>(0);
  const startTimeRef = useRef<number | null>(null);
  const durationRef = useRef<number>(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Key to detect phase changes uniquely
  const phaseKey = room
<<<<<<< HEAD
    ? `${room.phase}-${room.round}-${room.nightSubPhase || ''}-${room.votingType || ''}-${room.votingAttempt || 0}-${room.activeResolution?.status || ''}`
=======
    ? `${room.phase}-${room.round}-${room.nightSubPhase || ''}-${room.votingType || ''}-${room.votingAttempt || 0}`
>>>>>>> origin/main
    : '';

  // Timer Configuration Effect
  useEffect(() => {
<<<<<<< HEAD
    if (!room || !narratorEnabled || room.activeResolution?.status === 'pending') {
=======
    if (!room || !narratorEnabled) {
>>>>>>> origin/main
      // We skip setting state here if it's already 0 to avoid loops,
      // but since we depend on phaseKey which is stable, it's fine.
      // However, to satisfy linter about "setState in effect",
      // we can't easily avoid it without derived state.
      // We'll wrap in a condition.
      if (totalTime !== 0 || timeLeft !== 0) {
          setTimeLeft(0);
          setTotalTime(0);
      }
      return;
    }

    const timers = room.configuration.timers;
    let duration = 0;

    if (room.phase === 'voting') {
      if (room.votingType === 'sheriff') duration = timers.sheriff;
      else duration = timers.exile;
    } else if (room.phase === 'night' && room.nightSubPhase) {
      switch (room.nightSubPhase) {
        case 'werewolves':
          duration = room.round === 1 ? (timers.werewolvesFirstNight || 15) : timers.werewolves;
          break;
        case 'witch': duration = timers.witch; break;
        case 'cupid': duration = timers.cupid; break;
        case 'seer': duration = timers.seer; break;
        default: duration = 10;
      }
    } else if (room.phase === 'day') {
        // Morning announcement phase
        // Give enough time for "Village Wakes" + "Sheriff Election Start" audio (~8s)
        // Then auto-advance to voting phase (where the real timers like 90s/60s run)
        duration = 8;
    }

    if (duration > 0) {
      setTotalTime(duration);
      setTimeLeft(duration);
      durationRef.current = duration;
      startTimeRef.current = Date.now();
    } else {
      if (totalTime !== 0) {
         setTimeLeft(0);
         setTotalTime(0);
      }
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phaseKey, narratorEnabled]); // Dependencies optimized to only trigger on phase/config change

  // Timer Tick Effect
  useEffect(() => {
<<<<<<< HEAD
    if (!room || !narratorEnabled || totalTime === 0 || room.activeResolution?.status === 'pending') return;
=======
    if (!room || !narratorEnabled || totalTime === 0) return;
>>>>>>> origin/main

    if (narratorPlaying) {
      if (timeLeft > 0) {
        // Reset start time so full duration counts down AFTER audio, preserving elapsed
        startTimeRef.current = Date.now() - (totalTime - timeLeft) * 1000;
      }
      return;
    }

    timerRef.current = setInterval(() => {
      if (startTimeRef.current) {
        const elapsed = (Date.now() - startTimeRef.current) / 1000;
        const remaining = Math.max(0, durationRef.current - elapsed);

        setTimeLeft(remaining);

        if (remaining <= 0) {
          if (timerRef.current) clearInterval(timerRef.current);
          if (isCreator) {
            onTimerEnd();
          }
        }
      }
    }, 100);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totalTime, narratorPlaying, isCreator, onTimerEnd, narratorEnabled, room?.phase]);

  return { timeLeft, totalTime };
}
