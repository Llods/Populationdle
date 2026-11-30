import assert from 'node:assert/strict';
import { test } from 'node:test';
import { feedbackFor, outcomeText } from '../src/messages.js';

const start = { name: 'Start' };
const ring = { innerKm: 950, outerKm: 1850 };
const miss = (zone, distanceKm, extra = {}) =>
  feedbackFor(
    { type: 'wrong', zone, distanceKm, population: 'larger', guessesLeft: 1, city: { name: 'Town', population: 1234567 }, ...extra },
    ring,
    start,
  ).text;

test('distances just past an edge never read as being on the edge', () => {
  assert.match(miss('too-far', 1850.2), /is 1,851 km from Start: too far\. The ring ends at 1,850 km/);
  assert.match(miss('too-close', 949.8), /is 949 km from Start: too close\. The ring starts beyond 950 km/);
});

test('miss messages give population, comparison and guesses left', () => {
  const text = miss('inside', 1200.4);
  assert.match(text, /Town \(1,234,567 people\) is 1,200 km/);
  assert.match(text, /more people than the answer/);
  assert.match(text, /1 guess left\.$/);
});

test('a corrected typo is announced', () => {
  assert.match(miss('inside', 1200, { corrected: true, text: 'Twon' }), /^Read “Twon” as Town\./);
});

test('unknown cities say no guess was used and offer options', () => {
  const { tone, text } = feedbackFor({ type: 'unknown', text: 'Seul', similar: [{ name: 'Seoul' }] }, ring, start);
  assert.equal(tone, 'info');
  assert.match(text, /Did you mean Seoul\? No guess used\./);
});

test('results table wording', () => {
  assert.equal(outcomeText({ solved: true, guessesUsed: 2 }), 'Solved (2/3)');
  assert.equal(outcomeText({ solved: false, guessesUsed: 3 }), 'Missed');
});

test('typing an included place is explained', () => {
  const city = { name: 'Osaka', population: 17700000 };
  const say = (extra) => feedbackFor({ type: 'correct', city, partOf: 'Kyoto', ...extra }, ring, start).text;
  assert.equal(say({}), 'Kyoto is counted as part of the Osaka area.');
  assert.equal(say({ corrected: true, text: 'Kyotto' }), 'Read “Kyotto” as Kyoto. Kyoto is counted as part of the Osaka area.');
});
