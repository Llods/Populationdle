// Country outlines (borders and coastlines) for Explore mode.
//
// The shapes are from Natural Earth (public domain), by way of the world-atlas
// package. They're downloaded only when Explore is first opened.
import { BufferGeometry, Float32BufferAttribute, LineBasicMaterial, LineSegments } from 'three';
import { borderSegments } from './borderLines.js';

const ALTITUDE = 0.002; // just above the map tiles, below the peaks
const COLOR = '#c9ffe6';
const OPACITY = 0.5;

async function buildLines(globe) {
  const [{ default: atlas }, { mesh }] = await Promise.all([
    import('world-atlas/countries-50m.json'),
    import('topojson-client'),
  ]);
  // `mesh` gives each shared border once, not once per country.
  const outline = mesh(atlas, atlas.objects.countries);

  const positions = [];
  for (const segment of borderSegments(outline.coordinates)) {
    for (const [lng, lat] of segment) {
      const { x, y, z } = globe.getCoords(lat, lng, ALTITUDE);
      positions.push(x, y, z);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  // One object for every line, so the whole map costs a single draw.
  return new LineSegments(
    geometry,
    new LineBasicMaterial({
      color: COLOR, transparent: true, opacity: OPACITY, depthWrite: false,
    }),
  );
}

/** Returns `show()` and `hide()` for the outlines on `globe`. */
export function createBorders(globe) {
  let lines; // a promise, once first asked for
  let wanted = false;

  return {
    show() {
      wanted = true;
      lines ??= buildLines(globe).then((object) => {
        object.name = 'country-borders';
        globe.scene().add(object);
        return object;
      });
      lines.then(
        (object) => {
          object.visible = wanted; // the player may have left while it loaded
        },
        (error) => {
          console.warn('Could not load country outlines:', error);
          lines = undefined; // try again next time
        },
      );
    },
    hide() {
      wanted = false;
      lines?.then((object) => {
        object.visible = wanted;
      }, () => {});
    },
  };
}
