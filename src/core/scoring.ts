import { SECRET_QUESTIONS } from './questions';
import type { Answer, Guess, PredictionRun } from './types';

/**
 * Points for one guess. Choices: 1 for exact. Scales (1..5): 1 for exact,
 * 0.5 when off by one, else 0.
 */
export function scoreGuess(questionId: string, guess: string | undefined, truth: string | undefined): number {
  if (!guess || !truth) return 0;
  const q = SECRET_QUESTIONS.find((x) => x.id === questionId);
  if (q?.kind === 'scale') {
    const diff = Math.abs(Number(guess) - Number(truth));
    if (Number.isNaN(diff)) return 0;
    return diff === 0 ? 1 : diff === 1 ? 0.5 : 0;
  }
  return guess.trim().toLowerCase() === truth.trim().toLowerCase() ? 1 : 0;
}

export interface RunScore {
  run: PredictionRun;
  points: number;
  total: number;
  /** 0..100 */
  percent: number;
  perQuestion: Record<string, number>;
}

export function scoreRun(run: PredictionRun, truth: Answer[]): RunScore {
  const truthMap = new Map(truth.map((a) => [a.questionId, a.value]));
  const guessMap = new Map(run.guesses.map((g: Guess) => [g.questionId, g.value]));
  const perQuestion: Record<string, number> = {};
  let points = 0;
  let total = 0;
  for (const q of SECRET_QUESTIONS) {
    if (!truthMap.has(q.id)) continue;
    total += 1;
    const p = scoreGuess(q.id, guessMap.get(q.id), truthMap.get(q.id));
    perQuestion[q.id] = p;
    points += p;
  }
  return { run, points, total, percent: total ? Math.round((points / total) * 100) : 0, perQuestion };
}

/** Leaderboard, best first. The AI replica sorts above a friend on ties. */
export function rankRuns(runs: PredictionRun[], truth: Answer[]): RunScore[] {
  return runs
    .map((r) => scoreRun(r, truth))
    .sort((a, b) => b.percent - a.percent || Number(b.run.isAI) - Number(a.run.isAI) || a.run.createdAt - b.run.createdAt);
}

export function verdictFor(score: number): string {
  if (score >= 85) return 'Spot on';
  if (score >= 65) return 'Pretty close';
  if (score >= 40) return 'Partly right';
  if (score >= 20) return 'Not quite';
  return 'Way off';
}
