import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGame } from '../hooks/useGame';
import './LandingPage.css';

export default function LandingPage() {
  const [playerName, setPlayerName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const { createRoom, joinRoom, isLoading, error: gameError } = useGame();

  const handleCreateRoom = async () => {
    if (!playerName.trim()) {
      setError('Please enter your name');
      return;
    }
    const code = await createRoom(playerName.trim());
    if (code) {
      navigate(`/room/${code}`);
    } else {
      setError('Failed to create room. Please try again.');
    }
  };

  const handleJoinRoom = async () => {
    if (!playerName.trim()) {
      setError('Please enter your name');
      return;
    }
    if (!roomCode.trim() || roomCode.length !== 4) {
      setError('Please enter a valid 4-digit code');
      return;
    }
    const success = await joinRoom(roomCode.trim(), playerName.trim());
    if (success) {
      navigate(`/room/${roomCode.trim()}`);
    }
  };

  const handleCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.replace(/\D/g, '').slice(0, 4);
    setRoomCode(value);
    setError('');
  };

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPlayerName(e.target.value);
    setError('');
  };

  return (
    <div className="landing-container">
      <div className="landing-card">
        <div className="landing-header">
          <span className="logo-icon">🐺</span>
          <h1 className="logo-text">Lobo</h1>
        </div>
        <p className="tagline">Los Hombres Lobo de Castronegro</p>

        {(gameError || error) && <div className="error-message" role="alert" aria-live="assertive">{gameError || error}</div>}

        <div className="form-section">
          <label className="input-label" htmlFor="player-name">Your Name</label>
          <input
            id="player-name"
            type="text"
            className="input-field"
            placeholder="Enter your name..."
            value={playerName}
            onChange={handleNameChange}
            maxLength={20}
          />
        </div>

        <button className="btn-primary" onClick={handleCreateRoom} disabled={isLoading}>
          {isLoading ? 'Please wait…' : 'Create Room'}
        </button>

        <div className="divider">
          <span>OR</span>
        </div>

        <label className="input-label" htmlFor="room-code">Room Code</label>
        <input
          id="room-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          type="text"
          className="input-field code-input"
          placeholder="Enter 4-digit code"
          value={roomCode}
          onChange={handleCodeChange}
          maxLength={4}
        />

        <button className="btn-secondary" onClick={handleJoinRoom} disabled={isLoading}>
          Join Room
        </button>
      </div>
    </div>
  );
}
