import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import QuestionInput from '../components/QuestionInput';
import { ErrorBox, Loading } from '../components/bits';
import { ALL_QUESTIONS, BONUS_QUESTIONS, CATEGORY_LABEL, CORE_QUESTIONS } from '../core/questions';
import { scoreRun } from '../core/scoring';
import type { Answer, Question } from '../core/types';
import { aiAnswers, compatibilityInsight, makeProfile } from '../lib/brain';
import { AI_RUN_ID, store } from '../lib/store';
import { useAsync } from '../lib/useAsync';

type Step = { type: 'question'; question: Question } | { type: 'bonus-intro' };

const STEPS: Step[] = [
  ...CORE_QUESTIONS.map((question) => ({ type: 'question' as const, question })),
  { type: 'bonus-intro' },
  ...BONUS_QUESTIONS.map((question) => ({ type: 'question' as const, question })),
];

const toList = (map: Record<string, string>, questions: Question[]): Answer[] =>
  questions.filter((q) => map[q.id]).map((q) => ({ questionId: q.id, value: map[q.id] }));

export default function Questionnaire() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const loaded = useAsync(async () => {
    const [replica, answers, uid] = await Promise.all([store.getReplica(id), store.getAnswers(id), store.uid()]);
    return { replica, answers: answers ?? [], uid };
  }, [id]);

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [index, setIndex] = useState(0);
  const [building, setBuilding] = useState('');
  const [error, setError] = useState<Error | null>(null);
  const finishing = useRef(false);

  // Prefill saved progress and resume at the first unanswered question.
  useEffect(() => {
    if (!loaded.data?.replica) return;
    const map = Object.fromEntries(loaded.data.answers.map((a) => [a.questionId, a.value]));
    setAnswers(map);
    if (loaded.data.replica.status === 'draft') {
      const firstOpen = STEPS.findIndex((s) => s.type === 'question' && !map[s.question.id]);
      setIndex(firstOpen < 0 ? STEPS.length - 1 : firstOpen);
    }
  }, [loaded.data]);

  if (loaded.loading) return <Loading />;
  if (loaded.error) return <ErrorBox error={loaded.error} />;
  const { replica, uid } = loaded.data!;
  if (!replica) return <div className="card center">This game doesn't exist. <Link to="/">Go home</Link></div>;
  if (replica.ownerId !== uid) return <div className="card center">Only {replica.name} can edit these answers.</div>;

  const step = STEPS[index];
  const isLast = index === STEPS.length - 1;
  const progress = Math.round((index / (STEPS.length - 1)) * 100);
  const coreDone = CORE_QUESTIONS.every((q) => answers[q.id]);

  async function finish(map: Record<string, string>) {
    if (finishing.current) return;
    finishing.current = true;
    setError(null);
    try {
      const core = toList(map, CORE_QUESTIONS);
      const all = toList(map, ALL_QUESTIONS);
      setBuilding('Reading your answers…');
      await store.setAnswers(id, all);
      const { value: profile } = await makeProfile(replica!.name, core);
      await store.updateReplica(id, { profile });

      // The AI guesses the 5 bonus answers from the profile and core answers (never the bonus answers).
      setBuilding('The AI is guessing your bonus answers…');
      const { value: guesses } = await aiAnswers(replica!.name, profile, core, BONUS_QUESTIONS);
      const run = { playerName: 'AI', isAI: true, guesses };
      await store.submitRun(id, run, AI_RUN_ID);

      setBuilding('Scoring the AI…');
      const score = scoreRun({ ...run, id: AI_RUN_ID, createdAt: Date.now() }, all);
      const { value: insight } = await compatibilityInsight(replica!.name, score, all);
      await store.setInsight(id, AI_RUN_ID, insight);
      await store.updateReplica(id, { status: 'ready' });
      navigate(`/me/${id}`);
    } catch (e) {
      setError(e instanceof Error ? e : new Error(String(e)));
      finishing.current = false;
    }
  }

  function pick(q: Question, value: string) {
    const map = { ...answers, [q.id]: value };
    setAnswers(map);
    // Save progress so people can come back later. Not critical if it fails.
    store.setAnswers(id, toList(map, ALL_QUESTIONS)).catch(() => {});
    setTimeout(() => {
      if (isLast) finish(map);
      else setIndex(index + 1);
    }, 220);
  }

  if (building) {
    return (
      <div className="card center building">
        <div className="mirror small" aria-hidden>
          <div className="face face-a" />
          <div className="face face-b" />
        </div>
        <h2>Setting up {replica.name}'s game…</h2>
        <p className="muted">{building}</p>
        {error && (
          <>
            <ErrorBox error={error} />
            <button className="btn" onClick={() => finish(answers)}>
              Try again
            </button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="quiz">
      <div className="progress" aria-label={`${progress}% done`}>
        <div className="progress-fill" style={{ width: `${progress}%` }} />
      </div>

      {step.type === 'bonus-intro' ? (
        <div className="card quiz-card">
          <p className="eyebrow">Round 2 of 2</p>
          <h2>5 bonus questions ⭐</h2>
          <p className="lead">
            Nearly done! These are the 5 questions your friends and the AI will try to guess. The AI never sees these answers.
            It has to work them out from your personality.
          </p>
          <div className="quiz-nav">
            <button className="btn" onClick={() => setIndex(index - 1)}>
              Back
            </button>
            <button className="btn btn-primary" onClick={() => setIndex(index + 1)} disabled={!coreDone}>
              Keep going
            </button>
          </div>
          {!coreDone && <p className="error-text">Go back and answer the questions you skipped first.</p>}
        </div>
      ) : (
        <div className="card quiz-card" key={step.question.id}>
          <div className="quiz-meta">
            <span className={`chip cat-${step.question.category}`}>{CATEGORY_LABEL[step.question.category]}</span>
            <span className="muted small">
              {index < CORE_QUESTIONS.length ? `${index + 1} / ${CORE_QUESTIONS.length}` : `Bonus ${index - CORE_QUESTIONS.length} / ${BONUS_QUESTIONS.length}`}
            </span>
          </div>
          <h2 className="quiz-prompt">{step.question.prompt}</h2>
          <QuestionInput question={step.question} value={answers[step.question.id] ?? ''} onPick={(v) => pick(step.question, v)} />
          <div className="quiz-nav">
            <button className="btn" onClick={() => setIndex(Math.max(0, index - 1))} disabled={index === 0}>
              Back
            </button>
            {answers[step.question.id] && (
              <button className="btn btn-primary" onClick={() => (isLast ? finish(answers) : setIndex(index + 1))}>
                {isLast ? 'Finish' : 'Next'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
