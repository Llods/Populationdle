// The math for gliding the camera from one view to another. A "view" is
// { lat, lng, altitude }. No DOM or 3D code here.

const toRadians = (degrees) => (degrees * Math.PI) / 180;
const toDegrees = (radians) => (radians * 180) / Math.PI;

/** Slow start, steady middle, slow finish. Maps 0..1 to 0..1. */
export const easeInOut = (t) => (1 - Math.cos(Math.PI * t)) / 2;

// A lat/lng as a point on a sphere of radius 1, and back.
function toVector({ lat, lng }) {
  const phi = toRadians(lat);
  const theta = toRadians(lng);
  return [
    Math.cos(phi) * Math.cos(theta),
    Math.cos(phi) * Math.sin(theta),
    Math.sin(phi),
  ];
}

const toLatLng = ([x, y, z]) => ({
  lat: toDegrees(Math.atan2(z, Math.hypot(x, y))),
  lng: toDegrees(Math.atan2(y, x)),
});

/**
 * The view a fraction `t` (0..1) of the way from `from` to `to`.
 *
 * The center follows the shortest path over the globe ("slerp"), so it never
 * takes the long way round at the date line. Height changes by a constant
 * ratio rather than a constant amount, which looks like a steady zoom.
 */
export function viewBetween(from, to, t) {
  const a = toVector(from);
  const b = toVector(to);
  const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const angle = Math.acos(Math.min(1, Math.max(-1, dot)));

  let center = to;
  if (angle > 1e-6 && angle < Math.PI - 1e-6) {
    const fromShare = Math.sin((1 - t) * angle) / Math.sin(angle);
    const toShare = Math.sin(t * angle) / Math.sin(angle);
    center = toLatLng(a.map((value, i) => value * fromShare + b[i] * toShare));
  }
  return {
    lat: center.lat,
    lng: center.lng,
    altitude: from.altitude * (to.altitude / from.altitude) ** t,
  };
}
