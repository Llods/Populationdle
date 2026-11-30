// Everything on screen apart from the globe. Reads game state; never changes it.
import { createAutocomplete } from './autocomplete.js';
import { currentRing, guessesLeft, isLastRound, MAX_GUESSES, score } from './game.js';
import {
  formatKm, formatNumber, outcomeText, placeName, ringRange,
} from './messages.js';
import { buildShareText } from './share.js';
import { createShareCard } from './shareCard.js';

const TONE_CLASSES = {
  info: 'text-info',
  miss: 'text-bad font-semibold',
  success: 'text-good font-semibold',
};

// Pixels kept clear at the bottom for the guess panel, at minimum. Enough for
// the taller answer panel on a desktop screen, since revealing an answer
// doesn't move the camera.
const MIN_PANEL_SPACE = 260;

// Rings wider than this can't be seen whole, however far out you zoom.
const FAR_SIDE_KM = 7400;

/** "A, B, C and 4 more", to keep a long list of places short. */
const listSome = (names, limit = 4) =>
  names.length > limit
    ? `${names.slice(0, limit).join(', ')} and ${names.length - limit} more`
    : names.join(', ');

function element(tag, text, className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}

/** Wire up the HUD. The callbacks fire when the player acts. */
export function createHud(matcher, { onGuess, onNext, onPlayAgain }) {
  const find = (id) => document.querySelector(`#${id}`);
  const form = find('guess-form');
  const input = find('guess-input');
  const nextButton = find('next-button');
  const results = find('results');
  const showShareCard = createShareCard();
  const autocomplete = createAutocomplete(input, find('suggestions'), matcher);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    autocomplete.close();
    onGuess(input.value);
  });
  nextButton.addEventListener('click', onNext);
  // A held-down Enter must not skip straight past the answer.
  nextButton.addEventListener('keydown', (event) => {
    if (event.repeat) event.preventDefault();
  });
  find('play-again').addEventListener('click', () => {
    results.close('play-again');
    onPlayAgain();
  });
  // Closing with Escape would strand the player on a finished game. Blocking
  // the 'cancel' event isn't enough (browsers let a second Escape through), so
  // reopen the results unless Play Again is what closed them.
  results.addEventListener('close', () => {
    if (results.returnValue !== 'play-again') results.showModal();
  });

  const showStats = (game) => {
    const ring = currentRing(game);
    find('stat-round').textContent = `${ring.round} / ${game.rings.length}`;
    find('stat-start').textContent = placeName(game.startCity);
    find('stat-ring').textContent = ringRange(ring);
    const left = guessesLeft(game);
    find('stat-guesses').textContent = `${left} of ${MAX_GUESSES}`;
  };

  const setMessage = ({ tone, text }) => {
    const message = find('feedback');
    message.textContent = text;
    message.className = TONE_CLASSES[tone];
  };

  return {
    showStats,
    setMessage,

    /**
     * How many pixels the panels cover at the top and bottom of the screen, so
     * the globe can be framed in the space between them.
     */
    coveredArea() {
      const panel = find('panel').getBoundingClientRect();
      const header = document.querySelector('header').getBoundingClientRect();
      // The top card only matters if it reaches the middle, as on phones.
      const top = header.right > window.innerWidth / 2 ? header.bottom : 0;
      return {
        top,
        // Always leave room for the panel to grow as feedback appears.
        bottom: Math.max(MIN_PANEL_SPACE, window.innerHeight - panel.top),
      };
    },

    /** Ready the panel for a new round. */
    startRound(game) {
      showStats(game);
      const { innerKm, outerKm } = currentRing(game);
      setMessage({
        tone: 'info',
        text: innerKm
          ? 'Name the most populous city in the new ring.'
          : 'Name the most populous city inside the circle. Populations count the whole urban area.',
      });
      find('far-side-note').hidden = outerKm <= FAR_SIDE_KM;
      find('history').replaceChildren();
      find('answer').hidden = true;
      form.hidden = false;
      input.value = '';
      find('panel').hidden = false;
      input.focus({ preventScroll: true });
    },

    /** Keep earlier misses on screen while the player tries again. */
    addToHistory(city) {
      find('history').append(
        element('li', city.name, 'rounded bg-field px-2 py-0.5 font-semibold text-bad line-through'),
      );
    },

    clearInput() {
      input.value = '';
    },

    selectInput() {
      input.select();
    },

    /** Show the answer once a round is over. */
    showAnswer(game) {
      const { ring, solved } = game.results.at(-1);
      const { city, distanceKm } = ring.target;
      // Green only for an answer the player got; a revealed one stays white.
      const color = solved ? 'text-good' : 'text-cream';
      const heading = find('answer-heading');
      heading.textContent = solved ? 'Correct!' : 'The answer was';
      heading.className = solved ? 'font-bold text-good' : 'text-cream-muted';
      find('answer-city').textContent = placeName(city);
      find('answer-city').className = `text-lg font-bold ${color}`;
      find('answer-detail').textContent =
        `${formatNumber(city.population)} people · ${formatKm(distanceKm)} from ${game.startCity.name}`;
      const includes = find('answer-includes');
      includes.textContent = city.includes ? `Includes ${listSome(city.includes)}` : '';
      nextButton.textContent = isLastRound(game) ? 'See results' : 'Next round';
      form.hidden = true;
      find('answer').hidden = false;
      nextButton.focus({ preventScroll: true });
    },

    /** Show the end-of-game summary. */
    showResults(game) {
      results.returnValue = '';
      find('panel').hidden = true;
      find('results-score').textContent =
        `You solved ${score(game)} of ${game.results.length} rounds from ${placeName(game.startCity)}.`;
      find('results-rows').replaceChildren(
        ...game.results.map((result) => {
          const { round, target } = result.ring;
          const row = element('tr', '', 'border-t border-line align-top');
          const city = element('td', '', 'py-2 pr-3');
          city.append(
            element('div', target.city.name, 'font-medium'),
            element('div', ringRange(result.ring), 'text-xs text-cream-muted'),
          );
          row.append(
            element('td', String(round), 'py-2 pr-3'),
            city,
            element('td', formatNumber(target.city.population), 'py-2 pr-3 text-right tabular-nums'),
            element('td', outcomeText(result), `py-2 font-semibold ${result.solved ? 'text-good' : 'text-bad'}`),
          );
          return row;
        }),
      );
      showShareCard(buildShareText(game));
      results.showModal();
      // Otherwise focus lands on the first button, scrolling a short screen.
      find('play-again').focus({ preventScroll: true });
      results.scrollTop = 0;
    },
  };
}
