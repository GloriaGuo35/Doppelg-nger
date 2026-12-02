const q = ([id, category, prompt, opts]) => ({
  id,
  category,
  prompt,
  options: opts.map(([o]) => o),
  hints: opts.map(([, h]) => h),
});

/**
 * Round 1: 20 questions about you. These build your personality profile.
 * Trait hints: O = openness, C = conscientiousness (structure), E = extraversion,
 * A = agreeableness (warmth), S = steadiness (calm).
 */
export const CORE_QUESTIONS = [
  // Preferences
  [
    'recharge',
    'preferences',
    'After a long week, the ideal way to recharge is…',
    [
      ['Alone on the couch, total silence', { extraversion: -1 }],
      ['Dinner with a couple of close friends', { extraversion: 0.3, agreeableness: 0.3 }],
      ['Out with as many people as possible', { extraversion: 1 }],
      ['Trying something new, like a class or a hike', { openness: 1 }],
    ],
  ],
  [
    'vacation',
    'preferences',
    'Pick a vacation.',
    [
      ['Remote cabin with a stack of books', { extraversion: -1 }],
      ['City trip packed with museums and food', { openness: 0.6, conscientiousness: 0.4 }],
      ['Beach, doing absolutely nothing', { steadiness: 0.8, conscientiousness: -0.3 }],
      ['Backpacking with no fixed plan', { openness: 1, conscientiousness: -1 }],
    ],
  ],
  [
    'saturday',
    'preferences',
    'Your perfect Saturday starts with…',
    [
      ['Sleeping in until noon', { conscientiousness: -0.7, steadiness: 0.5 }],
      ['An early workout', { conscientiousness: 1 }],
      ['Brunch with friends', { extraversion: 1 }],
      ['A long walk with a podcast', { extraversion: -0.5, openness: 0.4 }],
    ],
  ],
  [
    'food',
    'preferences',
    'Your ultimate comfort food is…',
    [
      ['Pizza', { steadiness: 0.4 }],
      ['Sushi', { openness: 0.6 }],
      ['Tacos', { extraversion: 0.5 }],
      ['Home cooking from family', { agreeableness: 0.7, openness: -0.3 }],
    ],
  ],

  // Decision-making
  [
    'gut',
    'decisions',
    'When you make a big decision, you…',
    [
      ['Go with your gut', { conscientiousness: -1 }],
      ['Make a pros and cons list', { conscientiousness: 1 }],
      ['Ask everyone you know', { extraversion: 0.7, steadiness: -0.3 }],
      ['Sleep on it for a week', { steadiness: -0.7, conscientiousness: 0.3 }],
    ],
  ],
  [
    'menu',
    'decisions',
    "You're at a restaurant with a huge menu. You…",
    [
      ['Order the same thing as always', { openness: -1, conscientiousness: 0.3 }],
      ['Ask the waiter what is best', { agreeableness: 0.5, extraversion: 0.3 }],
      ['Pick the weirdest thing on the menu', { openness: 1 }],
      ['Take 15 minutes and still regret it', { steadiness: -1 }],
    ],
  ],
  [
    'plans',
    'decisions',
    'Your weekend plans are usually…',
    [
      ['Decided Friday at 11pm', { conscientiousness: -1 }],
      ['In my calendar a month ago', { conscientiousness: 1 }],
      ['Whatever my friends are doing', { extraversion: 0.5, agreeableness: 0.5 }],
      ['Nonexistent, and I like it that way', { extraversion: -1, steadiness: 0.5 }],
    ],
  ],
  [
    'torn',
    'decisions',
    'Torn between two options, you…',
    [
      ['Flip a coin', { conscientiousness: -1, steadiness: 0.5 }],
      ['Research for hours', { conscientiousness: 1, steadiness: -0.3 }],
      ['Pick whatever feels most exciting', { openness: 1 }],
      ['Pick the safe option', { openness: -1 }],
    ],
  ],

  // Humor
  [
    'humor',
    'humor',
    'Your sense of humor is mostly…',
    [
      ['Dry and sarcastic', { agreeableness: -0.7 }],
      ['Absurd and random', { openness: 1 }],
      ['Puns and wordplay', { conscientiousness: 0.3, agreeableness: 0.3 }],
      ['Self-deprecating', { steadiness: -0.5, agreeableness: 0.5 }],
    ],
  ],
  [
    'laugh',
    'humor',
    'What makes you laugh the hardest?',
    [
      ['Animals doing dumb things', { agreeableness: 0.6 }],
      ['Dark humor', { agreeableness: -1 }],
      ['Clever one-liners', { openness: 0.6 }],
      ['Friends embarrassing themselves', { extraversion: 0.7 }],
    ],
  ],
  [
    'cancel',
    'humor',
    'A friend cancels plans 10 minutes before. You reply…',
    [
      ['"No worries! Next time 💛"', { agreeableness: 1 }],
      ['"wow. ok. 🙃"', { agreeableness: -0.7 }],
      ['"omg thank god, I was about to cancel too"', { extraversion: -1 }],
      ['"You owe me dinner."', { extraversion: 0.5, agreeableness: -0.3 }],
    ],
  ],
  [
    'roast',
    'humor',
    'Roasting your friends is…',
    [
      ["Mean, I don't do it", { agreeableness: 1 }],
      ['Fine in small doses', { agreeableness: 0.3 }],
      ['My love language', { agreeableness: -1, extraversion: 0.5 }],
      ['Only if they start it', { steadiness: 0.4 }],
    ],
  ],

  // Opinions
  [
    'hottake',
    'opinions',
    'Which hot take do you agree with most?',
    [
      ['Breakfast food is overrated', { openness: 0.5 }],
      ['Movies are better than the books', { openness: -0.5, extraversion: 0.3 }],
      ['Texting is better than calling', { extraversion: -1 }],
      ['Mornings are the best part of the day', { conscientiousness: 1 }],
    ],
  ],
  [
    'change',
    'opinions',
    'Change is…',
    [
      ['Stressful, keep things as they are', { openness: -1, steadiness: -0.5 }],
      ["Fine, as long as it's planned", { conscientiousness: 1 }],
      ['Exciting, shake it all up', { openness: 1 }],
      ['Whatever, I adapt', { steadiness: 1 }],
    ],
  ],
  [
    'hour',
    'opinions',
    'You could talk for an hour about…',
    [
      ['Movies and TV shows', { openness: 0.3, extraversion: -0.3 }],
      ['Science or history', { openness: 0.7, conscientiousness: 0.3 }],
      ['People and gossip', { extraversion: 1 }],
      ['Food and where to eat', { steadiness: 0.4 }],
    ],
  ],
  [
    'social',
    'opinions',
    'Social media is…',
    [
      ['Basically where I live', { extraversion: 1 }],
      ['A guilty pleasure', { steadiness: -0.3 }],
      ['Mostly for memes', { openness: 0.4 }],
      ['Something I avoid', { extraversion: -1, conscientiousness: 0.5 }],
    ],
  ],

  // Values
  [
    'matters',
    'values',
    'Which matters most to you?',
    [
      ['Freedom', { openness: 0.7, conscientiousness: -0.5 }],
      ['Loyalty', { agreeableness: 0.7 }],
      ['Achievement', { conscientiousness: 1 }],
      ['Kindness', { agreeableness: 1 }],
    ],
  ],
  [
    'upset',
    'values',
    "When someone's upset, your first instinct is to…",
    [
      ['Try to fix the problem', { conscientiousness: 0.7, agreeableness: -0.3 }],
      ['Just listen', { agreeableness: 1 }],
      ['Make them laugh', { extraversion: 0.7 }],
      ['Give them space', { extraversion: -0.7 }],
    ],
  ],
  [
    'worry',
    'values',
    'How often do you worry about things?',
    [
      ['Rarely, it will work out', { steadiness: 1 }],
      ['Only about the big stuff', { steadiness: 0.3 }],
      ['Pretty often', { steadiness: -0.5 }],
      ['Constantly', { steadiness: -1 }],
    ],
  ],
  [
    'friends',
    'values',
    'Your friends would describe you as…',
    [
      ['The funny one', { extraversion: 0.7 }],
      ['The reliable one', { conscientiousness: 1, agreeableness: 0.3 }],
      ['The wild card', { openness: 1, conscientiousness: -0.7 }],
      ['The listener', { agreeableness: 1, extraversion: -0.5 }],
    ],
  ],
].map(q);

/** Round 2: 5 bonus questions. These are not used to build the profile. */
export const BONUS_QUESTIONS = [
  [
    'b_pineapple',
    'bonus',
    'Pineapple on pizza?',
    [
      ['Absolutely yes', { openness: 1 }],
      ['Absolutely not', { openness: -1 }],
      ["Only when nobody's watching", { agreeableness: 0.5, steadiness: -0.5 }],
      ["Don't care, it's food", { steadiness: 1 }],
    ],
  ],
  [
    'b_100',
    'bonus',
    'You find $100 on the street. You…',
    [
      ['Try to find the owner', { agreeableness: 1, conscientiousness: 0.5 }],
      ['Treat your friends', { extraversion: 1 }],
      ['Save it', { conscientiousness: 1 }],
      ['Spend it on something ridiculous', { openness: 0.5, conscientiousness: -1 }],
    ],
  ],
  [
    'b_zombie',
    'bonus',
    'Zombie apocalypse. Your role is…',
    [
      ['The leader', { extraversion: 1, conscientiousness: 0.5 }],
      ['The medic', { agreeableness: 1 }],
      ['First to go', { steadiness: -1 }],
      ['The one with the secret bunker', { conscientiousness: 1, extraversion: -0.5 }],
    ],
  ],
  [
    'b_party',
    'bonus',
    'At a party you are…',
    [
      ['Controlling the music', { extraversion: 1 }],
      ['In the kitchen with the dog', { agreeableness: 0.5, extraversion: -0.5 }],
      ['Deep in conversation in a corner', { openness: 0.5, extraversion: -0.2 }],
      ['Leaving at 9pm', { extraversion: -1, conscientiousness: 0.5 }],
    ],
  ],
  [
    'b_lost',
    'bonus',
    "You're lost while driving. You…",
    [
      ['Trust the GPS blindly', { steadiness: 0.5, conscientiousness: -0.3 }],
      ['Ask someone for directions', { extraversion: 0.7, agreeableness: 0.3 }],
      ['Pretend you meant to go this way', { steadiness: 1, agreeableness: -0.3 }],
      ['Turn around immediately', { conscientiousness: 1, steadiness: -0.5 }],
    ],
  ],
].map(q);

/** Everything a friend answers: the exact same 25 questions. */
export const ALL_QUESTIONS = [...CORE_QUESTIONS, ...BONUS_QUESTIONS];

export function findQuestion(id) {
  return ALL_QUESTIONS.find((x) => x.id === id);
}

export const TRAIT_META = {
  openness: { label: 'Openness', low: 'Grounded', high: 'Adventurous' },
  conscientiousness: { label: 'Structure', low: 'Spontaneous', high: 'Planner' },
  extraversion: { label: 'Social energy', low: 'Introvert', high: 'Extrovert' },
  agreeableness: { label: 'Warmth', low: 'Blunt', high: 'Gentle' },
  steadiness: { label: 'Steadiness', low: 'Worrier', high: 'Unbothered' },
};

export const TRAIT_KEYS = Object.keys(TRAIT_META);

export const CATEGORY_LABEL = {
  preferences: 'Preferences',
  decisions: 'Decision-making',
  humor: 'Humor',
  opinions: 'Opinions',
  values: 'Values',
  bonus: 'Bonus',
};
