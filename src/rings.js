// Ring rules: which cities are in play each round, and which one is the answer.
// No DOM or 3D code here, so these rules can be tested on their own.
import { haversineKm, MAX_DISTANCE_KM } from './geo.js';

export const RULES = {
  rounds: 5,
  initialRadiusKm: 250,
  stepKm: 100,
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
 * Build the next ring outside `innerKm`. It starts at the initial radius (first
 * round) or one step past the previous ring, then grows a step at a time until
 * it holds enough candidates.
 *
 * If fewer than `minCandidates` cities remain anywhere beyond `innerKm`, the
 * ring grows only far enough to take in all of them. Returns null if none
 * remain.
 */
export function buildRing(measured, innerKm, rules = RULES) {
  const remaining = measured.filter(({ distanceKm }) => distanceKm > innerKm);
  if (remaining.length === 0) return null;

  const needed = Math.min(rules.minCandidates, remaining.length);
  // `remaining` is nearest first, so this is how far the ring has to reach.
  const reachKm = remaining[needed - 1].distanceKm;

  let outerKm = innerKm === 0 ? rules.initialRadiusKm : innerKm + rules.stepKm;
  while (outerKm < reachKm) outerKm += rules.stepKm;
  // The last step can overshoot half way around the globe.
  outerKm = Math.min(outerKm, MAX_DISTANCE_KM);

  const candidates = citiesInRing(measured, innerKm, outerKm);
  return { innerKm, outerKm, candidates, target: candidates[0] };
}

/**
 * All rings for a game starting at `start`. Ring sizes don't depend on the
 * player's guesses, so they can be worked out up front. The list is shorter
 * than `rules.rounds` only if the dataset runs out of cities.
 */
export function buildRings(start, cities, rules = RULES) {
  const measured = measureFrom(start, cities);
  const rings = [];
  let innerKm = 0;

  while (rings.length < rules.rounds) {
    const ring = buildRing(measured, innerKm, rules);
    if (!ring) break;
    rings.push({ round: rings.length + 1, ...ring });
    innerKm = ring.outerKm;
  }
  return rings;
}

/**
 * Choose a random starting city that can play every round, trying others if
 * one can't. `excludeId` avoids repeating the last game's start. `random` is
 * injectable so tests can control the choice.
 */
export function pickStartCity(cities, { rules = RULES, random = Math.random, excludeId } = {}) {
  const untried = cities.filter((city) => city.id !== excludeId);
  while (untried.length > 0) {
    const [city] = untried.splice(Math.floor(random() * untried.length), 1);
    if (buildRings(city, cities, rules).length === rules.rounds) return city;
  }
  throw new Error(`The dataset is too small to play ${rules.rounds} rounds.`);
}
