import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  advance, createGame, currentRing, guessesLeft, MAX_GUESSES, score, submitGuess,
} from '../src/game.js';
import { createMatcher } from '../src/match.js';
import { buildRings } from '../src/rings.js';

const cities = JSON.parse(readFileSync(new URL('./fixtures/cities-small.json', import.meta.url)));
const matcher = createMatcher(cities);
const byId = (id) => cities.find((c) => c.id === id);
// From Tokyo, round 1 holds Shanghai (answer), Seoul and Osaka.
const newGame = () => createGame(byId('tokyo-jp'), buildRings(byId('tokyo-jp'), cities));
const guess = (game, text) => submitGuess(game, text, matcher);

test('a correct guess (any accepted spelling) reveals the round', () => {
  const game = newGame();
  const result = guess(game, '  SHANGHAI ');
  assert.equal(result.type, 'correct');
  assert.equal(game.status, 'revealed');
  assert.deepEqual([game.results[0].solved, game.results[0].guessesUsed], [true, 1]);
  assert.equal(guess(game, 'Seoul').type, 'ignored');
});

test('wrong guesses explain zone, distance and relative population', () => {
  const game = newGame();
  const inside = guess(game, 'Seoul');
  assert.deepEqual([inside.type, inside.zone, inside.population], ['wrong', 'inside', 'smaller']);
  assert.ok(Math.abs(inside.distanceKm - 1149) < 5);
  const far = guess(game, 'London');
  assert.deepEqual([far.zone, far.population, far.guessesLeft], ['too-far', 'smaller', 1]);
});

test('earlier rings count as too close', () => {
  const game = newGame();
  guess(game, 'Shanghai');
  advance(game);
  const result = guess(game, 'Seoul');
  assert.equal(result.zone, 'too-close');
});

test('input problems cost no guesses', () => {
  const game = newGame();
  assert.equal(guess(game, '   ').type, 'empty');
  assert.equal(guess(game, 'Atlantis').type, 'unknown');
  assert.equal(guess(game, 'Tokyo').type, 'start-city');
  assert.equal(guessesLeft(game), MAX_GUESSES);
  guess(game, 'Seoul');
  assert.equal(guess(game, 'seoul').type, 'repeat');
  assert.equal(guessesLeft(game), MAX_GUESSES - 1);
});

test('the third wrong guess ends the round as missed', () => {
  const game = newGame();
  guess(game, 'Seoul');
  guess(game, 'Osaka');
  assert.equal(guess(game, 'Paris').type, 'out-of-guesses');
  assert.equal(game.status, 'revealed');
  assert.deepEqual([game.results[0].solved, game.results[0].guessesUsed], [false, 3]);
});

test('guesses reset each round', () => {
  const game = newGame();
  guess(game, 'Seoul');
  guess(game, 'Shanghai');
  advance(game);
  assert.equal(guessesLeft(game), MAX_GUESSES);
});

test('advance does nothing while guessing', () => {
  const game = newGame();
  advance(game);
  assert.deepEqual([game.roundIndex, game.status], [0, 'guessing']);
});

test('a tie on population counts as correct', () => {
  const make = (id, population) => ({ id, name: id, country: 'X', aliases: [], population, lat: 0, lng: 0 });
  const [a, b] = [make('Alphaville', 9), make('Betatown', 9)];
  const ring = { round: 1, innerKm: 0, outerKm: 250, target: { city: a }, candidates: [{ city: a }, { city: b }] };
  const game = createGame(make('Start', 1), [ring]);
  assert.equal(submitGuess(game, 'Betatown', createMatcher([a, b])).type, 'correct');
});

test('every starting city can be played through all 5 rounds', () => {
  for (const start of cities) {
    const game = createGame(start, buildRings(start, cities));
    while (game.status !== 'over') {
      assert.equal(guess(game, currentRing(game).target.city.name).type, 'correct', start.id);
      advance(game);
    }
    assert.equal(game.results.length, 5);
    assert.equal(score(game), 5);
  }
});
