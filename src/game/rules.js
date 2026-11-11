// Pure game rules (PLAN.md §7). No DOM or Three.js here, so `npm test` can run them in Node.
// scripts/prep-data.mjs uses the same tolerance formula for the precomputed targets.

/** One tap stands for this many launches. */
export const LAUNCHES_PER_TAP = 10;

/** Allowed distance between guess and target, in taps: ±25%, but at least ±2 taps. */
export const tolerance = (targetTaps) => Math.max(2, Math.round(0.25 * targetTaps));

/** True if the guess is close enough to unlock the next level. */
export const withinWindow = (guess, targetTaps) => Math.abs(guess - targetTaps) <= tolerance(targetTaps);

/** 0..1, shown to the player as a percentage. */
export const accuracy = (guess, targetTaps) =>
  targetTaps === 0 ? (guess === 0 ? 1 : 0) : Math.max(0, 1 - Math.abs(guess - targetTaps) / targetTaps);

/** A bloc with no launches in a level skips that level (it counts as unlocked). */
export const isEmptyLevel = (game, bloc, level) => game[bloc][level].launches === 0;

/** Index of the next level >= `from` that the bloc can actually play, or -1 if none is left. */
export function nextPlayableLevel(game, bloc, from) {
  for (let l = from; l < game[bloc].length; l++) if (!isEmptyLevel(game, bloc, l)) return l;
  return -1;
}
