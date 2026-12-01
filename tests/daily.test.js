import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  dailyHintRandom, dailyNumber, dailyOrder, dailyStartCity, dateKey, seededRandom,
} from '../src/daily.js';
import { createGame, skipRound, takeHint } from '../src/game.js';
import { buildRings } from '../src/rings.js';

const cities = JSON.parse(readFileSync(new URL('../src/data/cities.json', import.meta.url)));
const day = (offset, hour = 12) => new Date(2026, 11, 1 + offset, hour);

test('days are numbered by the local calendar date', () => {
  assert.equal(dailyNumber(day(0, 0)), 1);
  assert.equal(dailyNumber(day(0, 23)), 1);
  assert.equal(dailyNumber(day(1, 0)), 2);
  assert.equal(dailyNumber(day(365)), 366);
  // Across daylight-saving changes, each date is still exactly one day on.
  for (let i = 0; i < 400; i++) assert.equal(dailyNumber(day(i)), i + 1);
  assert.equal(dateKey(day(0)), '2026-12-01');
});

test('the seeded random source repeats itself and stays in range', () => {
  const take = (seed) => Array.from({ length: 200 }, seededRandom(seed));
  assert.deepEqual(take('a'), take('a'));
  assert.notDeepEqual(take('a'), take('b'));
  assert.ok(take('a').every((n) => n >= 0 && n < 1));
});

// If this fails, the daily games have changed for everyone. That can be
// intended (a new city list), but not by accident.
test('the first daily games stay what they are', () => {
  assert.deepEqual(
    [0, 1, 2].map((i) => dailyStartCity(cities, day(i)).id),
    dailyOrder(cities).slice(0, 3).map((c) => c.id),
  );
  assert.deepEqual(
    [0, 1, 2].map((i) => dailyStartCity(cities, day(i)).id),
    JSON.parse(readFileSync(new URL('./fixtures/first-dailies.json', import.meta.url))),
  );
});

test('everyone gets the same start all day, whatever order the data is in', () => {
  const shuffled = [...cities].reverse();
  for (const offset of [0, 1, 50, 500]) {
    const id = dailyStartCity(cities, day(offset, 0)).id;
    assert.equal(dailyStartCity(shuffled, day(offset, 23)).id, id);
  }
});

test('no starting city repeats until all have had a day, then it cycles', () => {
  const ids = cities.map((_, i) => dailyStartCity(cities, day(i)).id);
  assert.equal(new Set(ids).size, cities.length);
  assert.equal(dailyStartCity(cities, day(cities.length)).id, ids[0]);
  // A clock set before day 1 still gets a game.
  assert.ok(dailyStartCity(cities, day(-3)).id);
});

test('daily hints match for everyone, circle by circle', () => {
  const play = (date) => {
    const start = dailyStartCity(cities, date);
    const game = createGame(start, buildRings(start, cities));
    const hints = [];
    while (game.status !== 'over') {
      hints.push(takeHint(game, dailyHintRandom(date, game.roundIndex)));
      skipRound(game);
    }
    return hints;
  };
  assert.deepEqual(play(day(0, 1)), play(day(0, 22)));
  const types = new Set(Array.from({ length: 12 }, (_, i) => play(day(i)).map((h) => h.type)).flat());
  assert.ok(types.size >= 5, [...types].join());
});
