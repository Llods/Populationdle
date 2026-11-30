// Which cities get a marker, what kind, and its label. No DOM or 3D code here.

const compactNumber = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumSignificantDigits: 3,
});

/** "Shanghai (29M)". The start city is labelled with its name alone. */
export const markerLabel = ({ city, kind }) =>
  kind === 'start' ? city.name : `${city.name} (${compactNumber.format(city.population)})`;

/**
 * One `{ city, kind }` per city to show. Kinds:
 * - 'start':   the starting city
 * - 'wrong':   a wrong guess, kept for the rest of the game
 * - 'correct': an answer the player guessed
 * - 'missed':  an answer revealed after the player ran out of guesses
 */
export function buildMarkers(game) {
  // Keyed by city, so no city is ever drawn twice. A later entry replaces an
  // earlier one: a city guessed too early that turns out to be a later
  // round's answer changes from 'wrong' to that round's result.
  const markers = new Map();
  const add = (city, kind) => markers.set(city.id, { city, kind });

  for (const { wrongCities } of game.results) {
    for (const city of wrongCities) add(city, 'wrong');
  }
  // While guessing, this round's misses aren't in `results` yet.
  if (game.status === 'guessing') {
    for (const city of game.wrongCities) add(city, 'wrong');
  }
  for (const { ring, solved } of game.results) {
    add(ring.target.city, solved ? 'correct' : 'missed');
  }
  add(game.startCity, 'start');

  return [...markers.values()];
}
