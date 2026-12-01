// Visual effects: taking damage (screen shake and red flash) and earning
// points (a counting score and floating numbers). Nothing here affects the game.

// People who ask their system to reduce motion get a soft flash only.
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Jolt the whole screen, fading out over a few shakes. */
function shake() {
  const steps = [0, -14, 12, -10, 8, -6, 4, -2, 0];
  document.body.animate(
    steps.map((x, i) => ({ translate: `${x}px ${i % 2 ? -x / 3 : x / 4}px` })),
    { duration: 450, easing: 'ease-out' },
  );
}

/** Tint the screen red, mostly around the edges, then let it fade. */
function flash(strength) {
  document.querySelector('#damage-flash').animate(
    [{ opacity: 0 }, { opacity: strength, offset: 0.15 }, { opacity: 0 }],
    { duration: 700, easing: 'ease-out' },
  );
}

/**
 * Count from `from` up to `to`, calling `show` with each number on the way.
 * Returns a function that stops it.
 */
export function countUp(from, to, show, milliseconds = 900) {
  if (reducedMotion()) {
    show(to);
    return () => {};
  }
  let frame;
  let start;
  const step = (now) => {
    start ??= now;
    const t = Math.min(1, (now - start) / milliseconds);
    // Fast at first, easing into the final number.
    show(Math.round(from + (to - from) * (1 - (1 - t) ** 3)));
    if (t < 1) frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
  return () => cancelAnimationFrame(frame);
}

/** Send `text` (like "+850") floating from one element to another. */
export function floatPoints(source, target, text) {
  if (reducedMotion()) return;
  const from = source.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  const node = document.createElement('span');
  node.textContent = text;
  node.dataset.effect = 'points';
  node.className = 'glow pointer-events-none fixed top-0 left-0 z-50 text-2xl font-bold text-good';
  node.setAttribute('aria-hidden', 'true');
  document.body.append(node);
  const at = (x, y, scale) => `translate(${x}px, ${y}px) scale(${scale})`;
  const animation = node.animate(
    [
      { transform: at(from.left, from.top - 10, 0.6), opacity: 0 },
      { transform: at(from.left, from.top - 60, 1.4), opacity: 1, offset: 0.3 },
      { transform: at(to.left + 20, to.top + 8, 0.8), opacity: 0.2 },
    ],
    { duration: 1200, easing: 'ease-in-out', fill: 'forwards' },
  );
  animation.onfinish = () => node.remove();
}

/** The screen's reaction to losing a life. */
export function takeDamage() {
  if (reducedMotion()) {
    flash(0.45);
    return;
  }
  shake();
  flash(1);
}
