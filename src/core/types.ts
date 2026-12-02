// Core data types for Doppelgänger.

export type Category = 'preferences' | 'decisions' | 'humor' | 'opinions' | 'values' | 'secret';

export type QuestionKind = 'choice' | 'scale' | 'text';

export interface Question {
  id: string;
  category: Category;
  kind: QuestionKind;
  prompt: string;
  /** For `choice` questions. */
  options?: string[];
  /** For `scale` questions (1..5): labels for the low and high ends. */
  scale?: [low: string, high: string];
  /** Which personality trait a scale question feeds (used by the offline brain). */
  trait?: TraitKey;
  /** If true, a high score on the scale means a LOW score on the trait. */
  invert?: boolean;
  optional?: boolean;
  placeholder?: string;
}

export interface Answer {
  questionId: string;
  /** Choice label, "1".."5" for scales, or free text. */
  value: string;
}

/** An answer with its question attached, the shape sent to the AI. */
export interface AnsweredQuestion {
  question: Question;
  value: string;
}

export type TraitKey = 'openness' | 'conscientiousness' | 'extraversion' | 'agreeableness' | 'steadiness';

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
  speechStyle: {
    tone: string;
    quirks: string[];
    samplePhrases: string[];
  };
}

export interface Replica {
  id: string;
  ownerId: string;
  name: string;
  status: 'draft' | 'ready';
  /** Answers to the core questionnaire. These build the persona. */
  coreAnswers: Answer[];
  profile: PersonalityProfile | null;
  createdAt: number;
}

export interface Guess {
  questionId: string;
  value: string;
}

/** One attempt at the "guess my secret answers" game, by a friend or by the AI replica. */
export interface PredictionRun {
  id: string;
  playerName: string;
  isAI: boolean;
  guesses: Guess[];
  createdAt: number;
}

export interface MatchResult {
  /** 0..100, the final score (picked by the real person). */
  score: number;
  verdict: string;
  /** 0..100, the engine's automatic text-similarity estimate. */
  autoScore: number;
}

/**
 * "Ask & Verify": someone asks the replica a question, the real person answers it too,
 * and they rate how close the replica got.
 */
export interface VerifyItem {
  id: string;
  askerId: string;
  askerName: string;
  question: string;
  replicaAnswer: string;
  realAnswer?: string;
  match?: MatchResult;
  createdAt: number;
  answeredAt?: number;
}

export interface ChatMessage {
  role: 'user' | 'replica';
  text: string;
}
