import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tolerance, withinWindow, accuracy, isEmptyLevel, nextPlayableLevel } from '../src/game/rules.js';

test('tolerance: ±25%, at least 2 taps', () => {
  assert.equal(tolerance(0), 2);
  assert.equal(tolerance(6), 2);
  assert.equal(tolerance(12), 3);
  assert.equal(tolerance(150), 38); // round(37.5) rounds up in JS
});

test('withinWindow uses the tolerance on both sides', () => {
  assert.equal(withinWindow(112, 150), true);
  assert.equal(withinWindow(188, 150), true);
  assert.equal(withinWindow(111, 150), false);
  assert.equal(withinWindow(0, 2), true); // small targets: 2 taps of slack
  assert.equal(withinWindow(4, 2), true);
  assert.equal(withinWindow(5, 2), false);
  assert.equal(withinWindow(2, 0), true);
  assert.equal(withinWindow(3, 0), false);
});

test('accuracy', () => {
  assert.ok(Math.abs(accuracy(92, 150) - 0.613) < 0.001);
  assert.equal(accuracy(150, 150), 1);
  assert.equal(accuracy(400, 150), 0);
  assert.equal(accuracy(0, 0), 1);
  assert.equal(accuracy(1, 0), 0);
});

test('empty levels are skipped', () => {
  const lv = (n) => ({ launches: n });
  const game = [[lv(533), lv(1499)], [lv(0), lv(0), lv(21), lv(85)]];
  assert.equal(isEmptyLevel(game, 1, 0), true);
  assert.equal(nextPlayableLevel(game, 0, 0), 0);
  assert.equal(nextPlayableLevel(game, 1, 0), 2);
  assert.equal(nextPlayableLevel(game, 1, 3), 3);
  assert.equal(nextPlayableLevel(game, 0, 2), -1);
});
