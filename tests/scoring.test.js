import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  advance, createGame, currentRing, MAX_LIVES, skipRound, submitGuess, takeHint,
} from '../src/game.js';
import { createMatcher } from '../src/match.js';
import { skippedMessage } from '../src/messages.js';
import { currentPrize, MAX_SCORE, PRIZE, prizeAfter, scoreOf } from '../src/scoring.js';
import { guessCounts, guessLog } from '../src/summary.js';
import { tokyoRings } from './fixtures/tokyo-rings.js';

const cities = JSON.parse(readFileSync(new URL('./fixtures/cities-small.json', import.meta.url)));
const matcher = createMatcher(cities);
const tokyo = cities.find((c) => c.id === 'tokyo-jp');
const newGame = () => createGame(tokyo, tokyoRings(tokyo, cities));
const guess = (game, name) => submitGuess(game, name, matcher);
const solve = (game) => {
  assert.equal(guess(game, currentRing(game).target.city.name).type, 'correct');
  advance(game);
};
// None of these is ever one of the Tokyo answers.
const WRONG = ['Seoul', 'Osaka', 'Paris', 'London', 'Cairo', 'Lima', 'Moscow', 'Berlin', 'Madrid'];

test('the prize values', () => {
  assert.equal(MAX_SCORE, 5000);
  assert.deepEqual(PRIZE, { full: 1000, wrongGuess: 150, hint: 250, minimum: 100 });
});

test('a circle’s prize shrinks with mistakes and a hint, down to 100', () => {
  assert.equal(prizeAfter(0, false), 1000);
  assert.equal(prizeAfter(2, true), 450);
  assert.equal(prizeAfter(6, false), 100);
  assert.equal(prizeAfter(8, true), 100);
});

test('the score starts at 0 and a flawless game builds up to 5000', () => {
  const game = newGame();
  assert.equal(scoreOf(game), 0);
  const totals = [];
  while (game.status !== 'over') {
    solve(game);
    totals.push(scoreOf(game));
  }
  assert.deepEqual(totals, [1000, 2000, 3000, 4000, 5000]);
});

test('wrong guesses and hints shrink the prize, not the score', () => {
  const game = newGame();
  solve(game);
  guess(game, 'London');
  assert.deepEqual([currentPrize(game), scoreOf(game)], [850, 1000]);
  takeHint(game);
  takeHint(game); // the same hint again costs nothing more
  assert.deepEqual([currentPrize(game), scoreOf(game)], [600, 1000]);
  guess(game, 'Manila');
  assert.deepEqual([currentPrize(game), scoreOf(game)], [null, 1600]);
  advance(game);
  assert.equal(currentPrize(game), 1000);
});

test('free input mistakes leave the prize alone', () => {
  const game = newGame();
  for (const text of ['', 'Atlantis', 'Tokyo']) guess(game, text);
  assert.equal(currentPrize(game), 1000);
});

test('skip reveals that answer, moves straight on, earns 0 and costs no life', () => {
  const game = newGame();
  solve(game);
  const skipped = skipRound(game);
  assert.equal(skipped.ring.target.city.name, 'Manila');
  assert.deepEqual([skipped.skipped, skipped.solved, skipped.points], [true, false, 0]);
  assert.deepEqual([game.status, game.roundIndex, game.lives], ['guessing', 2, MAX_LIVES]);
  assert.equal(game.hint, null);
  assert.equal(scoreOf(game), 1000); // earned points are kept
  assert.equal(
    skippedMessage(skipped),
    `Skipped. The answer was Manila, Philippines (${skipped.ring.target.city.population.toLocaleString('en-US')} people). No points for that circle.`,
  );
});

test('skipping every circle ends the game on zero', () => {
  const game = newGame();
  for (let i = 0; i < 5; i++) assert.ok(skipRound(game));
  assert.equal(game.status, 'over');
  assert.equal(scoreOf(game), 0);
  assert.equal(skipRound(game), null);
});

test('nothing can be skipped once the answer is showing', () => {
  const game = newGame();
  guess(game, 'Shanghai');
  assert.equal(skipRound(game), null);
  assert.equal(game.results.length, 1);
});

test('running out of lives keeps earned points and adds nothing more', () => {
  const early = newGame();
  for (const name of WRONG) guess(early, name);
  assert.deepEqual([early.status, scoreOf(early)], ['over', 0]);

  const late = newGame();
  for (let i = 0; i < 4; i++) solve(late);
  for (const name of WRONG) guess(late, name);
  assert.deepEqual([late.status, scoreOf(late)], ['over', 4000]);
});

test('the final list shows each guess in order, marked right or wrong', () => {
  const game = newGame();
  guess(game, 'Seoul');
  guess(game, 'Shanghai');
  advance(game);
  guess(game, 'London');
  skipRound(game);
  solve(game);
  assert.deepEqual(guessLog(game), [
    { round: 1, points: 850, skipped: false, skippedCity: null, guesses: [{ name: 'Seoul', correct: false }, { name: 'Shanghai', correct: true }] },
    { round: 2, points: 0, skipped: true, skippedCity: 'Manila', guesses: [{ name: 'London', correct: false }] },
    { round: 3, points: 1000, skipped: false, skippedCity: null, guesses: [{ name: 'Dhaka', correct: true }] },
  ]);
  assert.deepEqual(guessCounts(game), { correct: 2, incorrect: 2 });
});
