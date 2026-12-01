// The wording shown to players. No DOM code here, so it can be tested.

const number = new Intl.NumberFormat('en-US');
export const formatNumber = (value) => number.format(value);
export const formatKm = (km) => `${formatNumber(Math.round(km))} km`;
export const placeName = (city) => `${city.name}, ${city.country}`;

const dateFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});
/** "Dec 1, 2026", for the date on the player's own clock. */
export const formatDate = (date) => dateFormat.format(date);

export const ringRange = ({ innerKm, outerKm }) =>
  `${formatNumber(Math.round(innerKm))}–${formatKm(outerKm)}`;

const POPULATION_HINT = {
  smaller: 'It has fewer people than the answer.',
  larger: 'It has more people than the answer.',
  same: 'It has the same population as the answer.',
};

function describeMiss({ zone, population }) {
  const where = zone === 'inside'
    ? 'That city is in the ring, but it’s not the answer!'
    : 'The answer is not in the ring!';
  return `${where} ${POPULATION_HINT[population]}`;
}

/** The message for one `submitGuess` result, as `{ tone, text }`. */
export function feedbackFor(result) {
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
    case 'game-over':
      return { tone: 'miss', text: `${typo}${describeMiss(result)}` };
    case 'correct':
      // The answer panel announces success; only a typo needs explaining here.
      return { tone: 'success', text: typo.trim() };
    default:
      return { tone: 'info', text: '' };
  }
}

/** Shown once a skipped circle's answer is revealed. */
export const skippedMessage = ({ ring }) =>
  `Skipped. The answer was ${placeName(ring.target.city)} ` +
  `(${formatNumber(ring.target.city.population)} people). No points for that circle.`;
