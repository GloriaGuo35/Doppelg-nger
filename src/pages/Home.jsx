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

  async function create(e) {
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
          How well do your friends
          <br />
          <span className="grad">really know you</span>?
        </h1>
        <p className="lead">
          Answer 25 quick multiple-choice questions about yourself. Then send a link to friends and see who can guess your bonus answers. An
          AI reads your personality profile and tries too.
        </p>

        <form className="create" onSubmit={create}>
          <input
            className="input"
            placeholder="Your first name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            aria-label="Your first name"
          />
          <button className="btn btn-primary" disabled={busy || !name.trim()}>
            {busy ? 'Creating…' : 'Create my quiz'}
          </button>
        </form>
        {err && <p className="error-text">{err}</p>}
      </section>

      <section className="steps">
        {[
          ['1', 'Answer 20 questions', 'Multiple choice, about how you think, decide, laugh and what you believe.'],
          ['2', 'Plus 5 bonus ones', 'These are the ones your friends and the AI will try to guess.'],
          ['3', 'Send the link', 'Friends guess how you answered the 5 bonus questions.'],
          ['4', 'See the match %', 'Everyone gets a match score and an AI compatibility verdict. Can they beat the AI?'],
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
          <h2>Your quizzes</h2>
          <div className="list">
            {mine.data.map((r) => (
              <Link key={r.id} to={r.status === 'ready' ? `/me/${r.id}` : `/build/${r.id}`} className="card list-item">
                <div>
                  <strong>{r.name}</strong>
                  <div className="muted small">{r.profile?.archetype ?? 'Questions in progress'}</div>
                </div>
                <span className="chip">{r.status === 'ready' ? 'See results →' : 'Continue →'}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
