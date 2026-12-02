// The shapes of the data used across Doppelgänger, written as JSDoc so editors can
// still show helpful hints. This file has no runtime code.

/**
 * @typedef {'preferences' | 'decisions' | 'humor' | 'opinions' | 'values' | 'bonus'} Category
 * @typedef {'openness' | 'conscientiousness' | 'extraversion' | 'agreeableness' | 'steadiness'} TraitKey
 */

/**
 * How much picking an option says about each trait (-1..1). Used by the built-in engine.
 * @typedef {Partial<Record<TraitKey, number>>} TraitHint
 */

/**
 * A multiple-choice question.
 * @typedef {object} Question
 * @property {string} id
 * @property {Category} category
 * @property {string} prompt
 * @property {string[]} options
 * @property {TraitHint[]} hints  one per option, same order as `options`
 */

/**
 * @typedef {object} Answer
 * @property {string} questionId
 * @property {string} value  the chosen option, exactly as written in `options`
 */

/**
 * @typedef {object} Trait
 * @property {TraitKey} key
 * @property {string} label
 * @property {number} score  0..100
 * @property {string} low
 * @property {string} high
 */

/**
 * @typedef {object} PersonalityProfile
 * @property {string} archetype  a punchy label, e.g. "The Chaotic Planner"
 * @property {string} summary  2-3 sentences, third person
 * @property {Trait[]} traits
 * @property {string} humorStyle
 * @property {string} decisionStyle
 * @property {string[]} values
 * @property {string[]} likes
 * @property {string[]} dislikes
 */

/**
 * The public part of a game. The person's own answers are stored privately.
 * @typedef {object} Replica
 * @property {string} id
 * @property {string} ownerId  only filled in for the owner
 * @property {string} name
 * @property {'draft' | 'ready'} status
 * @property {PersonalityProfile | null} profile
 * @property {number} createdAt
 */

/**
 * The AI-written compatibility message for one player.
 * @typedef {object} Insight
 * @property {string} headline
 * @property {string} text
 */

/**
 * One player's guesses for the 5 bonus questions (a friend, or the AI).
 * @typedef {object} PredictionRun
 * @property {string} id
 * @property {string} playerName
 * @property {boolean} isAI
 * @property {Answer[]} guesses
 * @property {Insight} [insight]
 * @property {number} createdAt
 */

export {};
