// Hints about a round's answer. No DOM or 3D code here.
//
// To add a kind of hint, add an entry to HINTS: a `type` name, a `weight` (how
// often it comes up compared with the others) and a `make` function. `make` is
// given `{ start, answer, distanceKm, random }` and returns the hint's `text`,
// plus a `flag` (country code) or a `guide` to draw on the globe if needed.
import { compassPoint } from './compass.js';
import { bearingDegrees, haversineKm } from './geo.js';

/** How wide the shaded slice is, as seen from the starting city. */
export const SLICE_DEGREES = 60;
// The answer is never closer than this to either side of the slice.
const SLICE_MARGIN_DEGREES = 5;

/** The first letter of a name, without accents: "İzmir" gives "I". */
export const firstLetter = (name) =>
  name.normalize('NFD').match(/\p{L}/u)[0].toUpperCase();

/** A population rounded to two figures, in words: "about 18 million". */
export function roughPopulation(population) {
  const rounded = Number(population.toPrecision(2));
  return rounded >= 1_000_000
    ? `about ${rounded / 1_000_000} million`
    : `about ${new Intl.NumberFormat('en-US').format(rounded)}`;
}

/**
 * The middle of a slice that contains `bearing`. It is shifted by a random
 * amount, because a slice always centered on the answer would give away its
 * exact direction.
 */
export function sliceCenter(bearing, random) {
  const room = SLICE_DEGREES / 2 - SLICE_MARGIN_DEGREES;
  return (bearing + (random() * 2 - 1) * room + 360) % 360;
}

export const HINTS = [
  {
    // The favorite, so it has the most weight.
    type: 'flag',
    weight: 3,
    make: ({ answer }) => ({
      text: 'The answer is in the country with this flag:',
      flag: answer.countryCode,
    }),
  },
  {
    type: 'letter',
    weight: 1,
    make: ({ answer }) => ({
      text: `The answer starts with “${firstLetter(answer.name)}”.`,
    }),
  },
  {
    type: 'direction',
    weight: 1,
    make: ({ start, answer }) => ({
      text: `The answer is ${compassPoint(bearingDegrees(start, answer))} of ${start.name}.`,
    }),
  },
  {
    type: 'slice',
    weight: 1,
    make: ({ start, answer, random }) => ({
      text: 'The answer is in the shaded slice of the ring.',
      guide: {
        kind: 'slice',
        bearing: sliceCenter(bearingDegrees(start, answer), random),
        widthDegrees: SLICE_DEGREES,
      },
    }),
  },
  {
    type: 'distance',
    weight: 1,
    make: ({ start, distanceKm }) => ({
      text:
        `The answer is on the dashed line, ` +
        `${new Intl.NumberFormat('en-US').format(Math.round(distanceKm))} km from ${start.name}.`,
      guide: { kind: 'distance', km: distanceKm },
    }),
  },
  {
    type: 'population',
    weight: 1,
    make: ({ answer }) => ({
      text: `The answer has ${roughPopulation(answer.population)} people.`,
    }),
  },
];

/** Pick one entry, each with a chance in proportion to its weight. */
export function pickWeighted(entries, random) {
  const total = entries.reduce((sum, entry) => sum + entry.weight, 0);
  let left = random() * total;
  return entries.find((entry) => (left -= entry.weight) < 0) ?? entries.at(-1);
}

/** A random hint, `{ type, text, ... }`. `random` is injectable for tests. */
export function makeHint(start, answer, random = Math.random) {
  const hint = pickWeighted(HINTS, random);
  const distanceKm = haversineKm(start, answer);
  return { type: hint.type, ...hint.make({ start, answer, distanceKm, random }) };
}
