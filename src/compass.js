// Naming directions.
const POINTS = [
  'north', 'northeast', 'east', 'southeast',
  'south', 'southwest', 'west', 'northwest',
];

/**
 * The nearest of 8 compass points to a bearing in degrees (0 is north, 90 is
 * east). Each point covers 45 degrees, centered on its own direction.
 */
export const compassPoint = (degrees) =>
  POINTS[Math.round((((degrees % 360) + 360) % 360) / 45) % POINTS.length];
