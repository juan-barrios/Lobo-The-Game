import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useGame } from '../hooks/useGame';
import { useGameTimer } from '../hooks/useGameTimer';
import { getRole } from '../utils/roles';
import { narrator, type NarratorEvent } from '../utils/narrator';
import {
  calculateVoteResult,
  LITTLE_GIRL_OBSERVATION_DURATION_MS,
  PENDING_ACTION_FALLBACK_MS,
} from '../utils/gameRules';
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
    submitWerewolfVote,
    werewolfVotes,
    linkLovers,
    killPlayer,
    endGame,
    setSheriff,
    submitWitchAction,
    submitHunterShot,
    submitSheriffSuccessor,
    skipPendingAction,
    startRoleDecisionDeadline,
    requestLittleGirlObservation,
    inspectAsSeer,
  } = useGame();
  const [showRoleReveal, setShowRoleReveal] = useState(false);
  const [hasShownRoleReveal, setHasShownRoleReveal] = useState(false);
  const [showRoleInfo, setShowRoleInfo] = useState(false);
  const [showPlayerList, setShowPlayerList] = useState(false);
  const [selectedTarget, setSelectedTarget] = useState<string | null>(null);
  const [selectedCupidTargets, setSelectedCupidTargets] = useState<string[]>([]);
  const [showEndGameConfirm, setShowEndGameConfirm] = useState(false);
  const [endGameWinner, setEndGameWinner] = useState<'villagers' | 'werewolves' | 'lovers'>('villagers');
  const [showExileAnimation, setShowExileAnimation] = useState(false);
  const [exiledPlayerForAnim, setExiledPlayerForAnim] = useState<Player | null>(null);
  const [prevLastExileKey, setPrevLastExileKey] = useState<string | null>(null);
  const [seerKnownRoles, setSeerKnownRoles] = useState<Record<string, string>>({});
  const [newlyRevealedRole, setNewlyRevealedRole] = useState<{name: string, roleName: string} | null>(null);
  const [newlyElectedSheriff, setNewlyElectedSheriff] = useState<Player | null>(null);
  const [narratorPlaying, setNarratorPlaying] = useState(false);
  const [witchHeal, setWitchHeal] = useState(false);
  const [witchPoisonTarget, setWitchPoisonTarget] = useState<string | undefined>();
  const [littleGirlObservation, setLittleGirlObservation] = useState<string | null>(null);
  const [fallbackNow, setFallbackNow] = useState(() => Date.now());

  const pendingAction = room?.activeResolution?.pendingActions[0];

  useEffect(() => {
    if (!pendingAction) return;
    narrator.stop();
    setNarratorPlaying(false);
    const interval = window.setInterval(() => setFallbackNow(Date.now()), 1_000);
    return () => window.clearInterval(interval);
  }, [pendingAction]);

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
        const cached = stored ? JSON.parse(stored) : {};
        setSeerKnownRoles({ ...cached, ...(currentPlayer.knownRoles ?? {}) });
      } catch (e) {
        console.error('Failed to load known roles', e);
      }
    }
  }, [room, currentPlayer?.role, currentPlayer?.knownRoles]);

  // Reset the Witch's local choices whenever a new night starts.
  const witchResetKey = `${room?.gameInstanceId}:${room?.round}`;
  useEffect(() => {
    setWitchHeal(false);
    setWitchPoisonTarget(undefined);
  }, [witchResetKey]);

  // Exile animation: keyed off the dedicated lastExile marker, not the (already advanced) phase.
  const lastExileKey = room?.lastExile ? `${room.lastExile.round}:${room.lastExile.playerId}` : null;
  const lastExilePlayerId = room?.lastExile?.playerId;
  useEffect(() => {
    if (!lastExileKey || !lastExilePlayerId || lastExileKey === prevLastExileKey) return;
    setPrevLastExileKey(lastExileKey);
    const exiledPlayer = room?.players.find(p => p.id === lastExilePlayerId);
    if (!exiledPlayer) return;
    setExiledPlayerForAnim(exiledPlayer);
    setShowExileAnimation(true);
    const timer = setTimeout(() => {
      setShowExileAnimation(false);
      setExiledPlayerForAnim(null);
    }, 5000);
    return () => clearTimeout(timer);
  }, [lastExileKey, lastExilePlayerId, prevLastExileKey, room?.players]);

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

  const playNarratorAudio = useCallback(async (event: string, delay = 0) => {
    if (!room?.configuration.narratorEnabled || !isCreator) return;

    setNarratorPlaying(true);
    if (delay > 0) await new Promise(r => setTimeout(r, delay));

    // We cast string to any because announce expects specific type, but for flexibility we use string here
    await narrator.announce(event as NarratorEvent);
    setNarratorPlaying(false);
  }, [room?.configuration.narratorEnabled, isCreator]);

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
                 playNarratorAudio('sheriff_election_start');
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

       // The role's response timer starts only after its wake-up audio has finished.
       if (sub === 'cupid') playNarratorAudio('cupid_wakes', delay).then(() => startRoleDecisionDeadline('cupid'));
       if (sub === 'seer') playNarratorAudio('seer_wakes', delay).then(() => startRoleDecisionDeadline('seer'));
       if (sub === 'werewolves') {
         if (room.round === 1) {
           playNarratorAudio('werewolves_meet', delay); // Meet on first night
         } else {
           playNarratorAudio('werewolves_wake', delay);
         }
       }
       if (sub === 'witch') playNarratorAudio('witch_wakes', delay).then(() => startRoleDecisionDeadline('witch'));

       prevSubPhase.current = sub || '';
    }
  }, [room, isCreator, playNarratorAudio, startRoleDecisionDeadline]);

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

  const handlePhaseChange = async () => {
    if (room.phase === 'night') {
      // Unified Logic: Always step through sub-phases.
      // GameContext handles death logic on transition to Day.
      await advanceNightStage();
    } else if (room.phase === 'day') {
      // If we are in 'day' phase, it usually means Discussion (if votingType=exile) or Election (if votingType=sheriff)
      // If Sheriff Election just finished (or we manually skip), we go to voting.
      await changePhase('voting');
    } else if (room.phase === 'voting') {
      // Calculate Votes
      const isSheriffElection = room.votingType === 'sheriff';
      const tally = calculateVoteResult(
        room.votes,
        room.players,
        !isSheriffElection && room.configuration.enabledRoles.includes('sheriff'),
      );
      let candidates = tally.tiedIds;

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
        // Exile Tie Rules: Tie 1 -> Revote; Tie 2 -> random among the tied players
        else {
          if (attempt === 0) {
            alert('Tie in votes! Revoting...');
            if (room.configuration.narratorEnabled && isCreator) {
              narrator.announce('vote_tie_revote');
            }
            changePhase('voting');
            return;
          } else {
            // Second tie: the exiled player is chosen at random among the tied players.
            candidates = [candidates[Math.floor(Math.random() * candidates.length)]];
            alert('Another tie! One of the tied players is chosen at random.');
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
          await killPlayer(winnerId, 'exile', 'night');

          if (room.configuration.narratorEnabled && isCreator) {
            const exiled = room.players.find(p => p.id === winnerId);
            if (exiled) {
              narrator.announcePlayerExile(exiled.name);
            }
          }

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
      submitWerewolfVote(targetId);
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
      }
    }
  };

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
    if (pendingAction || !room.configuration.narratorEnabled || totalTime === 0) return null;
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
                  .filter(player => player.id !== currentPlayer.id)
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
                  <p>Choose a villager to eliminate. Agree with your pack: if the votes tie, the victim is picked at random.</p>
                  <div className="target-list">
                    {alivePlayers
                      .filter(p => p.role !== 'werewolf')
                      .map(player => {
                        const voters = Object.entries(werewolfVotes)
                          .filter(([, target]) => target === player.id)
                          .map(([voterId]) => room.players.find(p => p.id === voterId)?.name ?? '?');
                        return (
                          <button
                            key={player.id}
                            className={`target-btn ${werewolfVotes[currentPlayer.id] === player.id ? 'selected' : ''}`}
                            onClick={() => handleNightAction(player.id)}
                          >
                            👤 {player.name}
                            {voters.length > 0 && <span className="wolf-voters"> — 🐺 {voters.join(', ')}</span>}
                          </button>
                        );
                      })}
                  </div>
                  {werewolfVotes[currentPlayer.id] ? (
                    <p className="vote-submitted">
                      ✓ You voted for {room.players.find(p => p.id === werewolfVotes[currentPlayer.id])?.name}. You can change your vote until the night ends.
                    </p>
                  ) : (
                    <p className="hint">You have not voted yet.</p>
                  )}
                </>
              )}
            </div>
          ) :

          /* LITTLE GIRL VIEW - one private, brief peek per night; the wolves may catch her */
          (currentPlayer.role === 'little_girl' && room.nightSubPhase === 'werewolves') ? (
            <div className="little-girl-action">
              <h3>👧 Peek at the Werewolves</h3>
              {littleGirlObservation ? (
                <div className="info-box"><strong>{littleGirlObservation}</strong> is an active Werewolf.</div>
              ) : (
                <>
                  <p>Once per night you may briefly identify one random Werewolf. Be careful: the pack may catch you, and then you die at dawn.</p>
                  <button
                    className="btn-confirm-action"
                    disabled={room.roleUseState.littleGirlObservations[currentPlayer.id] === room.round}
                    onClick={handleLittleGirlObservation}
                  >
                    Peek tonight
                  </button>
                </>
              )}
              {room.roleUseState.littleGirlObservations[currentPlayer.id] === room.round && !littleGirlObservation && (
                <p className="vote-submitted">✓ You already peeked tonight</p>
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
                      onChange={event => {
                        setWitchHeal(event.target.checked);
                        if (event.target.checked) setWitchPoisonTarget(undefined);
                      }}
                    />
                    Use healing potion {room.roleUseState.witchHealUsed ? '(consumed)' : ''}
                  </label>
                  <p>Optional poison target:</p>
                  <div className="target-list">
                    {alivePlayers.filter(player => player.id !== currentPlayer.id).map(player => (
                      <button
                        key={player.id}
                        className={`target-btn ${witchPoisonTarget === player.id ? 'selected' : ''}`}
                        disabled={room.roleUseState.witchPoisonUsed || witchHeal}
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
                  <p className="hint">You may use only one potion per night.</p>
                </>
              )}
            </div>
          ) :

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

      {isDay && !pendingAction && (
        <div className="day-content">
          <div className="discussion-section">
            <h3>💬 Discussion Time</h3>
            <p>Discuss with other players to find the werewolves!</p>
            {(room.lastNightDeaths ?? []).length > 0 ? (
              <div className="death-announcement">
                <span>💀</span>
                {(room.lastNightDeaths ?? []).map(id => (
                  <p key={id}>
                    {room.players.find(p => p.id === id)?.name} was killed last night!
                    {room.revealedRoles?.[id] ? ` They were the ${getRole(room.revealedRoles[id]).name}.` : ''}
                  </p>
                ))}
              </div>
            ) : (
              room.round > 1 && <p>🌙 Nobody died last night.</p>
            )}
          </div>
        </div>
      )}

      {isVoting && !pendingAction && currentPlayer.isAlive && !isModeratorMode && (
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

      {isVoting && !pendingAction && isModeratorMode && (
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

      {!pendingAction && !currentPlayer.isAlive && !isModeratorMode && (
        <div className="dead-message">
          <span className="dead-icon">👻</span>
          <p>You have been eliminated</p>
          <p className="hint">Watch the rest of the game unfold...</p>
        </div>
      )}

      {isCreator && !pendingAction && (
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

  const winnerLabels = { villagers: 'the Villagers', werewolves: 'the Werewolves', lovers: 'the Lovers' } as const;
  const renderEndGameControl = () => (
    <div className="end-game-control">
      <label>
        Winner:{' '}
        <select
          value={endGameWinner}
          onChange={event => setEndGameWinner(event.target.value as typeof endGameWinner)}
          aria-label="Winning team"
        >
          <option value="villagers">Villagers</option>
          <option value="werewolves">Werewolves</option>
          {room.configuration.enabledRoles.includes('cupid') && <option value="lovers">Lovers</option>}
        </select>
      </label>
      <button className="btn-end-game" onClick={() => setShowEndGameConfirm(true)}>
        🏁 End Game
      </button>
    </div>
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
            {renderEndGameControl()}
          </div>
        )}

        <ConfirmModal
          isOpen={showEndGameConfirm}
          title="End Game"
          message={`End the game now and declare ${winnerLabels[endGameWinner]} the winners?`}
          confirmText="End Game"
          cancelText="Cancel"
          onConfirm={() => {
            setShowEndGameConfirm(false);
            endGame(endGameWinner);
          }}
          onCancel={() => setShowEndGameConfirm(false)}
        />
      </div>
    </>
  );

  return (
    <div className={`game-container ${phaseDisplay.class}`}>
      {room.pendingDecision && room.pendingDecision.status !== 'resolved' && (
        <div className="info-box" role="status">
          {room.pendingDecision.status === 'actor_disconnected'
            ? `Waiting for the ${room.pendingDecision.type}; they are reconnecting.`
            : room.pendingDecision.status === 'fallback_claimed'
              ? `The host claimed the timed-out ${room.pendingDecision.type} decision.`
              : `Waiting for the ${room.pendingDecision.type} decision.`}
        </div>
      )}
      <div className="game-card">
        <div className="game-header">
          <div className="room-info">
            <span className="room-code-small">Room: {room.code}</span>
          </div>
          {playerRole && (
            <button
              className="btn-role-info"
              onClick={() => setShowRoleInfo(!showRoleInfo)}
            >
              {showRoleInfo ? '✕ Hide Role' : '📜 Show Role'}
            </button>
          )}
        </div>

        {currentPlayer.loverId && (() => {
          const partner = room.players.find(player => player.id === currentPlayer.loverId);
          return partner ? (
            <div className="info-box lover-notice" role="status">
              ❤️ You are in love with <strong>{partner.name}</strong>
              {partner.isAlive ? '.' : ' (who has died).'} If one of you dies, the other dies too.
            </div>
          ) : null;
        })()}

        {room.configuration.revealRoleOnDeath && room.players.some(p => !p.isAlive && room.revealedRoles?.[p.id]) && (
          <div className="info-box fallen-list" role="status">
            <strong>Fallen:</strong>{' '}
            {room.players.filter(p => !p.isAlive && room.revealedRoles?.[p.id]).map(p => (
              <span key={p.id} style={{ marginRight: '0.75rem' }}>
                {getRole(room.revealedRoles![p.id]).emoji} {p.name} ({getRole(room.revealedRoles![p.id]).name})
              </span>
            ))}
          </div>
        )}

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

        {room.configuration.voteAssistance && isCreator && room.phase !== 'finished' && renderEndGameControl()}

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
    const visibleRole = player.role ?? room?.revealedRoles?.[player.id];
    const role = visibleRole ? getRole(visibleRole) : null;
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
    const isDeadAndRevealed = !player.isAlive && Boolean(revealOnDeath) && Boolean(room?.revealedRoles?.[player.id]);

    // Only show role if canSeeOtherRoles (moderator mode) or if viewing own role or if known by Seer or if fellow werewolf
    const showRole = canSeeOtherRoles || player.id === currentPlayer?.id || isKnownBySeer || isFellowWerewolf || isDeadAndRevealed;
    
    return (
      <div key={player.id} className={`player-row ${!player.isAlive ? 'dead' : ''}`}>
        <span className="player-info">
          {player.isSheriff && <span className="sheriff-badge">⭐️</span>}
          {player.presence?.status !== 'connected' && <span title={player.presence?.status ?? 'disconnected'}> ⚠️</span>}
          {isLover && <span className="lover-badge" title="Your Lover">❤️</span>}
          {isPlayerModerator ? '👁️' : showRole ? role?.emoji : '❓'} {player.name}
        </span>
        <span className="player-role">
          {isPlayerModerator ? 'Moderator' : showRole ? (role?.name ?? 'Unknown') : 'Hidden'}
        </span>
      </div>
    );
  }
}
