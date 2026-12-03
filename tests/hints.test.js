import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { compassPoint } from '../src/compass.js';
import { advance, createGame, MAX_LIVES, submitGuess, takeHint } from '../src/game.js';
import { bearingDegrees, haversineKm } from '../src/geo.js';
import {
  firstLetter, HINTS, makeHint, pickWeighted, SLICE_DEGREES, sliceCenter,
} from '../src/hints.js';
import { createMatcher } from '../src/match.js';
import { tokyoRings } from './fixtures/tokyo-rings.js';

const cities = JSON.parse(readFileSync(new URL('./fixtures/cities-small.json', import.meta.url)));
const matcher = createMatcher(cities);
const byId = (id) => cities.find((c) => c.id === id);
const tokyo = byId('tokyo-jp');
const newGame = () => createGame(tokyo, tokyoRings(tokyo, cities));
const TOTAL = HINTS.reduce((sum, h) => sum + h.weight, 0);
/** A "random" source that makes the weighted pick land on `type`. */
const choose = (type) => () => {
  const i = HINTS.findIndex((h) => h.type === type);
  return (HINTS.slice(0, i).reduce((sum, h) => sum + h.weight, 0) + HINTS[i].weight / 2) / TOTAL;
};
const letter = choose('letter');
const direction = choose('direction');

test('bearings along the main directions', () => {
  const here = { lat: 0, lng: 0 };
  for (const [to, want] of [
    [{ lat: 10, lng: 0 }, 0], [{ lat: 0, lng: 10 }, 90],
    [{ lat: -10, lng: 0 }, 180], [{ lat: 0, lng: -10 }, 270],
  ]) {
    assert.ok(Math.abs(bearingDegrees(here, to) - want) < 1e-9);
  }
  // Across the date line, the short way is still east.
  assert.ok(Math.abs(bearingDegrees({ lat: 0, lng: 179 }, { lat: 0, lng: -179 }) - 90) < 1e-9);
});

test('compass points cover 45 degrees each and wrap at north', () => {
  for (const [degrees, name] of [
    [0, 'north'], [22.4, 'north'], [22.6, 'northeast'], [90, 'east'], [135, 'southeast'],
    [180, 'south'], [225, 'southwest'], [270, 'west'], [315, 'northwest'],
    [337.4, 'northwest'], [337.6, 'north'], [359.9, 'north'], [-45, 'northwest'],
  ]) {
    assert.equal(compassPoint(degrees), name, String(degrees));
  }
});

test('first letters ignore accents and leading punctuation', () => {
  assert.equal(firstLetter('İzmir'), 'I');
  assert.equal(firstLetter('Ürümqi'), 'U');
  assert.equal(firstLetter("'s-Hertogenbosch"), 'S');
  assert.equal(firstLetter('osaka'), 'O');
});

test('there are five hints, and the flag has three times the chance of each other', () => {
  assert.deepEqual(HINTS.map((h) => h.type), ['flag', 'letter', 'direction', 'slice', 'distance']);
  assert.deepEqual(HINTS.map((h) => h.weight), [3, 1, 1, 1, 1]);
  // Spread random values evenly: each hint's share must match its weight.
  const counts = {};
  const steps = 7000;
  for (let i = 0; i < steps; i++) {
    const { type } = pickWeighted(HINTS, () => (i + 0.5) / steps);
    counts[type] = (counts[type] ?? 0) + 1;
  }
  assert.deepEqual(counts, { flag: 3000, letter: 1000, direction: 1000, slice: 1000, distance: 1000 });
  assert.equal(pickWeighted(HINTS, () => 0.999999).type, 'distance');
});

test('each hint says the right thing', () => {
  const answer = byId('shanghai-cn');
  const hint = (type) => makeHint(tokyo, answer, choose(type));
  assert.equal(hint('flag').flag, 'cn');
  assert.ok(!hint('flag').text.includes('China'));
  assert.equal(hint('letter').text, 'The answer starts with “S”.');
  assert.equal(hint('direction').text, 'The answer is west of Tokyo.');
  assert.deepEqual(hint('distance').guide, { kind: 'distance', km: haversineKm(tokyo, answer) });
  assert.match(hint('distance').text, /dashed line, 1,7\d\d km from Tokyo/);
  assert.equal(hint('slice').guide.widthDegrees, SLICE_DEGREES);
});

test('the slice always holds the answer but is not centered on it', () => {
  const offsets = [];
  for (const bearing of [0, 3, 90, 181, 359]) {
    for (let i = 0; i <= 20; i++) {
      const center = sliceCenter(bearing, () => i / 20);
      const offset = ((bearing - center + 540) % 360) - 180;
      assert.ok(Math.abs(offset) <= SLICE_DEGREES / 2 - 5 + 1e-9, `${bearing} ${center}`);
      offsets.push(Math.round(offset));
    }
  }
  assert.ok(Math.min(...offsets) <= -24 && Math.max(...offsets) >= 24);
});

test('every shipped city can be the answer of every hint, with a flag file', () => {
  const shipped = JSON.parse(readFileSync(new URL('../src/data/cities.json', import.meta.url)));
  for (const city of shipped) {
    assert.ok(existsSync(new URL(`../public/flags/${city.countryCode}.svg`, import.meta.url)), city.name);
    for (const { type } of HINTS) {
      const hint = makeHint(tokyo, city, choose(type));
      assert.ok(hint.type === type && !/undefined|NaN/.test(JSON.stringify(hint)), `${city.name} ${type}`);
    }
  }
});

test('one hint per round: asking again repeats it, and it costs no life', () => {
  const game = newGame();
  const first = takeHint(game, letter);
  assert.equal(takeHint(game, direction), first);
  assert.equal(game.lives, MAX_LIVES);
});

test('no hint after the answer is shown; the next round gets a new one', () => {
  const game = newGame();
  takeHint(game, letter);
  submitGuess(game, 'Shanghai', matcher);
  assert.equal(takeHint(game), null);
  advance(game);
  assert.equal(game.hint, null);
  assert.equal(takeHint(game, letter).text, 'The answer starts with “M”.');
});

test('results remember which rounds used a hint', () => {
  const game = newGame();
  takeHint(game, letter);
  submitGuess(game, 'Shanghai', matcher);
  advance(game);
  submitGuess(game, 'Manila', matcher);
  assert.deepEqual(game.results.map((r) => r.hintUsed), [true, false]);
});

test('no hint ever mentions population', () => {
  const answer = byId('shanghai-cn');
  for (let i = 0; i < 200; i++) {
    const hint = makeHint(tokyo, answer, () => i / 200);
    assert.ok(!/people|population/i.test(hint.text), hint.text);
  }
});

test('a custom game can leave out the flag; the rest stay equally likely', () => {
  const counts = {};
  for (let i = 0; i < 4000; i++) {
    const { type } = makeHint(tokyo, byId('shanghai-cn'), () => (i + 0.5) / 4000, { exclude: ['flag'] });
    counts[type] = (counts[type] ?? 0) + 1;
  }
  assert.deepEqual(counts, { letter: 1000, direction: 1000, slice: 1000, distance: 1000 });
});

test('takeHint passes the exclusion on', () => {
  for (let i = 0; i < 20; i++) {
    const game = newGame();
    assert.notEqual(takeHint(game, () => i / 20, { exclude: ['flag'] }).type, 'flag');
  }
});
