// An accessible suggestion list for a text input (the ARIA "combobox" pattern).
// It shows names and countries only. Populations would give the answer away.
import { playSound } from './sound.js';

/**
 * Attach suggestions to `input`, listed in `list`. `suggest(text)` returns the
 * cities to show. Choosing one only fills the box; the player still submits it,
 * so a stray click can't use up a guess.
 */
export function createAutocomplete(input, list, { suggest, suggestedPart }) {
  let options = [];
  let active = -1; // index of the highlighted option, or -1 for none

  const close = () => {
    options = [];
    active = -1;
    list.replaceChildren();
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  };

  const highlight = (index) => {
    active = index;
    [...list.children].forEach((item, i) => {
      item.setAttribute('aria-selected', String(i === active));
    });
    if (active < 0) input.removeAttribute('aria-activedescendant');
    else {
      input.setAttribute('aria-activedescendant', list.children[active].id);
      list.children[active].scrollIntoView({ block: 'nearest' });
    }
  };

  const choose = (index) => {
    const city = options[index];
    // Add the country only when two listed cities share a name.
    const shared = options.filter((other) => other.name === city.name).length > 1;
    input.value = shared ? `${city.name}, ${city.country}` : city.name;
    playSound('pick');
    close();
  };

  const open = () => {
    options = suggest(input.value);
    if (options.length === 0) return close();
    list.replaceChildren(
      ...options.map((city, i) => {
        const item = document.createElement('li');
        item.id = `${list.id}-${i}`;
        item.setAttribute('role', 'option');
        item.className =
          'cursor-pointer px-3 py-1.5 hover:bg-field-hover aria-selected:bg-field-hover';
        item.textContent = city.name;
        const country = document.createElement('span');
        country.className = 'ml-2 text-fg-muted';
        // Say why a city is listed when the typed text isn't in its name.
        const part = suggestedPart(city, input.value);
        country.textContent = part ? `${city.country} · includes ${part}` : city.country;
        item.append(country);
        // pointerdown would blur the input and close the list before the click.
        item.addEventListener('pointerdown', (event) => event.preventDefault());
        item.addEventListener('click', () => choose(i));
        return item;
      }),
    );
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    highlight(-1);
  };

  input.addEventListener('input', open);
  input.addEventListener('blur', close);
  input.addEventListener('keydown', (event) => {
    // Leave keys alone while an input method is still composing a character.
    if (event.isComposing || list.hidden) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) {
      event.preventDefault();
      const count = options.length;
      highlight(active < 0 ? (step > 0 ? 0 : count - 1) : (active + step + count) % count);
      playSound('tick');
    } else if (event.key === 'Enter' && active >= 0) {
      event.preventDefault(); // fill the box instead of submitting
      choose(active);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  });

  return { close };
}
