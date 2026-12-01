// Which map tiles a view needs. No DOM or 3D code here.
//
// Tiles use the standard Web Mercator grid: at `level` there are 2^level tiles
// along each side. x counts east from longitude -180; y counts south from
// about latitude 85.
import { EARTH_RADIUS_KM } from './geo.js';

const EQUATOR_KM = 2 * Math.PI * EARTH_RADIUS_KM;
export const TILE_PIXELS = 256;
export const MAX_LATITUDE = 85.0511; // Mercator maps stop here

const toRadians = (degrees) => (degrees * Math.PI) / 180;

/** Fraction of the way down the Mercator map (0 top, 1 bottom) for a latitude. */
export function mercatorY(lat) {
  const clamped = Math.max(-MAX_LATITUDE, Math.min(MAX_LATITUDE, lat));
  return 0.5 - Math.asinh(Math.tan(toRadians(clamped))) / (2 * Math.PI);
}

/** The tile containing a point. */
export function tileAt(lat, lng, level) {
  const count = 2 ** level;
  const wrapped = (((lng + 180) % 360) + 360) % 360;
  const clamp = (value) => Math.max(0, Math.min(count - 1, Math.floor(value)));
  return { x: clamp((wrapped / 360) * count), y: clamp(mercatorY(lat) * count), level };
}

/** A tile's edges in degrees. */
export function tileBounds({ x, y, level }) {
  const count = 2 ** level;
  const latAt = (row) =>
    (Math.atan(Math.sinh(Math.PI * (1 - (2 * row) / count))) * 180) / Math.PI;
  return {
    west: (x / count) * 360 - 180,
    east: ((x + 1) / count) * 360 - 180,
    north: latAt(y),
    south: latAt(y + 1),
  };
}

/**
 * The coarsest level whose tiles are at least as detailed as the screen.
 * `kmPerPixel` is the ground covered by one screen pixel. Mercator tiles cover
 * less ground away from the equator, hence the cosine.
 */
export function levelFor(kmPerPixel, lat, { min, max }) {
  const cosine = Math.cos(toRadians(Math.min(Math.abs(lat), MAX_LATITUDE)));
  const level = Math.ceil(Math.log2((EQUATOR_KM * cosine) / (TILE_PIXELS * kmPerPixel)));
  return Math.max(min, Math.min(max, level));
}

/** How strongly to show tiles: 0 at `startAt` or higher, 1 at `fullAt` or lower. */
export function tileOpacity(altitude, { startAt, fullAt }) {
  const t = Math.max(0, Math.min(1, (startAt - altitude) / (startAt - fullAt)));
  return t * t * (3 - 2 * t); // ease in and out
}

/**
 * NASA's imagery has a nearly black strip just west of the date line, which
 * would show as a dark line. This is the share of a tile's width to leave off
 * its eastern edge (0 for every other tile). The strip is about 1 pixel wide at
 * level 5 and doubles with each finer level; one more pixel covers blurring.
 */
export function dateLineTrim({ x, level }) {
  if (x !== 2 ** level - 1) return 0;
  return (Math.max(1, 2 ** (level - 5)) + 1) / TILE_PIXELS;
}

export const tileKey = ({ x, y, level }) => `${level}/${x}/${y}`;
