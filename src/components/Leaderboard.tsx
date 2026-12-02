import { SECRET_QUESTIONS } from '../core/questions';
import { rankRuns, scoreGuess } from '../core/scoring';
import type { Replica } from '../core/types';
import { store } from '../lib/store';
import { useAsync } from '../lib/useAsync';
import { ErrorBox, Loading, ScoreRing } from './bits';

/** Who knows this person best: friends vs. the AI replica, with a per-question breakdown. */
export default function Leaderboard({ replica, highlightRunId }: { replica: Replica; highlightRunId?: string }) {
  const data = useAsync(async () => {
    const [runs, truth] = await Promise.all([store.listRuns(replica.id), store.getSecretAnswers(replica.id)]);
    return { runs, truth };
  }, [replica.id, highlightRunId]);

  if (data.loading) return <Loading />;
  if (data.error) return <ErrorBox error={data.error} />;
  const { runs, truth } = data.data!;
  if (!truth) return <div className="card center muted">Play the guessing game first to see the answers and the leaderboard.</div>;

  const ranked = rankRuns(runs, truth);
  const mine = ranked.find((r) => r.run.id === highlightRunId);
  const ai = ranked.find((r) => r.run.isAI);
  const truthMap = new Map(truth.map((a) => [a.questionId, a.value]));
  const guessOf = (runId: string | undefined, qid: string) => runs.find((r) => r.id === runId)?.guesses.find((g) => g.questionId === qid)?.value;

  return (
    <div className="leaderboard">
      {mine && ai && (
        <div className="card versus">
          <div className="versus-side">
            <ScoreRing value={mine.percent} size={88} />
            <strong>You</strong>
            <span className="muted small">
              {mine.points} / {mine.total}
            </span>
          </div>
          <div className="versus-mid">
            <span className="vs">vs</span>
            <p>{mine.percent > ai.percent ? `You know ${replica.name} better than their replica does! 🏆` : mine.percent === ai.percent ? "It's a tie with the machine." : `The replica knows ${replica.name} better than you… 🤖`}</p>
          </div>
          <div className="versus-side">
            <ScoreRing value={ai.percent} size={88} />
            <strong>Replica</strong>
            <span className="muted small">
              {ai.points} / {ai.total}
            </span>
          </div>
        </div>
      )}

      <section className="card">
        <h3>Who knows {replica.name} best?</h3>
        {ranked.length === 0 ? (
          <p className="muted">No one has played yet. Share the link!</p>
        ) : (
          <ol className="ranking">
            {ranked.map((r, i) => (
              <li key={r.run.id} className={r.run.id === highlightRunId ? 'me' : ''}>
                <span className="rank">{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}</span>
                <span className="rank-name">
                  {r.run.isAI ? '🤖 ' : ''}
                  {r.run.playerName}
                  {r.run.id === highlightRunId && <span className="chip">you</span>}
                </span>
                <span className="rank-bar">
                  <span style={{ width: `${r.percent}%` }} className={r.run.isAI ? 'ai' : ''} />
                </span>
                <span className="rank-score">{r.percent}%</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="card">
        <h3>The answers</h3>
        <div className="table-wrap">
          <table className="answers-table">
            <thead>
              <tr>
                <th>Question</th>
                <th>{replica.name}</th>
                <th>Replica guessed</th>
                {mine && <th>You guessed</th>}
                <th>Friends right</th>
              </tr>
            </thead>
            <tbody>
              {SECRET_QUESTIONS.filter((q) => truthMap.has(q.id)).map((q) => {
                const truthV = truthMap.get(q.id)!;
                const aiGuess = guessOf(ai?.run.id, q.id);
                const myGuess = guessOf(highlightRunId, q.id);
                const friends = runs.filter((r) => !r.isAI);
                const right = friends.filter((r) => scoreGuess(q.id, r.guesses.find((g) => g.questionId === q.id)?.value, truthV) === 1).length;
                const cell = (g?: string) => {
                  const s = scoreGuess(q.id, g, truthV);
                  return <td className={s === 1 ? 'hit' : s > 0 ? 'near' : 'miss'}>{g ?? '–'}</td>;
                };
                return (
                  <tr key={q.id}>
                    <td>{q.prompt}</td>
                    <td>
                      <strong>{truthV}</strong>
                    </td>
                    {cell(aiGuess)}
                    {mine && cell(myGuess)}
                    <td className="muted">{friends.length ? `${right}/${friends.length}` : '–'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="muted small">Scale questions: exact = 1 point, off by one = ½ point.</p>
      </section>
    </div>
  );
}
