import { useEffect, useState } from 'react';
import { writeInsight } from '../core/engine';
import { ALL_QUESTIONS, CATEGORY_LABEL } from '../core/questions';
import { rankRuns, scoreGuess, type RunScore } from '../core/scoring';
import type { Insight, Replica } from '../core/types';
import { compatibilityInsight } from '../lib/brain';
import { store } from '../lib/store';
import { useAsync } from '../lib/useAsync';
import { ErrorBox, Loading, ScoreRing } from './bits';

function InsightBox({ insight, loading }: { insight?: Insight; loading?: boolean }) {
  if (loading) return <p className="insight muted">✨ The AI is working out your compatibility…</p>;
  if (!insight) return null;
  return (
    <div className="insight">
      <strong>✨ {insight.headline}</strong>
      <p>{insight.text}</p>
    </div>
  );
}

function CategoryBars({ score }: { score: RunScore }) {
  return (
    <div className="cat-bars">
      {score.categories.map((c) => (
        <div key={c.category} className="cat-bar">
          <span className="cat-name">{c.label}</span>
          <span className="rank-bar">
            <span style={{ width: `${c.percent}%` }} className={score.run.isAI ? 'ai' : ''} />
          </span>
          <span className="muted small">
            {c.matched}/{c.total}
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * Results: match % for every friend and for the AI, AI-written compatibility verdicts,
 * and a question-by-question breakdown. `highlightRunId` is the viewer's own run.
 */
export default function Leaderboard({ replica, highlightRunId }: { replica: Replica; highlightRunId?: string }) {
  const data = useAsync(async () => {
    const [runs, truth] = await Promise.all([store.listRuns(replica.id), store.getAnswers(replica.id)]);
    return { runs, truth };
  }, [replica.id, highlightRunId]);
  const [myInsight, setMyInsight] = useState<Insight | undefined>();
  const [generating, setGenerating] = useState(false);

  const runs = data.data?.runs ?? [];
  const truth = data.data?.truth ?? null;
  const ranked = truth ? rankRuns(runs, truth) : [];
  const mine = ranked.find((r) => r.run.id === highlightRunId);

  // Right after a friend plays, ask the AI for their compatibility verdict and save it.
  useEffect(() => {
    if (!mine || !truth || mine.run.insight || myInsight || generating) return;
    setGenerating(true);
    compatibilityInsight(replica.name, mine, truth)
      .then(async ({ value }) => {
        setMyInsight(value);
        await store.setInsight(replica.id, mine.run.id, value).catch(() => {});
      })
      .finally(() => setGenerating(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine?.run.id, !!truth]);

  if (data.loading) return <Loading />;
  if (data.error) return <ErrorBox error={data.error} />;
  if (!truth) return <div className="card center muted">Play first to see the results.</div>;

  const ai = ranked.find((r) => r.run.isAI);
  const truthMap = new Map(truth.map((a) => [a.questionId, a.value]));
  const guessOf = (r: RunScore | undefined, qid: string) => r?.run.guesses.find((g) => g.questionId === qid)?.value;
  const insightFor = (r: RunScore) => (r.run.id === highlightRunId ? (myInsight ?? r.run.insight) : r.run.insight) ?? writeInsight(replica.name, r);
  const friends = ranked.filter((r) => !r.run.isAI);

  return (
    <div className="leaderboard">
      {mine && ai && (
        <div className="card">
          <div className="versus">
            <div className="versus-side">
              <ScoreRing value={mine.percent} size={92} />
              <strong>You</strong>
              <span className="muted small">
                {mine.matched} / {mine.total} matched
              </span>
            </div>
            <div className="versus-mid">
              <span className="vs">vs</span>
              <p>
                {mine.percent > ai.percent
                  ? `You know ${replica.name} better than the AI does! 🏆`
                  : mine.percent === ai.percent
                    ? "It's a tie with the AI."
                    : `The AI knows ${replica.name} better than you… 🤖`}
              </p>
            </div>
            <div className="versus-side">
              <ScoreRing value={ai.percent} size={92} />
              <strong>🤖 AI</strong>
              <span className="muted small">
                {ai.matched} / {ai.total} matched
              </span>
            </div>
          </div>
          <InsightBox insight={myInsight ?? mine.run.insight} loading={generating && !myInsight} />
          <CategoryBars score={mine} />
        </div>
      )}

      <section className="card">
        <h3>Who matches {replica.name} best?</h3>
        {ranked.length === 0 ? (
          <p className="muted">No one has played yet. Share the link!</p>
        ) : (
          <ol className="ranking">
            {ranked.map((r, i) => (
              <li key={r.run.id} className={r.run.id === highlightRunId ? 'me' : ''}>
                <details>
                  <summary>
                    <span className="rank">{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}</span>
                    <span className="rank-name">
                      {r.run.isAI ? '🤖 AI' : r.run.playerName}
                      {r.run.id === highlightRunId && <span className="chip">you</span>}
                    </span>
                    <span className="rank-bar">
                      <span style={{ width: `${r.percent}%` }} className={r.run.isAI ? 'ai' : ''} />
                    </span>
                    <span className="rank-score">{r.percent}%</span>
                  </summary>
                  <div className="rank-detail">
                    <InsightBox insight={insightFor(r)} />
                    <CategoryBars score={r} />
                  </div>
                </details>
              </li>
            ))}
          </ol>
        )}
        <p className="muted small">Tap a name for the AI's compatibility verdict.</p>
      </section>

      <section className="card">
        <h3>The answers</h3>
        <div className="table-wrap">
          <table className="answers-table">
            <thead>
              <tr>
                <th>Question</th>
                <th>{replica.name}</th>
                <th>🤖 AI</th>
                {mine && <th>You</th>}
                <th>Friends right</th>
              </tr>
            </thead>
            <tbody>
              {ALL_QUESTIONS.filter((q) => truthMap.has(q.id)).map((q) => {
                const truthV = truthMap.get(q.id)!;
                const right = friends.filter((r) => scoreGuess(guessOf(r, q.id), truthV) === 1).length;
                const cell = (g?: string) => <td className={scoreGuess(g, truthV) ? 'hit' : 'miss'}>{g ?? '–'}</td>;
                return (
                  <tr key={q.id}>
                    <td>
                      {q.prompt}
                      <div className="muted small">{CATEGORY_LABEL[q.category]}</div>
                    </td>
                    <td>
                      <strong>{truthV}</strong>
                    </td>
                    {cell(guessOf(ai, q.id))}
                    {mine && cell(guessOf(mine, q.id))}
                    <td className="muted">{friends.length ? `${right}/${friends.length}` : '–'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
