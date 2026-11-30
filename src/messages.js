// The wording shown to players. No DOM code here, so it can be tested.
import { MAX_GUESSES } from './game.js';

const number = new Intl.NumberFormat('en-US');
export const formatNumber = (value) => number.format(value);
export const formatKm = (km) => `${formatNumber(Math.round(km))} km`;
export const placeName = (city) => `${city.name}, ${city.country}`;

export const ringRange = ({ innerKm, outerKm }) =>
  `${formatNumber(Math.round(innerKm))}–${formatKm(outerKm)}`;

/**
 * A distance for a miss message. Outside the ring we round away from the ring,
 * so a city 0.4 km past an 1,850 km edge reads "1,851 km", not "1,850 km".
 */
function missDistance(distanceKm, zone) {
  if (zone === 'too-far') return formatKm(Math.ceil(distanceKm));
  if (zone === 'too-close') return formatKm(Math.floor(distanceKm));
  return formatKm(distanceKm);
}

const POPULATION_HINT = {
  smaller: 'It has fewer people than the answer.',
  larger: 'It has more people than the answer.',
  same: 'It has the same population as the answer.',
};

function describeMiss(result, ring, startCity) {
  const { city, zone, distanceKm, population } = result;
  const where = {
    inside: 'inside the ring.',
    'too-far': `too far. The ring ends at ${formatKm(ring.outerKm)}.`,
    'too-close': `too close. The ring starts beyond ${formatKm(ring.innerKm)}.`,
  }[zone];
  return (
    `${city.name} (${formatNumber(city.population)} people) is ` +
    `${missDistance(distanceKm, zone)} from ${startCity.name}: ${where} ` +
    POPULATION_HINT[population]
  );
}

const guessCount = (n) => `${n} ${n === 1 ? 'guess' : 'guesses'}`;

/** The message for one `submitGuess` result, as `{ tone, text }`. */
export function feedbackFor(result, ring, startCity) {
  // Explain how the text was read, so a result is never a mystery: a fixed
  // typo, or a place counted as part of a bigger urban area.
  let typo = '';
  if (result.partOf) {
    const read = result.corrected ? `Read “${result.text}” as ${result.partOf}. ` : '';
    typo = `${read}${result.partOf} is counted as part of the ${result.city.name} area. `;
  } else if (result.corrected) {
    typo = `Read “${result.text}” as ${result.city.name}. `;
  }

  switch (result.type) {
    case 'empty':
      return { tone: 'info', text: 'Type a city name first.' };
    case 'unknown': {
      const options = result.similar.map((city) => city.name).join(' or ');
      return {
        tone: 'info',
        text:
          `“${result.text}” isn't in this game's city list. ` +
          (options ? `Did you mean ${options}? ` : '') +
          'No guess used.',
      };
    }
    case 'start-city':
      return {
        tone: 'info',
        text: `${typo}${result.city.name} is your starting city, so it can't be an answer. No guess used.`,
      };
    case 'repeat':
      return {
        tone: 'info',
        text: `${typo}You already tried ${result.city.name}. No guess used.`,
      };
    case 'wrong':
      return {
        tone: 'miss',
        text: `${typo}${describeMiss(result, ring, startCity)} ${guessCount(result.guessesLeft)} left.`,
      };
    case 'out-of-guesses':
      return {
        tone: 'miss',
        text: `${typo}${describeMiss(result, ring, startCity)} No guesses left.`,
      };
    case 'correct':
      // The answer panel announces success; only a typo needs explaining here.
      return { tone: 'success', text: typo.trim() };
    default:
      return { tone: 'info', text: '' };
  }
}

/** "Solved in 2 guesses" or "Missed", for the results table. */
export function outcomeText({ solved, guessesUsed }) {
  return solved ? `Solved (${guessesUsed}/${MAX_GUESSES})` : 'Missed';
}
