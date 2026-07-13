<<<<<<< HEAD
import { useState, useEffect, useRef, useCallback } from 'react';
=======
import { useState, useEffect, useRef } from 'react';
>>>>>>> origin/main
import { useNavigate, useParams } from 'react-router-dom';
import { useGame } from '../hooks/useGame';
import { useGameTimer } from '../hooks/useGameTimer';
import { getRole } from '../utils/roles';
import { narrator, type NarratorEvent } from '../utils/narrator';
<<<<<<< HEAD
import {
  LITTLE_GIRL_OBSERVATION_DURATION_MS,
  PENDING_ACTION_FALLBACK_MS,
} from '../utils/gameRules';
=======
>>>>>>> origin/main
import ConfirmModal from '../components/ConfirmModal';
import type { Player, RoleType } from '../types/game';
import './GameRoom.css';

export default function GameRoom() {
  const navigate = useNavigate();
  const { roomCode: roomCodeParam } = useParams<{ roomCode: string }>();
  const {
    room,
    currentPlayer,
    isCreator,
    changePhase,
    advanceNightStage,
    submitVote,
    linkLovers,
    killPlayer,
    endGame,
    setSheriff,
<<<<<<< HEAD
    submitWitchAction,
    submitHunterShot,
    submitSheriffSuccessor,
    skipPendingAction,
    requestLittleGirlObservation,
    inspectAsSeer,
=======
>>>>>>> origin/main
  } = useGame();
  const [showRoleReveal, setShowRoleReveal] = useState(false);
  const [hasShownRoleReveal, setHasShownRoleReveal] = useState(false);
  const [showRoleInfo, setShowRoleInfo] = useState(false);
  const [showPlayerList, setShowPlayerList] = useState(false);
  const [selectedTarget, setSelectedTarget] = useState<string | null>(null);
  const [selectedCupidTargets, setSelectedCupidTargets] = useState<string[]>([]);
  const [showEndGameConfirm, setShowEndGameConfirm] = useState(false);
  const [showExileAnimation, setShowExileAnimation] = useState(false);
  const [exiledPlayerForAnim, setExiledPlayerForAnim] = useState<Player | null>(null);
  const [prevLastKilledPlayer, setPrevLastKilledPlayer] = useState<string | null>(null);
  const [seerKnownRoles, setSeerKnownRoles] = useState<Record<string, string>>({});
  const [newlyRevealedRole, setNewlyRevealedRole] = useState<{name: string, roleName: string} | null>(null);
  const [newlyElectedSheriff, setNewlyElectedSheriff] = useState<Player | null>(null);
  const [narratorPlaying, setNarratorPlaying] = useState(false);
<<<<<<< HEAD
  const [witchHeal, setWitchHeal] = useState(false);
  const [witchPoisonTarget, setWitchPoisonTarget] = useState<string | undefined>();
  const [littleGirlObservation, setLittleGirlObservation] = useState<string | null>(null);
  const [fallbackNow, setFallbackNow] = useState(Date.now());

  const pendingAction = room?.activeResolution?.pendingActions[0];

  useEffect(() => {
    if (!pendingAction) return;
    narrator.stop();
    setNarratorPlaying(false);
    const interval = window.setInterval(() => setFallbackNow(Date.now()), 1_000);
    return () => window.clearInterval(interval);
  }, [pendingAction]);
=======
>>>>>>> origin/main

  const handleAutoPhaseChange = () => {
    // This function mirrors handlePhaseChange but is triggered by Timer
    // For manual actions (like "Next"), we use handlePhaseChange.
    // For Voting, auto-advance means tallying votes.
    handlePhaseChange();
  };

  const { timeLeft, totalTime } = useGameTimer({
    room,
    isCreator,
    onTimerEnd: handleAutoPhaseChange,
    narratorEnabled: room?.configuration?.narratorEnabled ?? false,
    narratorPlaying
  });

  // Load Seer's known roles from storage
  useEffect(() => {
    if (room && currentPlayer?.role === 'seer') {
      try {
        const stored = localStorage.getItem(`lobo_known_roles_${room.code}`);
<<<<<<< HEAD
        const cached = stored ? JSON.parse(stored) : {};
        setSeerKnownRoles({ ...cached, ...(currentPlayer.knownRoles ?? {}) });
=======
        if (stored) {
          setSeerKnownRoles(JSON.parse(stored));
        }
>>>>>>> origin/main
      } catch (e) {
        console.error('Failed to load known roles', e);
      }
    }
<<<<<<< HEAD
  }, [room, currentPlayer?.role, currentPlayer?.knownRoles]);
=======
  }, [room?.code, currentPlayer?.role]);
>>>>>>> origin/main

  // Track lastKilledPlayer changes to trigger animation
  useEffect(() => {
    if (!room) return;

    if (room.lastKilledPlayer !== prevLastKilledPlayer) {
      // Only show animation if we are in voting phase (exile)
      // and a new player was killed.
      if (room.phase === 'voting' && room.lastKilledPlayer) {
        const exiledPlayer = room.players.find(p => p.id === room.lastKilledPlayer);
        if (exiledPlayer) {
          setExiledPlayerForAnim(exiledPlayer);
          setShowExileAnimation(true);

          // Auto hide after animation (5s)
          const timer = setTimeout(() => {
            setShowExileAnimation(false);
            setExiledPlayerForAnim(null);
          }, 5000);
          return () => clearTimeout(timer);
        }
      }
      setPrevLastKilledPlayer(room.lastKilledPlayer || null);
    }
<<<<<<< HEAD
  }, [room, prevLastKilledPlayer]);
=======
  }, [room?.lastKilledPlayer, room?.phase, room?.players, prevLastKilledPlayer]);
>>>>>>> origin/main

  useEffect(() => {
    if (!room || !currentPlayer) {
      navigate('/');
      return;
    }

    // Redirect to the correct room path if mismatch
    if (roomCodeParam && room.code !== roomCodeParam) {
      navigate(`/game/${room.code}`);
    }
  }, [room, currentPlayer, roomCodeParam, navigate]);

  useEffect(() => {
    if (room?.phase === 'finished') {
      navigate('/game-over');
    }
  }, [room?.phase, navigate]);

  useEffect(() => {
    if (room?.configuration.narratorEnabled) {
      narrator.enable();
    } else {
      narrator.disable();
    }
  }, [room?.configuration.narratorEnabled]);

  // Show role reveal animation on first night
  useEffect(() => {
    if (!room || !currentPlayer) return;
    
    const isFirstNight = room.phase === 'night' && room.round === 1;
    if (isFirstNight && currentPlayer.role && !hasShownRoleReveal) {
      setShowRoleReveal(true);
      setHasShownRoleReveal(true);
      // Auto-hide after 4 seconds
      const timer = setTimeout(() => {
        setShowRoleReveal(false);
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [room, currentPlayer, hasShownRoleReveal]);

  // Clear Seer known roles when a new game starts (Lobby)
  useEffect(() => {
    if (room?.phase === 'waiting') {
      localStorage.removeItem(`lobo_known_roles_${room.code}`);
      setSeerKnownRoles({});
    }
  }, [room?.phase, room?.code]);

  // Unified Narrator Logic with Refs to track changes
  const prevPhase = useRef<string>(room?.phase || '');
  const prevSubPhase = useRef<string>(room?.nightSubPhase || '');
  const prevVotingType = useRef<string>(room?.votingType || '');

<<<<<<< HEAD
  const playNarratorAudio = useCallback(async (event: string, delay = 0) => {
=======
  const playNarratorAudio = async (event: string, delay = 0) => {
>>>>>>> origin/main
    if (!room?.configuration.narratorEnabled || !isCreator) return;

    setNarratorPlaying(true);
    if (delay > 0) await new Promise(r => setTimeout(r, delay));

    // We cast string to any because announce expects specific type, but for flexibility we use string here
    await narrator.announce(event as NarratorEvent);
    setNarratorPlaying(false);
<<<<<<< HEAD
  }, [room?.configuration.narratorEnabled, isCreator]);
=======
  };
>>>>>>> origin/main

  useEffect(() => {
    if (!room || !room.configuration.narratorEnabled || !isCreator) return;

    // Phase Changes
    if (room.phase !== prevPhase.current) {
      if (room.phase === 'night') {
        // Play night falls audio
        playNarratorAudio('night_falls');
        // The sub-phase audio will be handled in the sub-phase change effect
        // We set a timestamp to delay the first sub-phase audio
      }
      if (room.phase === 'day') {
        // If it's a Sheriff Election, play Village Wakes then Election Start
        // If it's normal day, just Village Wakes
        // However, if we handle Phase Change logic correctly, we might transition
        // directly to votingType='sheriff'.

        // Wait, if we are in Day, we should check votingType.
        // But votingType might not be set yet if it's set in the same update?
        // It is set in same update.

        const isSheriffElection = room.votingType === 'sheriff';

        // Play Village Wakes first
        playNarratorAudio('village_wakes').then(() => {
           if (isSheriffElection) {
              // Delay slightly to prevent overlap
              setTimeout(() => {
                 if (room.round === 1) {
                   playNarratorAudio('sheriff_election_start');
                 } else {
                   playNarratorAudio('sheriff_died_election_start');
                 }
              }, 1000);
           }
        });
      }
      // If we jump straight to voting (Day -> Voting for Exile)
      if (room.phase === 'voting') {
         if (room.votingType !== 'sheriff') {
            playNarratorAudio('voting_starts');
         }
      }
      prevPhase.current = room.phase;
    }

    // Detect Voting Type change within Day phase (e.g. Sheriff -> Exile)
    if (room.phase === 'day' && room.votingType !== prevVotingType.current) {
       // If we switched to Exile (Voting) but still in Day phase...
       // Wait, usually 'voting' phase is used for Exile.
       // But 'day' phase with 'votingType=exile' is Discussion time.
       // Does narrator say anything for discussion? No specific audio, but maybe 'village_wakes' covered it?
       // If we transitioned Sheriff -> Exile (Day), we don't want 'village_wakes' again.
       // Our logic above handles Phase change. This block handles same-phase type change.
       // Currently no audio for "Discussion Start" specifically.
    }
    prevVotingType.current = room.votingType || '';

    // Sub-phase Changes (Only during Night)
    if (room.phase === 'night' && room.nightSubPhase !== prevSubPhase.current) {
       const sub = room.nightSubPhase;

       // Calculate delay: if we just switched to night phase, wait for night_falls audio (~7s)
       // otherwise play immediately
       const isNewNightPhase = room.phase !== prevPhase.current;
       const delay = isNewNightPhase ? 8000 : 1000;

       if (sub === 'cupid') playNarratorAudio('cupid_wakes', delay);
       if (sub === 'seer') playNarratorAudio('seer_wakes', delay);
       if (sub === 'werewolves') {
         if (room.round === 1) {
           playNarratorAudio('werewolves_meet', delay); // Meet on first night
         } else {
           playNarratorAudio('werewolves_wake', delay);
         }
       }
       if (sub === 'witch') playNarratorAudio('witch_wakes', delay);

       prevSubPhase.current = sub || '';
    }
<<<<<<< HEAD
  }, [room, isCreator, playNarratorAudio]);
=======
  }, [room?.phase, room?.nightSubPhase, room?.votingType, room?.round, room?.configuration.narratorEnabled, isCreator]);
>>>>>>> origin/main

  if (!room || !currentPlayer) {
    return null;
  }

  const playerRole = currentPlayer.role ? getRole(currentPlayer.role) : null;
  const isWerewolf = currentPlayer.role === 'werewolf';
  const isNight = room.phase === 'night';
  const isDay = room.phase === 'day';
  const isVoting = room.phase === 'voting';
  const alivePlayers = room.players.filter(p => p.isAlive);
  const deadPlayers = room.players.filter(p => !p.isAlive);
  
  // When narrator is OFF and user is admin, they act as moderator (can see all roles but cannot participate)
  const isModeratorMode = isCreator && !room.configuration.narratorEnabled;
  // When narrator is ON, admin can only see their own role like other players
  const canSeeOtherRoles = isModeratorMode;

  // Helper to check if a player is the moderator
  const isModerator = (p: Player) => p.isCreator && !p.isAlive && !p.role && !room.configuration.narratorEnabled;
  // Helper to check if a player has a role (is actively playing)
  const hasRole = (p: Player) => p.role !== null;
  
  // Separate moderator from playing players
  const moderatorPlayer = room.players.find(isModerator);
  const playingAlivePlayers = alivePlayers.filter(hasRole);
  const playingDeadPlayers = deadPlayers.filter(hasRole);

<<<<<<< HEAD
  const handlePhaseChange = async () => {
    if (room.phase === 'night') {
      // Unified Logic: Always step through sub-phases.
      // GameContext handles death logic on transition to Day.
      await advanceNightStage();
    } else if (room.phase === 'day') {
      // If we are in 'day' phase, it usually means Discussion (if votingType=exile) or Election (if votingType=sheriff)
      // If Sheriff Election just finished (or we manually skip), we go to voting.
      await changePhase('voting');
=======
  const handlePhaseChange = () => {
    if (room.phase === 'night') {
      // Unified Logic: Always step through sub-phases.
      // GameContext handles death logic on transition to Day.
      advanceNightStage();
    } else if (room.phase === 'day') {
      // If we are in 'day' phase, it usually means Discussion (if votingType=exile) or Election (if votingType=sheriff)
      // If Sheriff Election just finished (or we manually skip), we go to voting.
      changePhase('voting');
>>>>>>> origin/main
    } else if (room.phase === 'voting') {
      // Calculate Votes
      const voteCount = new Map<string, number>();
      const isSheriffElection = room.votingType === 'sheriff';

      room.votes.forEach(vote => {
        let weight = 1;
        // Apply Sheriff x2 weight only during Exile votes
        if (!isSheriffElection) {
           const voter = room.players.find(p => p.id === vote.voterId);
           if (voter && voter.isSheriff) {
             weight = 2;
           }
        }
        voteCount.set(vote.targetId, (voteCount.get(vote.targetId) ?? 0) + weight);
      });

      let maxVotes = 0;
      let candidates: string[] = [];

      voteCount.forEach((count, playerId) => {
        if (count > maxVotes) {
          maxVotes = count;
          candidates = [playerId];
        } else if (count === maxVotes) {
          candidates.push(playerId);
        }
      });

      // Handle Tie
      if (candidates.length > 1) {
        const attempt = room.votingAttempt || 0;

        // Sheriff Tie Rules: Tie 1 & 2 -> Revote; Tie 3 -> Random
        if (isSheriffElection) {
           if (attempt < 2) {
             alert('Tie in Sheriff Election! Revoting...');
             if (room.configuration.narratorEnabled && isCreator) {
               narrator.announce('vote_tie_revote');
             }
             changePhase('voting');
             return;
           } else {
             // Randomly select one
             const winnerId = candidates[Math.floor(Math.random() * candidates.length)];
             candidates = [winnerId];
             alert('Election deadlock! A Sheriff has been randomly selected.');
             // Proceed with winnerId as if elected
           }
        }
        // Exile Tie Rules: Tie 1 -> Revote; Tie 2 -> No Exile
        else {
          if (attempt === 0) {
            alert('Tie in votes! Revoting...');
            if (room.configuration.narratorEnabled && isCreator) {
              narrator.announce('vote_tie_revote');
            }
            changePhase('voting');
            return;
          } else {
            alert('Another tie! No one is exiled today.');
            if (room.configuration.narratorEnabled && isCreator) {
              narrator.announce('vote_tie_no_exile');
            }
            changePhase('night');
            return;
          }
        }
      }

      const winnerId = candidates.length === 1 ? candidates[0] : null;

      if (winnerId) {
        if (isSheriffElection) {
          // Handle Sheriff Election Result
          setSheriff(winnerId);
          if (room.configuration.narratorEnabled && isCreator) {
            narrator.announce('sheriff_elected');
          }

          const winnerPlayer = room.players.find(p => p.id === winnerId);
          if (winnerPlayer) {
            setNewlyElectedSheriff(winnerPlayer);
          }

          // Determine Next Step
          if (room.round === 1) {
             // Day 1: Election only -> Night
             changePhase('night');
          } else {
             // Succession Day: Double Vote -> Go to Day (force Exile vote type)
             // This resets the flow and allows admin to start the exile vote manually.
             changePhase('day', 'exile');
          }
        } else {
          // Handle Exile Result
<<<<<<< HEAD
          await killPlayer(winnerId, 'exile', 'night');
=======
          killPlayer(winnerId);
>>>>>>> origin/main

          if (room.configuration.narratorEnabled && isCreator) {
            const exiled = room.players.find(p => p.id === winnerId);
            if (exiled) {
              narrator.announcePlayerExile(exiled.name);
            }
          }

<<<<<<< HEAD
=======
          setTimeout(() => {
            const remainingWolves = room.players.filter(
              p => p.isAlive && p.role === 'werewolf' && p.id !== winnerId
            ).length;
            const remainingVillagers = room.players.filter(
              p => p.isAlive && p.role !== 'werewolf' && p.id !== winnerId
            ).length;

            if (remainingWolves === 0) {
              endGame('villagers');
            } else if (remainingWolves >= remainingVillagers) {
              endGame('werewolves');
            } else {
              changePhase('night');
            }
          }, 5000);
>>>>>>> origin/main
        }
      } else {
        // No votes cast?
        if (isSheriffElection) {
           alert('No votes cast? Retrying election...');
           changePhase('voting');
        } else {
           changePhase('night');
        }
      }
    }
  };

  const handleVote = (targetId: string) => {
    if (!currentPlayer.hasVoted && currentPlayer.isAlive) {
      submitVote(targetId);
      setSelectedTarget(targetId);
    }
  };

  const handleNightAction = (targetId: string) => {
    if (isWerewolf && isNight) {
      submitVote(targetId);
      setSelectedTarget(targetId);
    }
  };

  const handleCupidAction = () => {
    if (selectedCupidTargets.length === 2) {
      linkLovers(selectedCupidTargets[0], selectedCupidTargets[1]);
      // Submit a "dummy" vote to mark Cupid as having acted in the system,
      // enabling advancement logic if it relies on 'hasVoted'.
      // Although currently advancement is manual by Admin, 'hasVoted' is good for UI state.
      submitVote(selectedCupidTargets[0]);
    }
  };

  const toggleCupidTarget = (targetId: string) => {
    if (selectedCupidTargets.includes(targetId)) {
      setSelectedCupidTargets(prev => prev.filter(id => id !== targetId));
    } else if (selectedCupidTargets.length < 2) {
      setSelectedCupidTargets(prev => [...prev, targetId]);
    }
  };

<<<<<<< HEAD
  const handleSeerAction = async (targetId: string) => {
    if (currentPlayer.role === 'seer' && isNight && !currentPlayer.hasVoted) {
      const targetPlayer = room.players.find(p => p.id === targetId);
      const inspectedRole = await inspectAsSeer(targetId);
      if (targetPlayer && inspectedRole) {
        // Reveal role
        const roleName = getRole(inspectedRole as RoleType).name;
        setNewlyRevealedRole({ name: targetPlayer.name, roleName });

        // Firebase private state is authoritative; local storage remains a display cache.
        const newKnown = { ...seerKnownRoles, [targetId]: inspectedRole };
        setSeerKnownRoles(newKnown);
        localStorage.setItem(`lobo_known_roles_${room.code}`, JSON.stringify(newKnown));
=======
  const handleSeerAction = (targetId: string) => {
    if (currentPlayer.role === 'seer' && isNight && !currentPlayer.hasVoted) {
      const targetPlayer = room.players.find(p => p.id === targetId);
      if (targetPlayer && targetPlayer.role) {
        // Reveal role
        const roleName = getRole(targetPlayer.role).name;
        setNewlyRevealedRole({ name: targetPlayer.name, roleName });

        // Save to state and storage
        const newKnown = { ...seerKnownRoles, [targetId]: targetPlayer.role };
        setSeerKnownRoles(newKnown);
        localStorage.setItem(`lobo_known_roles_${room.code}`, JSON.stringify(newKnown));

        submitVote(targetId); // Mark action as done
>>>>>>> origin/main
      }
    }
  };

<<<<<<< HEAD
  const handleWitchAction = async () => {
    const submitted = await submitWitchAction(witchHeal, witchPoisonTarget);
    if (submitted) setSelectedTarget(witchPoisonTarget ?? null);
  };

  const handleLittleGirlObservation = async () => {
    const observedId = await requestLittleGirlObservation();
    if (!observedId) return;
    const observed = room.players.find(player => player.id === observedId);
    setLittleGirlObservation(observed?.name ?? null);
    window.setTimeout(() => setLittleGirlObservation(null), LITTLE_GIRL_OBSERVATION_DURATION_MS);
  };

  const handlePendingTarget = async (targetId: string) => {
    if (!pendingAction) return;
    if (pendingAction.type === 'hunter_shot') await submitHunterShot(targetId);
    else await submitSheriffSuccessor(targetId);
  };

=======
>>>>>>> origin/main
  const getPhaseDisplay = () => {
    if (isNight) {
        if (!room.configuration.narratorEnabled && room.nightSubPhase) {
            return { icon: '🌙', text: `Night: ${room.nightSubPhase.toUpperCase()}`, class: 'night' };
        }
        return { icon: '🌙', text: 'Night Phase', class: 'night' };
    }
    if (isDay) return { icon: '☀️', text: 'Day Phase', class: 'day' };
    if (isVoting) {
       const text = room.votingType === 'sheriff' ? 'Sheriff Election' : 'Voting Phase';
       return { icon: '🗳️', text: text, class: 'voting' };
    }
    return { icon: '⏳', text: 'Waiting...', class: '' };
  };

  const phaseDisplay = getPhaseDisplay();

  const renderTimerBar = () => {
<<<<<<< HEAD
    if (pendingAction || !room.configuration.narratorEnabled || totalTime === 0) return null;
=======
    if (!room.configuration.narratorEnabled || totalTime === 0) return null;
>>>>>>> origin/main
    const progress = Math.max(0, Math.min(100, (timeLeft / totalTime) * 100));

    return (
      <div className="timer-container">
        <div className="timer-bar" style={{ width: `${progress}%` }}></div>
        <span className="timer-text">{Math.ceil(timeLeft)}s</span>
      </div>
    );
  };

  const renderVoteAssistanceMode = () => (
    <>
      {renderTimerBar()}
      <div className={`phase-indicator ${phaseDisplay.class}`}>
        <span className="phase-icon">{phaseDisplay.icon}</span>
        <span className="phase-text">{phaseDisplay.text}</span>
        <span className="round-text">Round {room.round}</span>
      </div>

<<<<<<< HEAD
      {pendingAction && (
        <div className="pending-action-panel">
          <h3>{pendingAction.type === 'hunter_shot' ? '🔫 Hunter Decision' : '⭐ Sheriff Succession'}</h3>
          {pendingAction.actorId === currentPlayer.id ? (
            <>
              <p>
                {pendingAction.type === 'hunter_shot'
                  ? 'Choose one living player to take with you.'
                  : 'Choose one living player to inherit the Sheriff badge.'}
              </p>
              <div className="target-list">
                {alivePlayers
                  .filter(player => Boolean(player.role) && player.id !== currentPlayer.id)
                  .map(player => (
                    <button key={player.id} className="target-btn" onClick={() => handlePendingTarget(player.id)}>
                      👤 {player.name}
                    </button>
                  ))}
              </div>
            </>
          ) : (
            <p className="hint">
              Waiting for {room.players.find(player => player.id === pendingAction.actorId)?.name ?? 'the player'}…
            </p>
          )}
          <p className="hint">Narration, timers, victory checks, and phase progression are paused.</p>
          {isCreator && (
            <button
              className="btn-phase"
              disabled={fallbackNow < (pendingAction.deadlineAt || pendingAction.createdAt + PENDING_ACTION_FALLBACK_MS)}
              onClick={() => skipPendingAction(pendingAction.id)}
            >
              {fallbackNow < (pendingAction.deadlineAt || pendingAction.createdAt + PENDING_ACTION_FALLBACK_MS)
                ? `Moderator fallback in ${Math.ceil(((pendingAction.deadlineAt || pendingAction.createdAt + PENDING_ACTION_FALLBACK_MS) - fallbackNow) / 1000)}s`
                : 'Moderator: continue without action'}
            </button>
          )}
        </div>
      )}

      {isNight && !pendingAction && (
=======
      {isNight && (
>>>>>>> origin/main
        <div className="night-content">
          {/* MODERATOR VIEW */}
          {isModeratorMode ? (
            <div className="moderator-message">
              <span className="moderator-icon">👁️</span>
              <p>Moderator Control</p>
              <p className="hint">Current Sub-phase: {room.nightSubPhase || 'None'}</p>
            </div>
          ) :

          /* WEREWOLF VIEW */
          (isWerewolf && (room.nightSubPhase === 'werewolves' || (room.configuration.narratorEnabled && !room.nightSubPhase))) ? (
            <div className="werewolf-action">
              <h3>🐺 Werewolf Action</h3>
              {room.round === 1 ? (
                 <div className="info-box">
                    <p><strong>First Night:</strong> Meet your fellow werewolves.</p>
                    <p>You cannot kill anyone tonight.</p>
                 </div>
              ) : (
                <>
                  <p>Choose a villager to eliminate:</p>
                  <div className="target-list">
                    {alivePlayers
                      .filter(p => p.role !== 'werewolf')
                      .map(player => (
                        <button
                          key={player.id}
                          className={`target-btn ${selectedTarget === player.id ? 'selected' : ''}`}
                          onClick={() => handleNightAction(player.id)}
                          disabled={currentPlayer.hasVoted}
                        >
                          👤 {player.name}
                        </button>
                      ))}
                  </div>
                  {currentPlayer.hasVoted && (
                    <p className="vote-submitted">✓ Vote submitted</p>
                  )}
                </>
              )}
            </div>
          ) :

<<<<<<< HEAD
          /* LITTLE GIRL VIEW - one private, brief observation per game */
          (currentPlayer.role === 'little_girl' && room.nightSubPhase === 'werewolves') ? (
            <div className="little-girl-action">
              <h3>👧 Limited Observation</h3>
              {littleGirlObservation ? (
                <div className="info-box"><strong>{littleGirlObservation}</strong> is an active Werewolf.</div>
              ) : (
                <>
                  <p>Briefly identify one randomly selected active Werewolf.</p>
                  <button
                    className="btn-confirm-action"
                    disabled={(room.roleUseState.littleGirlObservations[currentPlayer.id] ?? 0) >= 1}
                    onClick={handleLittleGirlObservation}
                  >
                    Observe once
                  </button>
                </>
              )}
              {(room.roleUseState.littleGirlObservations[currentPlayer.id] ?? 0) >= 1 && !littleGirlObservation && (
                <p className="vote-submitted">✓ Observation used</p>
              )}
            </div>
          ) :

          /* WITCH VIEW */
          (currentPlayer.role === 'witch' && room.nightSubPhase === 'witch') ? (
            <div className="witch-action">
              <h3>🧙‍♀️ Witch Action</h3>
              {room.witchAction?.round === room.round && room.witchAction.submitted ? (
                <p className="vote-submitted">✓ Potions submitted for this night</p>
              ) : (
                <>
                  <div className="info-box">
                    Intended victim: <strong>{room.players.find(player => player.id === room.nightKillTarget)?.name ?? 'No victim'}</strong>
                  </div>
                  <label className="witch-choice">
                    <input
                      type="checkbox"
                      checked={witchHeal}
                      disabled={room.roleUseState.witchHealUsed || !room.nightKillTarget}
                      onChange={event => setWitchHeal(event.target.checked)}
                    />
                    Use healing potion {room.roleUseState.witchHealUsed ? '(consumed)' : ''}
                  </label>
                  <p>Optional poison target:</p>
                  <div className="target-list">
                    {alivePlayers.filter(player => player.id !== currentPlayer.id).map(player => (
                      <button
                        key={player.id}
                        className={`target-btn ${witchPoisonTarget === player.id ? 'selected' : ''}`}
                        disabled={room.roleUseState.witchPoisonUsed}
                        onClick={() => setWitchPoisonTarget(
                          witchPoisonTarget === player.id ? undefined : player.id,
                        )}
                      >
                        👤 {player.name}
                      </button>
                    ))}
                  </div>
                  <button className="btn-confirm-action" onClick={handleWitchAction}>
                    Submit {witchHeal || witchPoisonTarget ? 'selected potion(s)' : 'no potion'}
                  </button>
                  <p className="hint">Both potions may be used on the same night.</p>
                </>
              )}
            </div>
          ) :

=======
>>>>>>> origin/main
          /* CUPID VIEW */
          (currentPlayer.role === 'cupid' && room.nightSubPhase === 'cupid') ? (
            <div className="cupid-action">
              <h3>💘 Cupid Action</h3>
              <p>Choose two players to fall in love:</p>
              <div className="target-list">
                {alivePlayers.map(player => (
                  <button
                    key={player.id}
                    className={`target-btn ${selectedCupidTargets.includes(player.id) ? 'selected' : ''}`}
                    onClick={() => toggleCupidTarget(player.id)}
                    disabled={currentPlayer.hasVoted}
                  >
                    👤 {player.name}
                  </button>
                ))}
              </div>
              <div className="action-buttons">
                 <button
                    className="btn-confirm-action"
                    disabled={selectedCupidTargets.length !== 2 || currentPlayer.hasVoted}
                    onClick={handleCupidAction}
                 >
                    Confirm Lovers
                 </button>
              </div>
              {currentPlayer.hasVoted && (
                <p className="vote-submitted">✓ Lovers linked</p>
              )}
            </div>
          ) :

          /* SEER VIEW */
          (currentPlayer.role === 'seer' && room.nightSubPhase === 'seer') ? (
            <div className="seer-action">
              <h3>🔮 Seer Action</h3>
              <p>Select a player to reveal their role:</p>
              <div className="target-list">
                {alivePlayers
                  .filter(p => p.id !== currentPlayer.id)
                  .map(player => (
                    <button
                      key={player.id}
                      className={`target-btn ${seerKnownRoles[player.id] ? 'known' : ''}`}
                      onClick={() => handleSeerAction(player.id)}
                      disabled={currentPlayer.hasVoted}
                    >
                      {seerKnownRoles[player.id] ? (
                         <span>{getRole(seerKnownRoles[player.id] as RoleType).emoji} {player.name}</span>
                      ) : (
                         <span>👤 {player.name}</span>
                      )}
                    </button>
                  ))}
              </div>
               {currentPlayer.hasVoted && (
                <p className="vote-submitted">✓ Vision received</p>
              )}
            </div>
          ) :

          /* SLEEPING VIEW */
          (
            <div className="sleep-message">
              <span className="sleep-icon">😴</span>
              <p>The village is asleep...</p>
              <p className="hint">Wait for your turn...</p>
            </div>
          )}
        </div>
      )}

<<<<<<< HEAD
      {isDay && !pendingAction && (
=======
      {isDay && (
>>>>>>> origin/main
        <div className="day-content">
          <div className="discussion-section">
            <h3>💬 Discussion Time</h3>
            <p>Discuss with other players to find the werewolves!</p>
            {room.lastKilledPlayer && (
              <div className="death-announcement">
                <span>💀</span>
                <p>
                  {room.players.find(p => p.id === room.lastKilledPlayer)?.name} was killed last night!
                </p>
              </div>
            )}
          </div>
        </div>
      )}

<<<<<<< HEAD
      {isVoting && !pendingAction && currentPlayer.isAlive && !isModeratorMode && (
=======
      {isVoting && currentPlayer.isAlive && !isModeratorMode && (
>>>>>>> origin/main
        <div className="voting-content">
          <h3>🗳️ {room.votingType === 'sheriff' ? 'Elect a Sheriff' : 'Vote to Exile'}</h3>
          {(room.votingAttempt || 0) > 0 && (
            <div className="revote-badge">
              ⚠️ Revote (Tie)
            </div>
          )}
          <p>{room.votingType === 'sheriff' ? 'Choose a leader:' : 'Choose who you think is a werewolf:'}</p>
          <div className="vote-list">
            {alivePlayers
              .filter(p => room.votingType === 'sheriff' ? true : p.id !== currentPlayer.id)
              .map(player => (
                <button
                  key={player.id}
                  className={`vote-btn ${selectedTarget === player.id ? 'selected' : ''}`}
                  onClick={() => handleVote(player.id)}
                  disabled={currentPlayer.hasVoted}
                >
                  <span className="player-name-vote">
                     {player.isSheriff && '⭐️'} {player.name}
                  </span>
                </button>
              ))}
          </div>
          {currentPlayer.hasVoted && (
            <p className="vote-submitted">✓ Your vote has been submitted</p>
          )}
          <div className="vote-progress">
            <p>
              Votes: {room.votes.length} / {alivePlayers.length}
            </p>
          </div>
        </div>
      )}

<<<<<<< HEAD
      {isVoting && !pendingAction && isModeratorMode && (
=======
      {isVoting && isModeratorMode && (
>>>>>>> origin/main
        <div className="moderator-message">
          <span className="moderator-icon">👁️</span>
          <p>You are observing as moderator</p>
          <p className="hint">You cannot participate in voting.</p>
          <div className="vote-progress">
            {/* Exclude moderator (creator) from vote count since they don't participate */}
            <p>
              Votes: {room.votes.length} / {alivePlayers.filter(p => !p.isCreator).length}
            </p>
          </div>
        </div>
      )}

<<<<<<< HEAD
      {!pendingAction && !currentPlayer.isAlive && !isModeratorMode && (
=======
      {!currentPlayer.isAlive && !isModeratorMode && (
>>>>>>> origin/main
        <div className="dead-message">
          <span className="dead-icon">👻</span>
          <p>You have been eliminated</p>
          <p className="hint">Watch the rest of the game unfold...</p>
        </div>
      )}

<<<<<<< HEAD
      {isCreator && !pendingAction && (
=======
      {isCreator && (
>>>>>>> origin/main
        <div className="creator-controls">
          <button className="btn-phase" onClick={handlePhaseChange}>
            {isNight
              ? (room.configuration.narratorEnabled ? '☀️ Advance to Day' : `➡️ Next (${room.nightSubPhase || 'Start'})`)
              : isDay ? '🗳️ Start Voting'
              : '🌙 End Day'
            }
          </button>
          <button
            className="btn-player-list"
            onClick={() => setShowPlayerList(!showPlayerList)}
          >
            📋 Player List
          </button>
        </div>
      )}
    </>
  );

  const renderNoVoteAssistanceMode = () => (
    <>
      <div className="simple-mode">
        <div className="game-info-banner">
          <h2>🎮 Game in Progress</h2>
          <p>Use the narrator and your game cards to play!</p>
        </div>

        {isCreator && (
          <div className="creator-panel">
            <h3>👑 Host Controls</h3>
            <button
              className="btn-player-list full"
              onClick={() => setShowPlayerList(!showPlayerList)}
            >
              📋 View All Players & Roles
            </button>
            <button
              className="btn-end-game"
              onClick={() => setShowEndGameConfirm(true)}
            >
              🏁 End Game
            </button>
          </div>
        )}

        <ConfirmModal
          isOpen={showEndGameConfirm}
          title="End Game"
          message="Are you sure you want to end the game and return to the waiting room?"
          confirmText="End Game"
          cancelText="Cancel"
          onConfirm={() => {
            setShowEndGameConfirm(false);
            endGame('villagers');
          }}
          onCancel={() => setShowEndGameConfirm(false)}
        />
      </div>
    </>
  );

  return (
    <div className={`game-container ${phaseDisplay.class}`}>
<<<<<<< HEAD
      {room.pendingDecision && room.pendingDecision.status !== 'resolved' && (
        <div className="info-box" role="status">
          {room.pendingDecision.status === 'actor_disconnected'
            ? `Waiting for the ${room.pendingDecision.type}; they are reconnecting.`
            : room.pendingDecision.status === 'fallback_claimed'
              ? `The host claimed the timed-out ${room.pendingDecision.type} decision.`
              : `Waiting for the ${room.pendingDecision.type} decision.`}
        </div>
      )}
=======
>>>>>>> origin/main
      <div className="game-card">
        <div className="game-header">
          <div className="room-info">
            <span className="room-code-small">Room: {room.code}</span>
          </div>
          <button
            className="btn-role-info"
            onClick={() => setShowRoleInfo(!showRoleInfo)}
          >
            {showRoleInfo ? '✕ Hide Role' : '📜 Show Role'}
          </button>
        </div>

        {showRoleInfo && playerRole && (
          <div className="role-card">
            <div className="role-header">
              <span className="role-emoji-large">{playerRole.emoji}</span>
              <div>
                <h3>{playerRole.name}</h3>
                <span className={`team-badge ${playerRole.team}`}>
                  {playerRole.team === 'werewolves' ? '🐺 Werewolf Team' : '👱 Village Team'}
                </span>
              </div>
            </div>
            <p className="role-desc">{playerRole.description}</p>
          </div>
        )}

        {room.configuration.voteAssistance
          ? renderVoteAssistanceMode()
          : renderNoVoteAssistanceMode()}

        {showPlayerList && isCreator && (
          <div className="player-list-modal">
            <div className="modal-header">
              <h3>All Players</h3>
              <button onClick={() => setShowPlayerList(false)}>✕</button>
            </div>
            <div className="modal-content">
              {isModeratorMode && moderatorPlayer && (
                <>
                  <h4>👁️ Moderator</h4>
                  {renderPlayerItem(moderatorPlayer)}
                </>
              )}
              <h4>🟢 Alive ({playingAlivePlayers.length})</h4>
              {alivePlayers.map(renderPlayerItem)}
              {playingDeadPlayers.length > 0 && (
                <>
                  <h4>💀 Eliminated ({playingDeadPlayers.length})</h4>
                  {deadPlayers.filter(hasRole).map(renderPlayerItem)}
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Role Reveal Overlay - shown when game starts */}
      {showRoleReveal && playerRole && (
        <div className="role-reveal-overlay" onClick={() => setShowRoleReveal(false)}>
          <div className="role-reveal-card">
            <div className="role-reveal-title">Your Role</div>
            <div className="role-reveal-emoji">{playerRole.emoji}</div>
            <div className="role-reveal-name">{playerRole.name}</div>
            <div className={`role-reveal-team ${playerRole.team}`}>
              {playerRole.team === 'werewolves' ? '🐺 Werewolf Team' : '👱 Village Team'}
            </div>
            <p className="role-reveal-desc">{playerRole.description}</p>
            <div className="role-reveal-hint">Tap anywhere to continue</div>
          </div>
        </div>
      )}

      {/* Sheriff Elected Overlay */}
      {newlyElectedSheriff && (
        <div className="role-reveal-overlay" onClick={() => setNewlyElectedSheriff(null)}>
          <div className="role-reveal-card">
            <div className="role-reveal-title" style={{ color: '#ffd700' }}>Sheriff Elected</div>
            <div className="role-reveal-emoji" style={{ fontSize: '4rem' }}>⭐️</div>
            <div className="role-reveal-name">{newlyElectedSheriff.name}</div>
            <p className="role-reveal-desc">
              The new Sheriff is {newlyElectedSheriff.name}.
              Their vote now counts as 2.
            </p>
            <div className="role-reveal-hint">Tap to close</div>
          </div>
        </div>
      )}

      {/* Seer Reveal Overlay */}
      {newlyRevealedRole && (
        <div className="role-reveal-overlay" onClick={() => setNewlyRevealedRole(null)}>
          <div className="role-reveal-card">
            <div className="role-reveal-title">Vision Revealed</div>
            <div className="role-reveal-name">{newlyRevealedRole.name}</div>
            <p>is a</p>
            <div className="role-reveal-emoji" style={{ fontSize: '3rem' }}>
              {/* Find role emoji by name if possible, or generic */}
              🔮
            </div>
            <div className="role-reveal-name">{newlyRevealedRole.roleName}</div>
            <div className="role-reveal-hint">Tap to close</div>
          </div>
        </div>
      )}

      {/* Exile Animation Overlay */}
      {showExileAnimation && exiledPlayerForAnim && (
        <div className="role-reveal-overlay" onClick={() => setShowExileAnimation(false)}>
          <div className="role-reveal-card">
            <div className="role-reveal-title" style={{ color: '#ff6b6b' }}>Exiled</div>
            <div className="role-reveal-emoji">
               {exiledPlayerForAnim.role ? getRole(exiledPlayerForAnim.role).emoji : '👻'}
            </div>
            <div className="role-reveal-name">{exiledPlayerForAnim.name}</div>
            {exiledPlayerForAnim.role && (
              <div className={`role-reveal-team ${getRole(exiledPlayerForAnim.role).team}`}>
                {getRole(exiledPlayerForAnim.role).name}
              </div>
            )}
            <p className="role-reveal-desc">
              The village has spoken. {exiledPlayerForAnim.name} is exiled.
            </p>
            <div className="role-reveal-hint">Tap to close</div>
          </div>
        </div>
      )}
    </div>
  );

  function renderPlayerItem(player: Player) {
    const role = player.role ? getRole(player.role) : null;
    // Check if this player is the moderator
    const isPlayerModerator = isModerator(player);

    // Check if Seer knows this role
    const isKnownBySeer = currentPlayer?.role === 'seer' && seerKnownRoles[player.id];

    // Check if player is a fellow werewolf (and current player is werewolf)
    const isFellowWerewolf = isWerewolf && role?.team === 'werewolves';

    // Check if player is my lover
    const isLover = currentPlayer?.loverId === player.id;

    // Check if role should be revealed on death
    const revealOnDeath = room?.configuration.revealRoleOnDeath;
    const isDeadAndRevealed = !player.isAlive && revealOnDeath;

    // Only show role if canSeeOtherRoles (moderator mode) or if viewing own role or if known by Seer or if fellow werewolf
    const showRole = canSeeOtherRoles || player.id === currentPlayer?.id || isKnownBySeer || isFellowWerewolf || isDeadAndRevealed;
    
    return (
      <div key={player.id} className={`player-row ${!player.isAlive ? 'dead' : ''}`}>
        <span className="player-info">
          {player.isSheriff && <span className="sheriff-badge">⭐️</span>}
<<<<<<< HEAD
          {player.presence?.status !== 'connected' && <span title={player.presence?.status ?? 'disconnected'}> ⚠️</span>}
=======
>>>>>>> origin/main
          {isLover && <span className="lover-badge" title="Your Lover">❤️</span>}
          {isPlayerModerator ? '👁️' : showRole ? role?.emoji : '❓'} {player.name}
        </span>
        <span className="player-role">
          {isPlayerModerator ? 'Moderator' : showRole ? (role?.name ?? 'Unknown') : 'Hidden'}
        </span>
        {!player.isAlive && !isPlayerModerator && (
          <button
            className="btn-revive"
            onClick={() => {
              // This would typically be handled differently
              // For now, it's just a placeholder
            }}
          >
            (Dead)
          </button>
        )}
      </div>
    );
  }
}
