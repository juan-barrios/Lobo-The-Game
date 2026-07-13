import { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { GameProvider } from './context/GameContext';
import './App.css';
import { AuthProvider } from './context/AuthContext';

const LandingPage = lazy(() => import('./pages/LandingPage'));
const JoinRoom = lazy(() => import('./pages/JoinRoom'));
const WaitingRoom = lazy(() => import('./pages/WaitingRoom'));
const GameRoom = lazy(() => import('./pages/GameRoom'));
const GameOver = lazy(() => import('./pages/GameOver'));

function App() {
  return (
    <AuthProvider>
      <GameProvider>
        <Router>
          <Suspense fallback={<div className="app-status" role="status" aria-live="polite">Loading game…</div>}>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/join/:roomCode" element={<JoinRoom />} />
              <Route path="/room/:roomCode" element={<WaitingRoom />} />
              <Route path="/game/:roomCode" element={<GameRoom />} />
              <Route path="/game-over" element={<GameOver />} />
              <Route path="*" element={<LandingPage />} />
            </Routes>
          </Suspense>
        </Router>
      </GameProvider>
    </AuthProvider>
  );
}

export default App;
