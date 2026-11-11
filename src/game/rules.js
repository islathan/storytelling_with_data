// Pure quiz rules (PLAN.md "Scoring"). No DOM or Three.js here, so `npm test` can run them in Node.

export const HL_POINTS = 100;
export const STREAK_BONUS = 50; // per correct answer in a row after the first

/** 'higher' if the hidden value is bigger than the known one, else 'lower'. Ties are excluded by prep-data. */
export const hlAnswer = (known, hidden) => (hidden > known ? 'higher' : 'lower');

export const hlCorrect = (known, hidden, guess) => guess === hlAnswer(known, hidden);

/** Year rounds: 100 for the exact year, 25 less per year off, never below 0. */
export const yearPoints = (guess, answer) => Math.max(0, 100 - 25 * Math.abs(guess - answer));

/** Within ±1 year counts as correct (keeps the streak). */
export const yearCorrect = (guess, answer) => Math.abs(guess - answer) <= 1;

export const newScore = () => ({ score: 0, streak: 0, best: 0, correct: 0 });

/**
 * Applies one answer. `points` is the base for this round (HL_POINTS or yearPoints).
 * Wrong HL answers should pass points = 0; a year guess that is off can still earn points.
 * @returns {{ state: object, gained: number }} new score state (input is not modified)
 */
export function applyAnswer(state, correct, points) {
  const streak = correct ? state.streak + 1 : 0;
  const gained = points + (correct ? STREAK_BONUS * (streak - 1) : 0);
  return {
    gained,
    state: {
      score: state.score + gained,
      streak,
      best: Math.max(state.best, streak),
      correct: state.correct + (correct ? 1 : 0),
    },
  };
}
