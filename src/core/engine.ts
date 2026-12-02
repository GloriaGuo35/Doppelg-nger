/**
 * The built-in personality engine. Runs entirely in the browser with no AI model.
 * Used whenever Ollama isn't running (and to fill gaps in a model's output).
 *
 *  - buildProfile:   multiple-choice answers → personality profile
 *  - predictAnswers: the AI player's answers, worked out from the profile alone
 *  - writeInsight:   a compatibility verdict for one player's score
 */
import { findQuestion, TRAIT_KEYS, TRAIT_META } from './questions';
import { tierFor, type RunScore } from './scoring';
import type { Answer, Insight, PersonalityProfile, Question, TraitKey } from './types';

type Traits = Record<TraitKey, number>;

/** Trait scores (0..100) from the trait hints of the chosen options. */
export function computeTraits(answers: Answer[]): Traits {
  const sums: Record<string, number[]> = {};
  for (const a of answers) {
    const q = findQuestion(a.questionId);
    const i = q?.options.indexOf(a.value) ?? -1;
    if (!q || i < 0) continue;
    for (const [k, v] of Object.entries(q.hints[i] ?? {})) (sums[k] ??= []).push(v as number);
  }
  return Object.fromEntries(
    TRAIT_KEYS.map((k) => {
      const list = sums[k] ?? [];
      const avg = list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0;
      return [k, Math.round(Math.max(0, Math.min(100, 50 + avg * 50)))];
    }),
  ) as Traits;
}

const ARCHETYPE: Record<TraitKey, { hi: [string, string]; lo: [string, string] }> = {
  openness: { hi: ['Adventurous', 'Explorer'], lo: ['Steady', 'Traditionalist'] },
  conscientiousness: { hi: ['Organized', 'Planner'], lo: ['Spontaneous', 'Free Spirit'] },
  extraversion: { hi: ['Social', 'Party Starter'], lo: ['Quiet', 'Homebody'] },
  agreeableness: { hi: ['Gentle', 'Peacemaker'], lo: ['Blunt', 'Roast Master'] },
  steadiness: { hi: ['Chill', 'Zen Master'], lo: ['Anxious', 'Overthinker'] },
};

function ranked(t: Traits): TraitKey[] {
  return [...TRAIT_KEYS].sort((a, b) => Math.abs(t[b] - 50) - Math.abs(t[a] - 50));
}

const HUMOR_DESC: Record<string, string> = {
  'Dry and sarcastic': 'Deadpan and sarcastic, says the funniest things with a straight face.',
  'Absurd and random': 'Absurd and random, happiest when a joke makes no sense at all.',
  'Puns and wordplay': 'A shameless pun enthusiast who groans at their own jokes.',
  'Self-deprecating': 'Self-deprecating, always the first to laugh at themselves.',
};

const LIKES: Record<TraitKey, [hi: string[], lo: string[]]> = {
  openness: [['trying new things', 'spontaneous adventures'], ['familiar favorites', 'comfortable routines']],
  conscientiousness: [['a good plan', 'checking things off a list'], ['going with the flow', 'last-minute ideas']],
  extraversion: [['big nights out', 'being around people'], ['quiet nights in', 'one-on-one hangs']],
  agreeableness: [['looking after friends', 'wholesome moments'], ['honest banter', 'a good roast']],
  steadiness: [['taking it easy', 'low-drama days'], ['having a backup plan', 'thinking things through']],
};

const DISLIKES: Record<TraitKey, [hi: string, lo: string]> = {
  openness: ['doing the same thing twice', 'unnecessary change'],
  conscientiousness: ['chaotic last-minute plans', 'rigid schedules'],
  extraversion: ['quiet weekends with nothing on', 'forced small talk'],
  agreeableness: ['drama and mean jokes', 'fake niceness'],
  steadiness: ['people who overreact', 'uncertainty'],
};

export function buildProfile(name: string, answers: Answer[]): PersonalityProfile {
  const t = computeTraits(answers);
  const order = ranked(t);
  const side = (k: TraitKey) => (t[k] >= 50 ? 0 : 1);
  const [first, second, third] = order;
  const get = (id: string) => answers.find((a) => a.questionId === id)?.value ?? '';

  const energy = t.extraversion >= 60 ? 'thrives around people' : t.extraversion <= 40 ? 'recharges best alone' : 'balances social time and alone time';
  const structure = t.conscientiousness >= 60 ? 'likes a plan' : t.conscientiousness <= 40 ? 'prefers to wing it' : 'plans just enough';
  const vibe = t.openness >= 60 ? 'always up for something new' : t.openness <= 40 ? 'loyal to what they love' : 'open to new things, within reason';

  const gut = get('gut');
  return {
    archetype: `The ${(t[second] >= 50 ? ARCHETYPE[second].hi : ARCHETYPE[second].lo)[0]} ${(t[first] >= 50 ? ARCHETYPE[first].hi : ARCHETYPE[first].lo)[1]}`,
    summary: `${name} ${energy} and ${structure}. ${t.agreeableness >= 55 ? 'Warm and easy to be around' : t.agreeableness <= 45 ? 'Honest to a fault, with a sharp sense of humor' : 'Friendly but straight-talking'}, and ${vibe}.`,
    traits: TRAIT_KEYS.map((key) => ({ key, ...TRAIT_META[key], score: t[key] })),
    humorStyle: HUMOR_DESC[get('humor')] ?? 'Hard to pin down.',
    decisionStyle: gut ? `${gut.replace(/^\w/, (c) => c.toUpperCase())}, ${t.steadiness >= 50 ? 'without losing sleep over it' : 'then double-checks'}.` : 'Case by case.',
    values: [get('matters'), t.agreeableness >= 55 ? 'Kindness' : 'Honesty', t.conscientiousness >= 55 ? 'Reliability' : 'Freedom']
      .filter((v, i, arr) => v && arr.indexOf(v) === i)
      .slice(0, 3),
    likes: [first, second, third].flatMap((k) => LIKES[k][side(k)][0]).concat(LIKES[first][side(first)][1]),
    dislikes: [first, second].map((k) => DISLIKES[k][side(k)]),
  };
}

/**
 * The AI player's answers. It only uses the profile's trait scores, never the
 * person's actual answers, so it has to genuinely predict.
 */
export function predictAnswers(profile: PersonalityProfile, questions: Question[]): Answer[] {
  const t = Object.fromEntries(profile.traits.map((x) => [x.key, (x.score - 50) / 50])) as Traits;
  return questions.map((q) => {
    let best = 0;
    let bestScore = -Infinity;
    q.options.forEach((_, i) => {
      const h = q.hints[i] ?? {};
      const s = (Object.keys(h) as TraitKey[]).reduce((acc, k) => acc + (h[k] ?? 0) * t[k], 0);
      if (s > bestScore) [bestScore, best] = [s, i];
    });
    return { questionId: q.id, value: q.options[best] };
  });
}

/** A compatibility verdict for one player. */
export function writeInsight(name: string, score: RunScore): Insight {
  const { run, percent, categories } = score;
  const sorted = [...categories].sort((a, b) => b.percent - a.percent);
  const best = sorted[0];
  const worst = sorted[sorted.length - 1];
  const who = run.isAI ? 'The AI' : run.playerName;
  const parts = [`${who} matched ${score.matched} of ${score.total} of ${name}'s answers.`];
  if (best && worst && best.percent !== worst.percent) {
    parts.push(
      worst.percent < 50
        ? `Strongest on ${best.label.toLowerCase()} (${best.percent}%), but ${worst.label.toLowerCase()} was a mystery (${worst.percent}%).`
        : `Strongest on ${best.label.toLowerCase()} (${best.percent}%), and solid across the board.`,
    );
  } else if (best) {
    parts.push('Pretty even across every category.');
  }
  if (run.isAI) parts.push(`Not bad for something that only read a personality profile.`);
  else if (percent >= 65) parts.push(`${run.playerName} clearly pays attention.`);
  else if (percent < 35) parts.push(`Time for ${run.playerName} and ${name} to hang out more.`);
  return { headline: tierFor(percent), text: parts.join(' ') };
}
