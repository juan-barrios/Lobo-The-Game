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
<<<<<<< HEAD
  const { joinRoom, getRoom, isLoading, error: gameError } = useGame();
=======
  const { joinRoom, getRoom } = useGame();
>>>>>>> origin/main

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
        setError('Room not found');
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
    } else {
      setError('Failed to join room. Please try again.');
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
          <div className="error-message">{error}</div>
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
            autoFocus
          />
        </div>

<<<<<<< HEAD
        <button className="btn-primary" onClick={handleJoin} disabled={isLoading}>
          {isLoading ? 'Joining…' : 'Join Room'}
=======
        <button className="btn-primary" onClick={handleJoin}>
          Join Room
>>>>>>> origin/main
        </button>

        <button className="btn-secondary" onClick={() => navigate('/')}>
          Cancel
        </button>
      </div>
    </div>
  );
}
