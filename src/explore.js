// Explore mode: country outlines, a peak on the globe for every city (tall in
// proportion to its population) and a card describing the one under the cursor.
import { createBorders } from './borders.js';
import { cardFor, cardPosition, rankCities } from './exploreData.js';
import { createPeaks } from './peaks.js';

function element(tag, text, className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}

/**
 * Set up Explore mode on `globe`. `onBack` runs when the player asks to leave.
 * Returns `show()` and `hide()`.
 */
export function createExplore(globe, cities, { onBack }) {
  const ranked = rankCities(cities); // once, at startup
  const peaks = createPeaks(globe, ranked[0].population);
  const borders = createBorders(globe);
  let frame;

  /** Each frame, raise or lower the peaks to suit the camera. */
  const animatePeaks = () => {
    const instant = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let last;
    const step = (now) => {
      // Capped, so returning to a background tab doesn't jump.
      peaks.update(Math.min(0.1, (now - (last ?? now)) / 1000), { instant });
      last = now;
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };
  const screen = document.querySelector('#explore');
  const card = document.querySelector('#city-card');
  const container = document.querySelector('#globe');
  const backButton = document.querySelector('#explore-back');

  let hovered = null; // the city whose peak is under the pointer
  let pointerOnGlobe = true;
  const cursor = { x: 0, y: 0 };
  let active = false;

  const place = () => {
    const { left, top } = cardPosition(
      cursor,
      { width: card.offsetWidth, height: card.offsetHeight },
      { width: window.innerWidth, height: window.innerHeight },
    );
    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
  };

  const refresh = () => {
    card.hidden = !(active && hovered && pointerOnGlobe);
    if (!card.hidden) place(); // measured after it's shown
  };

  const setHovered = (city) => {
    hovered = city;
    if (city) {
      const { name, country, rows } = cardFor(city);
      card.querySelector('[data-card="name"]').textContent = name;
      card.querySelector('[data-card="country"]').textContent = country;
      card.querySelector('[data-card="rows"]').replaceChildren(
        ...rows.map(([label, value]) => {
          const row = element('div', '', 'flex justify-between gap-4');
          row.append(
            element('dt', `${label}:`, 'text-fg-muted'),
            element('dd', value, 'font-bold tabular-nums'),
          );
          return row;
        }),
      );
    }
    refresh();
  };

  // The globe only says which peak is hovered, so we follow the cursor here.
  const track = (event) => {
    cursor.x = event.clientX;
    cursor.y = event.clientY;
    pointerOnGlobe = container.contains(event.target);
    refresh();
  };
  window.addEventListener('pointermove', track);
  window.addEventListener('pointerdown', track); // a tap, on touch screens
  // The cursor leaving the window. (A lifted finger also "leaves", but the
  // card should stay after a tap.)
  container.addEventListener('pointerleave', (event) => {
    if (event.pointerType !== 'mouse') return;
    pointerOnGlobe = false;
    refresh();
  });

  backButton.addEventListener('click', onBack);

  return {
    show() {
      active = true;
      screen.hidden = false;
      borders.show();
      globe
        .customThreeObject(peaks.create)
        // Peaks place and shape themselves; this stops globe.gl rebuilding them.
        .customThreeObjectUpdate(() => {})
        // globe.gl would otherwise add its own name tooltip beside our card.
        .customLayerLabel(() => '')
        .onCustomLayerHover(setHovered)
        .customLayerData(ranked); // shapes only: no floating labels
      animatePeaks();
      backButton.focus({ preventScroll: true });
    },

    hide() {
      active = false;
      screen.hidden = true;
      setHovered(null);
      cancelAnimationFrame(frame);
      borders.hide();
      globe.onCustomLayerHover(() => {}).customLayerData([]);
      peaks.clear();
    },
  };
}
