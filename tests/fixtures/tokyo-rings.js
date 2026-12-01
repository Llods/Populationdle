// Fixed rings around Tokyo in the small city list, so tests of guessing don't
// change when ring sizing does.
//   1: Shanghai (answer), Seoul, Osaka   2: Manila (answer)   3: Dhaka
//   4: Delhi                             5: Mumbai
import { citiesInRing, measureFrom } from '../../src/rings.js';

const EDGES_KM = [0, 1850, 4350, 5150, 5850, 6950];

export function tokyoRings(tokyo, cities) {
  const measured = measureFrom(tokyo, cities);
  return EDGES_KM.slice(1).map((outerKm, i) => {
    const innerKm = EDGES_KM[i];
    const candidates = citiesInRing(measured, innerKm, outerKm);
    return { round: i + 1, innerKm, outerKm, candidates, target: candidates[0] };
  });
}
