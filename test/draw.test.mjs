import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rolling, fillLine, accuracy, biggestMiss, rank, total, shareText } from '../src/draw/rules.js';

const mean = (s) => s.reduce((a, b) => a + b, 0) / s.length;

test('rolling window is centered and truncated at the ends', () => {
  assert.deepEqual(rolling([0, 10, 20, 30, 40], 3, mean), [5, 10, 20, 30, 35]);
  assert.deepEqual(rolling([1, 2, 3], 5, mean), [2, 2, 2]);
});

test('fillLine interpolates gaps, starts from the anchor and stops at the last drawn year', () => {
  //            0     1     2     3     4     5     6
  const drawn = [null, null, null, 40, null, 60, null];
  const { values, last, complete } = fillLine(drawn, 2, 20);
  assert.deepEqual(values.slice(2), [30, 40, 50, 60, null]);
  assert.equal(last, 5);
  assert.equal(complete, false);
  assert.equal(fillLine([null, null, 5, null, 9], 2, 1).complete, true);
  assert.equal(fillLine([null, null, null], 1, 0).last, -1);
});

test('accuracy: perfect, half-axis error and partially drawn lines', () => {
  const truth = [0, 0, 10, 20, 30];
  assert.equal(accuracy([null, null, 10, 20, 30], truth, 2, 100), 1);
  assert.equal(accuracy([null, null, 60, 70, 80], truth, 2, 100), 0); // off by 50 = half the axis
  assert.equal(accuracy([null, null, 35, 45, 55], truth, 2, 100), 0.5);
  assert.equal(accuracy([null, null, 10, null, null], truth, 2, 100), 1); // only drawn years count
  assert.equal(accuracy([null, null, null, null, null], truth, 2, 100), 0);
});

test('biggest miss, rank, total and share text', () => {
  assert.equal(biggestMiss([null, 5, 50, 22], [0, 5, 10, 20], 1), 2);
  assert.equal(rank(0.9), 'Space historian');
  assert.equal(rank(0.6), 'Rocket enthusiast');
  assert.equal(total([0.8, 0.6, null, null]), 0.7);
  assert.equal(total([null]), 0);
  const rounds = [{ short: 'Launches' }, { short: 'Failures' }, { short: 'Crewed' }];
  assert.equal(
    shareText({ rounds, scores: [0.81, 0.62, null], url: 'https://x.y/#play' }),
    'Orbit of History · Draw the Space Race\nLaunches 81% · Failures 62%\nI got 72% right. How well do you know the space race? 🚀\nhttps://x.y/#play',
  );
});
