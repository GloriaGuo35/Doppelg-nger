import { ALL_QUESTIONS, CATEGORY_LABEL } from './questions';
import type { Answer, Category, PredictionRun } from './types';

const norm = (s: string) => s.trim().toLowerCase();

/** 1 if the guess matches the real answer, else 0. */
export function scoreGuess(guess: string | undefined, truth: string | undefined): number {
  return guess && truth && norm(guess) === norm(truth) ? 1 : 0;
}

export interface CategoryScore {
  category: Category;
  label: string;
  matched: number;
  total: number;
  percent: number;
}

export interface RunScore {
  run: PredictionRun;
  matched: number;
  total: number;
  /** 0..100: the match percentage */
  percent: number;
  categories: CategoryScore[];
  perQuestion: Record<string, number>;
}

export function scoreRun(run: PredictionRun, truth: Answer[]): RunScore {
  const truthMap = new Map(truth.map((a) => [a.questionId, a.value]));
  const guessMap = new Map(run.guesses.map((g) => [g.questionId, g.value]));
  const perQuestion: Record<string, number> = {};
  const cats = new Map<Category, { matched: number; total: number }>();
  let matched = 0;
  let total = 0;
  for (const q of ALL_QUESTIONS) {
    if (!truthMap.has(q.id)) continue;
    const p = scoreGuess(guessMap.get(q.id), truthMap.get(q.id));
    perQuestion[q.id] = p;
    matched += p;
    total += 1;
    const c = cats.get(q.category) ?? { matched: 0, total: 0 };
    c.matched += p;
    c.total += 1;
    cats.set(q.category, c);
  }
  return {
    run,
    matched,
    total,
    percent: total ? Math.round((matched / total) * 100) : 0,
    perQuestion,
    categories: [...cats].map(([category, c]) => ({
      category,
      label: CATEGORY_LABEL[category],
      ...c,
      percent: Math.round((c.matched / c.total) * 100),
    })),
  };
}

/** Leaderboard, best first. The AI sorts above a friend on ties. */
export function rankRuns(runs: PredictionRun[], truth: Answer[]): RunScore[] {
  return runs
    .map((r) => scoreRun(r, truth))
    .sort((a, b) => b.percent - a.percent || Number(b.run.isAI) - Number(a.run.isAI) || a.run.createdAt - b.run.createdAt);
}

export function tierFor(percent: number): string {
  if (percent >= 85) return 'Basically twins';
  if (percent >= 65) return 'Best friend energy';
  if (percent >= 45) return 'Solid friends';
  if (percent >= 25) return 'Still getting to know each other';
  return 'Total strangers?';
}
