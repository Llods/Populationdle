// Checks on the real city list that the game ships with.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadCities } from '../src/cities.js';
import { createMatcher } from '../src/match.js';
import { buildRings, RULES } from '../src/rings.js';

const cities = loadCities(); // also validates every record
const matcher = createMatcher(cities);
const first = (text) => matcher.find(text).cities[0];

test('has the top 400 urban areas, ties at the cutoff included', () => {
  assert.ok(cities.length >= 400 && cities.length < 420, String(cities.length));
  const cutoff = cities[399].population;
  assert.ok(cities.slice(400).every((c) => c.population === cutoff), 'only ties past 400');
  assert.ok(cities.every((c, i) => i === 0 || c.population <= cities[i - 1].population));
  assert.ok(new Set(cities.map((c) => c.country)).size > 100);
});

test('familiar names and spellings find the right city', () => {
  for (const [typed, name, country] of [
    ['tokyo', 'Tokyo', 'Japan'], ['New York City', 'New York', 'United States'],
    ['bombay', 'Mumbai', 'India'], ['new delhi', 'Delhi', 'India'],
    ['bangkok', 'Bangkok', 'Thailand'], ['krung thep', 'Bangkok', 'Thailand'],
    ['bangalore', 'Bengaluru', 'India'], ['bengaluru', 'Bengaluru', 'India'], ['kyiv', 'Kyiv', 'Ukraine'], ['kiev', 'Kyiv', 'Ukraine'],
    ['peking', 'Beijing', 'China'],
    ['sao paulo', 'São Paulo', 'Brazil'], ['rio', 'Rio de Janeiro', 'Brazil'],
    ['moscow', 'Moscow', 'Russia'], ['vienna', 'Vienna', 'Austria'], ['cairo', 'Cairo', 'Egypt'],
    ['london', 'London', 'United Kingdom'], ['paris', 'Paris', 'France'],
  ]) {
    const city = first(typed);
    assert.deepEqual([city?.name, city?.country], [name, country], typed);
  }
});

test('a place inside a combined area counts as that area, and says so', () => {
  for (const [typed, area] of [
    ['Kyoto', 'Osaka'], ['Yokohama', 'Tokyo'], ['Shenzhen', 'Guangzhou'],
    ['Giza', 'Cairo'], ['The Hague', 'Rotterdam'], ['Cologne', 'Rhine-Ruhr'],
    ['Islamabad', 'Rawalpindi'], ['Baltimore', 'Washington'],
  ]) {
    const { cities: [city], parts } = matcher.find(typed);
    assert.equal(city?.name, area, typed);
    assert.ok(parts[city.id], `${typed} should be reported as part of ${area}`);
  }
});

test('a city’s own name is never reported as part of another area', () => {
  for (const city of cities) {
    const match = matcher.find(`${city.name}, ${city.country}`);
    assert.equal(match.cities[0].id, city.id, city.name);
    assert.equal(match.parts[city.id], undefined, city.name);
  }
});

test('no two cities look the same to a player', () => {
  const labels = cities.map((c) => `${c.name}, ${c.country}`);
  assert.equal(new Set(labels).size, cities.length);
});

test('every starting city gets 5 rings with at least 3 cities each', () => {
  for (const start of cities) {
    const rings = buildRings(start, cities);
    assert.equal(rings.length, RULES.rounds, start.name);
    assert.ok(rings.every((r) => r.candidates.length >= RULES.minCandidates), start.name);
  }
});
