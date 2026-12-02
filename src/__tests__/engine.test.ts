import { describe, expect, it } from 'vitest';
import { buildProfile, chatReply, predictSecrets, similarity } from '../core/engine';
import { CORE_QUESTIONS, SECRET_QUESTIONS, withQuestions } from '../core/questions';
import { rankRuns, scoreGuess, scoreRun } from '../core/scoring';
import type { Answer } from '../core/types';
import { normalizeGuesses, normalizeProfile } from '../lib/brain';
import { parseJSON } from '../lib/localAI';

const ANSWERS: Answer[] = [
  { questionId: 'recharge', value: '5' },
  { questionId: 'vacation', value: 'Backpacking with no fixed plan' },
  { questionId: 'saturday', value: 'brunch with the crew then a spontaneous road trip lol 🚗' },
  { questionId: 'food', value: 'tacos. every day. no notes' },
  { questionId: 'gut', value: '1' },
  { questionId: 'menu', value: 'Pick the weirdest thing on the menu' },
  { questionId: 'plans', value: '1' },
  { questionId: 'torn', value: 'flip a coin and see how i feel haha' },
  { questionId: 'humor', value: 'Absurd and random' },
  { questionId: 'joke', value: 'why did the scarecrow win an award? he was outstanding in his field 😂' },
  { questionId: 'cancel', value: 'nooo ok but you owe me tacos 😤' },
  { questionId: 'roast', value: '5' },
  { questionId: 'unpopular', value: 'cereal is a soup. fight me' },
  { questionId: 'change', value: '5' },
  { questionId: 'hour', value: 'conspiracy theories about birds' },
  { questionId: 'matters', value: 'Freedom' },
  { questionId: 'upset', value: '2' },
  { questionId: 'worry', value: '1' },
  { questionId: 'threewords', value: 'chaotic, loud, loyal' },
];

const answered = withQuestions(ANSWERS);
const profile = buildProfile('Sam', answered);

describe('buildProfile', () => {
  it('computes traits from scale answers', () => {
    const t = Object.fromEntries(profile.traits.map((x) => [x.key, x.score]));
    expect(t.extraversion).toBe(100);
    expect(t.conscientiousness).toBe(0);
    expect(t.openness).toBe(100);
    expect(t.steadiness).toBe(100); // worries rarely
    expect(t.agreeableness).toBeLessThan(50); // loves roasting, fixes problems
  });

  it('picks up the writing voice', () => {
    expect(profile.speechStyle.quirks.join(' ')).toMatch(/lowercase/);
    expect(profile.speechStyle.quirks.join(' ')).toMatch(/emoji/);
    expect(profile.speechStyle.samplePhrases[0]).toContain('tacos');
  });

  it('produces an archetype and summary', () => {
    expect(profile.archetype).toMatch(/^The /);
    expect(profile.summary).toContain('Sam');
    expect(profile.values).toContain('Freedom');
  });

  it('copes with an empty questionnaire', () => {
    const p = buildProfile('Empty', []);
    expect(p.traits.every((t) => t.score === 50)).toBe(true);
  });
});

describe('chatReply', () => {
  const ask = (m: string) => chatReply('Sam', profile, answered, m);

  it('answers from memory', () => {
    expect(ask("what's your unpopular opinion?")).toContain('cereal is a soup');
    expect(ask('tell me a joke')).toContain('scarecrow');
  });

  it('writes in lowercase like the person', () => {
    const r = ask('Would you rather go to a party or stay home and read?');
    expect(r).toBe(r.toLowerCase());
    expect(r).toContain('party'); // extravert
  });

  it('answers yes/no questions from traits', () => {
    expect(ask('Do you like planning trips months ahead?')).toMatch(/nope|absolutely not|hard pass|not a chance|not a fan/);
    expect(ask('Would you go skydiving?')).toMatch(/absolutely|100%|yes|yeah/);
  });

  it('admits being a replica', () => {
    expect(ask('are you a bot?')).toMatch(/replica/);
  });

  it('always says something', () => {
    for (const q of ['', 'asdkjh', 'What would you do if you won the lottery?', 'favorite movie?', 'why?']) {
      expect(ask(q).length).toBeGreaterThan(0);
    }
  });
});

describe('predictSecrets', () => {
  it('returns one legal guess per secret question', () => {
    const guesses = predictSecrets(profile, SECRET_QUESTIONS);
    expect(guesses).toHaveLength(SECRET_QUESTIONS.length);
    for (const g of guesses) {
      const q = SECRET_QUESTIONS.find((x) => x.id === g.questionId)!;
      if (q.kind === 'scale') expect(['1', '2', '3', '4', '5']).toContain(g.value);
      else expect(q.options).toContain(g.value);
    }
    expect(guesses.find((g) => g.questionId === 's_party')?.value).toBe('Controlling the music');
  });
});

describe('scoring', () => {
  it('gives half points for near scale answers', () => {
    expect(scoreGuess('s_textback', '4', '4')).toBe(1);
    expect(scoreGuess('s_textback', '3', '4')).toBe(0.5);
    expect(scoreGuess('s_textback', '1', '4')).toBe(0);
    expect(scoreGuess('s_pineapple', 'Absolutely yes', 'absolutely yes')).toBe(1);
    expect(scoreGuess('s_pineapple', undefined, 'Absolutely yes')).toBe(0);
  });

  it('ranks runs best first', () => {
    const truth: Answer[] = [
      { questionId: 's_pineapple', value: 'Absolutely yes' },
      { questionId: 's_textback', value: '5' },
    ];
    const runs = [
      { id: 'a', playerName: 'A', isAI: false, createdAt: 1, guesses: [{ questionId: 's_pineapple', value: 'Absolutely not' }] },
      { id: 'b', playerName: 'B', isAI: false, createdAt: 2, guesses: [{ questionId: 's_pineapple', value: 'Absolutely yes' }, { questionId: 's_textback', value: '4' }] },
    ];
    const ranked = rankRuns(runs, truth);
    expect(ranked.map((r) => r.run.id)).toEqual(['b', 'a']);
    expect(scoreRun(runs[1], truth).percent).toBe(75);
  });
});

describe('similarity', () => {
  it('scores matching answers higher than different ones', () => {
    const same = similarity('I would buy a house by the beach', 'buy a beach house obviously');
    const diff = similarity('I would buy a house by the beach', 'give it all to charity');
    expect(same).toBeGreaterThan(diff);
    expect(similarity('yes', 'yes')).toBe(100);
    expect(similarity('yes definitely', 'no never')).toBeLessThan(30);
  });
});

describe('local AI response handling', () => {
  it('parses JSON wrapped in fences and chatter', () => {
    expect(parseJSON('Sure!\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });

  it('fills missing profile fields from the engine profile', () => {
    const p = normalizeProfile({ archetype: 'The Taco Gremlin', traits: { openness: '90' } }, profile);
    expect(p.archetype).toBe('The Taco Gremlin');
    expect(p.traits.find((t) => t.key === 'openness')?.score).toBe(90);
    expect(p.traits.find((t) => t.key === 'extraversion')?.score).toBe(100);
    expect(p.summary).toBe(profile.summary);
  });

  it('keeps only legal guesses', () => {
    const g = normalizeGuesses(
      { guesses: [{ questionId: 's_pineapple', value: 'absolutely yes' }, { questionId: 's_textback', value: 9 }, { questionId: 's_zombie', value: 'medic' }] },
      SECRET_QUESTIONS,
    );
    expect(g).toEqual([
      { questionId: 's_pineapple', value: 'Absolutely yes' },
      { questionId: 's_zombie', value: 'The medic' },
    ]);
  });
});

it('accepts guesses in { questionId: value } form (Ollama structured output)', () => {
  expect(normalizeGuesses({ s_pineapple: 'Absolutely not', s_textback: '2' }, SECRET_QUESTIONS)).toEqual([
    { questionId: 's_pineapple', value: 'Absolutely not' },
    { questionId: 's_textback', value: '2' },
  ]);
});

it('question bank is well formed', () => {
  const ids = [...CORE_QUESTIONS, ...SECRET_QUESTIONS].map((q) => q.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const q of [...CORE_QUESTIONS, ...SECRET_QUESTIONS]) {
    if (q.kind === 'choice') expect(q.options?.length).toBeGreaterThan(1);
    if (q.kind === 'scale') expect(q.scale).toHaveLength(2);
  }
});
