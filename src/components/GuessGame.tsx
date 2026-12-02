import { useState } from 'react';
import { ALL_QUESTIONS, CATEGORY_LABEL } from '../core/questions';
import type { Replica } from '../core/types';
import { store } from '../lib/store';
import QuestionInput from './QuestionInput';

/** A friend answers the same 25 questions the way they think the person did. */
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
        guesses: ALL_QUESTIONS.filter((q) => map[q.id]).map((q) => ({ questionId: q.id, value: map[q.id] })),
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
        <h2>Answer as {replica.name}</h2>
        <p className="lead">
          {replica.name} answered {ALL_QUESTIONS.length} multiple-choice questions. Pick what you think they chose. The AI has
          already had a go. Can you beat it?
        </p>
        <button className="btn btn-primary" onClick={() => setIndex(0)}>
          Start
        </button>
      </div>
    );
  }

  const q = ALL_QUESTIONS[index];
  const isLast = index === ALL_QUESTIONS.length - 1;
  const advance = (map: Record<string, string>) => (isLast ? submit(map) : setIndex(index + 1));

  return (
    <div className="quiz">
      <div className="progress">
        <div className="progress-fill" style={{ width: `${(index / ALL_QUESTIONS.length) * 100}%` }} />
      </div>
      <div className="card quiz-card" key={q.id}>
        <div className="quiz-meta">
          <span className={`chip cat-${q.category}`}>{CATEGORY_LABEL[q.category]}</span>
          <span className="muted small">
            {index + 1} / {ALL_QUESTIONS.length}
          </span>
        </div>
        <p className="muted small">What did {replica.name} pick?</p>
        <h2 className="quiz-prompt">{q.prompt}</h2>
        <QuestionInput
          question={q}
          value={guesses[q.id] ?? ''}
          onPick={(v) => {
            const map = { ...guesses, [q.id]: v };
            setGuesses(map);
            if (!busy) setTimeout(() => advance(map), 220);
          }}
        />
        <div className="quiz-nav">
          <button className="btn" onClick={() => setIndex(Math.max(0, index - 1))} disabled={index === 0 || busy}>
            Back
          </button>
          {guesses[q.id] && (
            <button className="btn btn-primary" disabled={busy} onClick={() => advance(guesses)}>
              {busy ? 'Submitting…' : isLast ? 'Submit' : 'Next'}
            </button>
          )}
        </div>
        {error && <p className="error-text">{error}</p>}
      </div>
    </div>
  );
}
