import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { useGame } from '../hooks/useGame';
import { getRole, getSpecialRoles, validateComposition } from '../utils/roles';
import { isActivePlayer } from '../utils/gameRules';
import type { RoleType, GameConfiguration } from '../types/game';
import './WaitingRoom.css';

// Time to wait for Firebase listener to populate room data from session storage
const SESSION_CHECK_DELAY_MS = 500;

export default function WaitingRoom() {
  const navigate = useNavigate();
  const { roomCode: roomCodeParam } = useParams<{ roomCode: string }>();
  const { room, currentPlayer, isCreator, updateConfiguration, startGame, leaveRoom, transferHost, kickPlayer } = useGame();
  const [showQR, setShowQR] = useState(false);
  const [showConfig, setShowConfig] = useState(false);
  const [showRolesInfo, setShowRolesInfo] = useState(false);
  const [copied, setCopied] = useState(false);
  const [hasCheckedSession, setHasCheckedSession] = useState(false);
  const [configDraft, setConfigDraft] = useState<GameConfiguration | null>(null);

  // Give time for Firebase listener to populate room data from session
  useEffect(() => {
    const timer = setTimeout(() => {
      setHasCheckedSession(true);
    }, SESSION_CHECK_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!hasCheckedSession) return;

    if (!room) {
      if (roomCodeParam) {
        navigate(`/join/${roomCodeParam}`);
      } else {
        navigate('/');
      }
      return;
    }

    if (!roomCodeParam || room.code !== roomCodeParam) {
      navigate(`/room/${room.code}`);
    }
  }, [room, navigate, hasCheckedSession, roomCodeParam]);

  useEffect(() => {
    if (room?.phase === 'night' || room?.phase === 'day') {
      navigate(`/game/${room.code}`);
    }
  }, [room?.phase, room?.code, navigate]);

  if (!room || !currentPlayer) {
    return null;
  }

  const roomUrl = `${window.location.origin}/join/${room.code}`;
  const currentConfig: GameConfiguration = configDraft ?? room.configuration;
  
  // When narrator is OFF, admin doesn't play, so count actual playing players
  const activePlayerCount = room.players.filter(isActivePlayer).length;
  const playingPlayerCount = currentConfig.narratorEnabled 
    ? activePlayerCount 
    : activePlayerCount - 1;
  
  // Wolves must stay strictly fewer than the village, or they win at the first dawn.
  const maxWerewolves = Math.max(1, Math.ceil(playingPlayerCount / 2) - 1);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(roomUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for older browsers
      const textArea = document.createElement('textarea');
      textArea.value = roomUrl;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleStartGame = () => {
    // When narrator is OFF, admin doesn't play, so we need one extra player
    const minPlayers = currentConfig.narratorEnabled ? 4 : 5;
    
    if (activePlayerCount < minPlayers) {
      const message = currentConfig.narratorEnabled 
        ? 'You need at least 4 players to start the game'
        : 'You need at least 5 players (4 playing + 1 narrator/host) to start the game when narrator is OFF';
      alert(message);
      return;
    }
    const compositionError = validateComposition(playingPlayerCount, currentConfig);
    if (compositionError) {
      alert(compositionError);
      return;
    }
    startGame();
  };

  const handleLeave = () => {
    leaveRoom();
    navigate('/');
  };

  const handleToggleConfig = () => {
    if (!room) return;
    if (!showConfig) {
      setConfigDraft(room.configuration);
    }
    setShowConfig(!showConfig);
  };

  const handleWerewolfChange = (delta: number) => {
    if (!room || !configDraft) return;
    setConfigDraft(prev => {
      if (!prev) return prev;
      const nextCount = Math.min(
        maxWerewolves,
        Math.max(1, prev.werewolfCount + delta)
      );
      return { ...prev, werewolfCount: nextCount };
    });
  };

  const toggleRole = (roleId: RoleType) => {
    if (!room || !configDraft) return;
    setConfigDraft(prev => {
      if (!prev) return prev;
      const currentRoles = prev.enabledRoles;
      const nextRoles = currentRoles.includes(roleId)
        ? currentRoles.filter(r => r !== roleId)
        : [...currentRoles, roleId];
      return { ...prev, enabledRoles: nextRoles };
    });
  };

  const toggleBooleanConfig = (key: 'voteAssistance' | 'narratorEnabled' | 'revealRoleOnDeath') => {
    if (!room || !configDraft) return;
    setConfigDraft(prev => {
      if (!prev) return prev;
      return { ...prev, [key]: !prev[key] };
    });
  };

  const updateTimer = (key: keyof typeof currentConfig.timers, value: number) => {
    if (!room || !configDraft) return;
    setConfigDraft(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        timers: {
          ...prev.timers,
          [key]: Math.max(5, value) // Minimum 5 seconds
        }
      };
    });
  };

  const handleSaveConfiguration = () => {
    if (!room || !configDraft) return;
    updateConfiguration(configDraft);
    setShowConfig(false);
  };

  const specialRoles = getSpecialRoles();
  const enabledSpecialRoles = currentConfig.enabledRoles.filter(
    r => r !== 'werewolf' && r !== 'villager'
  );

  return (
    <div className="waiting-container">
      <div className="waiting-card">
        <div className="waiting-header">
          <span className="room-icon">🐺</span>
          <h1>Waiting Room</h1>
        </div>

        <div className="room-code-section">
          <span className="room-code-label">Room Code</span>
          <span className="room-code">{room.code}</span>
        </div>

        <div className="share-buttons">
          <button className="btn-share" onClick={handleCopyLink}>
            {copied ? '✓ Copied!' : '📋 Copy Link'}
          </button>
          <button className="btn-share" aria-expanded={showQR} aria-controls="room-qr" onClick={() => setShowQR(!showQR)}>
            {showQR ? '✕ Hide QR' : '📱 Show QR'}
          </button>
        </div>

        {showQR && (
          <div className="qr-container" id="room-qr">
            <QRCodeSVG
              value={roomUrl}
              title={`QR code for joining room ${room.code}`}
              role="img"
              aria-label={`QR code for joining room ${room.code}`}
              size={180}
              bgColor="#1e233c"
              fgColor="#ffffff"
              level="M"
            />
            <p className="qr-alternative">Or open this address: <span>{roomUrl}</span></p>
          </div>
        )}

        <div className="players-section">
          <h3>Players ({room.players.length})</h3>
          <div className="players-list">
            {room.players.map(player => (
              <div key={player.id} className="player-item">
                <span className="player-avatar">👤</span>
                <span className="player-name">
                  {player.name}
                  {player.isCreator && <span className="creator-badge">Host</span>}
                  {player.id === currentPlayer.id && <span className="you-badge">You</span>}
                  <span className={`presence-badge presence-${player.presence?.status ?? 'disconnected'}`}>
                    {player.presence?.status === 'connected' ? 'Online' : player.presence?.status ?? 'Offline'}
                  </span>
                </span>
                {isCreator && player.id !== currentPlayer.id && player.removal?.status !== 'removed' && (
                  <span className="authority-actions">
                    <button type="button" onClick={() => void transferHost(player.id)} disabled={player.presence?.status !== 'connected'}>Make host</button>
                    <button type="button" onClick={() => void kickPlayer(player.id)}>Remove</button>
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {isCreator ? (
          <>
            <button
              className="btn-config"
              aria-expanded={showConfig}
              onClick={handleToggleConfig}
            >
              ⚙️ Game Configuration
            </button>

            {showConfig && (
              <div className="config-section">
                <div className="config-item">
                  <label>Number of Werewolves</label>
                  <div className="counter">
                    <button
                      onClick={() => handleWerewolfChange(-1)}
                    >
                      -
                    </button>
                    <span>{currentConfig.werewolfCount}</span>
                    <button
                      onClick={() => handleWerewolfChange(1)}
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="config-item">
                  <label>Special Roles</label>
                  <div className="roles-grid">
                    {specialRoles.map(role => (
                      <button
                        key={role.id}
                        className={`role-toggle ${
                          currentConfig.enabledRoles.includes(role.id) ? 'active' : ''
                        }`}
                        aria-pressed={currentConfig.enabledRoles.includes(role.id)}
                        onClick={() => toggleRole(role.id)}
                      >
                        {role.emoji} {role.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="config-item toggle-item">
                  <label>Vote Assistance</label>
                  <button
                    className={`toggle-btn ${currentConfig.voteAssistance ? 'active' : ''}`}
                    aria-label={`Vote assistance: ${currentConfig.voteAssistance ? 'on' : 'off'}`}
                    aria-pressed={currentConfig.voteAssistance}
                    onClick={() => toggleBooleanConfig('voteAssistance')}
                  >
                    {currentConfig.voteAssistance ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="config-item toggle-item">
                  <label>Narrator (Audio)</label>
                  <button
                    className={`toggle-btn ${currentConfig.narratorEnabled ? 'active' : ''}`}
                    aria-label={`Narrator audio: ${currentConfig.narratorEnabled ? 'on' : 'off'}`}
                    aria-pressed={currentConfig.narratorEnabled}
                    onClick={() => toggleBooleanConfig('narratorEnabled')}
                  >
                    {currentConfig.narratorEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
                {currentConfig.narratorEnabled ? (
                  <div className="config-item narrator-info">
                    <p style={{ fontSize: '0.9em', color: '#ffa500', margin: '0.5em 0' }}>
                      ⚠️ Audio will only play from the host's device.
                    </p>
                  </div>
                ) : (
                  <div className="config-item narrator-info">
                    <p style={{ fontSize: '0.9em', color: '#ffa500', margin: '0.5em 0' }}>
                      ⚠️ When narrator is OFF, the host will act as the moderator and will NOT participate as a player.
                    </p>
                  </div>
                )}

                <div className="config-item toggle-item">
                  <label>Reveal Role on Death</label>
                  <button
                    className={`toggle-btn ${currentConfig.revealRoleOnDeath ? 'active' : ''}`}
                    aria-label={`Reveal role on death: ${currentConfig.revealRoleOnDeath ? 'on' : 'off'}`}
                    aria-pressed={currentConfig.revealRoleOnDeath}
                    onClick={() => toggleBooleanConfig('revealRoleOnDeath')}
                  >
                    {currentConfig.revealRoleOnDeath ? 'ON' : 'OFF'}
                  </button>
                </div>

                {currentConfig.narratorEnabled && (
                  <div className="config-card">
                    <h4>⏱️ Timer Settings (Seconds)</h4>
                    <div className="timer-grid">
                      <div className="timer-item">
                        <label htmlFor="timer-exile">Exile Voting</label>
                        <input
                          id="timer-exile"
                          type="number"
                          min="10"
                          value={currentConfig.timers.exile}
                          onChange={(e) => updateTimer('exile', parseInt(e.target.value) || 90)}
                        />
                      </div>
                      <div className="timer-item">
                        <label htmlFor="timer-sheriff">Sheriff Election</label>
                        <input
                          id="timer-sheriff"
                          type="number"
                          min="10"
                          value={currentConfig.timers.sheriff}
                          onChange={(e) => updateTimer('sheriff', parseInt(e.target.value) || 60)}
                        />
                      </div>
                      <div className="timer-item">
                        <label htmlFor="timer-werewolves">Werewolves</label>
                        <input
                          id="timer-werewolves"
                          type="number"
                          min="5"
                          value={currentConfig.timers.werewolves}
                          onChange={(e) => updateTimer('werewolves', parseInt(e.target.value) || 10)}
                        />
                      </div>
                      <div className="timer-item">
                        <label htmlFor="timer-werewolves-first">Werewolves (Round 1)</label>
                        <input
                          id="timer-werewolves-first"
                          type="number"
                          min="5"
                          value={currentConfig.timers.werewolvesFirstNight || 15}
                          onChange={(e) => updateTimer('werewolvesFirstNight', parseInt(e.target.value) || 15)}
                        />
                      </div>
                      <div className="timer-item">
                        <label htmlFor="timer-witch">Witch</label>
                        <input
                          id="timer-witch"
                          type="number"
                          min="5"
                          value={currentConfig.timers.witch}
                          onChange={(e) => updateTimer('witch', parseInt(e.target.value) || 5)}
                        />
                      </div>
                      <div className="timer-item">
                        <label htmlFor="timer-hunter">Hunter</label>
                        <input
                          id="timer-hunter"
                          type="number"
                          min="5"
                          value={currentConfig.timers.hunter}
                          onChange={(e) => updateTimer('hunter', parseInt(e.target.value) || 10)}
                        />
                      </div>
                      <div className="timer-item">
                        <label htmlFor="timer-cupid">Cupid</label>
                        <input
                          id="timer-cupid"
                          type="number"
                          min="5"
                          value={currentConfig.timers.cupid}
                          onChange={(e) => updateTimer('cupid', parseInt(e.target.value) || 10)}
                        />
                      </div>
                       <div className="timer-item">
                        <label htmlFor="timer-seer">Seer</label>
                        <input
                          id="timer-seer"
                          type="number"
                          min="5"
                          value={currentConfig.timers.seer}
                          onChange={(e) => updateTimer('seer', parseInt(e.target.value) || 10)}
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div className="config-item">
                  <button className="btn-primary" onClick={handleSaveConfiguration}>
                    Save Configuration
                  </button>
                </div>
              </div>
            )}

            <button
              className="btn-start"
              onClick={handleStartGame}
              disabled={activePlayerCount < (currentConfig.narratorEnabled ? 4 : 5)}
            >
              🎮 Start Game ({activePlayerCount}/{currentConfig.narratorEnabled ? 4 : 5} minimum)
            </button>
          </>
        ) : (
          <>
            <div className="waiting-message">
              <span className="waiting-spinner">⏳</span>
              <p>Waiting for the host to start the game...</p>
            </div>

            <button
              className="btn-roles-info"
              aria-expanded={showRolesInfo}
              onClick={() => setShowRolesInfo(!showRolesInfo)}
            >
              📖 Roles Explanation
            </button>

            {showRolesInfo && (
              <div className="roles-info-section">
                {enabledSpecialRoles.length > 0 ? (
                  enabledSpecialRoles.map(roleId => {
                    const role = getRole(roleId);
                    return (
                      <div key={roleId} className="role-info-card">
                        <div className="role-info-header">
                          <span className="role-emoji">{role.emoji}</span>
                          <span className="role-name">{role.name}</span>
                        </div>
                        <p className="role-description">{role.description}</p>
                      </div>
                    );
                  })
                ) : (
                  <p className="no-special-roles">
                    No special roles have been enabled for this game yet.
                  </p>
                )}
                <div className="role-info-card">
                  <div className="role-info-header">
                    <span className="role-emoji">🐺</span>
                    <span className="role-name">Werewolf</span>
                  </div>
                  <p className="role-description">{getRole('werewolf').description}</p>
                </div>
                <div className="role-info-card">
                  <div className="role-info-header">
                    <span className="role-emoji">👱</span>
                    <span className="role-name">Villager</span>
                  </div>
                  <p className="role-description">{getRole('villager').description}</p>
                </div>
                {currentConfig.enabledRoles.includes('sheriff') && (
                  <div className="role-info-card sheriff-card">
                    <div className="role-info-header">
                      <span className="role-emoji">⭐️</span>
                      <span className="role-name">Sheriff (Leader)</span>
                    </div>
                    <p className="role-description">
                      Elected on the first day. Their vote counts as 2 during exile voting.
                      If the Sheriff dies, a new election is held immediately to choose a successor.
                    </p>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        <button className="btn-leave" onClick={handleLeave}>
          Leave Room
        </button>
      </div>
    </div>
  );
}
