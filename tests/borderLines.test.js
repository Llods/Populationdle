import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { mesh } from 'topojson-client';
import { borderSegments } from '../src/borderLines.js';

test('long steps are split into short ones that join up', () => {
  const segments = borderSegments([[[0, 0], [10, 5]]]);
  assert.equal(segments.length, 5);
  assert.deepEqual(segments[0][0], [0, 0]);
  assert.deepEqual(segments.at(-1)[1], [10, 5]);
  segments.slice(1).forEach((s, i) => assert.deepEqual(s[0], segments[i][1]));
});

test('crossing the date line goes the short way', () => {
  const [[from, to]] = borderSegments([[[179.5, 10], [-179.5, 10]]]);
  assert.equal(from[0], 179.5);
  assert.equal(to[0], 180.5);
});

test('false edges along the date line and South Pole are dropped', () => {
  assert.equal(borderSegments([[[180, 10], [180, 20]]]).length, 0);
  assert.equal(borderSegments([[[-180, -90], [-90, -90]]]).length, 0);
});

test('the real map gives only short, valid segments', () => {
  const atlas = JSON.parse(
    readFileSync(new URL('../node_modules/world-atlas/countries-50m.json', import.meta.url)),
  );
  const segments = borderSegments(mesh(atlas, atlas.objects.countries).coordinates);
  assert.ok(segments.length > 50_000);
  for (const [a, b] of segments) {
    assert.ok(Math.abs(a[0] - b[0]) <= 2.0001 && Math.abs(a[1] - b[1]) <= 2.0001);
    assert.ok(Math.abs(a[1]) <= 90 && Math.abs(b[1]) <= 90);
    // Nothing runs along the cut itself. (Real coast that crosses it may pass
    // 180: that's the short way round.)
    assert.ok(!(Math.abs(Math.abs(a[0]) - 180) < 0.01 && Math.abs(Math.abs(b[0]) - 180) < 0.01));
  }
});
