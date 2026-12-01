// The daily game: everything that is random in a game, worked out from the
// date, so every player gets the same one. No DOM code here.
//
// "Today" is the date on the player's own clock (as in most daily word games),
// so a new game starts at their local midnight.
import { buildRings, RULES } from './rings.js';

// Day 1 of the daily game.
const FIRST_DAY = { year: 2026, month: 12, day: 1 };
const MS_PER_DAY = 86_400_000;

const dayCount = (year, month, day) => Date.UTC(year, month - 1, day) / MS_PER_DAY;

/** "2026-12-01" for the local date of `date`. */
export const dateKey = (date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');

/** 1 on the first day, 2 the next, and so on. Unaffected by clock changes. */
export const dailyNumber = (date) =>
  dayCount(date.getFullYear(), date.getMonth() + 1, date.getDate()) -
  dayCount(FIRST_DAY.year, FIRST_DAY.month, FIRST_DAY.day) +
  1;

/**
 * A repeatable stand-in for Math.random: the same `seed` text always gives the
 * same numbers. It uses only whole-number math, so every browser agrees.
 * (FNV-1a turns the text into a number; mulberry32 makes the sequence.)
 */
export function seededRandom(seed) {
  let state = 2166136261;
  for (const char of seed) {
    state = Math.imul(state ^ char.codePointAt(0), 16777619);
  }
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * All the cities in a fixed, shuffled order that doesn't depend on the order of
 * the data file. The daily game walks through it, so no starting city repeats
 * until every one has had its day.
 */
export function dailyOrder(cities) {
  const order = [...cities].sort((a, b) => (a.id < b.id ? -1 : 1));
  const random = seededRandom('populationdle-order');
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/** The starting city for the day `date` falls on. */
export function dailyStartCity(cities, date) {
  const order = dailyOrder(cities);
  const length = order.length;
  const first = (((dailyNumber(date) - 1) % length) + length) % length;
  for (let step = 0; step < length; step++) {
    const city = order[(first + step) % length];
    if (buildRings(city, cities).length === RULES.rounds) return city;
  }
  throw new Error(`The dataset is too small to play ${RULES.rounds} rounds.`);
}

/** The random source for one circle's hint in the daily game. */
export const dailyHintRandom = (date, roundIndex) =>
  seededRandom(`populationdle-hint:${dateKey(date)}:${roundIndex}`);
