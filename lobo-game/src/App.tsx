import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { GameProvider } from './context/GameContext';
import LandingPage from './pages/LandingPage';
import JoinRoom from './pages/JoinRoom';
import WaitingRoom from './pages/WaitingRoom';
import GameRoom from './pages/GameRoom';
import GameOver from './pages/GameOver';
import './App.css';
<<<<<<< HEAD
import { AuthProvider } from './context/AuthContext';

function App() {
  return (
    <AuthProvider>
      <GameProvider>
        <Router>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/join/:roomCode" element={<JoinRoom />} />
            <Route path="/room/:roomCode" element={<WaitingRoom />} />
            <Route path="/game/:roomCode" element={<GameRoom />} />
            <Route path="/game-over" element={<GameOver />} />
          </Routes>
        </Router>
      </GameProvider>
    </AuthProvider>
=======

function App() {
  return (
    <GameProvider>
      <Router>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/join/:roomCode" element={<JoinRoom />} />
          <Route path="/room/:roomCode" element={<WaitingRoom />} />
          <Route path="/game/:roomCode" element={<GameRoom />} />
          <Route path="/game-over" element={<GameOver />} />
        </Routes>
      </Router>
    </GameProvider>
>>>>>>> origin/main
  );
}

export default App;
