import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { advance, createGame, submitGuess } from '../src/game.js';
import { buildMarkers, markerLabel } from '../src/markers.js';
import { createMatcher } from '../src/match.js';
import { tokyoRings } from './fixtures/tokyo-rings.js';

const cities = JSON.parse(readFileSync(new URL('./fixtures/cities-small.json', import.meta.url)));
const matcher = createMatcher(cities);
const tokyo = cities.find((c) => c.id === 'tokyo-jp');
const newGame = () => createGame(tokyo, tokyoRings(tokyo, cities));
const shown = (game) => buildMarkers(game).map((m) => `${m.city.name}:${m.kind}`).sort();

test('labels put the population in parentheses, except for the start', () => {
  const city = { name: 'São Paulo', population: 22800000 };
  assert.equal(markerLabel({ city, kind: 'wrong' }), 'São Paulo (22.8M)');
  assert.equal(markerLabel({ city, kind: 'correct' }), 'São Paulo (22.8M)');
  assert.equal(markerLabel({ city, kind: 'missed' }), 'São Paulo (22.8M)');
  assert.equal(markerLabel({ city: { name: 'Town', population: 240000 }, kind: 'wrong' }), 'Town (240K)');
  assert.equal(markerLabel({ city, kind: 'start' }), 'São Paulo');
});

test('a wrong guess is marked at once and stays in later rounds', () => {
  const game = newGame();
  submitGuess(game, 'Seoul', matcher);
  assert.deepEqual(shown(game), ['Seoul:wrong', 'Tokyo:start']);
  submitGuess(game, 'Shanghai', matcher);
  assert.deepEqual(shown(game), ['Seoul:wrong', 'Shanghai:correct', 'Tokyo:start']);
  advance(game);
  submitGuess(game, 'London', matcher);
  assert.deepEqual(shown(game), ['London:wrong', 'Seoul:wrong', 'Shanghai:correct', 'Tokyo:start']);
});

test('after the last life, all misses are red and the answer is "missed"', () => {
  const game = newGame();
  const names = ['Seoul', 'Osaka', 'Paris', 'London', 'Cairo', 'Lima', 'Moscow', 'Berlin', 'Madrid'];
  for (const name of names) submitGuess(game, name, matcher);
  assert.deepEqual(shown(game), [
    ...names.map((name) => `${name}:wrong`), 'Shanghai:missed', 'Tokyo:start',
  ].sort());
});

test('free input mistakes add no markers', () => {
  const game = newGame();
  for (const text of ['', 'Atlantis', 'Tokyo']) submitGuess(game, text, matcher);
  assert.deepEqual(shown(game), ['Tokyo:start']);
});

test('each city appears once; a later answer replaces an early wrong guess', () => {
  const game = newGame();
  // Manila is too far in round 1 but is the answer in round 2.
  submitGuess(game, 'Manila', matcher);
  submitGuess(game, 'Seoul', matcher);
  submitGuess(game, 'Shanghai', matcher);
  advance(game);
  submitGuess(game, 'Seoul', matcher); // wrong again in round 2
  submitGuess(game, 'Manila', matcher);
  assert.deepEqual(shown(game), ['Manila:correct', 'Seoul:wrong', 'Shanghai:correct', 'Tokyo:start']);
});
