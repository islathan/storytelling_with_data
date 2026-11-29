import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roundScore, pickYears, daily, tile, rank, shareText, ROUNDS } from '../src/game/rules.js';

test('round score falls off with the distance in years', () => {
  assert.equal(roundScore(1982, 1982), 1000);
  assert.equal(roundScore(1981, 1982), roundScore(1983, 1982));
  assert.equal(roundScore(1979, 1982), 651);
  assert.equal(roundScore(1972, 1982), 240);
  assert.ok(roundScore(1957, 2024) < 1);
});

test('picked years cover the whole span, one per slice, and are reproducible', () => {
  const years = pickYears(42, 1957, 2024);
  assert.equal(years.length, ROUNDS);
  assert.deepEqual(pickYears(42, 1957, 2024), years);
  const sorted = [...years].sort((a, b) => a - b);
  const slice = 68 / ROUNDS;
  sorted.forEach((y, k) => {
    assert.ok(y >= 1957 + Math.floor(k * slice) && y <= 1957 + Math.floor((k + 1) * slice) - 1, `${y} in slice ${k}`);
  });
  assert.notDeepEqual(pickYears(43, 1957, 2024), years);
});

test('daily puzzle is numbered from 2026-11-29 and stable within a day', () => {
  const a = daily(new Date('2026-11-29T00:01:00Z'));
  const b = daily(new Date('2026-11-29T23:59:00Z'));
  assert.equal(a.number, 1);
  assert.equal(a.seed, b.seed);
  assert.equal(daily(new Date('2026-12-01T12:00:00Z')).number, 3);
  assert.notEqual(daily(new Date('2026-11-30T12:00:00Z')).seed, a.seed);
});

test('tiles, ranks and share text', () => {
  assert.equal(tile(1000), '🟩');
  assert.equal(tile(500), '🟨');
  assert.equal(tile(100), '🟥');
  assert.equal(rank(4600), 'Flight Director');
  assert.equal(rank(0), 'Space Tourist');
  assert.equal(
    shareText({ number: 3, total: 3940, scores: [1000, 867, 500, 573, 1000], url: 'https://x.y/#play' }),
    'Orbit of History · Guess the Sky #3\n🟩🟩🟨🟨🟩 3,940 / 5,000\nhttps://x.y/#play',
  );
});
