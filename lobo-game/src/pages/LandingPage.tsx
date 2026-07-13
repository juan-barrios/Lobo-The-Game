import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGame } from '../hooks/useGame';
import './LandingPage.css';

export default function LandingPage() {
  const [playerName, setPlayerName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();
<<<<<<< HEAD
  const { createRoom, joinRoom, isLoading, error: gameError } = useGame();
=======
  const { createRoom, joinRoom } = useGame();
>>>>>>> origin/main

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
    } else {
      setError('Room not found or game already started');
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

<<<<<<< HEAD
        {(error || gameError) && <div className="error-message">{error || gameError}</div>}
=======
        {error && <div className="error-message">{error}</div>}
>>>>>>> origin/main

        <div className="form-section">
          <label className="input-label">Your Name</label>
          <input
            type="text"
            className="input-field"
            placeholder="Enter your name..."
            value={playerName}
            onChange={handleNameChange}
            maxLength={20}
          />
        </div>

<<<<<<< HEAD
        <button className="btn-primary" onClick={handleCreateRoom} disabled={isLoading}>
          {isLoading ? 'Please wait…' : 'Create Room'}
=======
        <button className="btn-primary" onClick={handleCreateRoom}>
          Create Room
>>>>>>> origin/main
        </button>

        <div className="divider">
          <span>OR</span>
        </div>

        <input
          type="text"
          className="input-field code-input"
          placeholder="Enter 4-digit code"
          value={roomCode}
          onChange={handleCodeChange}
          maxLength={4}
        />

<<<<<<< HEAD
        <button className="btn-secondary" onClick={handleJoinRoom} disabled={isLoading}>
=======
        <button className="btn-secondary" onClick={handleJoinRoom}>
>>>>>>> origin/main
          Join Room
        </button>
      </div>
    </div>
  );
}
