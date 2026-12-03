// Game state and rules for guessing. No DOM or 3D code here.
//
// A game moves through: guessing -> revealed -> (next round) guessing -> ...
// and after the last round: revealed -> over. Losing the last life goes
// straight from guessing to over. Skipping a round goes straight from guessing
// to the next round (or to over).
import { haversineKm } from './geo.js';
import { makeHint } from './hints.js';
import { prizeAfter } from './scoring.js';

export const MAX_LIVES = 9; // wrong guesses allowed in a whole game

export function createGame(startCity, rings) {
  return {
    startCity,
    rings,
    roundIndex: 0,
    status: 'guessing',
    lives: MAX_LIVES,
    wrongCities: [], // this round only
    hint: null, // this round's hint, once asked for
    results: [], // one entry per finished round
  };
}

export const currentRing = (game) => game.rings[game.roundIndex];
export const isLastRound = (game) => game.roundIndex === game.rings.length - 1;

/** Describe where a wrong guess sits compared with the ring and the answer. */
function describeMiss(game, city) {
  const { innerKm, outerKm, target } = currentRing(game);
  const distanceKm = haversineKm(game.startCity, city);
  let zone = 'inside';
  if (distanceKm > outerKm) zone = 'too-far';
  else if (distanceKm <= innerKm) zone = 'too-close';

  let population = 'same';
  if (city.population < target.city.population) population = 'smaller';
  else if (city.population > target.city.population) population = 'larger';

  return { city, distanceKm, zone, population };
}

function finishRound(game, { correctCity = null, skipped = false } = {}) {
  game.results.push({
    ring: currentRing(game),
    solved: correctCity !== null,
    correctCity, // what the player got right (may tie with the target)
    skipped,
    wrongCities: [...game.wrongCities],
    // Only a solved circle pays out.
    points: correctCity ? prizeAfter(game.wrongCities.length, game.hint !== null) : 0,
    hintUsed: game.hint !== null,
  });
  game.status = 'revealed';
}

/**
 * Apply a typed guess and say what happened, in `type`:
 * - 'correct': solves the round
 * - 'wrong' costs a life; 'game-over' is the wrong guess that costs the last
 * - 'empty', 'unknown', 'start-city', 'repeat': input problems, which cost
 *   nothing
 * - 'ignored': the round isn't accepting guesses
 */
export function submitGuess(game, text, matcher) {
  if (game.status !== 'guessing') return { type: 'ignored' };
  if (!text.trim()) return { type: 'empty' };

  const { cities, corrected, parts } = matcher.find(text);
  if (cities.length === 0) {
    return { type: 'unknown', text: text.trim(), similar: matcher.similar(text) };
  }

  const { target, candidates } = currentRing(game);
  const inRing = (city) => candidates.some((c) => c.city.id === city.id);
  // A candidate tied with the target on population is just as correct.
  const isCorrect = (city) => inRing(city) && city.population === target.city.population;

  // Several cities can share a name, so give the player the benefit of the doubt.
  // The matcher lists the likeliest city first.
  const city = cities.find(isCorrect) ?? cities.find(inRing) ?? cities[0];
  const read = { text: text.trim(), corrected, partOf: parts[city.id] };

  if (city.id === game.startCity.id) return { type: 'start-city', city, ...read };

  if (isCorrect(city)) {
    finishRound(game, { correctCity: city });
    return { type: 'correct', city, ...read };
  }

  if (game.wrongCities.some((wrong) => wrong.id === city.id)) {
    return { type: 'repeat', city, ...read };
  }

  const miss = describeMiss(game, city);
  game.wrongCities.push(city);
  game.lives -= 1;
  if (game.lives === 0) {
    finishRound(game);
    game.status = 'over'; // no more rounds, even if some are left
  }
  const type = game.lives === 0 ? 'game-over' : 'wrong';
  return { type, ...miss, ...read, livesLeft: game.lives };
}

/**
 * Give up on this round and go straight on. Costs no life. Returns the skipped
 * round's result, which holds the answer, or null if nothing can be skipped.
 */
export function skipRound(game) {
  if (game.status !== 'guessing') return null;
  finishRound(game, { skipped: true });
  const result = game.results.at(-1);
  advance(game);
  return result;
}

/**
 * Give this round's hint. There is one per round and it costs no guess; asking
 * again returns the same one. Returns null if the round isn't being guessed.
 */
export function takeHint(game, random = Math.random, options = {}) {
  if (game.status !== 'guessing') return null;
  game.hint ??= makeHint(game.startCity, currentRing(game).target.city, random, options);
  return game.hint;
}

/** Leave the answer screen: start the next round, or end the game. */
export function advance(game) {
  if (game.status !== 'revealed') return;
  if (isLastRound(game)) {
    game.status = 'over';
    return;
  }
  game.roundIndex += 1;
  game.wrongCities = [];
  game.hint = null;
  game.status = 'guessing';
}
