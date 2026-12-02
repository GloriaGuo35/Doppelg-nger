import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { store } from '../lib/store';
import { useAsync } from '../lib/useAsync';

export default function Home() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const mine = useAsync(() => store.myReplicas(), []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setErr('');
    try {
      const id = await store.createReplica(name.trim().slice(0, 60));
      navigate(`/build/${id}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <div className="home">
      <section className="hero">
        <div className="mirror" aria-hidden>
          <div className="face face-a" />
          <div className="face face-b" />
        </div>
        <h1>
          Build your <span className="grad">digital twin</span>.
          <br />
          See if your friends can tell.
        </h1>
        <p className="lead">
          Answer questions about your preferences, decisions, humor and opinions. Doppelgänger turns them into a personality
          profile and a chatbot that talks like you. Then your friends can grill it.
        </p>

        <form className="create" onSubmit={create}>
          <input className="input" placeholder="Your first name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} aria-label="Your first name" />
          <button className="btn btn-primary" disabled={busy || !name.trim()}>
            {busy ? 'Creating…' : 'Create my replica'}
          </button>
        </form>
        {err && <p className="error-text">{err}</p>}
      </section>

      <section className="steps">
        {[
          ['1', 'Answer ~30 questions', 'Twenty about you, plus ten secret answers your friends will try to guess.'],
          ['2', 'Meet your replica', 'Get a personality profile and a chatbot that copies your voice.'],
          ['3', 'Send it to friends', 'They chat with your twin and play “guess my answers” against it.'],
          ['4', 'Check the replica', 'When a friend asks your twin something, you answer it for real and rate how close it got.'],
        ].map(([n, title, body]) => (
          <div key={n} className="step card">
            <span className="step-n">{n}</span>
            <h3>{title}</h3>
            <p className="muted">{body}</p>
          </div>
        ))}
      </section>

      {mine.data && mine.data.length > 0 && (
        <section>
          <h2>Your replicas</h2>
          <div className="list">
            {mine.data.map((r) => (
              <Link key={r.id} to={r.status === 'ready' ? `/me/${r.id}` : `/build/${r.id}`} className="card list-item">
                <div>
                  <strong>{r.name}</strong>
                  <div className="muted small">{r.profile?.archetype ?? 'Questionnaire in progress'}</div>
                </div>
                <span className="chip">{r.status === 'ready' ? 'Open dashboard →' : 'Continue →'}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
