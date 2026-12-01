import Globe from 'globe.gl';
import { easeInOut, viewBetween } from './camera.js';
import { kmToRadians } from './geo.js';
import { markerLabel } from './markers.js';

// The glow around the globe, matched to the terminal theme.
const ATMOSPHERE_COLOR = '#35e0b0';

// Textures live in public/textures (copied from the three-globe examples).
const TEXTURES = `${import.meta.env.BASE_URL}textures/`;

// Camera height is measured in globe radii above the surface (0 = on the ground).
// 0.08 is about 500 km up, near the limit of the zoomed-in imagery's detail.
const MIN_ALTITUDE = 0.08;
const MAX_ALTITUDE = 4;

/**
 * Create a globe that fills `container` and stays sized to it.
 * Drag rotates the globe; scroll or pinch zooms.
 */
export function createGlobe(container) {
  const globe = new Globe(container)
    .globeImageUrl(`${TEXTURES}earth-blue-marble.jpg`)
    .bumpImageUrl(`${TEXTURES}earth-topology.png`)
    // See-through, so the page's grid shows behind the globe.
    .backgroundColor('rgba(0,0,0,0)')
    .atmosphereColor(ATMOSPHERE_COLOR)
    .atmosphereAltitude(0.18)
    .width(container.clientWidth)
    .height(container.clientHeight);

  const pixelRatio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);
  globe.renderer().setPixelRatio(pixelRatio);
  globe.postProcessingComposer().setPixelRatio(pixelRatio);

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
  start: { pin: 'bg-cyan ring-cyan/35', text: 'text-cyan border-cyan/60' },
  correct: { pin: 'bg-good ring-good/35', text: 'text-good border-good/60' },
  wrong: { pin: 'bg-bad ring-bad/35', text: 'text-bad border-bad/60' },
  missed: { pin: 'bg-fg ring-fg/35', text: 'text-fg border-fg/50' },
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
  // A dot with a halo, like a tracked target.
  pin.className = `absolute size-3.5 -translate-1/2 rounded-full border-2 border-panel ring-4 ${style.pin}`;

  // The dark backing keeps colored text readable over any terrain.
  const label = document.createElement('div');
  label.className = `absolute bottom-3.5 -translate-x-1/2 border bg-panel/85 px-1.5 py-0.5 text-[13px] leading-tight font-bold whitespace-nowrap ${style.text}`;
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

// The title screen's slow turn: 1 is one revolution a minute.
const SPIN_SPEED = 0.8;
// How much of the globe the title screen shows.
const TITLE_LATITUDE = 20;
const TITLE_ALTITUDE = 2.3;

// Explore mode's opening height, and how close it lets the camera come. The
// tallest population peak reaches 0.35, so the camera must stay above that.
const EXPLORE_ALTITUDE = 2.2;
const EXPLORE_MIN_ALTITUDE = 0.55;
const EXPLORE_GLIDE_MS = 900;

// How long the camera takes to move out to a new ring.
const GLIDE_MS = 3200;
// How long the flight from the title screen to the starting city takes.
const FLY_IN_MS = 2200;

// Drawing the globe is the heaviest work in the game. A Retina screen would
// have it draw 4 pixels for every 1 of a standard screen; this caps it.
const MAX_PIXEL_RATIO = 1.5;

// Respect the system setting that asks apps to cut down on motion.
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Moves the camera: `showcase` spins the globe behind the title screen and
 * `flyIn` takes it from there to a new game's start. In a game, `jump` sets a
 * new game's view at once, and `glide` eases out to a bigger ring. Nothing else moves the camera in a game, and a
 * drag, scroll or pinch stops a glide so the player always has control.
 */
export function createCameraDirector(globe) {
  let frame;
  const stop = () => cancelAnimationFrame(frame);
  // Fired by the globe's controls only when the player takes hold of it.
  globe.controls().addEventListener('start', stop);

  /** Call `draw` with t going from 0 to 1 over `ms`, then call `done`. */
  const animate = (ms, draw, done) => {
    let startTime;
    const step = (now) => {
      startTime ??= now;
      const t = Math.min(1, (now - startTime) / ms);
      draw(t);
      if (t < 1) frame = requestAnimationFrame(step);
      else done?.();
    };
    frame = requestAnimationFrame(step);
  };

  const setClosest = (altitude) => {
    globe.controls().minDistance = globe.getGlobeRadius() * (1 + altitude);
  };

  // The height that shows the same amount of globe on a narrow screen.
  const wideView = (altitude) => {
    const narrowness = Math.max(1, 1 / globe.camera().aspect);
    return Math.min(MAX_ALTITUDE, altitude * Math.sqrt(narrowness));
  };

  const stopSpinning = () => {
    const controls = globe.controls();
    controls.autoRotate = false;
    // "Damping" would let the spin coast on and push the next view off
    // center. One update without it uses up the leftover motion.
    controls.enableDamping = false;
    controls.update();
    controls.enableDamping = true;
  };

  return {
    /** The title screen's view: the whole globe, slowly turning. */
    showcase() {
      stop();
      stopSpinning();
      setClosest(MIN_ALTITUDE); // undo Explore mode's limit
      globe.globeOffset([0, 0]);
      globe.pointOfView({
        lat: TITLE_LATITUDE,
        lng: globe.pointOfView().lng,
        // Pull back on narrow screens, so more than a patch of globe shows.
        altitude: wideView(TITLE_ALTITUDE),
      });
      // Held still for people who ask for less motion.
      const controls = globe.controls();
      controls.autoRotateSpeed = SPIN_SPEED;
      controls.autoRotate = !reducedMotion();
    },

    /**
     * Explore mode's view: the whole globe, held still so bars are easy to
     * point at. The player can turn it and zoom in.
     */
    explore() {
      stop();
      stopSpinning();
      const from = globe.pointOfView();
      const to = { lat: from.lat, lng: from.lng, altitude: wideView(EXPLORE_ALTITUDE) };
      if (reducedMotion()) globe.pointOfView(to);
      else animate(EXPLORE_GLIDE_MS, (t) => globe.pointOfView(viewBetween(from, to, easeInOut(t))));
      setClosest(EXPLORE_MIN_ALTITUDE);
    },

    jump(city, radiusKm, insets = { top: 0, bottom: 0 }) {
      stop();
      stopSpinning();
      // Shift the globe to sit between the panels. A positive offset moves it
      // down.
      globe.globeOffset([0, (insets.top - insets.bottom) / 2]);
      globe.pointOfView(ringView(globe, city, radiusKm, insets));
    },

    /**
     * The start of a game from the title screen: glide from the spinning globe
     * down to the starting city. Resolves on arrival.
     */
    flyIn(city, radiusKm, insets = { top: 0, bottom: 0 }) {
      stop();
      stopSpinning();
      const offset = (insets.top - insets.bottom) / 2;
      const to = ringView(globe, city, radiusKm, insets);
      if (reducedMotion()) {
        globe.globeOffset([0, offset]);
        globe.pointOfView(to);
        return Promise.resolve();
      }
      const from = globe.pointOfView();
      return new Promise((resolve) => {
        animate(FLY_IN_MS, (t) => {
          // Turn to face the city a little sooner than the zoom finishes, so
          // it doesn't sweep past while the camera is already close.
          const center = viewBetween(from, to, easeInOut(Math.min(1, t / 0.75)));
          const { altitude } = viewBetween(from, to, easeInOut(t));
          globe.globeOffset([0, offset * easeInOut(t)]);
          globe.pointOfView({ lat: center.lat, lng: center.lng, altitude });
        }, resolve);
      });
    },

    glide(city, radiusKm, insets) {
      stop();
      const to = ringView(globe, city, radiusKm, insets);
      if (reducedMotion()) {
        globe.pointOfView(to);
        return;
      }
      const from = globe.pointOfView();
      animate(GLIDE_MS, (t) => globe.pointOfView(viewBetween(from, to, easeInOut(t))));
    },
  };
}
