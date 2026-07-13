import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useGame } from '../hooks/useGame';
import './LandingPage.css';

export default function JoinRoom() {
  const [playerName, setPlayerName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [roomExists, setRoomExists] = useState(false);
  const navigate = useNavigate();
  const { roomCode } = useParams<{ roomCode: string }>();
  const { joinRoom, getRoom, isLoading, error: gameError } = useGame();

  useEffect(() => {
    // Check if room exists
    const checkRoom = async () => {
      if (!roomCode) {
        setError('Invalid room code');
        setLoading(false);
        return;
      }

      const room = await getRoom(roomCode);
      if (!room) {
        setError('This room is unavailable. It may not exist or may be a legacy room that cannot be restored securely.');
        setLoading(false);
        return;
      }

      if (room.schemaVersion !== 2) {
        setError('This legacy room cannot be joined securely. Return home and create a new room.');
        setLoading(false);
        return;
      }

      if (room.lifecycleStatus === 'closed' || room.lifecycleStatus === 'expired' || (room.expiresAt && room.expiresAt <= Date.now())) {
        setError(room.lifecycleStatus === 'closed' ? 'This room was closed.' : 'This room has expired.');
        setLoading(false);
        return;
      }

      if (room.phase !== 'waiting') {
        setError('Game already in progress');
        setLoading(false);
        return;
      }

      setRoomExists(true);
      setLoading(false);
    };

    checkRoom();
  }, [roomCode, getRoom]);

  const handleJoin = async () => {
    if (!playerName.trim()) {
      setError('Please enter your name');
      return;
    }

    if (!roomCode) {
      setError('Invalid room code');
      return;
    }

    const success = await joinRoom(roomCode, playerName.trim());
    if (success) {
      navigate(`/room/${roomCode}`);
    }
  };

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPlayerName(e.target.value);
    setError('');
  };

  if (loading) {
    return (
      <div className="landing-container">
        <div className="landing-card">
          <div className="landing-header">
            <span className="logo-icon">🐺</span>
            <h1 className="logo-text">Lobo</h1>
          </div>
          <p className="tagline">Loading...</p>
        </div>
      </div>
    );
  }

  if (!roomExists) {
    return (
      <div className="landing-container">
        <div className="landing-card">
          <div className="landing-header">
            <span className="logo-icon">🐺</span>
            <h1 className="logo-text">Lobo</h1>
          </div>
          <div className="error-message" role="alert">{error}</div>
          <button className="btn-primary" onClick={() => navigate('/')}>
            Go to Home
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="landing-container">
      <div className="landing-card">
        <div className="landing-header">
          <span className="logo-icon">🐺</span>
          <h1 className="logo-text">Lobo</h1>
        </div>
        <p className="tagline">Join Room {roomCode}</p>

        {(gameError || error) && <div className="error-message" role="alert" aria-live="assertive">{gameError || error}</div>}

        <div className="form-section">
          <label className="input-label" htmlFor="join-player-name">Your Name</label>
          <input
            id="join-player-name"
            type="text"
            className="input-field"
            placeholder="Enter your name..."
            value={playerName}
            onChange={handleNameChange}
            maxLength={20}
            autoFocus
          />
        </div>

        <button className="btn-primary" onClick={handleJoin} disabled={isLoading}>
          {isLoading ? 'Joining…' : 'Join Room'}
        </button>

        <button className="btn-secondary" onClick={() => navigate('/')}>
          Cancel
        </button>
      </div>
    </div>
  );
}
