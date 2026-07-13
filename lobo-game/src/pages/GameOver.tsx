import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGame } from '../hooks/useGame';
import { narrator } from '../utils/narrator';
import './GameOver.css';

export default function GameOver() {
  const navigate = useNavigate();
  const { room, currentPlayer, resetGame, leaveRoom } = useGame();

  useEffect(() => {
    if (!room) {
      navigate('/');
    }
  }, [room, navigate]);

  useEffect(() => {
    if (room?.winners && room.configuration.narratorEnabled) {
      switch (room.winners) {
        case 'werewolves':
          narrator.announce('werewolves_win');
          break;
        case 'villagers':
          narrator.announce('villagers_win');
          break;
        case 'lovers':
          narrator.announce('lovers_win');
          break;
      }
    }
  }, [room?.winners, room?.configuration.narratorEnabled]);

  if (!room || !currentPlayer) {
    return null;
  }

  const getWinnerDisplay = () => {
    switch (room.winners) {
      case 'werewolves':
        return {
          icon: '🐺',
          title: 'Werewolves Win!',
          message: 'The werewolves have taken over the village!',
          class: 'werewolves',
        };
      case 'villagers':
        return {
          icon: '🏆',
          title: 'Villagers Win!',
          message: 'All werewolves have been eliminated!',
          class: 'villagers',
        };
      case 'lovers':
        return {
          icon: '💕',
          title: 'Lovers Win!',
          message: 'Love conquers all!',
          class: 'lovers',
        };
      default:
        return {
          icon: '🎮',
          title: 'Game Over',
          message: 'The game has ended.',
          class: '',
        };
    }
  };

  const winnerDisplay = getWinnerDisplay();
  const playerRole = currentPlayer.role;
<<<<<<< HEAD
  const didWin = room.winnerPlayerIds
    ? room.winnerPlayerIds.includes(currentPlayer.id)
    : (room.winners === 'werewolves' && playerRole === 'werewolf') ||
      (room.winners === 'villagers' && playerRole !== 'werewolf') ||
      (room.winners === 'lovers' && Boolean(currentPlayer.loverId));
=======
  const didWin =
    (room.winners === 'werewolves' && playerRole === 'werewolf') ||
    (room.winners === 'villagers' && playerRole !== 'werewolf') ||
    (room.winners === 'lovers' && currentPlayer.loverId);
>>>>>>> origin/main

  // Helper to check if a player is the moderator (admin acting as narrator when narrator is OFF)
  const isModerator = (p: typeof room.players[0]) => 
    p.isCreator && !p.isAlive && !p.role && !room.configuration.narratorEnabled;

<<<<<<< HEAD
  const handlePlayAgain = async () => {
    await resetGame();
    navigate(`/room/${room.code}`);
  };

  const handleLeave = async () => {
    await leaveRoom();
=======
  const handlePlayAgain = () => {
    resetGame();
    navigate(`/room/${room.code}`);
  };

  const handleLeave = () => {
    leaveRoom();
>>>>>>> origin/main
    navigate('/');
  };

  return (
    <div className={`gameover-container ${winnerDisplay.class}`}>
      <div className="gameover-card">
        <div className="winner-section">
          <span className="winner-icon">{winnerDisplay.icon}</span>
          <h1 className="winner-title">{winnerDisplay.title}</h1>
          <p className="winner-message">{winnerDisplay.message}</p>
        </div>

        <div className={`player-result ${didWin ? 'won' : 'lost'}`}>
          <span className="result-icon">{didWin ? '🎉' : '😢'}</span>
          <span className="result-text">
            {didWin ? 'You Won!' : 'You Lost!'}
          </span>
        </div>

        <div className="players-summary">
          <h3>Final Standings</h3>
<<<<<<< HEAD
          {room.winners === 'lovers' && (
            <div className="team-section">
              <h4>💕 Independent Lovers</h4>
              <div className="team-players">
                {room.players.filter(player => room.winnerPlayerIds?.includes(player.id)).map(player => (
                  <div key={player.id} className="player-chip alive">{player.name}</div>
                ))}
              </div>
            </div>
          )}
=======
>>>>>>> origin/main
          <div className="team-section">
            <h4>🐺 Werewolves</h4>
            <div className="team-players">
              {room.players
                .filter(p => p.role === 'werewolf' && !isModerator(p))
                .map(p => (
                  <div key={p.id} className={`player-chip ${p.isAlive ? 'alive' : 'dead'}`}>
                    {p.name}
                    {p.id === currentPlayer.id && <span className="you-marker">(You)</span>}
                  </div>
                ))}
            </div>
          </div>
          <div className="team-section">
            <h4>👱 Villagers</h4>
            <div className="team-players">
              {room.players
                .filter(p => p.role !== 'werewolf' && !isModerator(p))
                .map(p => (
                  <div key={p.id} className={`player-chip ${p.isAlive ? 'alive' : 'dead'}`}>
                    {p.name}
                    {p.id === currentPlayer.id && <span className="you-marker">(You)</span>}
                  </div>
                ))}
            </div>
          </div>
        </div>

        <div className="game-stats">
          <div className="stat">
            <span className="stat-value">{room.round}</span>
            <span className="stat-label">Rounds Played</span>
          </div>
          <div className="stat">
            <span className="stat-value">{room.players.filter(p => !p.isAlive && !isModerator(p)).length}</span>
            <span className="stat-label">Players Eliminated</span>
          </div>
        </div>

        <div className="action-buttons">
          <button className="btn-play-again" onClick={handlePlayAgain}>
            🔄 Play Again
          </button>
          <button className="btn-leave" onClick={handleLeave}>
            Leave Room
          </button>
        </div>
      </div>
    </div>
  );
}
