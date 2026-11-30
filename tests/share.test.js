import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { advance, createGame, currentRing, submitGuess } from '../src/game.js';
import { createMatcher } from '../src/match.js';
import { buildRings } from '../src/rings.js';
import { buildShareText, roundSquares } from '../src/share.js';

const cities = JSON.parse(readFileSync(new URL('./fixtures/cities-small.json', import.meta.url)));
const matcher = createMatcher(cities);
const tokyo = cities.find((c) => c.id === 'tokyo-jp');

test('squares show misses, the hit and unused guesses', () => {
  assert.equal(roundSquares({ solved: true, guessesUsed: 1 }), '🟩⬜⬜');
  assert.equal(roundSquares({ solved: true, guessesUsed: 3 }), '🟥🟥🟩');
  assert.equal(roundSquares({ solved: false, guessesUsed: 3 }), '🟥🟥🟥');
});

test('share text summarizes a game without naming any answer or distance', () => {
  const game = createGame(tokyo, buildRings(tokyo, cities));
  for (const name of ['Seoul', 'Shanghai']) submitGuess(game, name, matcher);
  advance(game);
  for (const name of ['Seoul', 'London', 'Beijing']) submitGuess(game, name, matcher);
  advance(game);
  while (game.status !== 'over') {
    submitGuess(game, currentRing(game).target.city.name, matcher);
    advance(game);
  }
  const text = buildShareText(game);
  assert.equal(text, [
    'Expanding Ring: 4/5',
    'Start: Tokyo, Japan',
    'Round 1 🟥🟩⬜',
    'Round 2 🟥🟥🟥',
    'Round 3 🟩⬜⬜',
    'Round 4 🟩⬜⬜',
    'Round 5 🟩⬜⬜',
  ].join('\n'));
  for (const { ring } of game.results) assert.ok(!text.includes(ring.target.city.name));
  assert.ok(!text.includes('km'));
});
