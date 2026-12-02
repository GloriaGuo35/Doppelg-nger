import { Link, Route, Routes } from 'react-router-dom';
import { store } from './lib/store';
import { useAIStatus } from './lib/useAIStatus';
import Home from './pages/Home';
import Questionnaire from './pages/Questionnaire';
import Dashboard from './pages/Dashboard';
import FriendHub from './pages/FriendHub';

export default function App() {
  const ai = useAIStatus();
  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="brand">
          <span className="brand-mark" aria-hidden>
            <i />
            <i />
          </span>
          Doppelgänger
        </Link>
        <span className="spacer" />
        {ai && (
          <span
            className={ai.available ? 'mode-pill pill-on' : 'mode-pill'}
            title={ai.available ? `Using your local model at ${ai.baseUrl}` : 'No local model found on localhost. Start Ollama for smarter replies.'}
          >
            {ai.available ? `Local AI · ${ai.model}` : 'Built-in engine'}
          </span>
        )}
        {store.mode === 'local' && (
          <span className="mode-pill" title="Add Firebase config in .env to share with friends on other devices">
            Saved in this browser
          </span>
        )}
      </header>
      <main className="page">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/build/:id" element={<Questionnaire />} />
          <Route path="/me/:id" element={<Dashboard />} />
          <Route path="/r/:id" element={<FriendHub />} />
          <Route
            path="*"
            element={
              <div className="card center">
                <h2>Page not found</h2>
                <Link to="/" className="btn">
                  Go home
                </Link>
              </div>
            }
          />
        </Routes>
      </main>
    </div>
  );
}
