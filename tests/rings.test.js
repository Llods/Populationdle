import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { EARTH_RADIUS_KM, haversineKm, MAX_DISTANCE_KM } from '../src/geo.js';
import {
  buildRings, citiesInRing, measureFrom, pickStartCity, RULES,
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

// Cities placed due east along the equator, at exact distances from the start.
const at = (id, km, population = 1) => ({
  id, population, lat: 0, lng: ((km / EARTH_RADIUS_KM) * 180) / Math.PI,
});
const origin = at('origin', 0);
const spread = (distances) => [origin, ...distances.map((km, i) => at(`c${i}`, km, i + 1))];
const widthsOf = (rings) => rings.map((r) => r.outerKm - r.innerKm);

test('evenly spaced cities give identical rings at the minimum size', () => {
  const distances = [0, 1, 2, 3, 4].flatMap((r) => [50, 120, 200].map((d) => r * 250 + d));
  assert.deepEqual(widthsOf(buildRings(origin, spread(distances))), [250, 250, 250, 250, 250]);
});

test('a wide first circle makes the later rings wide too', () => {
  // The third city is 2,000 km away; later cities are packed tightly beyond it.
  const distances = [100, 900, 1990, ...Array.from({ length: 200 }, (_, i) => 2010 + i * 40)];
  const widths = widthsOf(buildRings(origin, spread(distances)));
  assert.ok(widths[0] >= 1990);
  assert.ok(Math.min(...widths) >= 1600, widths.join());
});

test('a dataset too small for every round gives no rings', () => {
  assert.deepEqual(buildRings(origin, spread([10, 20, 30])), []);
});

// Both city lists: the fixed test one, and the one the game ships with.
const shipped = JSON.parse(readFileSync(new URL('../src/data/cities.json', import.meta.url)));
for (const [label, list] of [['test', cities], ['shipped', shipped]]) {
  test(`${label} list: every start gets 5 similar, valid, non-overlapping rings`, () => {
    let playable = 0;
    for (const start of list) {
      const rings = buildRings(start, list);
      // The sparse test list can't fill 5 similar rings from every city (the
      // game skips those). Every city in the shipped list must work.
      if (label === 'test' && rings.length === 0) continue;
      playable += 1;
      assert.equal(rings.length, RULES.rounds, start.name);
      const widths = widthsOf(rings);
      assert.ok(
        Math.max(...widths) <= Math.min(...widths) * RULES.maxWidthRatio + 1e-6,
        `${start.name}: ${widths.join()}`,
      );
      const used = new Set();
      let inner = 0;
      for (const ring of rings) {
        assert.equal(ring.innerKm, inner);
        assert.ok(ring.candidates.length >= RULES.minCandidates, start.name);
        for (const { city, distanceKm } of ring.candidates) {
          assert.ok(distanceKm > ring.innerKm && distanceKm <= ring.outerKm);
          assert.ok(city.id !== start.id && !used.has(city.id));
          used.add(city.id);
          assert.ok(city.population <= ring.target.city.population);
        }
        inner = ring.outerKm;
      }
    }
    assert.ok(playable >= (label === 'shipped' ? list.length : list.length * 0.8), String(playable));
  });
}

test('pickStartCity uses the random source and rejects tiny datasets', () => {
  const first = () => 0;
  assert.equal(pickStartCity(cities, { random: first }).id, cities[0].id);
  assert.equal(pickStartCity(cities, { random: () => 0.999999 }).id, cities.at(-1).id);
  assert.equal(pickStartCity(cities, { random: first, excludeId: cities[0].id }).id, cities[1].id);
  assert.throws(() => pickStartCity(cities.slice(0, 5)), /too small/);
});
