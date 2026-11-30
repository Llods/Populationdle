import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { EARTH_RADIUS_KM, haversineKm, MAX_DISTANCE_KM } from '../src/geo.js';
import {
  buildRing, buildRings, citiesInRing, measureFrom, pickStartCity, RULES,
} from '../src/rings.js';

const cities = JSON.parse(
  readFileSync(new URL('./fixtures/cities-small.json', import.meta.url)),
);
const byId = (id) => cities.find((city) => city.id === id);
const near = (actual, expected, tolerance) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} vs ${expected}`);
const entry = (id, distanceKm, population = 1) => ({
  city: { id, population },
  distanceKm,
});
const ids = (list) => list.map(({ city }) => city.id);

test('haversine: known city distances', () => {
  near(haversineKm(byId('london-gb'), byId('paris-fr')), 344, 3);
  near(haversineKm(byId('new-york-us'), byId('london-gb')), 5570, 15);
  near(haversineKm(byId('tokyo-jp'), byId('osaka-jp')), 397, 5);
});

test('haversine: identical, symmetric, date line, pole and opposite points', () => {
  const degree = (Math.PI / 180) * EARTH_RADIUS_KM;
  assert.equal(haversineKm({ lat: 10, lng: 20 }, { lat: 10, lng: 20 }), 0);
  const [a, b] = [byId('cairo-eg'), byId('lima-pe')];
  near(haversineKm(a, b), haversineKm(b, a), 1e-9);
  near(haversineKm({ lat: 0, lng: 179 }, { lat: 0, lng: -179 }), 2 * degree, 1e-6);
  near(haversineKm({ lat: 89, lng: 0 }, { lat: 89, lng: 180 }), 2 * degree, 1e-6);
  near(haversineKm({ lat: 30, lng: 40 }, { lat: -30, lng: -140 }), MAX_DISTANCE_KM, 1e-3);
});

test('measureFrom skips the start city and sorts nearest first', () => {
  const measured = measureFrom(byId('tokyo-jp'), cities);
  assert.equal(measured.length, cities.length - 1);
  assert.ok(!ids(measured).includes('tokyo-jp'));
  assert.ok(measured.every((m, i) => i === 0 || m.distanceKm >= measured[i - 1].distanceKm));
});

test('ring boundaries: excludes the inner edge, includes the outer edge', () => {
  const list = [entry('inner', 100), entry('in', 150), entry('outer', 200), entry('out', 200.001)];
  assert.deepEqual(ids(citiesInRing(list, 100, 200)), ['in', 'outer']);
});

test('target is the most populous; ties go to the nearer city', () => {
  const list = [entry('small', 110, 1), entry('far-big', 180, 9), entry('near-big', 120, 9)];
  assert.deepEqual(ids(citiesInRing(list, 100, 200)), ['near-big', 'far-big', 'small']);
});

test('first ring stays at 250 km when it already has 3 cities', () => {
  const ring = buildRing([entry('a', 10), entry('b', 20), entry('c', 250)], 0);
  assert.equal(ring.outerKm, 250);
  assert.equal(ring.candidates.length, 3);
});

test('rings grow in 100 km steps until they hold 3 cities', () => {
  const list = [entry('a', 300), entry('b', 900), entry('c', 1234)];
  assert.equal(buildRing(list, 0).outerKm, 1250);
  const later = [entry('old', 400), entry('d', 460), entry('e', 470), entry('f', 650)];
  assert.equal(buildRing(later, 450).outerKm, 650);
});

test('fewer than 3 cities left: take them all; none left: null', () => {
  const ring = buildRing([entry('a', 100), entry('b', 900)], 500);
  assert.deepEqual(ids(ring.candidates), ['b']);
  assert.equal(ring.outerKm, 900);
  assert.equal(buildRing([entry('a', 100)], 500), null);
});

test('radius never passes half way around the globe', () => {
  const ring = buildRing([entry('opposite', MAX_DISTANCE_KM)], 19950);
  assert.equal(ring.outerKm, MAX_DISTANCE_KM);
  assert.equal(ring.target.city.id, 'opposite');
});

test('every starting city gets 5 valid, non-overlapping, minimal rings', () => {
  for (const start of cities) {
    const rings = buildRings(start, cities);
    assert.equal(rings.length, RULES.rounds, start.id);
    const used = new Set();
    let inner = 0;
    for (const ring of rings) {
      assert.equal(ring.innerKm, inner);
      assert.ok(ring.candidates.length >= RULES.minCandidates, start.id);
      for (const { city, distanceKm } of ring.candidates) {
        assert.ok(distanceKm > ring.innerKm && distanceKm <= ring.outerKm);
        assert.ok(city.id !== start.id && !used.has(city.id));
        used.add(city.id);
        assert.ok(city.population <= ring.target.city.population);
      }
      // One step smaller would have been too few (unless already at the minimum).
      const smallest = inner === 0 ? RULES.initialRadiusKm : inner + RULES.stepKm;
      if (ring.outerKm > smallest) {
        const fewer = ring.candidates.filter((c) => c.distanceKm <= ring.outerKm - RULES.stepKm);
        assert.ok(fewer.length < RULES.minCandidates, start.id);
      }
      inner = ring.outerKm;
    }
  }
});

test('pickStartCity uses the random source and rejects tiny datasets', () => {
  const first = () => 0;
  assert.equal(pickStartCity(cities, { random: first }).id, cities[0].id);
  assert.equal(pickStartCity(cities, { random: () => 0.999999 }).id, cities.at(-1).id);
  assert.equal(pickStartCity(cities, { random: first, excludeId: cities[0].id }).id, cities[1].id);
  assert.throws(() => pickStartCity(cities.slice(0, 5)), /too small/);
});
