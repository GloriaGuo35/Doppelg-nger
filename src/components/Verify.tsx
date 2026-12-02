import { useState } from 'react';
import type { Replica, VerifyItem } from '../core/types';
import { judgeMatch, type JudgeResult } from '../lib/brain';
import { store } from '../lib/store';
import { ScoreRing } from './bits';

export const RATINGS = [
  { label: 'Spot on', score: 95 },
  { label: 'Pretty close', score: 75 },
  { label: 'Partly right', score: 50 },
  { label: 'Not quite', score: 25 },
  { label: 'Way off', score: 5 },
];

function nearestRating(score: number) {
  return RATINGS.reduce((best, r) => (Math.abs(r.score - score) < Math.abs(best.score - score) ? r : best));
}

/** Side-by-side replica vs. real answer, with the score. */
export function VerifyResult({ item, name }: { item: VerifyItem; name: string }) {
  return (
    <div className="verify-result">
      <div className="compare">
        <div className="bubble-col">
          <span className="who">Replica</span>
          <p className="bubble bubble-replica">{item.replicaAnswer}</p>
        </div>
        <div className="bubble-col">
          <span className="who">Real {name}</span>
          <p className="bubble bubble-real">{item.realAnswer}</p>
        </div>
      </div>
      {item.match && (
        <div className="verdict-row">
          <ScoreRing value={item.match.score} size={56} />
          <div>
            <strong>{item.match.verdict}</strong>
            <div className="muted small">Auto-estimate was {item.match.autoScore}%</div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * The real person answers a question their replica already answered.
 * The replica's answer stays hidden until they've written their own, so they aren't biased.
 */
export function AnswerAndRate({ replica, item, onSaved }: { replica: Replica; item: VerifyItem; onSaved: () => void }) {
  const [real, setReal] = useState('');
  const [judging, setJudging] = useState(false);
  const [judge, setJudge] = useState<JudgeResult | null>(null);
  const [rating, setRating] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  async function reveal() {
    setJudging(true);
    const { value } = await judgeMatch(replica.name, item.question, item.replicaAnswer, real.trim());
    setJudge(value);
    setRating(nearestRating(value.score).score);
    setJudging(false);
  }

  async function save() {
    if (rating == null || !judge) return;
    setSaving(true);
    const r = RATINGS.find((x) => x.score === rating)!;
    await store.resolveVerify(replica.id, item.id, real.trim(), { score: r.score, verdict: r.label, autoScore: judge.score });
    onSaved();
  }

  return (
    <div className="answer-rate">
      {!judge ? (
        <>
          <textarea
            className="textarea"
            rows={3}
            maxLength={600}
            placeholder="Your real answer. The replica's answer stays hidden until you've written yours."
            value={real}
            onChange={(e) => setReal(e.target.value)}
          />
          <button className="btn btn-primary" disabled={!real.trim() || judging} onClick={reveal}>
            {judging ? 'Comparing…' : "Reveal the replica's answer"}
          </button>
        </>
      ) : (
        <>
          <VerifyResult item={{ ...item, realAnswer: real.trim() }} name={replica.name} />
          <div className="judge-box">
            <ScoreRing value={judge.score} size={56} />
            <div>
              <strong>Suggested: {judge.verdict}</strong>
              {judge.reasoning && <div className="muted small">{judge.reasoning}</div>}
            </div>
          </div>
          <p className="small">You're the expert on you. How close did it get?</p>
          <div className="ratings">
            {RATINGS.map((r) => (
              <button key={r.label} className={rating === r.score ? 'chip-btn selected' : 'chip-btn'} onClick={() => setRating(r.score)}>
                {r.label}
              </button>
            ))}
          </div>
          <button className="btn btn-primary" onClick={save} disabled={saving || rating == null}>
            {saving ? 'Saving…' : 'Save verdict'}
          </button>
        </>
      )}
    </div>
  );
}

/** A verify item as a card. Owners can answer pending items; friends see the status. */
export function VerifyCard({ replica, item, isOwner, onSaved }: { replica: Replica; item: VerifyItem; isOwner: boolean; onSaved: () => void }) {
  const pending = !item.realAnswer;
  return (
    <div className={`card verify-card ${pending ? 'pending' : ''}`}>
      <div className="verify-head">
        <span className="muted small">{item.askerName} asked</span>
        {pending && <span className="chip chip-mid">{isOwner ? 'Needs your answer' : `Waiting for ${replica.name}`}</span>}
      </div>
      <h3 className="verify-q">“{item.question}”</h3>
      {!pending ? (
        <VerifyResult item={item} name={replica.name} />
      ) : isOwner ? (
        <AnswerAndRate replica={replica} item={item} onSaved={onSaved} />
      ) : (
        <div className="compare">
          <div className="bubble-col">
            <span className="who">Replica</span>
            <p className="bubble bubble-replica">{item.replicaAnswer}</p>
          </div>
          <div className="bubble-col">
            <span className="who">Real {replica.name}</span>
            <p className="bubble bubble-waiting">Hasn't answered yet…</p>
          </div>
        </div>
      )}
    </div>
  );
}
