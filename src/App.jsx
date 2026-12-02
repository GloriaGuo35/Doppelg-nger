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
            title={
              ai.available
                ? `Using ${ai.kind === 'ollama' ? 'Ollama' : 'your local model server'} on localhost`
                : ai.kind === 'ollama'
                  ? 'Ollama is running but has no models. Run: ollama pull llama3.2'
                  : 'No local model found on localhost. Start Ollama for smarter replies.'
            }
          >
            {ai.available
              ? `${ai.kind === 'ollama' ? 'Ollama' : 'Local AI'} · ${ai.model}`
              : ai.kind === 'ollama'
                ? 'Ollama: no model pulled'
                : 'Built-in engine'}
          </span>
        )}
        <span
          className="mode-pill"
          title={store.mode === 'server' ? 'Data is stored by the Express backend' : 'Data is stored in Firebase'}
        >
          {store.mode === 'server' ? 'Express API' : 'Firebase'}
        </span>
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
