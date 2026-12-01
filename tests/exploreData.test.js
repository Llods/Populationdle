import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loadCities } from '../src/cities.js';
import {
  barColor, barHeight, baseRadiusDegrees, cardFor, cardPosition, dotRadiusDegrees, easeToward,
  flagEmoji, MAX_BAR_HEIGHT, PIN_SHARE, rankCities, regionOf, RISE_FROM, RISE_FULL, riseAt,
  slopeHeight,
} from '../src/exploreData.js';

const cities = JSON.parse(readFileSync(new URL('../src/data/cities.json', import.meta.url)));
const city = (name, population, extra = {}) => ({
  id: name, name, country: 'X', countryCode: 'jp', population, ...extra,
});

test('ranks go from 1 by population, ties share a rank, input is untouched', () => {
  const list = [city('c', 5), city('a', 9), city('d', 5), city('e', 1)];
  assert.deepEqual(rankCities(list).map((c) => [c.name, c.worldRank]), [['a', 1], ['c', 2], ['d', 2], ['e', 4]]);
  assert.deepEqual(list.map((c) => c.name), ['c', 'a', 'd', 'e']);
  assert.ok(!('worldRank' in list[0]));
});

test('the shipped cities are all ranked in order', () => {
  const ranked = rankCities(cities);
  assert.equal(ranked.length, cities.length);
  assert.deepEqual(ranked.slice(0, 3).map((c) => [c.name, c.worldRank]), [['Guangzhou', 1], ['Shanghai', 2], ['Tokyo', 3]]);
  ranked.forEach((c, i) => {
    assert.equal(c.worldRank, 1 + ranked.filter((o) => o.population > c.population).length, c.name);
    if (i) assert.ok(c.population <= ranked[i - 1].population);
  });
});

test('flags come from the country code', () => {
  assert.equal(flagEmoji('jp'), '🇯🇵');
  assert.equal(flagEmoji('US'), '🇺🇸');
  for (const bad of ['', 'jpn', '1a', undefined]) assert.equal(flagEmoji(bad), '');
  for (const c of cities) assert.equal([...flagEmoji(c.countryCode)].length, 2, c.name);
});

test('province, state or region shows only when there is one', () => {
  assert.deepEqual(regionOf({ province: 'Ontario' }), ['Province', 'Ontario']);
  assert.deepEqual(regionOf({ state: ' Illinois ' }), ['State', 'Illinois']);
  assert.deepEqual(regionOf({ province: '  ', region: 'Kansai' }), ['Region', 'Kansai']);
  assert.equal(regionOf({ province: '', state: '' }), null);
  assert.equal(regionOf({}), null);
});

test('the card lists its details in order', () => {
  assert.deepEqual(cardFor({ ...city('Tokyo', 37_400_000), country: 'Japan', worldRank: 1 }), {
    name: 'Tokyo',
    country: '🇯🇵 Japan',
    rows: [['Population', '37,400,000'], ['World Rank', '#1']],
  });
  const toronto = cardFor({ ...city('Toronto', 8_300_000, { province: 'Ontario' }), worldRank: 58 });
  assert.deepEqual(toronto.rows.map((r) => r.join(': ')), ['Province: Ontario', 'Population: 8,300,000', 'World Rank: #58']);
});

test('the optional region fields pass validation, but only as text', () => {
  const base = cities[0];
  for (const extra of [{ province: 'A' }, { state: '' }, { region: 'B' }]) {
    assert.equal(loadCities([{ ...base, ...extra }]).length, 1);
  }
  assert.throws(() => loadCities([{ ...base, province: 5 }]), /province/);
});

test('heights follow a square-root curve up to the tallest', () => {
  assert.equal(barHeight(100, 100), MAX_BAR_HEIGHT);
  assert.equal(barHeight(25, 100), MAX_BAR_HEIGHT / 2);
  const heights = rankCities(cities).map((c) => barHeight(c.population, cities[0].population));
  assert.ok(heights.every((h, i) => !i || h <= heights[i - 1]));
  assert.ok(heights.at(-1) > MAX_BAR_HEIGHT * 0.12, 'the smallest bar is still visible');
});

test('bar colors run along the gradient', () => {
  assert.equal(barColor(100, 100), 'rgb(255, 130, 70)');
  assert.equal(barColor(0, 100), 'rgb(55, 190, 235)');
  assert.equal(barColor(12.25, 100), 'rgb(70, 235, 150)');
  for (const c of cities) assert.match(barColor(c.population, 73_600_000), /^rgb\(\d+, \d+, \d+\)$/);
});

test('the card stays beside the cursor and inside the screen', () => {
  const card = { width: 200, height: 120 };
  const view = { width: 800, height: 600 };
  assert.deepEqual(cardPosition({ x: 100, y: 100 }, card, view), { left: 116, top: 116 });
  assert.deepEqual(cardPosition({ x: 790, y: 590 }, card, view), { left: 574, top: 454 });
  for (let x = 0; x <= 320; x += 20) {
    for (let y = 0; y <= 560; y += 20) {
      const { left, top } = cardPosition({ x, y }, { width: 240, height: 150 }, { width: 320, height: 560 });
      assert.ok(left >= 8 && left + 240 <= 312 && top >= 8 && top + 150 <= 552, `${x},${y}`);
    }
  }
});

test('a peak slopes smoothly from the ground up into its pin', () => {
  assert.equal(slopeHeight(0), 1);
  assert.equal(slopeHeight(PIN_SHARE), 1);
  assert.equal(slopeHeight(1), 0);
  const heights = Array.from({ length: 101 }, (_, i) => slopeHeight(i / 100));
  assert.ok(heights.every((h, i) => !i || h <= heights[i - 1]));
  // Hollow: the outer half climbs far less than the inner half.
  assert.ok(slopeHeight(0.5) < 0.2 && slopeHeight(0.2) > 0.55);
});

test('bigger cities get a wider base, always wider than their dot', () => {
  assert.ok(baseRadiusDegrees(100, 100) > baseRadiusDegrees(10, 100));
  for (const c of cities) {
    assert.ok(dotRadiusDegrees(c.population, 73_600_000) < baseRadiusDegrees(c.population, 73_600_000));
  }
});

test('cities are dots from afar and rise fully as the camera nears', () => {
  assert.equal(riseAt(2.2), 0); // Explore's opening height
  assert.equal(riseAt(RISE_FROM), 0);
  assert.equal(riseAt(RISE_FULL), 1);
  assert.equal(riseAt(0.3), 1);
  const steps = Array.from({ length: 60 }, (_, i) => riseAt(RISE_FROM - (i * (RISE_FROM - RISE_FULL)) / 59));
  assert.ok(steps.every((v, i) => !i || v >= steps[i - 1]));
  assert.ok(steps[30] > 0.4 && steps[30] < 0.6);
});

test('peaks ease toward a new height and arrive', () => {
  const afterHalfSecond = Array.from({ length: 30 }).reduce((v) => easeToward(v, 1, 1 / 60), 0);
  assert.ok(afterHalfSecond > 0.5 && afterHalfSecond < 0.8, String(afterHalfSecond));
  let value = 0;
  for (let i = 0; i < 300; i++) value = easeToward(value, 1, 1 / 60);
  assert.equal(value, 1);
  assert.ok(easeToward(1, 0, 1 / 60) < 1 && easeToward(1, 0, 1 / 60) > 0.9);
  assert.equal(easeToward(0.3, 0.9, 0), 0.3);
});
