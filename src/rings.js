// Ring rules: which cities are in play each round, and which one is the answer.
// No DOM or 3D code here, so these rules can be tested on their own.
import { haversineKm, MAX_DISTANCE_KM } from './geo.js';

export const RULES = {
  rounds: 5,
  minWidthKm: 250, // the first circle is never smaller than this
  stepKm: 50, // ring widths are multiples of this
  // In one game, no ring may be more than this much wider than another.
  // 1 would make them all identical, at the cost of bigger rings.
  maxWidthRatio: 1.25,
  minCandidates: 3,
};

/**
 * Every other city with its distance from `start`, nearest first. The start
 * city is left out, as is anything at distance 0 (rule: 0 < d).
 */
export function measureFrom(start, cities) {
  return cities
    .filter((city) => city.id !== start.id)
    .map((city) => ({ city, distanceKm: haversineKm(start, city) }))
    .filter(({ distanceKm }) => distanceKm > 0)
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

/**
 * Cities in the donut `innerKm < d <= outerKm`, most populous first. A city
 * exactly on a boundary belongs to the ring inside it, so none counts twice.
 * Equal populations are ordered nearest first, so the answer is predictable.
 */
export function citiesInRing(measured, innerKm, outerKm) {
  return measured
    .filter(({ distanceKm }) => distanceKm > innerKm && distanceKm <= outerKm)
    .sort(
      (a, b) =>
        b.city.population - a.city.population || a.distanceKm - b.distanceKm,
    );
}

/**
 * Rings whose widths all lie between `baseKm` and `baseKm * maxWidthRatio`,
 * each as narrow as it can be while holding enough candidates. A ring's width
 * is the distance between its two edges (for round 1, the circle's radius).
 * Returns null if some ring can't hold enough within that width.
 */
function ringsWithBase(measured, baseKm, rules) {
  const { rounds, stepKm, maxWidthRatio, minCandidates } = rules;
  const widestKm = Math.floor((baseKm * maxWidthRatio) / stepKm) * stepKm;
  const rings = [];
  let innerKm = 0;

  while (rings.length < rounds) {
    let ring = null;
    for (let width = baseKm; !ring && width <= widestKm; width += stepKm) {
      // The last ring can reach half way around the globe, but no farther.
      const outerKm = Math.min(innerKm + width, MAX_DISTANCE_KM);
      const candidates = citiesInRing(measured, innerKm, outerKm);
      if (candidates.length >= minCandidates) {
        ring = { round: rings.length + 1, innerKm, outerKm, candidates, target: candidates[0] };
      }
    }
    if (!ring) return null;
    rings.push(ring);
    innerKm = ring.outerKm;
  }
  return rings;
}

/**
 * All rings for a game starting at `start`: similar in width from the first
 * round to the last, and as small as that allows. Ring sizes don't depend on
 * the player's guesses, so they can be worked out up front. Returns an empty
 * list if the dataset is too small to fill every round.
 */
export function buildRings(start, cities, rules = RULES) {
  const measured = measureFrom(start, cities);
  if (measured.length < rules.rounds * rules.minCandidates) return [];

  // Try narrow widths first, so the first set that works is the smallest.
  for (let base = rules.minWidthKm; base <= MAX_DISTANCE_KM; base += rules.stepKm) {
    const rings = ringsWithBase(measured, base, rules);
    if (rings) return rings;
  }
  return [];
}

/**
 * Choose a random starting city that can play every round, trying others if
 * one can't. `excludeId` avoids repeating the last game's start. `from` limits
 * the choice to some of the cities (all of them still count for the rings).
 * `random` is injectable so tests can control the choice.
 */
export function pickStartCity(
  cities,
  { rules = RULES, random = Math.random, excludeId, from = cities } = {},
) {
  const untried = from.filter((city) => city.id !== excludeId);
  while (untried.length > 0) {
    const [city] = untried.splice(Math.floor(random() * untried.length), 1);
    if (buildRings(city, cities, rules).length === rules.rounds) return city;
  }
  throw new Error(`The dataset is too small to play ${rules.rounds} rounds.`);
}
