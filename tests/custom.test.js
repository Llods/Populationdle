import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loadCities } from '../src/cities.js';
import {
  ANY_REGION, customLabel, DIFFICULTIES, REGIONS, regionChoices, regionOf, startChoices,
} from '../src/custom.js';
import { createGame, currentRing, skipRound } from '../src/game.js';
import { createMatcher } from '../src/match.js';
import { buildRings, pickStartCity, RULES } from '../src/rings.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../src/data/${name}`, import.meta.url)));
const all = loadCities(read('cities-all.json')); // validates every record
const original = read('cities.json');
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const lastRings = (rules) => all.map((c) => buildRings(c, all, rules).at(-1).outerKm);

test('the full list has every area on the page, including the original 406', () => {
  assert.equal(all.length, 652);
  assert.equal(new Set(all.map((c) => c.id)).size, all.length);
  assert.equal(new Set(all.map((c) => `${c.name}, ${c.country}`)).size, all.length);
  const byId = new Map(all.map((c) => [c.id, c]));
  for (const city of original) assert.deepEqual(byId.get(city.id), city, city.name);
  assert.ok(all.every((c, i) => !i || c.population <= all[i - 1].population));
});

test('every new country has a flag image', () => {
  for (const c of all) {
    assert.ok(readFileSync(new URL(`../public/flags/${c.countryCode}.svg`, import.meta.url)).length, c.country);
  }
});

test('every city belongs to exactly one region', () => {
  for (const city of all) assert.ok(regionOf(city), `${city.name} (${city.countryCode})`);
  const codes = Object.values(REGIONS).flatMap((r) => r.countries);
  assert.equal(new Set(codes).size, codes.length);
  assert.equal(regionChoices(all).reduce((n, r) => n + r.count, 0), all.length);
  assert.ok(regionChoices(all).every((r) => r.count > 0));
});

test('regions put countries where expected', () => {
  const region = (name) => regionOf(all.find((c) => c.name === name));
  assert.equal(region('Tokyo'), 'east-asia');
  assert.equal(region('Jakarta'), 'southeast-asia-oceania');
  assert.equal(region('Sydney'), 'southeast-asia-oceania');
  assert.equal(region('Tashkent'), 'central-asia');
  assert.equal(region('Tehran'), 'middle-east');
  assert.equal(region('Istanbul'), 'middle-east');
  assert.equal(region('Mumbai'), 'south-asia');
  assert.equal(region('Cairo'), 'africa');
  assert.equal(region('Moscow'), 'europe');
  assert.equal(region('Mexico City'), 'north-america');
  assert.equal(region('Lima'), 'south-america');
});

test('Normal uses the original ring rules', () => {
  assert.equal(DIFFICULTIES.normal.rules, RULES);
});

test('every difficulty gives every city a full game', () => {
  for (const [name, { rules }] of Object.entries(DIFFICULTIES)) {
    for (const city of all) {
      const rings = buildRings(city, all, rules);
      assert.equal(rings.length, 5, `${name} ${city.name}`);
      assert.ok(rings.every((r) => r.candidates.length >= rules.minCandidates), `${name} ${city.name}`);
    }
  }
});

test('the harder the level, the smaller the rings', () => {
  const sizes = ['easy', 'normal', 'hard', 'expert'].map((d) => median(lastRings(DIFFICULTIES[d].rules)));
  assert.ok(sizes.every((s, i) => !i || s < sizes[i - 1]), sizes.join());
});

test('a custom start always comes from the chosen region', () => {
  for (const { key } of regionChoices(all)) {
    for (const { rules } of Object.values(DIFFICULTIES)) {
      assert.equal(regionOf(pickStartCity(all, { rules, from: startChoices(all, key) })), key);
    }
  }
  assert.equal(startChoices(all, ANY_REGION), all);
});

test('cities only in the full list can be named and are answers', () => {
  const matcher = createMatcher(all);
  const extra = all.find((c) => !original.some((o) => o.id === c.id));
  assert.equal(matcher.find(extra.name).cities[0].id, extra.id);
  const answers = new Set();
  for (const start of all.slice(0, 120)) for (const r of buildRings(start, all)) answers.add(r.target.city.id);
  assert.ok([...answers].some((id) => !original.some((o) => o.id === id)));
});

test('a custom game plays through to the end', () => {
  const { rules } = DIFFICULTIES.expert;
  const start = pickStartCity(all, { rules, from: startChoices(all, 'central-asia') });
  const game = createGame(start, buildRings(start, all, rules));
  while (game.status !== 'over') {
    assert.ok(currentRing(game).target);
    skipRound(game);
  }
  assert.equal(game.results.length, 5);
});

test('end screen label', () => {
  assert.equal(customLabel({ difficulty: 'hard', region: 'east-asia' }), 'Custom · Hard · East Asia');
  assert.equal(customLabel({ difficulty: 'easy', region: '' }), 'Custom · Easy · Anywhere');
});
