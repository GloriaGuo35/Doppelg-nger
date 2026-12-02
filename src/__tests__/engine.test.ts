import { describe, expect, it } from 'vitest';
import { buildProfile, computeTraits, predictAnswers, writeInsight } from '../core/engine';
import { ALL_QUESTIONS, BONUS_QUESTIONS, CORE_QUESTIONS } from '../core/questions';
import { rankRuns, scoreGuess, scoreRun } from '../core/scoring';
import type { Answer, PredictionRun } from '../core/types';
import { normalizeAnswers, normalizeProfile } from '../lib/brain';
import { parseJSON } from '../lib/localAI';

/** An outgoing, spontaneous, adventurous person: always picks the matching option. */
const pickBy = (fn: (opts: string[]) => string): Answer[] => ALL_QUESTIONS.map((q) => ({ questionId: q.id, value: fn(q.options) }));
const EXTROVERT: Answer[] = ALL_QUESTIONS.map((q) => {
  // Choose the option with the highest extraversion + openness - conscientiousness.
  let best = 0;
  let bestS = -Infinity;
  q.hints.forEach((h, i) => {
    const s = (h.extraversion ?? 0) + (h.openness ?? 0) - (h.conscientiousness ?? 0);
    if (s > bestS) [bestS, best] = [s, i];
  });
  return { questionId: q.id, value: q.options[best] };
});
const core = EXTROVERT.filter((a) => CORE_QUESTIONS.some((q) => q.id === a.questionId));
const profile = buildProfile('Sam', core);

describe('question bank', () => {
  it('has 20 core and 5 bonus multiple-choice questions', () => {
    expect(CORE_QUESTIONS).toHaveLength(20);
    expect(BONUS_QUESTIONS).toHaveLength(5);
    const ids = ALL_QUESTIONS.map((q) => q.id);
    expect(new Set(ids).size).toBe(25);
    for (const q of ALL_QUESTIONS) {
      expect(q.options.length).toBeGreaterThanOrEqual(3);
      expect(q.hints).toHaveLength(q.options.length);
      expect(new Set(q.options).size).toBe(q.options.length);
    }
  });
});

describe('buildProfile', () => {
  it('computes traits from the chosen options', () => {
    const t = computeTraits(core);
    expect(t.extraversion).toBeGreaterThan(65);
    expect(t.openness).toBeGreaterThan(65);
    expect(t.conscientiousness).toBeLessThan(35);
  });

  it('produces a complete profile', () => {
    expect(profile.archetype).toMatch(/^The /);
    expect(profile.summary).toContain('Sam');
    expect(profile.traits).toHaveLength(5);
    expect(profile.likes.length).toBeGreaterThan(0);
  });

  it('copes with no answers', () => {
    expect(buildProfile('Empty', []).traits.every((t) => t.score === 50)).toBe(true);
  });
});

describe('predictAnswers (the AI guessing the bonus round)', () => {
  it('answers every bonus question with a legal option', () => {
    const guesses = predictAnswers(profile, BONUS_QUESTIONS);
    expect(guesses).toHaveLength(5);
    for (const g of guesses) expect(BONUS_QUESTIONS.find((q) => q.id === g.questionId)!.options).toContain(g.value);
  });

  it('predicts a consistent person better than chance', () => {
    const run: PredictionRun = { id: 'ai', playerName: 'AI', isAI: true, createdAt: 0, guesses: predictAnswers(profile, BONUS_QUESTIONS) };
    expect(scoreRun(run, EXTROVERT).percent).toBeGreaterThan(40); // chance is ~25%
  });
});

describe('scoring', () => {
  const truth = pickBy((o) => o[0]);
  const run = (id: string, guesses: Answer[], isAI = false): PredictionRun => ({ id, playerName: id, isAI, createdAt: 0, guesses });

  it('scores exact matches only', () => {
    expect(scoreGuess('Pizza', 'pizza')).toBe(1);
    expect(scoreGuess('Pizza', 'Sushi')).toBe(0);
    expect(scoreGuess(undefined, 'Sushi')).toBe(0);
  });

  it('scores only the 5 bonus questions', () => {
    // Core answers don't count, even if a guess for them is present.
    const guesses = truth.map((a) => (a.questionId === 'b_party' || a.questionId === 'b_lost' ? { ...a, value: 'nope' } : a));
    const s = scoreRun(run('a', guesses), truth);
    expect(s.total).toBe(5);
    expect(s.matched).toBe(3);
    expect(s.percent).toBe(60);
  });

  it('ranks best first, AI ahead on ties', () => {
    const ranked = rankRuns([run('low', []), run('ai', truth, true), run('top', truth)], truth);
    expect(ranked.map((r) => r.run.id)).toEqual(['ai', 'top', 'low']);
  });

  it('writes a verdict for any score', () => {
    const s = scoreRun(run('Maya', truth), truth);
    const insight = writeInsight('Sam', s);
    expect(insight.headline).toBe('Basically twins');
    expect(insight.text).toContain('Maya');
  });
});

describe('Ollama response handling', () => {
  it('parses JSON wrapped in fences and chatter', () => {
    expect(parseJSON('Sure!\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });

  it('fills missing profile fields from the engine profile', () => {
    const p = normalizeProfile({ archetype: 'The Taco Gremlin', traits: { openness: '90' } }, profile);
    expect(p.archetype).toBe('The Taco Gremlin');
    expect(p.traits.find((t) => t.key === 'openness')?.score).toBe(90);
    expect(p.summary).toBe(profile.summary);
  });

  it('keeps only legal answers, in map or list form', () => {
    expect(normalizeAnswers({ b_pineapple: 'absolutely yes', b_zombie: 'medic', b_100: 'banana' }, BONUS_QUESTIONS)).toEqual([
      { questionId: 'b_pineapple', value: 'Absolutely yes' },
      { questionId: 'b_zombie', value: 'The medic' },
    ]);
    expect(normalizeAnswers({ answers: [{ questionId: 'b_party', value: 'Leaving at 9pm' }] }, BONUS_QUESTIONS)).toEqual([
      { questionId: 'b_party', value: 'Leaving at 9pm' },
    ]);
  });
});
