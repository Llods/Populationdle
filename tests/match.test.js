import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createMatcher, editDistance, normalize } from '../src/match.js';

const cities = JSON.parse(readFileSync(new URL('./fixtures/cities-small.json', import.meta.url)));
const matcher = createMatcher(cities);
const found = (text) => matcher.find(text).cities.map((c) => c.id);

test('normalize drops case, accents, punctuation and extra spaces', () => {
  assert.equal(normalize('  SÃO -  Paulo '), 'sao paulo');
  assert.equal(normalize('Reykjavík'), 'reykjavik');
  assert.equal(normalize('Łódź'), 'lodz');
  assert.equal(normalize("Xi'an"), 'xian');
});

test('every name, alias and "name, country" resolves to its own city', () => {
  for (const city of cities) {
    for (const name of [city.name, ...city.aliases]) {
      for (const text of [name, name.toUpperCase(), `  ${name}  `, `${name}, ${city.country}`]) {
        assert.deepEqual(matcher.find(text), { cities: [city], corrected: false, parts: {} }, text);
      }
    }
  }
});

test('accents and spacing are optional', () => {
  assert.deepEqual(found('sao paulo'), ['sao-paulo-br']);
  assert.deepEqual(found('saopaulo'), ['sao-paulo-br']);
  assert.deepEqual(found('bogota'), ['bogota-co']);
  assert.deepEqual(found('new    york'), ['new-york-us']);
});

test('edit distance counts a swap of neighbors as one edit', () => {
  assert.equal(editDistance('tokyo', 'tokyo'), 0);
  assert.equal(editDistance('tokyo', 'tokoy'), 1);
  assert.equal(editDistance('tokyo', 'toky'), 1);
  assert.equal(editDistance('', 'abc'), 3);
});

test('small typos are forgiven and flagged', () => {
  for (const [typed, id] of [
    ['Shangai', 'shanghai-cn'],
    ['Lodnon', 'london-gb'],
    ['Istambul', 'istanbul-tr'],
    ['Buenos Aries', 'buenos-aires-ar'],
    ['Johanesburg', 'johannesburg-za'],
  ]) {
    assert.deepEqual(matcher.find(typed), { cities: [cities.find((c) => c.id === id)], corrected: true, parts: {} }, typed);
  }
});

test('different places are not mistaken for dataset cities', () => {
  for (const typed of ['Laos', 'Rom', 'Merlin', 'Dakar', 'Kyoto', 'Tokio City', 'xyzzy', '東京', '', '  ,, ']) {
    assert.deepEqual(found(typed), [], typed);
  }
});

test('a typo equally close to two cities matches neither', () => {
  const make = (name) => ({ id: name, name, country: 'X', aliases: [] });
  const pair = createMatcher([make('Marton'), make('Martin')]);
  assert.deepEqual(pair.find('Martan').cities, []);
});

test('cities sharing a name are all returned', () => {
  const make = (id, country) => ({ id, name: 'Springfield', country, aliases: [] });
  const twins = createMatcher([make('a', 'A'), make('b', 'B')]);
  assert.equal(twins.find('springfield').cities.length, 2);
  assert.deepEqual(twins.find('Springfield, B').cities.map((c) => c.id), ['b']);
});

test('suggestion order ignores population and dataset order', () => {
  const scrambled = createMatcher(
    [...cities].reverse().map((c, i) => ({ ...c, population: ((i * 7919) % 997) + 1 })),
  );
  for (const query of ['sa', 'ba', 'lo', 'ma', 'new', 'de']) {
    assert.deepEqual(
      scrambled.suggest(query).map((c) => c.id),
      matcher.suggest(query).map((c) => c.id),
      query,
    );
  }
});

test('suggestions list the exact name, then name starts, then others, each A to Z', () => {
  const make = (name, aliases = []) => ({ id: name, name, country: 'X', aliases, population: 1 });
  const list = createMatcher(
    ['Limassol', 'Port Lima', 'Lima', 'Limache'].map((n) => make(n)),
  );
  assert.deepEqual(list.suggest('lima').map((c) => c.name), ['Lima', 'Limache', 'Limassol', 'Port Lima']);
});

test('a city’s own name is preferred over another city’s alias', () => {
  const make = (id, name, population, aliases = []) => ({ id, name, country: id, population, aliases });
  const list = createMatcher([make('a', 'Bigtown', 900, ['Smallville']), make('b', 'Smallville', 5)]);
  assert.deepEqual(list.find('smallville').cities.map((c) => c.id), ['b', 'a']);
});

test('suggestions need 2 letters and also match later words and aliases', () => {
  assert.deepEqual(matcher.suggest('s'), []);
  assert.ok(matcher.suggest('paulo').some((c) => c.id === 'sao-paulo-br'));
  assert.ok(matcher.suggest('bomb').some((c) => c.id === 'mumbai-in'));
  assert.ok(matcher.suggest('sa').length <= 8);
});

test('"did you mean" offers near misses without accepting them', () => {
  assert.deepEqual(found('Seul'), []);
  assert.ok(matcher.similar('Seul').some((c) => c.id === 'seoul-kr'));
});

test('included places match their area, are flagged, and show up in suggestions', () => {
  const area = { id: 'o', name: 'Osaka', country: 'Japan', aliases: [], includes: ['Kyoto', 'Kobe'], population: 9 };
  const list = createMatcher([area]);
  assert.deepEqual(list.find('kyoto').parts, { o: 'Kyoto' });
  assert.deepEqual(list.find('Kyoto, Japan').parts, { o: 'Kyoto' });
  assert.deepEqual([list.find('Kyotto').corrected, list.find('Kyotto').parts.o], [true, 'Kyoto']);
  assert.deepEqual(list.find('osaka').parts, {});
  assert.deepEqual(list.suggest('kyo'), [area]);
  assert.equal(list.suggestedPart(area, 'kyo'), 'Kyoto');
  assert.equal(list.suggestedPart(area, 'osa'), undefined);
});
