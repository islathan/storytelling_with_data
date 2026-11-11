import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hlAnswer, hlCorrect, yearPoints, yearCorrect, newScore, applyAnswer, HL_POINTS } from '../src/game/rules.js';

test('higher/lower answers', () => {
  assert.equal(hlAnswer(318, 533), 'higher');
  assert.equal(hlAnswer(1499, 619), 'lower');
  assert.equal(hlCorrect(318, 533, 'higher'), true);
  assert.equal(hlCorrect(318, 533, 'lower'), false);
  // failure rates compare the same way (higher rate = "higher")
  assert.equal(hlCorrect(0.31, 0.41, 'higher'), true);
  assert.equal(hlCorrect(0.17, 0.07, 'lower'), true);
});

test('year points and correctness', () => {
  assert.equal(yearPoints(1982, 1982), 100);
  assert.equal(yearPoints(1980, 1982), 50);
  assert.equal(yearPoints(2019, 2016), 25);
  assert.equal(yearPoints(1978, 1982), 0);
  assert.equal(yearPoints(1970, 1982), 0);
  assert.equal(yearCorrect(2017, 2016), true);
  assert.equal(yearCorrect(2018, 2016), false);
});

test('score and streak', () => {
  let s = newScore();
  let r = applyAnswer(s, true, HL_POINTS);
  assert.equal(r.gained, 100);
  r = applyAnswer(r.state, true, HL_POINTS);
  assert.equal(r.gained, 150); // streak bonus
  r = applyAnswer(r.state, true, 75); // year guess one off: correct, partial base points
  assert.equal(r.gained, 175);
  assert.deepEqual(r.state, { score: 425, streak: 3, best: 3, correct: 3 });
  r = applyAnswer(r.state, false, 0);
  assert.deepEqual(r.state, { score: 425, streak: 0, best: 3, correct: 3 });
  r = applyAnswer(r.state, false, 50); // year guess two off: points, but the streak breaks
  assert.equal(r.gained, 50);
  assert.equal(r.state.streak, 0);
  assert.equal(s.score, 0); // input untouched
});
