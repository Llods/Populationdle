// Custom games: the player picks a difficulty and a starting region. They use
// the full city list (cities-all.json). No DOM code here, so the rules can be
// tested.
import { RULES } from './rings.js';

/**
 * Ring rules for each difficulty. Harder levels let a ring hold fewer cities,
 * and let ring widths vary more, so rings can be much smaller. Normal uses
 * the same rules as the Daily and Unlimited games (on the bigger city list).
 */
export const DIFFICULTIES = {
  easy: { label: 'Easy', rules: { ...RULES, minWidthKm: 500, minCandidates: 4 } },
  normal: { label: 'Normal', rules: RULES },
  hard: {
    label: 'Hard',
    rules: { ...RULES, minWidthKm: 150, stepKm: 25, minCandidates: 2, maxWidthRatio: 2 },
  },
  expert: {
    label: 'Expert',
    rules: { ...RULES, minWidthKm: 80, stepKm: 20, minCandidates: 2, maxWidthRatio: 3 },
  },
};

export const DEFAULT_DIFFICULTY = 'normal';
export const ANY_REGION = '';

/**
 * Starting regions, each a list of two-letter country codes. A city belongs to
 * its country's region: Russia counts as Europe throughout, Turkey and the
 * Caucasus as the Middle East, and Egypt as Africa.
 */
export const REGIONS = {
  'north-america': {
    label: 'North America',
    countries: ['us', 'ca', 'mx', 'gt', 'hn', 'sv', 'ni', 'cr', 'pa', 'cu', 'ht', 'do', 'pr'],
  },
  'south-america': {
    label: 'South America',
    countries: ['br', 'ar', 'co', 've', 'pe', 'cl', 'ec', 'bo', 'py', 'uy'],
  },
  europe: {
    label: 'Europe',
    countries: ['gb', 'fr', 'de', 'it', 'es', 'pt', 'nl', 'be', 'ch', 'at', 'cz', 'pl', 'hu', 'ro', 'bg', 'rs', 'gr', 'ie', 'dk', 'se', 'no', 'fi', 'ru', 'ua', 'by'],
  },
  africa: {
    label: 'Africa',
    countries: ['eg', 'ly', 'tn', 'dz', 'ma', 'mr', 'sn', 'gm', 'gn', 'sl', 'lr', 'ci', 'ml', 'bf', 'gh', 'tg', 'bj', 'ne', 'ng', 'td', 'cm', 'cf', 'cg', 'cd', 'ao', 'zm', 'zw', 'mw', 'mz', 'za', 'mg', 'tz', 'ke', 'ug', 'rw', 'bi', 'et', 'er', 'so', 'sd'],
  },
  'middle-east': {
    label: 'Middle East',
    countries: ['tr', 'sy', 'lb', 'il', 'ps', 'jo', 'iq', 'ir', 'sa', 'kw', 'bh', 'qa', 'ae', 'om', 'ye', 'ge', 'am', 'az'],
  },
  'central-asia': {
    label: 'Central Asia',
    countries: ['kz', 'uz', 'kg', 'tj', 'tm', 'af'],
  },
  'south-asia': {
    label: 'South Asia',
    countries: ['in', 'pk', 'bd', 'lk', 'np'],
  },
  'east-asia': {
    label: 'East Asia',
    countries: ['cn', 'jp', 'kr', 'kp', 'tw', 'mn'],
  },
  'southeast-asia-oceania': {
    label: 'Southeast Asia & Oceania',
    countries: ['id', 'ph', 'vn', 'th', 'my', 'sg', 'mm', 'kh', 'au', 'nz'],
  },
};

/** The region key for a city, or undefined if its country isn't listed. */
export const regionOf = (city) =>
  Object.keys(REGIONS).find((key) => REGIONS[key].countries.includes(city.countryCode));

/** Every region, in list order, with how many cities it has. */
export const regionChoices = (cities) =>
  Object.entries(REGIONS).map(([key, { label }]) => ({
    key,
    label,
    count: cities.filter((city) => regionOf(city) === key).length,
  }));

/** The cities a custom game may start from. */
export const startChoices = (cities, region) =>
  region === ANY_REGION ? cities : cities.filter((city) => regionOf(city) === region);

/** "Custom · Hard · East Asia", for the end screen. */
export const customLabel = ({ difficulty, region }) =>
  ['Custom', DIFFICULTIES[difficulty].label, region ? REGIONS[region].label : 'Anywhere'].join(' · ');
