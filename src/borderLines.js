// Turns map lines (lists of [lng, lat]) into short straight segments that hug
// a globe. No DOM or 3D code here.

// Longer steps are split, or their straight line would dip into the globe.
const MAX_STEP_DEGREES = 2;

const onDateLine = ([lng]) => Math.abs(lng) > 179.99;
const onSouthPole = ([, lat]) => lat < -89;

/**
 * Pairs of `[lng, lat]` points, one pair per segment. The map data is cut flat
 * to fit a rectangle, which leaves false edges along the date line and the
 * South Pole; those are left out.
 */
export function borderSegments(lines) {
  const segments = [];
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      const [from, to] = [line[i - 1], line[i]];
      if (onDateLine(from) && onDateLine(to)) continue;
      if (onSouthPole(from) && onSouthPole(to)) continue;

      // Go the short way when a segment crosses the date line.
      let lngStep = to[0] - from[0];
      if (lngStep > 180) lngStep -= 360;
      if (lngStep < -180) lngStep += 360;
      const latStep = to[1] - from[1];

      const parts = Math.max(
        1,
        Math.ceil(Math.max(Math.abs(lngStep), Math.abs(latStep)) / MAX_STEP_DEGREES),
      );
      const at = (t) => [from[0] + lngStep * t, from[1] + latStep * t];
      for (let part = 0; part < parts; part++) {
        segments.push([at(part / parts), at((part + 1) / parts)]);
      }
    }
  }
  return segments;
}
