import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dateLineTrim, levelFor, mercatorY, tileAt, tileBounds, tileOpacity } from '../src/tileMath.js';

const near = (a, b, tolerance = 1e-3) => assert.ok(Math.abs(a - b) <= tolerance, `${a} vs ${b}`);

test('Mercator rows run from top to bottom with the equator halfway', () => {
  near(mercatorY(0), 0.5);
  near(mercatorY(85.0511), 0);
  near(mercatorY(-90), 1);
});

test('known tile numbers, including wrapping at the date line', () => {
  assert.deepEqual(tileAt(35.68, 139.69, 8), { x: 227, y: 100, level: 8 });
  assert.deepEqual(tileAt(0, 181, 3), tileAt(0, -179, 3));
  assert.deepEqual(tileAt(89.9, -180, 4), { x: 0, y: 0, level: 4 });
});

test('a point lies inside the bounds of its own tile', () => {
  for (const [lat, lng, level] of [[35.7, 139.7, 8], [-33.9, 18.4, 5], [64.1, -21.9, 7]]) {
    const b = tileBounds(tileAt(lat, lng, level));
    assert.ok(lat <= b.north && lat >= b.south && lng >= b.west && lng <= b.east);
  }
});

test('neighboring tiles meet exactly', () => {
  const here = tileBounds({ x: 10, y: 11, level: 5 });
  near(here.south, tileBounds({ x: 10, y: 12, level: 5 }).north, 1e-9);
  near(here.east, tileBounds({ x: 11, y: 11, level: 5 }).west, 1e-9);
});

test('closer views ask for finer levels, within the limits', () => {
  const limits = { min: 3, max: 8 };
  assert.equal(levelFor(100, 0, limits), 3);
  assert.ok(levelFor(1.5, 35, limits) < levelFor(0.7, 35, limits) + 1);
  assert.equal(levelFor(0.01, 35, limits), 8);
});

test('tiles are hidden when far out, full when close, and fade between', () => {
  const fade = { startAt: 1.1, fullAt: 0.55 };
  assert.equal(tileOpacity(2, fade), 0);
  assert.equal(tileOpacity(1.1, fade), 0);
  assert.equal(tileOpacity(0.2, fade), 1);
  near(tileOpacity(0.825, fade), 0.5);
});

test('only tiles ending at the date line are trimmed, by more at finer levels', () => {
  assert.equal(dateLineTrim({ x: 126, level: 7 }), 0);
  assert.equal(dateLineTrim({ x: 0, level: 7 }), 0);
  assert.equal(dateLineTrim({ x: 127, level: 7 }), 5 / 256);
  assert.equal(dateLineTrim({ x: 255, level: 8 }), 9 / 256);
  assert.equal(dateLineTrim({ x: 7, level: 3 }), 2 / 256);
});
