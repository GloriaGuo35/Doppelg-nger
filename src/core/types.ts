// Core data types for Doppelgänger.

export type Category = 'preferences' | 'decisions' | 'humor' | 'opinions' | 'values' | 'bonus';

export type TraitKey = 'openness' | 'conscientiousness' | 'extraversion' | 'agreeableness' | 'steadiness';

/** How much picking an option says about each trait (-1..1). Used by the built-in engine. */
export type TraitHint = Partial<Record<TraitKey, number>>;

/** Every question is multiple choice. */
export interface Question {
  id: string;
  category: Category;
  prompt: string;
  options: string[];
  /** One trait hint per option, same order as `options`. */
  hints: TraitHint[];
}

export interface Answer {
  questionId: string;
  /** The chosen option, exactly as written in `options`. */
  value: string;
}

export interface Trait {
  key: TraitKey;
  label: string;
  /** 0..100 */
  score: number;
  low: string;
  high: string;
}

export interface PersonalityProfile {
  /** A punchy two-to-four word label, e.g. "The Chaotic Planner". */
  archetype: string;
  /** 2-3 sentence, third-person summary. */
  summary: string;
  traits: Trait[];
  humorStyle: string;
  decisionStyle: string;
  values: string[];
  likes: string[];
  dislikes: string[];
}

/** The public part of a replica. The person's own answers are stored privately. */
export interface Replica {
  id: string;
  ownerId: string;
  name: string;
  status: 'draft' | 'ready';
  profile: PersonalityProfile | null;
  createdAt: number;
}

/** AI-written compatibility verdict for one player. */
export interface Insight {
  headline: string;
  text: string;
}

/** One attempt at matching the person's answers, by a friend or by the AI. */
export interface PredictionRun {
  id: string;
  playerName: string;
  isAI: boolean;
  guesses: Answer[];
  insight?: Insight;
  createdAt: number;
}
