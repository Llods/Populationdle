// Sharper imagery when zoomed in: NASA "Blue Marble" map tiles laid over the
// globe. The bundled globe image always stays underneath, so zoomed-out views
// look as they always have, and a tile that's slow or missing just looks
// softer. The tiles have no place labels, so they give nothing away.
import {
  Group, Mesh, MeshLambertMaterial, Raycaster, SphereGeometry, SRGBColorSpace,
  TextureLoader, Vector2, Vector3, Sphere,
} from 'three';
import { EARTH_RADIUS_KM } from './geo.js';
import {
  dateLineTrim, levelFor, mercatorY, tileAt, tileBounds, tileKey, tileOpacity,
} from './tileMath.js';

// NASA Global Imagery Browse Services (GIBS). The URL order is level/row/column.
const TILE_ROOT =
  'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/' +
  'BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8';
const tileUrl = ({ x, y, level }) => `${TILE_ROOT}/${level}/${y}/${x}.jpeg`;

const LEVELS = { min: 3, max: 8 }; // 8 is the most detailed NASA provides
// Camera heights (in globe radii) over which tiles fade in. Above the first,
// the bundled image is sharp enough and nothing is downloaded.
const FADE = { startAt: 1.1, fullAt: 0.55 };
const SHELL_ALTITUDE = 0.001; // just above the globe, below the ring overlay
const SAMPLE_PIXELS = 64; // screen spacing used to find the tiles in view
const MAX_CACHED = 220; // loaded tiles kept for reuse
const MAX_ATTEMPTS = 3;
const UPDATE_MS = 120;

/** A curved patch of sphere for one tile, with its image mapped correctly. */
function tileGeometry(tile, radius) {
  const { west, east, north, south } = tileBounds(tile);
  const toRadians = Math.PI / 180;
  // Enough segments to follow the curve and the Mercator stretch.
  const segments = Math.max(4, Math.ceil((east - west) / 3));
  // These angles match globe.gl's placement of latitude and longitude.
  const geometry = new SphereGeometry(
    radius, segments, segments,
    (west + 180) * toRadians, (east - west) * toRadians,
    (90 - north) * toRadians, (north - south) * toRadians,
  );
  geometry.rotateY(-Math.PI / 2);

  // A sphere spaces its image rows evenly by latitude, but Mercator images
  // don't, so look up each vertex's own row in the image.
  const uv = geometry.attributes.uv;
  const top = mercatorY(north);
  const height = mercatorY(south) - top;
  for (let i = 0; i < uv.count; i++) {
    const row = Math.floor(i / (segments + 1)) / segments;
    const lat = north - row * (north - south);
    uv.setY(i, 1 - (mercatorY(lat) - top) / height);
  }
  return geometry;
}

export function createTileLayer(globe) {
  const group = new Group();
  globe.scene().add(group);
  const radius = globe.getGlobeRadius();
  const loader = new TextureLoader();
  const raycaster = new Raycaster();
  const earth = new Sphere(new Vector3(), radius);
  const tiles = new Map(); // key -> { tile, mesh?, attempts, loading, used }
  let wanted = new Set();
  let opacity = 0;

  function load(entry) {
    entry.loading = true;
    entry.attempts += 1;
    loader.load(
      tileUrl(entry.tile),
      (texture) => {
        entry.loading = false;
        texture.colorSpace = SRGBColorSpace;
        texture.anisotropy = 4; // keeps tiles crisp when seen at an angle
        texture.repeat.x = 1 - dateLineTrim(entry.tile); // see tileMath.js
        const material = new MeshLambertMaterial({
          map: texture,
          transparent: true,
          opacity,
          // Tiles don't hide one another by depth, which would flicker where
          // detail levels overlap. They are painted coarse first instead.
          depthWrite: false,
        });
        entry.mesh = new Mesh(
          tileGeometry(entry.tile, radius * (1 + SHELL_ALTITUDE)), material,
        );
        entry.mesh.renderOrder = entry.tile.level - 20; // before the ring
        group.add(entry.mesh);
        show();
      },
      undefined,
      () => {
        entry.loading = false;
        // Try again a few times; meanwhile the image underneath shows.
        if (entry.attempts < MAX_ATTEMPTS) setTimeout(schedule, 2000 * entry.attempts);
      },
    );
  }

  /** The tiles covering what's on screen, found by looking through a grid of pixels. */
  function tilesInView(level) {
    const camera = globe.camera();
    camera.updateMatrixWorld();
    const columns = Math.ceil(globe.width() / SAMPLE_PIXELS);
    const rows = Math.ceil(globe.height() / SAMPLE_PIXELS);
    const found = new Map();
    const point = new Vector2();
    const hit = new Vector3();
    for (let i = 0; i <= columns; i++) {
      for (let j = 0; j <= rows; j++) {
        point.set((i / columns) * 2 - 1, (j / rows) * 2 - 1);
        raycaster.setFromCamera(point, camera);
        if (!raycaster.ray.intersectSphere(earth, hit)) continue;
        const { lat, lng } = globe.toGeoCoords(hit);
        const tile = tileAt(lat, lng, level);
        found.set(tileKey(tile), tile);
      }
    }
    return found;
  }

  /** Show what's needed, keeping older tiles until their replacements arrive. */
  function show() {
    const ready = [...wanted].every((key) => tiles.get(key)?.mesh);
    for (const [key, entry] of tiles) {
      if (!entry.mesh) continue;
      entry.mesh.visible = opacity > 0 && (wanted.has(key) || (!ready && entry.mesh.visible));
      entry.mesh.material.opacity = opacity;
    }
  }

  /** Forget the least recently used tiles once there are too many. */
  function trim() {
    const spare = [...tiles]
      .filter(([key, e]) => !wanted.has(key) && !e.loading && !e.mesh?.visible)
      .sort((a, b) => a[1].used - b[1].used);
    for (const [key, entry] of spare.slice(0, Math.max(0, tiles.size - MAX_CACHED))) {
      if (entry.mesh) {
        group.remove(entry.mesh);
        entry.mesh.geometry.dispose();
        entry.mesh.material.map.dispose();
        entry.mesh.material.dispose();
      }
      tiles.delete(key);
    }
  }

  function update() {
    const { lat, altitude } = globe.pointOfView();
    opacity = tileOpacity(altitude, FADE);
    wanted = new Set();
    if (opacity > 0) {
      // Ground covered by one device pixel at the middle of the screen.
      const halfFov = (globe.camera().fov * Math.PI) / 360;
      const kmPerPixel =
        (2 * altitude * EARTH_RADIUS_KM * Math.tan(halfFov)) /
        (globe.height() * globe.renderer().getPixelRatio());
      const now = performance.now();
      for (const [key, tile] of tilesInView(levelFor(kmPerPixel, lat, LEVELS))) {
        wanted.add(key);
        let entry = tiles.get(key);
        if (!entry) {
          entry = { tile, attempts: 0, loading: false };
          tiles.set(key, entry);
        }
        entry.used = now;
        if (!entry.mesh && !entry.loading && entry.attempts < MAX_ATTEMPTS) load(entry);
      }
    }
    show();
    trim();
  }

  // Camera moves arrive every frame; recalculating a few times a second is
  // plenty, with one last run after the camera stops.
  let timer;
  function schedule() {
    timer ??= setTimeout(() => {
      timer = undefined;
      update();
    }, UPDATE_MS);
  }

  globe.onZoom(schedule); // fires for every camera move, by hand or by code
  window.addEventListener('resize', schedule);
  schedule();
}
