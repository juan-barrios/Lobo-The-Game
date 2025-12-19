import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { GameProvider } from './context/GameContext';
import LandingPage from './pages/LandingPage';
import JoinRoom from './pages/JoinRoom';
import WaitingRoom from './pages/WaitingRoom';
import GameRoom from './pages/GameRoom';
import GameOver from './pages/GameOver';
import './App.css';

function App() {
  return (
    <GameProvider>
      <Router>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/join/:roomCode" element={<JoinRoom />} />
          <Route path="/room/:roomCode" element={<WaitingRoom />} />
          <Route path="/waiting-room" element={<WaitingRoom />} />
          <Route path="/game" element={<GameRoom />} />
          <Route path="/game-over" element={<GameOver />} />
        </Routes>
      </Router>
    </GameProvider>
  );
}

export default App;
