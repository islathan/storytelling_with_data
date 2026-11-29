// Pure rules for "Draw the Space Race": no DOM or Three.js, so `npm test` runs them in Node.
// A drawn line is an array with one value (or null) per year; `start` is the first
// year index the player draws, the years before it are given.

export const ANCHOR_YEARS = 5; // 1957–1961 are given, the player draws from 1962 on

/** Centered moving window over `values`; `combine(slice)` reduces each window (ends are truncated). */
export function rolling(values, window, combine) {
  const h = Math.floor(window / 2);
  return values.map((_, i) => combine(values.slice(Math.max(0, i - h), i + h + 1), i));
}

/**
 * Fills the gaps in a drawn line by linear interpolation. Years between the given
 * anchor (`anchorValue` at start - 1) and the first drawn year are interpolated too.
 * @returns {{ values: (number|null)[], last: number, complete: boolean }}
 *   values from `start` on (null after the last drawn year), last drawn index or -1
 */
export function fillLine(drawn, start, anchorValue) {
  const values = drawn.slice();
  let prevI = start - 1, prevV = anchorValue, last = -1;
  for (let i = start; i < drawn.length; i++) {
    if (drawn[i] === null || drawn[i] === undefined) continue;
    for (let k = prevI + 1; k < i; k++) values[k] = prevV + ((drawn[i] - prevV) * (k - prevI)) / (i - prevI);
    prevI = i;
    prevV = drawn[i];
    last = i;
  }
  for (let k = Math.max(start, last + 1); k < drawn.length; k++) values[k] = null;
  return { values, last, complete: last === drawn.length - 1 };
}

/**
 * Share of "rightness" in 0..1: 1 minus the mean absolute error over the drawn years,
 * measured against half the chart height (an error of half the axis scores 0).
 */
export function accuracy(guess, truth, start, yMax) {
  let err = 0, n = 0;
  for (let i = start; i < truth.length; i++) {
    if (guess[i] === null || guess[i] === undefined) continue;
    err += Math.abs(guess[i] - truth[i]);
    n++;
  }
  if (!n) return 0;
  return Math.max(0, Math.min(1, 1 - err / n / (yMax / 2)));
}

/** Index of the year where the drawn line is furthest from the truth. */
export function biggestMiss(guess, truth, start) {
  let best = start, bestD = -1;
  for (let i = start; i < truth.length; i++) {
    if (guess[i] === null || guess[i] === undefined) continue;
    const d = Math.abs(guess[i] - truth[i]);
    if (d > bestD) { bestD = d; best = i; }
  }
  return best;
}

const RANKS = [[0.85, 'Space historian'], [0.7, 'Mission specialist'], [0.55, 'Rocket enthusiast'], [0, 'Fresh recruit']];
export const rank = (acc) => RANKS.find(([min]) => acc >= min)[1];

/** Average of the scored rounds (null = not scored). */
export function total(scores) {
  const s = scores.filter((v) => v !== null);
  return s.length ? s.reduce((a, b) => a + b, 0) / s.length : 0;
}

export const pct = (v) => `${Math.round(v * 100)}%`;

export function shareText({ rounds, scores, url }) {
  const parts = rounds.map((r, i) => (scores[i] === null ? null : `${r.short} ${pct(scores[i])}`)).filter(Boolean);
  return `Orbit of History · Draw the Space Race\n${parts.join(' · ')}\nI got ${pct(total(scores))} right. How well do you know the space race? 🚀\n${url}`;
}
