import assert from 'node:assert/strict';
import { test } from 'node:test';
import { feedbackFor, formatDate } from '../src/messages.js';

const miss = (zone, population = 'smaller', extra = {}) =>
  feedbackFor({ type: 'wrong', zone, population, city: { name: 'Town', population: 1 }, ...extra }).text;

test('a guess outside the ring gets the short message, with no numbers', () => {
  for (const zone of ['too-far', 'too-close']) {
    assert.equal(miss(zone), 'The answer is not in the ring! It has fewer people than the answer.');
  }
  assert.equal(miss('too-far', 'larger'), 'The answer is not in the ring! It has more people than the answer.');
});

test('a wrong guess inside the ring does not claim to be outside it', () => {
  assert.equal(miss('inside'), 'That city is in the ring, but it’s not the answer! It has fewer people than the answer.');
});

test('the final wrong guess gets the same message', () => {
  assert.equal(miss('too-far', 'smaller', { type: 'game-over' }), miss('too-far'));
});

test('a corrected typo is announced', () => {
  assert.match(miss('inside', 'smaller', { corrected: true, text: 'Twon' }), /^Read “Twon” as Town\. /);
});

test('unknown cities say no guess was used and offer options', () => {
  const { tone, text } = feedbackFor({ type: 'unknown', text: 'Seul', similar: [{ name: 'Seoul' }] });
  assert.equal(tone, 'info');
  assert.match(text, /Did you mean Seoul\? No guess used\./);
});

test('typing an included place is explained', () => {
  const city = { name: 'Osaka', population: 17700000 };
  const say = (extra) => feedbackFor({ type: 'correct', city, partOf: 'Kyoto', ...extra }).text;
  assert.equal(say({}), 'Kyoto is counted as part of the Osaka area.');
  assert.equal(say({ corrected: true, text: 'Kyotto' }), 'Read “Kyotto” as Kyoto. Kyoto is counted as part of the Osaka area.');
});

test('the info card date reads like "Dec 1, 2026"', () => {
  assert.equal(formatDate(new Date(2026, 11, 1, 0, 5)), 'Dec 1, 2026');
  assert.equal(formatDate(new Date(2027, 8, 30, 23, 55)), 'Sep 30, 2027');
});
