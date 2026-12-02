import { BONUS_QUESTIONS } from './questions.js';

const norm = (s) => s.trim().toLowerCase();

/** 1 if the guess matches the real answer, else 0. */
export function scoreGuess(guess, truth) {
  return guess && truth && norm(guess) === norm(truth) ? 1 : 0;
}

/** Score a run. Friends and the AI both guess only the 5 bonus questions. */
export function scoreRun(run, truth, questions = BONUS_QUESTIONS) {
  const truthMap = new Map(truth.map((a) => [a.questionId, a.value]));
  const guessMap = new Map(run.guesses.map((g) => [g.questionId, g.value]));
  const perQuestion = {};
  let matched = 0;
  let total = 0;
  for (const q of questions) {
    if (!truthMap.has(q.id)) continue;
    const p = scoreGuess(guessMap.get(q.id), truthMap.get(q.id));
    perQuestion[q.id] = p;
    matched += p;
    total += 1;
  }
  return { run, matched, total, percent: total ? Math.round((matched / total) * 100) : 0, perQuestion };
}

/** Leaderboard, best first. The AI sorts above a friend on ties. */
export function rankRuns(runs, truth) {
  return runs
    .map((r) => scoreRun(r, truth))
    .sort((a, b) => b.percent - a.percent || Number(b.run.isAI) - Number(a.run.isAI) || a.run.createdAt - b.run.createdAt);
}

export function tierFor(percent) {
  if (percent >= 85) return 'Basically twins';
  if (percent >= 65) return 'Best friend energy';
  if (percent >= 45) return 'Solid friends';
  if (percent >= 25) return 'Still getting to know each other';
  return 'Total strangers?';
}
