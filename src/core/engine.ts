/**
 * The personality engine. Runs entirely in the browser with no AI API or key.
 *
 *  - buildProfile:   questionnaire answers → personality profile (traits, voice, archetype)
 *  - chatReply:      answers a question "as" the person, using their memories, traits and voice
 *  - predictSecrets: the replica's guesses for the secret round
 *  - compareAnswers: rough similarity between the replica's answer and the real one
 */
import { TRAIT_KEYS, TRAIT_META } from './questions';
import { verdictFor } from './scoring';
import type { AnsweredQuestion, ChatMessage, Guess, MatchResult, PersonalityProfile, Question, TraitKey } from './types';

type Vec = Partial<Record<TraitKey, number>>;

const STOP = new Set(
  'a an the and or but if then so to of in on at for with about is are was were be been am i im i\'m me my mine you your yours it its this that what which who whom would will do does did have has had not no yes just really very can could should how when where why as by from up out into over than too also like get got go going'.split(
    ' ',
  ),
);

export function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9'\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w));
}

function overlap(a: string, b: string): number {
  const A = new Set(words(a));
  const B = new Set(words(b));
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  return n / Math.min(A.size, B.size);
}

const get = (answers: AnsweredQuestion[], id: string) => answers.find((a) => a.question.id === id)?.value ?? '';

function computeTraits(answers: AnsweredQuestion[]): Record<TraitKey, number> {
  const sums: Record<string, number[]> = {};
  for (const { question: q, value } of answers) {
    if (q.kind !== 'scale' || !q.trait) continue;
    const n = Number(value);
    if (!(n >= 1 && n <= 5)) continue;
    const pct = ((n - 1) / 4) * 100;
    (sums[q.trait] ??= []).push(q.invert ? 100 - pct : pct);
  }
  return Object.fromEntries(
    TRAIT_KEYS.map((k) => [k, sums[k]?.length ? Math.round(sums[k].reduce((a, b) => a + b, 0) / sums[k].length) : 50]),
  ) as Record<TraitKey, number>;
}

interface Voice {
  lowercase: boolean;
  emoji: string[];
  exclaims: boolean;
  laughs: string | null;
}

const EMOJI_RE = /\p{Extended_Pictographic}/gu;

export function analyzeVoice(texts: string[]): Voice {
  const joined = texts.join(' ');
  const letters = joined.replace(/[^A-Za-z]/g, '');
  const sentenceStarts = texts.flatMap((t) => t.match(/(?:^|[.!?]\s+)([A-Za-z])/g) ?? []);
  const lowerStarts = sentenceStarts.filter((s) => /[a-z]$/.test(s)).length;
  const laugh = joined.match(/\b(lol|lmao|haha+|hehe|xd)\b/i);
  return {
    lowercase: letters.length > 0 && sentenceStarts.length > 0 && lowerStarts / sentenceStarts.length > 0.6,
    emoji: [...new Set(joined.match(EMOJI_RE) ?? [])].slice(0, 4),
    exclaims: (joined.match(/!/g) ?? []).length >= 2,
    laughs: laugh ? laugh[0].toLowerCase() : null,
  };
}

function firstSentence(text: string, max = 90): string {
  const s = text.split(/(?<=[.!?])\s/)[0] ?? text;
  return s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s;
}

const ARCHETYPE: Record<TraitKey, { hi: [string, string]; lo: [string, string] }> = {
  openness: { hi: ['Adventurous', 'Explorer'], lo: ['Steady', 'Traditionalist'] },
  conscientiousness: { hi: ['Organized', 'Planner'], lo: ['Spontaneous', 'Free Spirit'] },
  extraversion: { hi: ['Social', 'Party Starter'], lo: ['Quiet', 'Homebody'] },
  agreeableness: { hi: ['Gentle', 'Peacemaker'], lo: ['Blunt', 'Roast Master'] },
  steadiness: { hi: ['Chill', 'Zen Master'], lo: ['Anxious', 'Overthinker'] },
};

function archetypeFor(traits: Record<TraitKey, number>): string {
  const ranked = [...TRAIT_KEYS].sort((a, b) => Math.abs(traits[b] - 50) - Math.abs(traits[a] - 50));
  const [first, second] = ranked;
  const side = (k: TraitKey) => (traits[k] >= 50 ? ARCHETYPE[k].hi : ARCHETYPE[k].lo);
  return `The ${side(second)[0]} ${side(first)[1]}`;
}

const HUMOR_DESC: Record<string, string> = {
  'Dry and sarcastic': 'Deadpan and sarcastic, says the funniest things with a straight face.',
  'Absurd and random': 'Absurd and random, happiest when a joke makes no sense at all.',
  'Puns and wordplay': 'A shameless pun enthusiast who groans at their own jokes.',
  'Self-deprecating': 'Self-deprecating, always the first to laugh at themselves.',
  Wholesome: 'Wholesome and kind, funny without anyone getting hurt.',
};

const MENU_DESC: Record<string, string> = {
  'Order the same thing as always': 'knows what they like and sticks to it',
  'Ask the waiter what is best': 'happily trusts the experts',
  'Pick the weirdest thing on the menu': 'goes for the wildcard option',
  'Take 15 minutes and still regret it': 'agonises over choices, then second-guesses them',
};

export function buildProfile(name: string, answers: AnsweredQuestion[]): PersonalityProfile {
  const t = computeTraits(answers);
  const texts = answers.filter((a) => a.question.kind === 'text').map((a) => a.value);
  const voice = analyzeVoice(texts);

  const likes = [get(answers, 'vacation'), firstSentence(get(answers, 'food'), 40), firstSentence(get(answers, 'hour'), 40)].filter(Boolean);
  const dislikes = [
    t.conscientiousness >= 60 ? 'chaotic last-minute plans' : t.conscientiousness <= 40 ? 'rigid schedules' : '',
    t.extraversion <= 40 ? 'forced small talk' : t.extraversion >= 60 ? 'quiet weekends at home' : '',
    t.openness <= 40 ? 'unnecessary change' : t.openness >= 60 ? 'doing the same thing twice' : '',
    t.agreeableness >= 60 ? 'drama and mean jokes' : '',
  ].filter(Boolean);
  const values = [get(answers, 'matters'), ...get(answers, 'threewords').split(/[,\s/]+/).filter((w) => w.length > 2)]
    .filter(Boolean)
    .slice(0, 5);

  const gut = Number(get(answers, 'gut') || 3);
  const decisionStyle = `${gut >= 4 ? 'Weighs the pros and cons carefully' : gut <= 2 ? 'Trusts their gut' : 'Mixes instinct with a bit of analysis'} and ${MENU_DESC[get(answers, 'menu')] ?? 'takes it case by case'}.`;

  const quirks = [
    voice.lowercase ? 'mostly types in lowercase' : 'writes in full sentences',
    voice.emoji.length ? `uses emoji like ${voice.emoji.join(' ')}` : 'rarely uses emoji',
    voice.exclaims ? 'loves an exclamation mark!' : '',
    voice.laughs ? `says "${voice.laughs}" a lot` : '',
  ].filter(Boolean);

  const samplePhrases = [get(answers, 'cancel'), firstSentence(get(answers, 'unpopular')), firstSentence(get(answers, 'torn'))]
    .filter(Boolean)
    .slice(0, 4);

  const energy = t.extraversion >= 60 ? 'thrives around people' : t.extraversion <= 40 ? 'recharges best alone' : 'balances social time and alone time';
  const structure = t.conscientiousness >= 60 ? 'likes a plan' : t.conscientiousness <= 40 ? 'prefers to wing it' : 'plans just enough';
  const words3 = get(answers, 'threewords');

  return {
    archetype: archetypeFor(t),
    summary: `${name} ${energy} and ${structure}. ${words3 ? `Friends would call them ${words3}.` : ''} ${
      get(answers, 'hour') ? `Get them started on ${firstSentence(get(answers, 'hour'), 50).replace(/[.!?]$/, '')} and you'll be there a while.` : ''
    }`
      .replace(/\s+/g, ' ')
      .trim(),
    traits: TRAIT_KEYS.map((key) => ({ key, ...TRAIT_META[key], score: t[key] })),
    humorStyle: HUMOR_DESC[get(answers, 'humor')] ?? 'Hard to pin down.',
    decisionStyle,
    values,
    likes,
    dislikes,
    speechStyle: {
      tone: [voice.lowercase ? 'casual' : 'articulate', t.agreeableness >= 60 ? 'warm' : t.agreeableness <= 40 ? 'teasing' : 'easygoing'].join(', '),
      quirks,
      samplePhrases,
    },
  };
}

// ---------- chat ----------

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

const pick = <T,>(list: T[], seed: number): T => list[seed % list.length];

/** Apply the person's writing habits (lowercase, emoji, "lol") to a reply. */
export function styled(text: string, profile: PersonalityProfile, seed: number): string {
  const quirks = profile.speechStyle.quirks.join(' ');
  let out = text.trim();
  if (quirks.includes('lowercase')) out = out.toLowerCase();
  const laugh = quirks.match(/says "([^"]+)"/)?.[1];
  if (laugh && seed % 3 === 0) out += ` ${laugh}`;
  const emoji = quirks.match(/\p{Extended_Pictographic}/gu);
  if (emoji?.length && seed % 2 === 0) out += ` ${emoji[seed % emoji.length]}`;
  if (quirks.includes('exclamation') && seed % 4 === 1) out = out.replace(/[.]?$/, '!');
  return out;
}

/** Words that hint at a personality trait. dir +1 = high-trait people like it. */
const LEXICON: Record<string, [TraitKey, number]> = {};
const lex = (trait: TraitKey, dir: number, list: string) => list.split(' ').forEach((w) => (LEXICON[w] = [trait, dir]));
lex('extraversion', 1, 'party parties people crowd crowds club clubbing concert concerts festival festivals social karaoke dance dancing meet strangers loud group groups friends speech stage famous');
lex('extraversion', -1, 'alone home quiet book books read reading nap couch solo netflix cozy introvert sleep cat');
lex('conscientiousness', 1, 'plan plans planning schedule organized organised early list lists budget save saving gym routine deadline clean tidy calendar spreadsheet');
lex('conscientiousness', -1, 'spontaneous last-minute wing impulsive random yolo late procrastinate chaos chaotic mess messy');
lex('openness', 1, 'travel new try adventure weird exotic skydiving art explore different abroad space ocean bungee experiment strange unusual');
lex('openness', -1, 'same usual safe familiar normal classic plain vanilla traditional');
lex('agreeableness', 1, 'help kind forgive share volunteer nice hug charity donate apologize apologise compliment');
lex('agreeableness', -1, 'roast argue fight revenge prank debate win compete competitive petty');
lex('steadiness', 1, 'calm relax relaxed chill');
lex('steadiness', -1, 'worry worried stress stressed nervous anxious scared panic overthink horror haunted heights');

const REASON: Record<TraitKey, [hi: string[], lo: string[]]> = {
  extraversion: [["the more people the better", 'I need people around me'], ['I need my alone time', 'too many people drain me']],
  conscientiousness: [['I like having a plan', 'I would have it all scheduled'], ["where's the fun in planning", "I'd figure it out as I go"]],
  openness: [["I'm always up for something new", 'life is too short to play it safe'], ["why fix what isn't broken", 'I like what I like']],
  agreeableness: [["I'm way too nice for anything else", 'gotta look out for people'], ['someone has to keep it real', "I'm not here to be nice"]],
  steadiness: [['it always works out anyway', "I don't stress about stuff like that"], ['that would stress me out so much', "I'd overthink it for days"]],
};

const ACTION: Record<TraitKey, [hi: string, lo: string]> = {
  extraversion: ['turn it into a whole event and invite everyone', 'keep it low-key and tell basically no one'],
  conscientiousness: ['make a plan first, there would definitely be a spreadsheet', 'wing it completely and figure it out as I go'],
  openness: ['do something wild with it, life is short', 'keep things pretty normal honestly'],
  agreeableness: ['make sure the people I care about are sorted first', 'look out for number one, sorry not sorry'],
  steadiness: ['stay completely chill about it', 'panic a little, then actually deal with it'],
};

interface Ctx {
  name: string;
  profile: PersonalityProfile;
  answers: AnsweredQuestion[];
  traits: Record<TraitKey, number>;
  seed: number;
}

/** -1..1: how much this person leans towards the things in `text`, by trait. */
function lean(text: string, ctx: Ctx): { score: number; trait: TraitKey | null } {
  let score = 0;
  let strongest: { trait: TraitKey; w: number } | null = null;
  for (const w of text.toLowerCase().split(/[^a-z-]+/)) {
    const hit = LEXICON[w] ?? LEXICON[w.replace(/s$/, '')];
    if (!hit) continue;
    const [trait, dir] = hit;
    const contrib = (dir * (ctx.traits[trait] - 50)) / 50;
    score += contrib;
    if (!strongest || Math.abs(contrib) > strongest.w) strongest = { trait, w: Math.abs(contrib) };
  }
  // Likes and dislikes count too.
  for (const l of ctx.profile.likes) if (overlap(text, l) >= 0.5) score += 0.8;
  for (const d of ctx.profile.dislikes) if (overlap(text, d) >= 0.5) score -= 0.8;
  return { score: Math.max(-1, Math.min(1, score)), trait: strongest?.trait ?? null };
}

function reasonFor(trait: TraitKey, ctx: Ctx): string {
  const [hi, lo] = REASON[trait];
  return pick(ctx.traits[trait] >= 50 ? hi : lo, ctx.seed);
}

function strongestTraits(ctx: Ctx): TraitKey[] {
  return [...TRAIT_KEYS].sort((a, b) => Math.abs(ctx.traits[b] - 50) - Math.abs(ctx.traits[a] - 50));
}

function bestMemory(message: string, ctx: Ctx): { a: AnsweredQuestion; s: number } | null {
  let best: { a: AnsweredQuestion; s: number } | null = null;
  for (const a of ctx.answers) {
    const s = overlap(message, `${a.question.prompt} ${a.question.kind === 'text' ? a.value : ''}`);
    if (s > (best?.s ?? 0)) best = { a, s };
  }
  return best;
}

function fromMemory({ question: q, value }: AnsweredQuestion, ctx: Ctx): string {
  if (q.kind === 'text') return `${pick(['honestly? ', 'ok so ', '', 'easy: '], ctx.seed)}${value}`;
  if (q.kind === 'choice') return `${value}. ${pick(['not even close', "don't @ me", 'easy one', 'obviously'], ctx.seed)}`;
  const n = Number(value);
  const [lo, hi] = q.scale ?? ['', ''];
  return n >= 4 ? `definitely more "${hi.toLowerCase()}"` : n <= 2 ? `definitely more "${lo.toLowerCase()}"` : 'somewhere in the middle tbh';
}

function eitherOr(message: string, ctx: Ctx): string | null {
  const cleaned = message
    .replace(/[?!.]+$/g, '')
    .replace(/^(so|ok|okay|hey|quick question)[,:]?\s+/i, '')
    .replace(/^(would you rather|do you prefer|would you prefer|which do you prefer|which is better|what's better|whats better|pick one|choose)[:,]?\s*/i, '');
  const parts = cleaned.split(/,?\s+or\s+/i);
  if (parts.length < 2) return null;
  const a = parts[parts.length - 2].trim();
  const b = parts[parts.length - 1].trim();
  if (!a || !b) return null;
  const la = lean(a, ctx);
  const lb = lean(b, ctx);
  let choice = a;
  let why: TraitKey | null = la.trait;
  if (Math.abs(la.score - lb.score) < 0.05) choice = ctx.seed % 2 ? a : b;
  else if (lb.score > la.score) [choice, why] = [b, lb.trait];
  const reason = why ? reasonFor(why, ctx) : pick(['no hesitation', 'and I will not be explaining myself', "it's not even a question", 'gut says so'], ctx.seed);
  return `${choice}. ${reason}`;
}

function yesNo(message: string, ctx: Ctx): string {
  const { score, trait } = lean(message, ctx);
  if (score > 0.15) return `${pick(['oh absolutely', '100%', 'yes, obviously', 'honestly yeah'], ctx.seed)}. ${trait ? reasonFor(trait, ctx) : ''}`;
  if (score < -0.15) return `${pick(['nope', 'absolutely not', 'hard pass', 'not a chance'], ctx.seed)}. ${trait ? reasonFor(trait, ctx) : ''}`;
  const t = strongestTraits(ctx)[ctx.seed % 2];
  return `${pick(['hmm, depends on my mood', 'probably? ask me after coffee', 'maybe, but only if the vibe is right', 'ehh, I could be convinced'], ctx.seed)}. ${reasonFor(t, ctx)}`;
}

function whatWouldYouDo(ctx: Ctx): string {
  const [t1, t2] = strongestTraits(ctx);
  const act = (t: TraitKey) => ACTION[t][ctx.traits[t] >= 50 ? 0 : 1];
  return `${pick(['honestly? ', 'knowing me, ', 'ok realistically, ', ''], ctx.seed)}I'd ${act(t1)}. oh and ${act(t2)}`;
}

const NAMES: Record<string, string[]> = {
  'Puns and wordplay': ['Fin Diesel', 'Sir Swims-a-Lot', 'Bubbles McGee'],
  'Absurd and random': ['Gregory', 'Kevin from accounting', 'Spaghetti'],
  'Dry and sarcastic': ['Fish', 'Steve. just Steve', 'Lunch'],
  'Self-deprecating': ["something I'd forget in a week", 'Lucky, ironically', 'Goldie, I am not creative'],
  Wholesome: ['Sunny', 'Mochi', 'Little Bean'],
};

function nameSomething(ctx: Ctx): string {
  const humor = get(ctx.answers, 'humor');
  return `${pick(NAMES[humor] ?? ['Mochi', 'Gregory', 'Bubbles'], ctx.seed)}. ${pick(['obviously', 'no further questions', 'this is non-negotiable'], ctx.seed)}`;
}

function opinion(message: string, ctx: Ctx): string {
  const { score, trait } = lean(message, ctx);
  if (score > 0.15) return `love it. ${trait ? reasonFor(trait, ctx) : ''}`;
  if (score < -0.15) return `not a fan. ${trait ? reasonFor(trait, ctx) : ''}`;
  const hot = get(ctx.answers, 'unpopular');
  return hot
    ? `it's fine, not my hill to die on. my hill is: ${firstSentence(hot, 120)}`
    : `${pick(['no strong feelings', "it's whatever honestly", "I'm neutral, which is rare for me"], ctx.seed)}`;
}

function favorite(message: string, ctx: Ctx): string {
  if (/\b(food|eat|meal|snack|dish|dinner|lunch|breakfast)\b/i.test(message) && get(ctx.answers, 'food')) {
    return `${firstSentence(get(ctx.answers, 'food'), 120)} and I'll fight anyone on that`;
  }
  if (/\b(place|vacation|holiday|trip|travel|destination)\b/i.test(message) && get(ctx.answers, 'vacation')) {
    return `anything like a ${get(ctx.answers, 'vacation').toLowerCase()}`;
  }
  if (/\b(day|weekend|saturday)\b/i.test(message) && get(ctx.answers, 'saturday')) return get(ctx.answers, 'saturday');
  const like = ctx.profile.likes.length ? pick(ctx.profile.likes, ctx.seed) : '';
  return like
    ? `ooh hard one. ${pick(["can't pick just one, but", 'probably something to do with', 'gut answer:'], ctx.seed)} ${like.toLowerCase()}`
    : "too many to choose from, don't make me pick";
}

/** Reply to a message as the person's replica. */
export function chatReply(
  name: string,
  profile: PersonalityProfile,
  answers: AnsweredQuestion[],
  message: string,
  history: ChatMessage[] = [],
): string {
  const ctx: Ctx = {
    name,
    profile,
    answers,
    traits: Object.fromEntries(profile.traits.map((t) => [t.key, t.score])) as Record<TraitKey, number>,
    seed: hash(message) + history.length,
  };
  const m = message.toLowerCase().trim();
  const say = (text: string) => styled(text, profile, ctx.seed);

  if (!m) return say('…?');
  if (/^(hi|hey|hello|yo|sup|hiya|heyy+|what's up|whats up)\b/.test(m)) {
    return say(pick(['hey! what do you want to know?', "oh hi. it's me, basically", 'heyyy, ask me anything', 'yo! go on, test me'], ctx.seed));
  }
  if (/\b(are you|r u|you're|youre) (an? )?(ai|bot|robot|real|human|fake)\b/.test(m)) {
    return say(`yeah, I'm ${name}'s digital replica. close enough though, right?`);
  }
  if (/\b(joke|make me laugh|something funny)\b/.test(m) && get(answers, 'joke')) return say(get(answers, 'joke'));
  if (/\b(who are you|describe yourself|tell me about yourself|about you|what are you like)\b/.test(m)) {
    const w = get(answers, 'threewords');
    return say(`${w ? `people say I'm ${w}. ` : ''}apparently that makes me ${profile.archetype.toLowerCase()}`);
  }
  if (/\b(cancel|cancelled|canceled|bail|bailed|flake|flaked)\b/.test(m) && get(answers, 'cancel')) return say(get(answers, 'cancel'));

  const mem = bestMemory(message, ctx);
  if (mem && mem.s >= 0.5) return say(fromMemory(mem.a, ctx));

  if (/\bname (a|your|the|my)\b|\bwhat would you name\b|\bwhat would you call\b/.test(m)) return say(nameSomething(ctx));

  const either = /\bor\b/.test(m) ? eitherOr(message, ctx) : null;
  if (either) return say(either);
  if (/\bwhat (would|will|do|did) you do\b|\bwhat would you\b|\bhow would you\b|\bif you (won|had|could|were)\b/.test(m)) return say(whatWouldYouDo(ctx));
  if (/\b(favou?rite|go-to|go to|best)\b/.test(m)) return say(favorite(message, ctx));
  if (/\b(what do you think|thoughts on|opinion on|how do you feel about|do you like|do you hate|rate)\b/.test(m)) return say(opinion(message, ctx));
  if (/^(do|does|would|will|are|is|can|could|have|has|should|did|were|was)\b/.test(m)) return say(yesNo(message, ctx));
  if (/^why\b/.test(m)) {
    const v = profile.values[0];
    return say(v ? `because ${v.toLowerCase()} matters to me. simple as that` : "because that's just who I am");
  }
  if (mem && mem.s >= 0.25) return say(fromMemory(mem.a, ctx));

  const like = profile.likes.length ? pick(profile.likes, ctx.seed) : '';
  return say(
    pick(
      [
        `hmm, honestly no idea. ${reasonFor(strongestTraits(ctx)[0], ctx)} though`,
        like ? `can we talk about ${like.toLowerCase()} instead?` : 'good question, next question',
        `lol nice try, ask the real ${name}`,
      ],
      ctx.seed,
    ),
  );
}

// ---------- prediction game ----------

/** Trait hints per option, used to guess secret answers from the profile. */
const OPTION_HINTS: Record<string, Vec[]> = {
  s_pineapple: [{ openness: 1 }, { openness: -1 }, { agreeableness: 0.5, steadiness: -0.5 }, { steadiness: 1 }],
  s_100: [{ agreeableness: 1, conscientiousness: 0.5 }, { extraversion: 1 }, { conscientiousness: 1 }, { openness: 0.5, conscientiousness: -1 }],
  s_zombie: [{ extraversion: 1, conscientiousness: 0.5 }, { agreeableness: 1 }, { steadiness: -1 }, { conscientiousness: 1, extraversion: -0.5 }],
  s_morning: [{ conscientiousness: 1 }, { steadiness: 0.5 }, { openness: 1, conscientiousness: -0.5 }, { conscientiousness: -1 }],
  s_power: [{ openness: 0.5, extraversion: 0.5 }, { agreeableness: -0.5, openness: 0.5 }, { extraversion: -1 }, { openness: 1 }, { steadiness: 0.5 }],
  s_party: [{ extraversion: 1 }, { agreeableness: 0.5, extraversion: -0.5 }, { openness: 0.5, extraversion: -0.2 }, { extraversion: -1, conscientiousness: 0.5 }],
  s_job: [{ openness: 1 }, { openness: 0.7, extraversion: 0.3 }, { conscientiousness: 1, extraversion: 0.5 }, { agreeableness: 1 }, { conscientiousness: -1 }],
  s_lost: [{ steadiness: 0.5, conscientiousness: -0.3 }, { extraversion: 0.7, agreeableness: 0.3 }, { steadiness: 1, agreeableness: -0.3 }, { conscientiousness: 1, steadiness: -0.5 }],
};

export function predictSecrets(profile: PersonalityProfile, questions: Question[]): Guess[] {
  const t = Object.fromEntries(profile.traits.map((x) => [x.key, (x.score - 50) / 50])) as Record<TraitKey, number>;
  const toScale = (z: number) => String(Math.max(1, Math.min(5, Math.round(3 + z * 2))));
  return questions.flatMap((q): Guess[] => {
    if (q.id === 's_textback') return [{ questionId: q.id, value: toScale((t.extraversion + t.conscientiousness) / 2) }];
    if (q.id === 's_boardgame') return [{ questionId: q.id, value: toScale(-t.agreeableness) }];
    if (q.kind === 'scale') return [{ questionId: q.id, value: '3' }];
    const hints = OPTION_HINTS[q.id];
    if (!q.options?.length) return [];
    if (!hints) return [{ questionId: q.id, value: q.options[0] }];
    let bestI = 0;
    let bestS = -Infinity;
    q.options.forEach((_, i) => {
      const h = hints[i] ?? {};
      const s = (Object.keys(h) as TraitKey[]).reduce((acc, k) => acc + (h[k] ?? 0) * t[k], 0);
      if (s > bestS) [bestS, bestI] = [s, i];
    });
    return [{ questionId: q.id, value: q.options[bestI] }];
  });
}

// ---------- comparing answers ----------

/** Automatic similarity between the replica's answer and the real one (0..100). */
export function similarity(replicaAnswer: string, realAnswer: string): number {
  const a = replicaAnswer.trim().toLowerCase();
  const b = realAnswer.trim().toLowerCase();
  if (!a || !b) return 0;
  if (a === b) return 100;
  const o = overlap(a, b);
  const yes = /\b(yes|yeah|yep|definitely|absolutely|love|sure|100%)\b/;
  const no = /\b(no|nope|never|hate|nah|not a chance|hard pass)\b/;
  const clash = (yes.test(a) && no.test(b)) || (no.test(a) && yes.test(b));
  const agree = (yes.test(a) && yes.test(b)) || (no.test(a) && no.test(b));
  const raw = o * 110 + (agree ? 30 : 0) + 5;
  return Math.round(Math.min(100, raw) * (clash ? 0.4 : 1));
}

/** Build a match result. `score` defaults to the automatic estimate. */
export function compareAnswers(replicaAnswer: string, realAnswer: string, score?: number): MatchResult {
  const autoScore = similarity(replicaAnswer, realAnswer);
  const final = score ?? autoScore;
  return { score: final, verdict: verdictFor(final), autoScore };
}
