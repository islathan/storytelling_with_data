// Pure rules for "Guess the Sky": no DOM or Three.js, so `npm test` runs them in Node.
import { mulberry32, hashString } from '../lib/rng.js';

export const ROUNDS = 5;
export const MAX_POINTS = 1000; // per round
const FALLOFF_YEARS = 7;

/** 1000 for the exact year, smoothly less per year off (3 off ≈ 650, 10 off ≈ 240). */
export const roundScore = (guess, answer) => Math.round(MAX_POINTS * Math.exp(-Math.abs(guess - answer) / FALLOFF_YEARS));

/**
 * One year from each of ROUNDS equal slices of [from, to], in shuffled order, so a run
 * always spans the whole history instead of clumping in one decade.
 */
export function pickYears(seed, from, to, n = ROUNDS) {
  const rand = mulberry32(seed);
  const span = to - from + 1;
  const years = Array.from({ length: n }, (_, k) => {
    const a = from + Math.floor((k * span) / n);
    const b = from + Math.floor(((k + 1) * span) / n) - 1;
    return a + Math.floor(rand() * (b - a + 1));
  });
  for (let i = years.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [years[i], years[j]] = [years[j], years[i]];
  }
  return years;
}

const EPOCH = Date.UTC(2026, 10, 29); // daily puzzle #1
const dayKey = (date) => date.toISOString().slice(0, 10);
/** The daily puzzle: same years for everyone on the same UTC day. */
export function daily(date = new Date()) {
  const key = dayKey(date);
  return { key, number: Math.floor((Date.parse(key) - EPOCH) / 864e5) + 1, seed: Math.floor(hashString(`sky-${key}`) * 2 ** 32) };
}

export const tile = (points) => (points >= 800 ? '🟩' : points >= 400 ? '🟨' : '🟥');

const RANKS = [[4500, 'Flight Director'], [3500, 'Mission Specialist'], [2500, 'Launch Engineer'], [1500, 'Ground Crew'], [0, 'Space Tourist']];
export const rank = (total) => RANKS.find(([min]) => total >= min)[1];

export function shareText({ number, total, scores, url }) {
  const head = number ? `Orbit of History · Guess the Sky #${number}` : 'Orbit of History · Guess the Sky';
  return `${head}\n${scores.map(tile).join('')} ${total.toLocaleString('en-US')} / ${(MAX_POINTS * scores.length).toLocaleString('en-US')}\n${url}`;
}
