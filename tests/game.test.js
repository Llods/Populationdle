import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  advance, createGame, currentRing, MAX_LIVES, submitGuess, takeHint,
} from '../src/game.js';
import { createMatcher } from '../src/match.js';
import { buildRings } from '../src/rings.js';
import { tokyoRings } from './fixtures/tokyo-rings.js';

const cities = JSON.parse(readFileSync(new URL('./fixtures/cities-small.json', import.meta.url)));
const matcher = createMatcher(cities);
const byId = (id) => cities.find((c) => c.id === id);
// From Tokyo, round 1 holds Shanghai (answer), Seoul and Osaka.
const newGame = () => createGame(byId('tokyo-jp'), tokyoRings(byId('tokyo-jp'), cities));
const guess = (game, text) => submitGuess(game, text, matcher);

test('a correct guess (any accepted spelling) reveals the round', () => {
  const game = newGame();
  const result = guess(game, '  SHANGHAI ');
  assert.equal(result.type, 'correct');
  assert.equal(game.status, 'revealed');
  assert.deepEqual([game.results[0].solved, game.results[0].correctCity.name], [true, 'Shanghai']);
  assert.equal(guess(game, 'Seoul').type, 'ignored');
});

test('wrong guesses explain zone, distance and relative population', () => {
  const game = newGame();
  const inside = guess(game, 'Seoul');
  assert.deepEqual([inside.type, inside.zone, inside.population], ['wrong', 'inside', 'smaller']);
  assert.ok(Math.abs(inside.distanceKm - 1149) < 5);
  const far = guess(game, 'London');
  assert.deepEqual([far.zone, far.population, far.livesLeft], ['too-far', 'smaller', 7]);
});

test('earlier rings count as too close', () => {
  const game = newGame();
  guess(game, 'Shanghai');
  advance(game);
  const result = guess(game, 'Seoul');
  assert.equal(result.zone, 'too-close');
});

test('input problems cost no lives', () => {
  const game = newGame();
  assert.equal(guess(game, '   ').type, 'empty');
  assert.equal(guess(game, 'Atlantis').type, 'unknown');
  assert.equal(guess(game, 'Tokyo').type, 'start-city');
  assert.equal(game.lives, MAX_LIVES);
  guess(game, 'Seoul');
  assert.equal(guess(game, 'seoul').type, 'repeat');
  assert.equal(game.lives, MAX_LIVES - 1);
});

const WRONG_IN_ROUND_1 = ['Seoul', 'Osaka', 'Paris', 'London', 'Cairo', 'Lima', 'Moscow', 'Berlin', 'Madrid'];
const resultSummary = (r) => [r.solved, r.wrongCities.length];

test('a player has 9 lives, and a round has no guess limit of its own', () => {
  assert.equal(MAX_LIVES, 9);
  const game = newGame();
  for (const name of WRONG_IN_ROUND_1.slice(0, 8)) assert.equal(guess(game, name).type, 'wrong', name);
  assert.deepEqual([game.status, game.lives], ['guessing', 1]);
  assert.equal(guess(game, 'Shanghai').type, 'correct');
});

test('losing the ninth life ends the whole game at once', () => {
  const game = newGame();
  const last = WRONG_IN_ROUND_1.map((name) => guess(game, name)).at(-1);
  assert.deepEqual([last.type, last.livesLeft, game.status], ['game-over', 0, 'over']);
  assert.equal(game.results.length, 1);
  assert.deepEqual(resultSummary(game.results[0]), [false, 9]);
  assert.equal(guess(game, 'Shanghai').type, 'ignored');
  assert.equal(takeHint(game), null);
  advance(game);
  assert.deepEqual([game.status, game.roundIndex], ['over', 0]);
});

test('lives carry over between rounds and never refill', () => {
  const game = newGame();
  for (const name of WRONG_IN_ROUND_1.slice(0, 7)) guess(game, name);
  guess(game, 'Shanghai');
  advance(game);
  assert.equal(game.lives, 2);
  guess(game, 'Seoul'); // wrong in an earlier round too: costs a life again
  assert.equal(guess(game, 'Beijing').type, 'game-over');
  assert.deepEqual(game.results.map(resultSummary), [[true, 7], [false, 2]]);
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
    const rings = buildRings(start, cities);
    if (rings.length === 0) continue; // too sparse here; see rings.test.js
    const game = createGame(start, rings);
    while (game.status !== 'over') {
      assert.equal(guess(game, currentRing(game).target.city.name).type, 'correct', start.id);
      advance(game);
    }
    assert.equal(game.results.length, 5);
    assert.ok(game.results.every((r) => r.solved), start.id);
  }
});
