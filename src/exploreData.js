// Data for Explore mode: world ranks, flags, the size, shape and color of each
// city's peak, and what the hover card says. No DOM or 3D code here.

/**
 * Copies of the cities, most populous first, each with a `worldRank` starting
 * at 1. Cities with the same population share a rank, and the next rank skips
 * ahead (1, 2, 2, 4), as the population source does. The list passed in is not
 * changed.
 */
export function rankCities(cities) {
  const sorted = [...cities].sort(
    (a, b) => b.population - a.population || a.name.localeCompare(b.name),
  );
  let rank = 0;
  return sorted.map((city, i) => {
    if (i === 0 || city.population !== sorted[i - 1].population) rank = i + 1;
    return { ...city, worldRank: rank };
  });
}

// A flag emoji is the country code spelled in "regional indicator" letters.
const REGIONAL_A = 0x1f1e6;

/** "jp" gives 🇯🇵. Returns '' for anything that isn't a two-letter code. */
export function flagEmoji(countryCode) {
  if (!/^[a-z]{2}$/i.test(countryCode ?? '')) return '';
  return String.fromCodePoint(
    ...[...countryCode.toLowerCase()].map((letter) => REGIONAL_A + letter.charCodeAt(0) - 97),
  );
}

// Optional fields a city may use for its part of a country, with their labels.
const REGION_FIELDS = [
  ['province', 'Province'],
  ['state', 'State'],
  ['region', 'Region'],
];

/** `[label, value]` for the city's province, state or region, or null. */
export function regionOf(city) {
  for (const [field, label] of REGION_FIELDS) {
    const value = city[field]?.trim();
    if (value) return [label, value];
  }
  return null;
}

/** What the hover card shows for a ranked city. */
export function cardFor(city) {
  const region = regionOf(city);
  return {
    name: city.name,
    country: [flagEmoji(city.countryCode), city.country].filter(Boolean).join(' '),
    rows: [
      ...(region ? [region] : []),
      ['Population', new Intl.NumberFormat('en-US').format(city.population)],
      ['World Rank', `#${city.worldRank}`],
    ],
  };
}

/** Height of the tallest peak, in globe radii. */
export const MAX_BAR_HEIGHT = 0.35;

/**
 * Where a city sits between nothing (0) and the biggest city (1). The square
 * root is the "gentle curve": a city with a quarter of the largest population
 * gets half the height, so mid-sized cities stay easy to see.
 */
export const barScale = (population, largest) => Math.sqrt(population / largest);

export const barHeight = (population, largest) =>
  MAX_BAR_HEIGHT * barScale(population, largest);

// ---- the shape of a peak ----
// The ground around a city slopes up into a thin pin at its center.

/** The pin's flat top, as a share of the whole base's radius. */
export const PIN_SHARE = 0.08;
const SLOPE_CURVE = 3.2; // higher: flatter at the edge, steeper near the pin

/** How far the surrounding ground rises from, in degrees. Bigger for bigger cities. */
export const baseRadiusDegrees = (population, largest) =>
  0.8 + 1.7 * barScale(population, largest);

/** Size of the dot a city is before it rises, as a radius in degrees. */
export const dotRadiusDegrees = (population, largest) =>
  0.3 + 0.3 * barScale(population, largest);

/**
 * Height (0 to 1) at distance `s` from the center, where 1 is the edge of the
 * base. A hollow curve: gentle far out, then sweeping up steeply to the pin.
 */
export function slopeHeight(s) {
  if (s <= PIN_SHARE) return 1;
  if (s >= 1) return 0;
  return ((1 - s) / (1 - PIN_SHARE)) ** SLOPE_CURVE;
}

// ---- rising as the camera comes closer ----
// Distances are from the camera to the city, in globe radii. Both zooming in
// and turning toward a city bring it closer.

/** At this distance or farther, a city is only a dot. */
export const RISE_FROM = 1.9;
/** At this distance or nearer, it stands at its full height. */
export const RISE_FULL = 0.75;

/** How far a city has risen (0 to 1) at `distance` from the camera. */
export function riseAt(distance) {
  const t = Math.max(0, Math.min(1, (RISE_FROM - distance) / (RISE_FROM - RISE_FULL)));
  return t * t * (3 - 2 * t); // ease in and out
}

// How long a peak takes to close most of the gap to its new height.
const RISE_SECONDS = 0.45;

/**
 * Move `current` toward `target` over `seconds`, quickly at first and then
 * settling, so peaks glide up instead of jumping with each scroll step.
 */
export function easeToward(current, target, seconds) {
  const next = current + (target - current) * (1 - Math.exp(-seconds / RISE_SECONDS));
  return Math.abs(target - next) < 0.001 ? target : next;
}

// Bar colors from smallest to biggest, as [position, red, green, blue].
const GRADIENT = [
  [0, 55, 190, 235], // cyan blue
  [0.35, 70, 235, 150], // green
  [0.65, 240, 230, 90], // yellow
  [1, 255, 130, 70], // orange
];

export function barColor(population, largest) {
  const t = Math.min(1, barScale(population, largest));
  const next = GRADIENT.findIndex(([position]) => position >= t) || 1;
  const [from, to] = [GRADIENT[next - 1], GRADIENT[next]];
  const mix = (t - from[0]) / (to[0] - from[0]);
  const channel = (i) => Math.round(from[i] + (to[i] - from[i]) * mix);
  return `rgb(${channel(1)}, ${channel(2)}, ${channel(3)})`;
}

/**
 * Where to put the card so it sits beside the cursor but never leaves the
 * screen: below and right of it, or flipped to the other side near an edge.
 */
export function cardPosition(cursor, card, viewport, gap = 16, margin = 8) {
  const place = (at, size, limit) => {
    const after = at + gap;
    const start = after + size <= limit - margin ? after : at - gap - size;
    return Math.max(margin, Math.min(start, limit - margin - size));
  };
  return {
    left: place(cursor.x, card.width, viewport.width),
    top: place(cursor.y, card.height, viewport.height),
  };
}
