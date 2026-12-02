import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import QuestionInput from '../components/QuestionInput';
import { ErrorBox, Loading } from '../components/bits';
import { CATEGORY_LABEL, CORE_QUESTIONS, SECRET_QUESTIONS, withQuestions } from '../core/questions';
import type { Answer, Question } from '../core/types';
import { guessSecrets, makeProfile } from '../lib/brain';
import { AI_RUN_ID, store } from '../lib/store';
import { useAsync } from '../lib/useAsync';

type Step = { type: 'question'; question: Question } | { type: 'secret-intro' };

const STEPS: Step[] = [
  ...CORE_QUESTIONS.map((question) => ({ type: 'question' as const, question })),
  { type: 'secret-intro' },
  ...SECRET_QUESTIONS.map((question) => ({ type: 'question' as const, question })),
];

const toMap = (answers: Answer[]) => Object.fromEntries(answers.map((a) => [a.questionId, a.value]));
const toList = (map: Record<string, string>, questions: Question[]): Answer[] =>
  questions.filter((q) => map[q.id]?.trim()).map((q) => ({ questionId: q.id, value: map[q.id].trim() }));

export default function Questionnaire() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const loaded = useAsync(async () => {
    const [replica, secrets, uid] = await Promise.all([store.getReplica(id), store.getSecretAnswers(id), store.uid()]);
    return { replica, secrets: secrets ?? [], uid };
  }, [id]);

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [index, setIndex] = useState(0);
  const [building, setBuilding] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  // Prefill from saved progress, and resume at the first unanswered question.
  useEffect(() => {
    if (!loaded.data?.replica) return;
    const map = { ...toMap(loaded.data.replica.coreAnswers), ...toMap(loaded.data.secrets) };
    setAnswers(map);
    if (loaded.data.replica.status === 'draft') {
      const firstOpen = STEPS.findIndex((s) => s.type === 'question' && !s.question.optional && !map[s.question.id]);
      setIndex(firstOpen < 0 ? STEPS.length - 1 : firstOpen);
    }
  }, [loaded.data]);

  const step = STEPS[index];
  const progress = Math.round((index / (STEPS.length - 1)) * 100);
  const current = step?.type === 'question' ? (answers[step.question.id] ?? '') : '';
  const canContinue = step?.type !== 'question' || step.question.optional || !!current.trim();
  const isLast = index === STEPS.length - 1;

  const coreDone = useMemo(() => CORE_QUESTIONS.every((q) => q.optional || answers[q.id]?.trim()), [answers]);

  if (loaded.loading) return <Loading />;
  if (loaded.error) return <ErrorBox error={loaded.error} />;
  const { replica, uid } = loaded.data!;
  if (!replica) return <div className="card center">This replica doesn't exist. <Link to="/">Go home</Link></div>;
  if (replica.ownerId !== uid) return <div className="card center">Only {replica.name} can edit this questionnaire.</div>;

  async function saveProgress(map: Record<string, string>) {
    // Save core answers as we go so people can come back later. Not critical if it fails.
    store.updateReplica(id, { coreAnswers: toList(map, CORE_QUESTIONS) }).catch(() => {});
  }

  async function finish(map: Record<string, string>) {
    setBuilding(true);
    setError(null);
    try {
      const coreAnswers = toList(map, CORE_QUESTIONS);
      const secretAnswers = toList(map, SECRET_QUESTIONS);
      const answered = withQuestions(coreAnswers);
      const { value: profile } = await makeProfile(replica!.name, answered);
      // The replica plays the guessing game too, using only the profile and core answers
      // (it never sees the secret answers).
      const { value: guesses } = await guessSecrets(replica!.name, profile, answered, SECRET_QUESTIONS);
      await store.updateReplica(id, { coreAnswers, profile, status: 'ready' });
      await store.setSecretAnswers(id, secretAnswers);
      await store.submitRun(id, { playerName: `${replica!.name}'s replica`, isAI: true, guesses }, AI_RUN_ID);
      await new Promise((r) => setTimeout(r, 800)); // let the moment land
      navigate(`/me/${id}`);
    } catch (e) {
      setError(e instanceof Error ? e : new Error(String(e)));
      setBuilding(false);
    }
  }

  function next(map = answers) {
    if (step.type === 'question' && !step.question.optional && !map[step.question.id]?.trim()) return;
    if (index < CORE_QUESTIONS.length) saveProgress(map);
    if (isLast) finish(map);
    else setIndex(index + 1); // absolute, so a double click can't skip a question
  }

  if (building) {
    return (
      <div className="card center building">
        <div className="mirror small" aria-hidden>
          <div className="face face-a" />
          <div className="face face-b" />
        </div>
        <h2>Building {replica.name}'s doppelgänger…</h2>
        <p className="muted">Reading your answers, picking up your voice, working out how you'd answer things.</p>
        {error && <ErrorBox error={error} />}
      </div>
    );
  }

  return (
    <div className="quiz">
      <div className="progress" aria-label={`${progress}% done`}>
        <div className="progress-fill" style={{ width: `${progress}%` }} />
      </div>

      {step.type === 'secret-intro' ? (
        <div className="card quiz-card secret-intro">
          <p className="eyebrow">Round 2 of 2</p>
          <h2>The secret round 🤫</h2>
          <p className="lead">
            Answer 10 quick questions. <strong>Your replica won't see these answers.</strong> Later, your friends will try to
            guess them, and your replica will guess too, using only your personality profile. Who knows you best?
          </p>
          <div className="quiz-nav">
            <button className="btn" onClick={() => setIndex((i) => i - 1)}>
              Back
            </button>
            <button className="btn btn-primary" onClick={() => next()} disabled={!coreDone}>
              Start the secret round
            </button>
          </div>
          {!coreDone && <p className="error-text">Go back and answer the questions you skipped first.</p>}
        </div>
      ) : (
        <div className="card quiz-card" key={step.question.id}>
          <div className="quiz-meta">
            <span className={`chip cat-${step.question.category}`}>{CATEGORY_LABEL[step.question.category]}</span>
            <span className="muted small">
              {index < CORE_QUESTIONS.length ? `${index + 1} / ${CORE_QUESTIONS.length}` : `${index - CORE_QUESTIONS.length} / ${SECRET_QUESTIONS.length}`}
              {step.question.optional && ' · optional'}
            </span>
          </div>
          <h2 className="quiz-prompt">{step.question.prompt}</h2>
          <QuestionInput
            question={step.question}
            value={current}
            onChange={(v) => setAnswers((a) => ({ ...a, [step.question.id]: v }))}
            onCommit={(v) => {
              const map = { ...answers, [step.question.id]: v };
              setAnswers(map);
              if (step.question.kind !== 'text') setTimeout(() => next(map), 220);
              else next(map);
            }}
          />
          <div className="quiz-nav">
            <button className="btn" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0}>
              Back
            </button>
            <button className="btn btn-primary" onClick={() => next()} disabled={!canContinue}>
              {isLast ? 'Build my replica' : step.question.optional && !current.trim() ? 'Skip' : 'Next'}
            </button>
          </div>
          {step.question.kind === 'text' && <p className="muted small hint">Tip: write it the way you'd text it. Your replica copies your style.</p>}
        </div>
      )}
    </div>
  );
}
