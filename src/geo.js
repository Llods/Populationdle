// Distances on a sphere. This is the only place the game measures the Earth.

// Mean Earth radius. Treating the Earth as a perfect sphere is off by at most
// about 0.5% compared with a more exact ellipsoid model.
export const EARTH_RADIUS_KM = 6371.0088;

// No two points can be farther apart than half way around the globe.
export const MAX_DISTANCE_KM = Math.PI * EARTH_RADIUS_KM;

const toRadians = (degrees) => (degrees * Math.PI) / 180;

/**
 * Great-circle distance between two `{ lat, lng }` points (Haversine formula).
 *
 * `h` is the "haversine" of the angle between the points as seen from the
 * Earth's center. The cos(lat) terms account for lines of longitude getting
 * closer together toward the poles. Crossing the date line needs no special
 * case, because sin² gives the same result for +358° and -2° of longitude.
 */
export function haversineKm(a, b) {
  const latA = toRadians(a.lat);
  const latB = toRadians(b.lat);
  const h =
    Math.sin((latB - latA) / 2) ** 2 +
    Math.cos(latA) * Math.cos(latB) * Math.sin(toRadians(b.lng - a.lng) / 2) ** 2;
  // Rounding can push h a hair above 1 for opposite points; asin would be NaN.
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * The compass bearing (0 to 360, 0 is north) you'd set off on from `from` to
 * follow the shortest path to `to`. On the globe, seen from above `from` with
 * north up, this is the direction `to` lies on screen. Over long distances it
 * can differ a lot from the direction on a flat map.
 */
export function bearingDegrees(from, to) {
  const latFrom = toRadians(from.lat);
  const latTo = toRadians(to.lat);
  const deltaLng = toRadians(to.lng - from.lng);
  const east = Math.sin(deltaLng) * Math.cos(latTo);
  const north =
    Math.cos(latFrom) * Math.sin(latTo) -
    Math.sin(latFrom) * Math.cos(latTo) * Math.cos(deltaLng);
  return ((Math.atan2(east, north) * 180) / Math.PI + 360) % 360;
}

/** Convert a surface distance to the angle (radians) it spans at the center. */
export const kmToRadians = (km) => km / EARTH_RADIUS_KM;
