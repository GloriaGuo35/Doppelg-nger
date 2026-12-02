import type { Answer, AnsweredQuestion, Question, Trait, TraitKey } from './types';

/**
 * Core questionnaire: these answers are what the AI uses to build the persona.
 * The mix matters: scales give measurable traits, choices give preferences,
 * and free-text answers give the replica your *voice*.
 */
export const CORE_QUESTIONS: Question[] = [
  // Preferences
  {
    id: 'recharge',
    category: 'preferences',
    kind: 'scale',
    prompt: 'After a long week, the ideal way to recharge is…',
    scale: ['Alone on the couch, total silence', 'Out with as many people as possible'],
    trait: 'extraversion',
  },
  {
    id: 'vacation',
    category: 'preferences',
    kind: 'choice',
    prompt: 'Pick a vacation.',
    options: [
      'Remote cabin with a stack of books',
      'City trip packed with museums and food',
      'Beach, doing absolutely nothing',
      'Backpacking with no fixed plan',
    ],
  },
  {
    id: 'saturday',
    category: 'preferences',
    kind: 'text',
    prompt: 'Describe your perfect Saturday in a couple of sentences.',
    placeholder: 'Sleep in, then…',
  },
  {
    id: 'food',
    category: 'preferences',
    kind: 'text',
    prompt: "What's a food you'd defend to the death?",
    placeholder: 'And why is everyone else wrong about it?',
  },

  // Decision-making
  {
    id: 'gut',
    category: 'decisions',
    kind: 'scale',
    prompt: 'When I make a big decision I go with…',
    scale: ['Pure gut feeling', 'A spreadsheet of pros and cons'],
    trait: 'conscientiousness',
  },
  {
    id: 'menu',
    category: 'decisions',
    kind: 'choice',
    prompt: "You're at a restaurant with a huge menu. You…",
    options: [
      'Order the same thing as always',
      'Ask the waiter what is best',
      'Pick the weirdest thing on the menu',
      'Take 15 minutes and still regret it',
    ],
  },
  {
    id: 'plans',
    category: 'decisions',
    kind: 'scale',
    prompt: 'My weekend plans are usually…',
    scale: ['Decided Friday at 11pm', 'In my calendar a month ago'],
    trait: 'conscientiousness',
  },
  {
    id: 'torn',
    category: 'decisions',
    kind: 'text',
    prompt: "How do you decide when you're torn between two options?",
    placeholder: 'Coin flip? Ask your mom? Overthink for a week?',
  },

  // Humor
  {
    id: 'humor',
    category: 'humor',
    kind: 'choice',
    prompt: 'Your sense of humor is mostly…',
    options: ['Dry and sarcastic', 'Absurd and random', 'Puns and wordplay', 'Self-deprecating', 'Wholesome'],
  },
  {
    id: 'joke',
    category: 'humor',
    kind: 'text',
    prompt: 'Tell a joke (or describe a meme) that genuinely makes you laugh.',
  },
  {
    id: 'cancel',
    category: 'humor',
    kind: 'text',
    prompt: 'A friend cancels plans 10 minutes before. Type the exact text you would send back.',
    placeholder: 'Type it exactly how you would, emojis and all',
  },
  {
    id: 'roast',
    category: 'humor',
    kind: 'scale',
    prompt: 'Roasting my friends is…',
    scale: ["Mean, I don't do it", 'My love language'],
    trait: 'agreeableness',
    invert: true,
  },

  // Opinions
  {
    id: 'unpopular',
    category: 'opinions',
    kind: 'text',
    prompt: "What's an unpopular opinion you hold?",
  },
  {
    id: 'change',
    category: 'opinions',
    kind: 'scale',
    prompt: 'Change is…',
    scale: ['Stressful, keep things as they are', 'Exciting, shake it all up'],
    trait: 'openness',
  },
  {
    id: 'hour',
    category: 'opinions',
    kind: 'text',
    prompt: 'What could you talk about for an hour without preparing?',
  },

  // Values
  {
    id: 'matters',
    category: 'values',
    kind: 'choice',
    prompt: 'Which matters most to you?',
    options: ['Freedom', 'Loyalty', 'Achievement', 'Kindness', 'Curiosity'],
  },
  {
    id: 'upset',
    category: 'values',
    kind: 'scale',
    prompt: "When someone's upset, my first instinct is to…",
    scale: ['Fix the problem', 'Just listen and support'],
    trait: 'agreeableness',
  },
  {
    id: 'worry',
    category: 'values',
    kind: 'scale',
    prompt: 'How often do you worry about things?',
    scale: ['Rarely, it will work out', 'Constantly'],
    trait: 'steadiness',
    invert: true,
  },
  {
    id: 'threewords',
    category: 'values',
    kind: 'text',
    prompt: 'Three words your friends would use to describe you.',
  },
  {
    id: 'extra',
    category: 'values',
    kind: 'text',
    prompt: 'Anything else your replica should know? Catchphrases, pet peeves, current obsessions.',
    optional: true,
  },
];

/**
 * The secret round. You answer these, but they are NOT given to the AI.
 * Friends try to guess your answers, and the AI replica guesses too, using only
 * your profile. That keeps the comparison fair.
 */
export const SECRET_QUESTIONS: Question[] = [
  {
    id: 's_pineapple',
    category: 'secret',
    kind: 'choice',
    prompt: 'Pineapple on pizza?',
    options: ['Absolutely yes', 'Absolutely not', "Only when nobody's watching", "Don't care, it's food"],
  },
  {
    id: 's_100',
    category: 'secret',
    kind: 'choice',
    prompt: 'You find $100 on the street. You…',
    options: ['Try to find the owner', 'Treat your friends', 'Save it', 'Spend it on something ridiculous'],
  },
  {
    id: 's_zombie',
    category: 'secret',
    kind: 'choice',
    prompt: 'Zombie apocalypse. Your role is…',
    options: ['The leader', 'The medic', 'First to go', 'The one with the secret bunker'],
  },
  {
    id: 's_textback',
    category: 'secret',
    kind: 'scale',
    prompt: 'How likely are you to text back within 5 minutes?',
    scale: ['Days later, if ever', 'Instantly, every time'],
  },
  {
    id: 's_morning',
    category: 'secret',
    kind: 'choice',
    prompt: 'Morning person or night owl?',
    options: ['Up at sunrise', 'Functional by 10am', 'Peak brain at midnight', 'Sleep is a social construct'],
  },
  {
    id: 's_power',
    category: 'secret',
    kind: 'choice',
    prompt: 'Pick a superpower.',
    options: ['Teleportation', 'Reading minds', 'Invisibility', 'Time travel', 'Flying'],
  },
  {
    id: 's_party',
    category: 'secret',
    kind: 'choice',
    prompt: 'At a party you are…',
    options: ['Controlling the music', 'In the kitchen with the dog', 'Deep conversation in a corner', 'Leaving at 9pm'],
  },
  {
    id: 's_boardgame',
    category: 'secret',
    kind: 'scale',
    prompt: 'How competitive are you at board games?',
    scale: ['Just here for the snacks', 'Friendships have ended'],
  },
  {
    id: 's_job',
    category: 'secret',
    kind: 'choice',
    prompt: "Dream job if money didn't matter:",
    options: ['Artist or creator', 'Explorer or traveler', 'Founder or CEO', 'Teacher or helper', 'Professional napper'],
  },
  {
    id: 's_lost',
    category: 'secret',
    kind: 'choice',
    prompt: "You're lost while driving. You…",
    options: ['Trust the GPS blindly', 'Ask someone for directions', 'Pretend you meant to go this way', 'Turn around immediately'],
  },
];

export const ALL_QUESTIONS = [...CORE_QUESTIONS, ...SECRET_QUESTIONS];

export function findQuestion(id: string): Question | undefined {
  return ALL_QUESTIONS.find((q) => q.id === id);
}

/** Attach question text to raw answers, dropping blanks and unknown ids. */
export function withQuestions(answers: Answer[]): AnsweredQuestion[] {
  return answers.flatMap((a) => {
    const question = findQuestion(a.questionId);
    return question && a.value.trim() ? [{ question, value: a.value.trim() }] : [];
  });
}

/** Suggested questions for "Ask & Verify" / "Twin test". */
export const SUGGESTED_PROBES = [
  'What would you do if you won the lottery tomorrow?',
  "What's the worst movie you secretly love?",
  'You have a free afternoon and no phone. What do you do?',
  'What would you name a pet goldfish?',
  "What's your go-to karaoke song?",
  'Describe your dream house in one sentence.',
  'Would you rather fight one horse-sized duck or 100 duck-sized horses?',
  "What's the first thing you'd do as president?",
];

export const TRAIT_META: Record<TraitKey, Omit<Trait, 'score' | 'key'>> = {
  openness: { label: 'Openness', low: 'Grounded', high: 'Adventurous' },
  conscientiousness: { label: 'Structure', low: 'Spontaneous', high: 'Planner' },
  extraversion: { label: 'Social energy', low: 'Introvert', high: 'Extrovert' },
  agreeableness: { label: 'Warmth', low: 'Blunt', high: 'Gentle' },
  steadiness: { label: 'Steadiness', low: 'Worrier', high: 'Unbothered' },
};

export const TRAIT_KEYS = Object.keys(TRAIT_META) as TraitKey[];

export const CATEGORY_LABEL: Record<string, string> = {
  preferences: 'Preferences',
  decisions: 'Decision-making',
  humor: 'Humor',
  opinions: 'Opinions',
  values: 'Values',
  secret: 'Secret round',
};
