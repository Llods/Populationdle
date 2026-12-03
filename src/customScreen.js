// The Custom game setup screen: choose a difficulty and a starting region.
import { ANY_REGION, DEFAULT_DIFFICULTY, regionChoices } from './custom.js';

/**
 * Wire up the setup screen for `cities` (the full list Custom games use).
 * `onStart({ difficulty, region })` starts a game; `onBack()` returns to the
 * title. Returns `show()` and `hide()`.
 */
export function createCustomScreen(cities, { onStart, onBack }) {
  const screen = document.querySelector('#custom');
  const select = screen.querySelector('#custom-region');
  const levels = [...screen.querySelectorAll('input[name="difficulty"]')];
  let started = false; // a double-click mustn't start two games

  select.replaceChildren(
    new Option(`Anywhere (${cities.length} cities)`, ANY_REGION),
    ...regionChoices(cities).map(({ key, label, count }) => new Option(`${label} (${count} cities)`, key)),
  );

  screen.querySelector('#custom-form').addEventListener('submit', (event) => {
    event.preventDefault();
    if (started) return;
    started = true;
    onStart({
      difficulty: levels.find((input) => input.checked).value,
      region: select.value,
    });
  });
  screen.querySelector('#custom-back').addEventListener('click', onBack);
  // Escape goes back, as it does from most menus.
  screen.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') onBack();
  });

  return {
    show() {
      started = false;
      document.body.classList.add('on-title');
      screen.hidden = false;
      (levels.find((input) => input.checked) ??
        levels.find((input) => input.value === DEFAULT_DIFFICULTY)).focus();
    },
    hide() {
      screen.hidden = true;
    },
  };
}
