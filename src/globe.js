import Globe from 'globe.gl';
import { easeInOut, viewBetween } from './camera.js';
import { kmToRadians } from './geo.js';
import { markerLabel } from './markers.js';

// Textures live in public/textures (copied from the three-globe examples).
const TEXTURES = `${import.meta.env.BASE_URL}textures/`;

// Camera height is measured in globe radii above the surface (0 = on the ground).
const MIN_ALTITUDE = 0.15;
const MAX_ALTITUDE = 4;

/**
 * Create a globe that fills `container` and stays sized to it.
 * Drag rotates the globe; scroll or pinch zooms.
 */
export function createGlobe(container) {
  const globe = new Globe(container)
    .globeImageUrl(`${TEXTURES}earth-blue-marble.jpg`)
    .bumpImageUrl(`${TEXTURES}earth-topology.png`)
    .backgroundImageUrl(`${TEXTURES}night-sky.png`)
    .width(container.clientWidth)
    .height(container.clientHeight);

  const controls = globe.controls();
  const radius = globe.getGlobeRadius();
  // OrbitControls measures distance from the globe's center, hence the "1 +".
  controls.minDistance = radius * (1 + MIN_ALTITUDE);
  controls.maxDistance = radius * (1 + MAX_ALTITUDE);
  controls.enableDamping = true; // gives drags a little momentum

  new ResizeObserver(() => {
    globe.width(container.clientWidth).height(container.clientHeight);
  }).observe(container);

  return globe;
}

// Pin and text colors for each kind of marker (see markers.js).
const MARKER_STYLES = {
  start: { pin: 'bg-orange-400', text: 'text-cream' },
  correct: { pin: 'bg-good', text: 'text-good' },
  wrong: { pin: 'bg-bad', text: 'text-bad' },
  missed: { pin: 'bg-cream', text: 'text-cream' },
};

/**
 * A pin with its label above. We use ordinary HTML rather than globe.gl's 3D
 * text, so labels can be bold, show accents and stay one size at any zoom.
 */
function createMarker(marker) {
  const style = MARKER_STYLES[marker.kind];
  // globe.gl centers this zero-size element on the city's coordinates.
  const root = document.createElement('div');
  root.className = 'pointer-events-none relative size-0';
  root.dataset.kind = marker.kind;

  const pin = document.createElement('div');
  pin.className = `absolute size-3.5 -translate-1/2 rounded-full border-2 border-panel ${style.pin}`;

  // The grey backing keeps colored text readable over any terrain.
  const label = document.createElement('div');
  label.className = `absolute bottom-2.5 -translate-x-1/2 rounded bg-panel/80 px-1.5 py-0.5 text-[15px] leading-tight font-bold whitespace-nowrap ${style.text}`;
  label.textContent = markerLabel(marker);

  root.append(pin, label);
  return root;
}

/** Replace the pins on the globe with `markers`, a list of `{ city, kind }`. */
export function showMarkers(globe, markers) {
  globe
    .htmlElementsData(markers)
    .htmlLat((d) => d.city.lat)
    .htmlLng((d) => d.city.lng)
    .htmlAltitude(0)
    .htmlTransitionDuration(0)
    .htmlElement(createMarker);
}

// Beyond this angle (about 6,700 km) a circle can't be framed snugly, so the
// camera pulls all the way back to show as much of the world as it can.
const WIDEST_FRAMED_ANGLE = 1.05;

// Leave a margin so the ring isn't touching the panels or the screen edges.
const FRAME_FILL = 0.85;

/**
 * The camera view centered on `city`, at a height where a circle of `radiusKm`
 * around it fits in the open area of the screen. `insets` gives the pixels
 * covered by panels at the `top` and `bottom`.
 */
function ringView(globe, city, radiusKm, { top = 0, bottom = 0 } = {}) {
  const angle = kmToRadians(radiusKm);
  const camera = globe.camera();
  // Half the field of view in the narrower screen direction (matters on phones).
  const tanVertical = Math.tan((camera.fov * Math.PI) / 360);
  // Share of the screen's height left open, but never less than 30%.
  const openHeight = Math.max(0.3, 1 - (top + bottom) / globe.height());
  const halfView = Math.atan(
    tanVertical * Math.min(openHeight, camera.aspect) * FRAME_FILL,
  );
  // Distance from the globe's center, in radii, that puts the circle's edge at
  // `halfView` from the middle of the screen.
  const distance = Math.cos(angle) + Math.sin(angle) / Math.tan(halfView);
  const altitude =
    angle > WIDEST_FRAMED_ANGLE
      ? MAX_ALTITUDE
      : Math.min(MAX_ALTITUDE, Math.max(MIN_ALTITUDE, distance - 1));

  return { lat: city.lat, lng: city.lng, altitude };
}

// How long the camera takes to move out to a new ring.
const GLIDE_MS = 3200;

/**
 * Moves the camera for a game: `jump` sets a new game's opening view at once,
 * and `glide` eases out to a bigger ring. Nothing else moves the camera, and a
 * drag, scroll or pinch stops a glide so the player always has control.
 */
export function createCameraDirector(globe) {
  let frame;
  const stop = () => cancelAnimationFrame(frame);
  // Fired by the globe's controls only when the player takes hold of it.
  globe.controls().addEventListener('start', stop);

  return {
    jump(city, radiusKm, insets = { top: 0, bottom: 0 }) {
      stop();
      // Shift the globe to sit between the panels. A positive offset moves it
      // down. This is set only here, since changing it later would jolt.
      globe.globeOffset([0, (insets.top - insets.bottom) / 2]);
      globe.pointOfView(ringView(globe, city, radiusKm, insets));
    },

    glide(city, radiusKm, insets) {
      stop();
      const to = ringView(globe, city, radiusKm, insets);
      // Respect the system setting that asks apps to cut down on motion.
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        globe.pointOfView(to);
        return;
      }
      const from = globe.pointOfView();
      let startTime;
      const step = (now) => {
        startTime ??= now;
        const t = Math.min(1, (now - startTime) / GLIDE_MS);
        globe.pointOfView(viewBetween(from, to, easeInOut(t)));
        if (t < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    },
  };
}
