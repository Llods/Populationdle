import assert from 'node:assert/strict';
import { test } from 'node:test';
import { easeInOut, viewBetween } from '../src/camera.js';

const near = (actual, expected, tolerance = 1e-6) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} vs ${expected}`);

test('easing starts and ends gently', () => {
  assert.equal(easeInOut(0), 0);
  near(easeInOut(0.5), 0.5);
  near(easeInOut(1), 1);
  assert.ok(easeInOut(0.05) < 0.01 && easeInOut(0.95) > 0.99);
});

test('a glide begins and ends exactly on the two views', () => {
  const from = { lat: 10, lng: 20, altitude: 0.2 };
  const to = { lat: -30, lng: 100, altitude: 1.8 };
  for (const [t, want] of [[0, from], [1, to]]) {
    const view = viewBetween(from, to, t);
    for (const key of ['lat', 'lng', 'altitude']) near(view[key], want[key]);
  }
});

test('the center crosses the date line the short way', () => {
  const view = viewBetween({ lat: 0, lng: 170, altitude: 1 }, { lat: 0, lng: -170, altitude: 1 }, 0.5);
  near(Math.abs(view.lng), 180);
});

test('zoom is a steady ratio, and an unmoved center stays put', () => {
  const here = { lat: 35, lng: 139, altitude: 0.2 };
  const view = viewBetween(here, { ...here, altitude: 0.8 }, 0.5);
  near(view.altitude, 0.4);
  near(view.lat, 35);
  near(view.lng, 139);
});
