// The "brain" the app talks to. Each function uses Ollama when it's running on localhost,
// and falls back to the built-in engine (src/core/engine.ts) otherwise, so the app always works.
import * as engine from '../core/engine';
import { findQuestion, TRAIT_KEYS, TRAIT_META } from '../core/questions';
import { tierFor, type RunScore } from '../core/scoring';
import type { Answer, Insight, PersonalityProfile, Question, Trait } from '../core/types';
import { complete, detectLocalAI, parseJSON } from './localAI';

export interface BrainResult<T> {
  value: T;
  /** 'local-ai' when Ollama answered, 'engine' when the built-in engine did. */
  source: 'local-ai' | 'engine';
}

async function withFallback<T>(ai: () => Promise<T>, fallback: () => T): Promise<BrainResult<T>> {
  const status = await detectLocalAI();
  if (status.available) {
    try {
      return { value: await ai(), source: 'local-ai' };
    } catch (e) {
      console.warn('[doppelganger] local AI failed, using built-in engine:', e);
    }
  }
  return { value: fallback(), source: 'engine' };
}

// ---------- prompt helpers ----------

export function answersToText(answers: Answer[]): string {
  return answers
    .map((a) => {
      const q = findQuestion(a.questionId);
      return q ? `Q: ${q.prompt}\nA: ${a.value}` : '';
    })
    .filter(Boolean)
    .join('\n');
}

export function profileToText(p: PersonalityProfile): string {
  return [
    `Archetype: ${p.archetype}`,
    `Summary: ${p.summary}`,
    `Traits: ${p.traits.map((t) => `${t.label} ${t.score}/100 (${t.low} ↔ ${t.high})`).join('; ')}`,
    `Humor: ${p.humorStyle}`,
    `Decision-making: ${p.decisionStyle}`,
    `Values: ${p.values.join(', ')}`,
    `Likes: ${p.likes.join(', ')}`,
    `Dislikes: ${p.dislikes.join(', ')}`,
  ].join('\n');
}

const str = (v: unknown, fallback: string): string => (typeof v === 'string' && v.trim() ? v.trim() : fallback);
const strList = (v: unknown, max: number, fallback: string[]): string[] => {
  const list = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x.trim()).map((x) => x.trim()) : [];
  return (list.length ? list : fallback).slice(0, max);
};

/** Merge the model's profile over the engine's, so missing or broken fields still have values. */
export function normalizeProfile(raw: any, base: PersonalityProfile): PersonalityProfile {
  const rawTraits = raw?.traits && typeof raw.traits === 'object' ? raw.traits : {};
  const traits: Trait[] = TRAIT_KEYS.map((key) => {
    const v = Array.isArray(rawTraits) ? rawTraits.find((t: any) => t?.key === key)?.score : rawTraits[key];
    const n = Number(typeof v === 'object' ? v?.score : v);
    const fallback = base.traits.find((t) => t.key === key)?.score ?? 50;
    return { key, ...TRAIT_META[key], score: Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : fallback };
  });
  return {
    archetype: str(raw?.archetype, base.archetype),
    summary: str(raw?.summary, base.summary),
    traits,
    humorStyle: str(raw?.humorStyle, base.humorStyle),
    decisionStyle: str(raw?.decisionStyle, base.decisionStyle),
    values: strList(raw?.values, 5, base.values),
    likes: strList(raw?.likes, 6, base.likes),
    dislikes: strList(raw?.dislikes, 6, base.dislikes),
  };
}

/** Keep only answers that are one of the question's options. Accepts list or { id: value } form. */
export function normalizeAnswers(raw: any, questions: Question[]): Answer[] {
  const list: any[] = Array.isArray(raw?.answers)
    ? raw.answers
    : Array.isArray(raw)
      ? raw
      : raw && typeof raw === 'object'
        ? Object.entries(raw).map(([questionId, value]) => ({ questionId, value }))
        : [];
  return questions.flatMap((q) => {
    const value = String(list.find((x) => x?.questionId === q.id)?.value ?? '').trim().toLowerCase();
    if (!value) return [];
    const match = q.options.find((o) => o.toLowerCase() === value) ?? q.options.find((o) => value.includes(o.toLowerCase()) || o.toLowerCase().includes(value));
    return match ? [{ questionId: q.id, value: match }] : [];
  });
}

// ---------- prompts and schemas (Ollama structured outputs) ----------

const PROFILE_SYSTEM = `You are a sharp, warm personality analyst. From someone's multiple-choice questionnaire answers
you build a vivid personality profile. Ground everything in the answers. Don't invent facts like their job, age,
location or relationships. Reply with a single JSON object and nothing else.`;

const PROFILE_SHAPE = `{
  "archetype": "2-4 word playful label, e.g. 'The Chaotic Planner'",
  "summary": "2-3 sentences, third person, specific and vivid",
  "traits": { "openness": 0-100, "conscientiousness": 0-100, "extraversion": 0-100, "agreeableness": 0-100, "steadiness": 0-100 },
  "humorStyle": "one sentence",
  "decisionStyle": "one sentence",
  "values": ["up to 5 short items"],
  "likes": ["up to 6 short items"],
  "dislikes": ["up to 6 short items"]
}
("steadiness" is emotional stability: 100 = unbothered, 0 = worries a lot.)`;

const strArr = { type: 'array', items: { type: 'string' } };
const PROFILE_SCHEMA = {
  type: 'object',
  properties: {
    archetype: { type: 'string' },
    summary: { type: 'string' },
    traits: {
      type: 'object',
      properties: Object.fromEntries(TRAIT_KEYS.map((k) => [k, { type: 'integer', minimum: 0, maximum: 100 }])),
      required: TRAIT_KEYS,
    },
    humorStyle: { type: 'string' },
    decisionStyle: { type: 'string' },
    values: strArr,
    likes: strArr,
    dislikes: strArr,
  },
  required: ['archetype', 'summary', 'traits', 'humorStyle', 'decisionStyle', 'values', 'likes', 'dislikes'],
};

/** One property per question, limited to that question's options. */
function answerSchema(questions: Question[]) {
  return {
    type: 'object',
    properties: Object.fromEntries(questions.map((q) => [q.id, { type: 'string', enum: q.options }])),
    required: questions.map((q) => q.id),
  };
}

const INSIGHT_SCHEMA = {
  type: 'object',
  properties: { headline: { type: 'string' }, text: { type: 'string' } },
  required: ['headline', 'text'],
};

// ---------- public API ----------

/** Build a personality profile from the 20 core answers. */
export async function makeProfile(name: string, answers: Answer[]): Promise<BrainResult<PersonalityProfile>> {
  const base = engine.buildProfile(name, answers);
  return withFallback(
    async () => {
      const raw = await complete({
        system: PROFILE_SYSTEM,
        schema: PROFILE_SCHEMA,
        temperature: 0.6,
        messages: [{ role: 'user', content: `Name: ${name}\n\nAnswers:\n${answersToText(answers)}\n\nReturn JSON with exactly this shape:\n${PROFILE_SHAPE}` }],
      });
      return normalizeProfile(parseJSON(raw), base);
    },
    () => base,
  );
}

/**
 * The AI guesses the 5 bonus answers. It sees the personality profile and the 20 core
 * answers, but never the bonus answers themselves.
 */
export async function aiAnswers(
  name: string,
  profile: PersonalityProfile,
  coreAnswers: Answer[],
  questions: Question[],
): Promise<BrainResult<Answer[]>> {
  const base = engine.predictAnswers(profile, questions);
  return withFallback(
    async () => {
      const list = questions.map((q) => `- "${q.id}": ${q.prompt} Options: ${q.options.map((o) => `"${o}"`).join(', ')}`).join('\n');
      const raw = await complete({
        system: `You predict how a specific person answers multiple-choice questions, based on their personality profile
and their answers to other questions. Think about what exactly this person would pick. Reply with a single JSON object and nothing else.`,
        schema: answerSchema(questions),
        temperature: 0.3,
        messages: [
          {
            role: 'user',
            content: `${name}'s personality profile:\n${profileToText(profile)}\n\n${name}'s answers to other questions:\n${answersToText(coreAnswers)}\n\nNow predict these new questions. For each question, pick the option ${name} most likely chose. Copy the option text exactly.\n${list}\n\nReply with a JSON object mapping each question id to the chosen option.`,
          },
        ],
      });
      const answers = normalizeAnswers(parseJSON(raw), questions);
      // Fill anything the model skipped with the engine's prediction.
      return questions.map((q) => answers.find((a) => a.questionId === q.id) ?? base.find((a) => a.questionId === q.id)!);
    },
    () => base,
  );
}

/** A compatibility verdict for one player's result. The match % itself is exact (answers matched / total). */
export async function compatibilityInsight(name: string, score: RunScore, truth: Answer[]): Promise<BrainResult<Insight>> {
  const fallback = () => engine.writeInsight(name, score);
  return withFallback(
    async () => {
      const truthMap = new Map(truth.map((a) => [a.questionId, a.value]));
      const lines = score.run.guesses
        .map((g) => {
          const q = findQuestion(g.questionId);
          const real = truthMap.get(g.questionId);
          if (!q || !real) return '';
          return `- ${q.prompt} ${name}: "${real}". Guess: "${g.value}" ${real === g.value ? '✓' : '✗'}`;
        })
        .filter(Boolean)
        .join('\n');
      const who = score.run.isAI ? `an AI guessing ${name}'s 5 bonus answers from their personality profile` : `${name}'s friend ${score.run.playerName}`;
      const raw = await complete({
        system: `You write short, fun compatibility verdicts for a "how well do you know me" game. Be playful and specific:
mention a couple of the actual hits or misses. Reply with a single JSON object and nothing else.`,
        schema: INSIGHT_SCHEMA,
        temperature: 0.8,
        messages: [
          {
            role: 'user',
            content: `The guesser is ${who}. They guessed ${score.matched} of ${name}'s ${score.total} bonus answers (${score.percent}%).

${lines}

Reply with JSON: { "headline": "3-6 word verdict", "text": "2 sentences about how well they know ${name}" }`,
          },
        ],
      });
      const parsed = parseJSON<{ headline?: unknown; text?: unknown }>(raw);
      const text = typeof parsed.text === 'string' ? parsed.text.trim() : '';
      if (!text) throw new Error('empty insight');
      return { headline: typeof parsed.headline === 'string' && parsed.headline.trim() ? parsed.headline.trim() : tierFor(score.percent), text };
    },
    fallback,
  );
}
