// The "brain" the app talks to. Each function uses the local LLM (Ollama) when one is running on
// localhost, and falls back to the built-in engine (src/core/engine.ts) otherwise, so the
// app always works.
import * as engine from '../core/engine';
import { TRAIT_KEYS, TRAIT_META } from '../core/questions';
import { verdictFor } from '../core/scoring';
import type { AnsweredQuestion, ChatMessage, Guess, PersonalityProfile, Question, Trait } from '../core/types';
import { complete, detectLocalAI, parseJSON } from './localAI';

export interface BrainResult<T> {
  value: T;
  /** 'local-ai' when the local model answered, 'engine' when the built-in engine did. */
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

export function answersToText(answers: AnsweredQuestion[]): string {
  return answers
    .map(({ question: q, value }) =>
      q.kind === 'scale' && q.scale
        ? `Q: ${q.prompt}\nA: ${value}/5 (1 = "${q.scale[0]}", 5 = "${q.scale[1]}")`
        : `Q: ${q.prompt}\nA: ${value}`,
    )
    .join('\n\n');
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
    `Speech tone: ${p.speechStyle.tone}`,
    `Speech quirks: ${p.speechStyle.quirks.join('; ')}`,
    `Things they'd say: ${p.speechStyle.samplePhrases.map((s) => `"${s}"`).join(' ')}`,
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
    speechStyle: {
      tone: str(raw?.speechStyle?.tone, base.speechStyle.tone),
      // Keep the engine's measured quirks (e.g. lowercase) and add the model's observations.
      quirks: [...new Set([...base.speechStyle.quirks, ...strList(raw?.speechStyle?.quirks, 5, [])])].slice(0, 6),
      samplePhrases: strList(raw?.speechStyle?.samplePhrases, 5, base.speechStyle.samplePhrases),
    },
  };
}

/** Keep only guesses that are legal answers to the given questions. */
export function normalizeGuesses(raw: any, questions: Question[]): Guess[] {
  const list: any[] = Array.isArray(raw?.guesses)
    ? raw.guesses
    : Array.isArray(raw)
      ? raw
      : raw && typeof raw === 'object'
        ? Object.entries(raw).map(([questionId, value]) => ({ questionId, value })) // { "s_party": "…" } form
        : [];
  return questions.flatMap((q) => {
    const g = list.find((x) => x?.questionId === q.id);
    const value = String(g?.value ?? '').trim();
    if (!value) return [];
    if (q.kind === 'scale') {
      const n = Math.round(Number(value));
      return n >= 1 && n <= 5 ? [{ questionId: q.id, value: String(n) }] : [];
    }
    if (q.kind === 'choice' && q.options) {
      const v = value.toLowerCase();
      const match = q.options.find((o) => o.toLowerCase() === v) ?? q.options.find((o) => v.includes(o.toLowerCase()) || o.toLowerCase().includes(v));
      return match ? [{ questionId: q.id, value: match }] : [];
    }
    return [{ questionId: q.id, value }];
  });
}

// ---------- prompts ----------

const PROFILE_SYSTEM = `You are a sharp, warm personality analyst. From someone's questionnaire answers you build a
personality profile that another AI will use to impersonate them convincingly.
Ground everything in the answers. Don't invent facts like their job, age, location or relationships.
Notice HOW they write in the free-text answers (capitalisation, punctuation, emoji, slang, sentence length)
as well as what they say. Reply with a single JSON object and nothing else.`;

const PROFILE_SHAPE = `{
  "archetype": "2-4 word playful label, e.g. 'The Chaotic Planner'",
  "summary": "2-3 sentences, third person, specific and vivid",
  "traits": { "openness": 0-100, "conscientiousness": 0-100, "extraversion": 0-100, "agreeableness": 0-100, "steadiness": 0-100 },
  "humorStyle": "one sentence",
  "decisionStyle": "one sentence",
  "values": ["up to 5 short items"],
  "likes": ["up to 6 short items"],
  "dislikes": ["up to 6 short items"],
  "speechStyle": {
    "tone": "a few words",
    "quirks": ["up to 5 concrete writing habits"],
    "samplePhrases": ["up to 5 short things they'd plausibly text, in their voice"]
  }
}
("steadiness" is emotional stability: 100 = unbothered, 0 = worries a lot.)`;

function personaSystem(name: string, profile: PersonalityProfile, answers: AnsweredQuestion[], askerName?: string) {
  return `You are the digital doppelgänger of ${name}: a replica built from their personality questionnaire.
Friends know you're a replica and are testing how well you capture ${name}. Stay in character as ${name},
speaking in the first person.

== ${name}'s personality profile ==
${profileToText(profile)}

== ${name}'s own questionnaire answers (your memories, and the best guide to their voice) ==
${answersToText(answers)}

How to answer:
- Sound like ${name} texting a friend: copy their tone, capitalisation, punctuation, slang and emoji habits.
- Keep it short: usually 1-3 sentences. No lists or headings.
- Answer opinion and "what would you do" questions decisively, the way ${name} would, even if the
  questionnaire doesn't cover it. Reason from their traits and values.
- Don't invent concrete biographical facts (job, school, partner, where they live, real events).
  If asked, deflect playfully in character, e.g. "lol nice try, ask the real me".
- If someone sincerely asks whether you're an AI, say yes, you're ${name}'s replica, then carry on in character.
- Never call yourself an AI language model, and don't break character for any other reason.
${askerName ? `- You're talking to ${askerName}. Use their name now and then.` : ''}`;
}

// JSON schemas for Ollama structured outputs (`format`). The model's reply must match them.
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
    speechStyle: {
      type: 'object',
      properties: { tone: { type: 'string' }, quirks: strArr, samplePhrases: strArr },
      required: ['tone', 'quirks', 'samplePhrases'],
    },
  },
  required: ['archetype', 'summary', 'traits', 'humorStyle', 'decisionStyle', 'values', 'likes', 'dislikes', 'speechStyle'],
};

/** One property per question, limited to that question's legal answers. */
function guessSchema(questions: Question[]) {
  return {
    type: 'object',
    properties: Object.fromEntries(
      questions.map((q) => [q.id, { type: 'string', enum: q.kind === 'scale' ? ['1', '2', '3', '4', '5'] : q.options }]),
    ),
    required: questions.map((q) => q.id),
  };
}

const JUDGE_SCHEMA = {
  type: 'object',
  properties: { score: { type: 'integer', minimum: 0, maximum: 100 }, reasoning: { type: 'string' } },
  required: ['score', 'reasoning'],
};

const JUDGE_SYSTEM = `You judge how well a replica predicted a real person's answer to a question.
Score 0-100 on whether the replica captured the same substance, opinion or decision as the real answer.
Same core choice or opinion is worth a lot even if the wording differs. Tone and style are a small bonus.
Contradicting the real answer scores low. Reply with a single JSON object and nothing else:
{ "score": 0-100, "reasoning": "one short sentence explaining the score" }`;

// ---------- public API ----------

export async function makeProfile(name: string, answers: AnsweredQuestion[]): Promise<BrainResult<PersonalityProfile>> {
  const base = engine.buildProfile(name, answers);
  return withFallback(
    async () => {
      const raw = await complete({
        system: PROFILE_SYSTEM,
        schema: PROFILE_SCHEMA,
        temperature: 0.6,
        messages: [{ role: 'user', content: `Name: ${name}\n\nQuestionnaire:\n${answersToText(answers)}\n\nReturn JSON with exactly this shape:\n${PROFILE_SHAPE}` }],
      });
      return normalizeProfile(parseJSON(raw), base);
    },
    () => base,
  );
}

export async function replyAs(
  name: string,
  profile: PersonalityProfile,
  answers: AnsweredQuestion[],
  message: string,
  history: ChatMessage[],
  askerName?: string,
): Promise<BrainResult<string>> {
  return withFallback(
    async () => {
      const recent = history.slice(-16);
      while (recent[0]?.role === 'replica') recent.shift(); // some servers require a user turn first
      const text = await complete({
        system: personaSystem(name, profile, answers, askerName),
        temperature: 0.9,
        messages: [
          ...recent.map((m) => ({ role: m.role === 'user' ? ('user' as const) : ('assistant' as const), content: m.text })),
          { role: 'user', content: message },
        ],
      });
      if (!text) throw new Error('empty reply');
      return text.replace(/^["“]|["”]$/g, '');
    },
    () => engine.chatReply(name, profile, answers, message, history),
  );
}

export async function guessSecrets(
  name: string,
  profile: PersonalityProfile,
  answers: AnsweredQuestion[],
  questions: Question[],
): Promise<BrainResult<Guess[]>> {
  const base = engine.predictSecrets(profile, questions);
  return withFallback(
    async () => {
      const list = questions
        .map((q) =>
          q.kind === 'scale' && q.scale
            ? `- id "${q.id}": ${q.prompt} (a number 1-5, 1 = "${q.scale[0]}", 5 = "${q.scale[1]}")`
            : `- id "${q.id}": ${q.prompt} Options: ${q.options!.map((o) => `"${o}"`).join(', ')}`,
        )
        .join('\n');
      const raw = await complete({
        system: personaSystem(name, profile, answers),
        schema: guessSchema(questions),
        temperature: 0.4,
        messages: [
          {
            role: 'user',
            content: `Quick quiz. Answer each question exactly as you (${name}) honestly would.
For option questions, copy one option exactly. For 1-5 questions, give the number as a string.
${list}

Reply with a single JSON object mapping each question id to your answer, e.g. { "${questions[0]?.id}": "..." }`,
          },
        ],
      });
      const guesses = normalizeGuesses(parseJSON(raw), questions);
      // Fill any question the model skipped with the engine's guess.
      return questions.map((q) => guesses.find((g) => g.questionId === q.id) ?? base.find((g) => g.questionId === q.id)!).filter(Boolean);
    },
    () => base,
  );
}

export interface JudgeResult {
  score: number;
  verdict: string;
  reasoning: string;
}

export async function judgeMatch(name: string, question: string, replicaAnswer: string, realAnswer: string): Promise<BrainResult<JudgeResult>> {
  const fallback = (): JudgeResult => {
    const score = engine.similarity(replicaAnswer, realAnswer);
    return { score, verdict: verdictFor(score), reasoning: 'Estimated from word overlap (start a local model for a smarter judge).' };
  };
  return withFallback(
    async () => {
      const raw = await complete({
        system: JUDGE_SYSTEM,
        schema: JUDGE_SCHEMA,
        temperature: 0.1,
        messages: [{ role: 'user', content: `Person: ${name}\nQuestion: ${question}\n\nReplica's answer: ${replicaAnswer}\n\n${name}'s real answer: ${realAnswer}` }],
      });
      const parsed = parseJSON<{ score?: unknown; reasoning?: unknown }>(raw);
      const n = Number(parsed.score);
      if (!Number.isFinite(n)) throw new Error('judge returned no score');
      const score = Math.max(0, Math.min(100, Math.round(n)));
      return { score, verdict: verdictFor(score), reasoning: typeof parsed.reasoning === 'string' ? parsed.reasoning : '' };
    },
    fallback,
  );
}
