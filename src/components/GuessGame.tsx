import { useState } from 'react';
import { SECRET_QUESTIONS } from '../core/questions';
import type { Replica } from '../core/types';
import { store } from '../lib/store';
import QuestionInput from './QuestionInput';

/** A friend guesses the replica owner's secret answers. */
export default function GuessGame({ replica, playerName, onDone }: { replica: Replica; playerName: string; onDone: (runId: string) => void }) {
  const [index, setIndex] = useState(-1);
  const [guesses, setGuesses] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(map: Record<string, string>) {
    setBusy(true);
    setError('');
    try {
      const runId = await store.submitRun(replica.id, {
        playerName,
        isAI: false,
        guesses: SECRET_QUESTIONS.filter((q) => map[q.id]).map((q) => ({ questionId: q.id, value: map[q.id] })),
      });
      onDone(runId);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  if (index < 0) {
    return (
      <div className="card center">
        <p className="eyebrow">How well do you know {replica.name}?</p>
        <h2>Guess {replica.name}'s secret answers</h2>
        <p className="lead">
          {SECRET_QUESTIONS.length} quick questions. {replica.name} answered them privately. Their AI replica has already taken its
          guesses. Can you beat it?
        </p>
        <button className="btn btn-primary" onClick={() => setIndex(0)}>
          Start guessing
        </button>
      </div>
    );
  }

  const q = SECRET_QUESTIONS[index];
  const isLast = index === SECRET_QUESTIONS.length - 1;
  const advance = (map: Record<string, string>) => (isLast ? submit(map) : setIndex(index + 1));

  return (
    <div className="quiz">
      <div className="progress">
        <div className="progress-fill" style={{ width: `${(index / SECRET_QUESTIONS.length) * 100}%` }} />
      </div>
      <div className="card quiz-card" key={q.id}>
        <div className="quiz-meta">
          <span className="chip cat-secret">What would {replica.name} pick?</span>
          <span className="muted small">
            {index + 1} / {SECRET_QUESTIONS.length}
          </span>
        </div>
        <h2 className="quiz-prompt">{q.prompt}</h2>
        <QuestionInput
          question={q}
          value={guesses[q.id] ?? ''}
          onChange={(v) => setGuesses((g) => ({ ...g, [q.id]: v }))}
          onCommit={(v) => {
            const map = { ...guesses, [q.id]: v };
            setGuesses(map);
            if (!busy) setTimeout(() => advance(map), 220);
          }}
        />
        <div className="quiz-nav">
          <button className="btn" onClick={() => setIndex(Math.max(0, index - 1))} disabled={index === 0 || busy}>
            Back
          </button>
          <button className="btn btn-primary" disabled={!guesses[q.id] || busy} onClick={() => advance(guesses)}>
            {busy ? 'Submitting…' : isLast ? 'Submit my guesses' : 'Next'}
          </button>
        </div>
        {error && <p className="error-text">{error}</p>}
      </div>
    </div>
  );
}
