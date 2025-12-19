import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { useGame } from '../hooks/useGame';
import { getRole, getSpecialRoles } from '../utils/roles';
import type { RoleType } from '../types/game';
import './WaitingRoom.css';

// Time to wait for Firebase listener to populate room data from session storage
const SESSION_CHECK_DELAY_MS = 500;

export default function WaitingRoom() {
  const navigate = useNavigate();
  const { room, currentPlayer, isCreator, updateConfiguration, startGame, leaveRoom } = useGame();
  const [showQR, setShowQR] = useState(false);
  const [showConfig, setShowConfig] = useState(false);
  const [showRolesInfo, setShowRolesInfo] = useState(false);
  const [copied, setCopied] = useState(false);
  const [hasCheckedSession, setHasCheckedSession] = useState(false);

  // Give time for Firebase listener to populate room data from session
  useEffect(() => {
    const timer = setTimeout(() => {
      setHasCheckedSession(true);
    }, SESSION_CHECK_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    // Only redirect if we've checked session and still no room
    if (hasCheckedSession && !room) {
      navigate('/');
    }
  }, [room, navigate, hasCheckedSession]);

  useEffect(() => {
    if (room?.phase === 'night' || room?.phase === 'day') {
      navigate('/game');
    }
  }, [room?.phase, navigate]);

  if (!room || !currentPlayer) {
    return null;
  }

  const roomUrl = `${window.location.origin}/join/${room.code}`;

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
    if (room.players.length < 4) {
      alert('You need at least 4 players to start the game');
      return;
    }
    startGame();
  };

  const handleLeave = () => {
    leaveRoom();
    navigate('/');
  };

  const toggleRole = (roleId: RoleType) => {
    const currentRoles = room.configuration.enabledRoles;
    if (currentRoles.includes(roleId)) {
      updateConfiguration({
        enabledRoles: currentRoles.filter(r => r !== roleId),
      });
    } else {
      updateConfiguration({
        enabledRoles: [...currentRoles, roleId],
      });
    }
  };

  const specialRoles = getSpecialRoles();
  const enabledSpecialRoles = room.configuration.enabledRoles.filter(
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
          <button className="btn-share" onClick={() => setShowQR(!showQR)}>
            {showQR ? '✕ Hide QR' : '📱 Show QR'}
          </button>
        </div>

        {showQR && (
          <div className="qr-container">
            <QRCodeSVG
              value={roomUrl}
              size={180}
              bgColor="#1e233c"
              fgColor="#ffffff"
              level="M"
            />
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
                </span>
              </div>
            ))}
          </div>
        </div>

        {isCreator ? (
          <>
            <button
              className="btn-config"
              onClick={() => setShowConfig(!showConfig)}
            >
              ⚙️ Game Configuration
            </button>

            {showConfig && (
              <div className="config-section">
                <div className="config-item">
                  <label>Number of Werewolves</label>
                  <div className="counter">
                    <button
                      onClick={() =>
                        updateConfiguration({
                          werewolfCount: Math.max(1, room.configuration.werewolfCount - 1),
                        })
                      }
                    >
                      -
                    </button>
                    <span>{room.configuration.werewolfCount}</span>
                    <button
                      onClick={() =>
                        updateConfiguration({
                          werewolfCount: Math.min(
                            Math.floor(room.players.length / 3),
                            room.configuration.werewolfCount + 1
                          ),
                        })
                      }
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
                          room.configuration.enabledRoles.includes(role.id) ? 'active' : ''
                        }`}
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
                    className={`toggle-btn ${room.configuration.voteAssistance ? 'active' : ''}`}
                    onClick={() =>
                      updateConfiguration({ voteAssistance: !room.configuration.voteAssistance })
                    }
                  >
                    {room.configuration.voteAssistance ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="config-item toggle-item">
                  <label>Narrator (Text-to-Speech)</label>
                  <button
                    className={`toggle-btn ${room.configuration.narratorEnabled ? 'active' : ''}`}
                    onClick={() =>
                      updateConfiguration({ narratorEnabled: !room.configuration.narratorEnabled })
                    }
                  >
                    {room.configuration.narratorEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>
            )}

            <button
              className="btn-start"
              onClick={handleStartGame}
              disabled={room.players.length < 4}
            >
              🎮 Start Game ({room.players.length}/4 minimum)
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
