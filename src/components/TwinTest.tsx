import { useState } from 'react';
import { SUGGESTED_PROBES, withQuestions } from '../core/questions';
import type { Replica, VerifyItem } from '../core/types';
import { replyAs } from '../lib/brain';
import { store } from '../lib/store';
import { AnswerAndRate } from './Verify';

/**
 * The demo moment on one screen: pick a question, the replica answers it in secret,
 * you answer it for real, then reveal both and rate the match.
 */
export default function TwinTest({ replica, onSaved }: { replica: Replica; onSaved: () => void }) {
  const [question, setQuestion] = useState('');
  const [item, setItem] = useState<VerifyItem | null>(null);
  const [busy, setBusy] = useState(false);

  async function start(q: string) {
    const text = q.trim();
    if (!text) return;
    setBusy(true);
    const { value } = await replyAs(replica.name, replica.profile!, withQuestions(replica.coreAnswers), text, []);
    const created = await store.createVerify(replica.id, { askerName: 'Twin test', question: text, replicaAnswer: value });
    setItem(created);
    setBusy(false);
  }

  if (item) {
    return (
      <div className="card">
        <p className="eyebrow">Twin test</p>
        <h3 className="verify-q">“{item.question}”</h3>
        <p className="muted small">Your replica has answered in secret 🤐. Now you answer.</p>
        <AnswerAndRate
          replica={replica}
          item={item}
          onSaved={() => {
            setItem(null);
            setQuestion('');
            onSaved();
          }}
        />
      </div>
    );
  }

  return (
    <div className="card">
      <p className="eyebrow">Twin test</p>
      <h3>Test your twin</h3>
      <p className="muted">Ask a question. Your replica answers in secret, you answer for real, then compare.</p>
      <form
        className="chat-input"
        onSubmit={(e) => {
          e.preventDefault();
          start(question);
        }}
      >
        <input className="input" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="e.g. What would you do with a free day?" maxLength={500} aria-label="Question" />
        <button className="btn btn-primary" disabled={!question.trim() || busy}>
          {busy ? 'Thinking…' : 'Ask'}
        </button>
      </form>
      <div className="suggestions">
        {SUGGESTED_PROBES.map((s) => (
          <button key={s} className="chip-btn" onClick={() => start(s)} disabled={busy}>
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}
