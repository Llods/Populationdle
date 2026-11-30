// Game state and rules for guessing. No DOM or 3D code here.
//
// A game moves through: guessing -> revealed -> (next round) guessing -> ...
// and after the last round: revealed -> over.
import { haversineKm } from './geo.js';

export const MAX_GUESSES = 3; // wrong guesses allowed per round

export function createGame(startCity, rings) {
  return {
    startCity,
    rings,
    roundIndex: 0,
    status: 'guessing',
    wrongCities: [], // this round only
    results: [], // one entry per finished round
  };
}

export const currentRing = (game) => game.rings[game.roundIndex];
export const guessesLeft = (game) => MAX_GUESSES - game.wrongCities.length;
export const isLastRound = (game) => game.roundIndex === game.rings.length - 1;
export const score = (game) => game.results.filter((result) => result.solved).length;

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

function finishRound(game, solved) {
  const wrong = game.wrongCities.length;
  game.results.push({
    ring: currentRing(game),
    solved,
    guessesUsed: solved ? wrong + 1 : wrong,
    wrongCities: [...game.wrongCities],
  });
  game.status = 'revealed';
}

/**
 * Apply a typed guess and say what happened, in `type`:
 * - 'correct', 'wrong', 'out-of-guesses': these count as guesses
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
    finishRound(game, true);
    return { type: 'correct', city, ...read };
  }

  if (game.wrongCities.some((wrong) => wrong.id === city.id)) {
    return { type: 'repeat', city, ...read };
  }

  const miss = describeMiss(game, city);
  game.wrongCities.push(city);
  const left = guessesLeft(game);
  if (left === 0) finishRound(game, false);
  return { type: left === 0 ? 'out-of-guesses' : 'wrong', ...miss, ...read, guessesLeft: left };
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
  game.status = 'guessing';
}
