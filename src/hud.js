// Everything on screen apart from the globe. Reads game state; never changes it.
import { createAutocomplete } from './autocomplete.js';
import { countUp, floatPoints, takeDamage } from './effects.js';
import { currentRing, isLastRound, MAX_LIVES } from './game.js';
import {
  formatDate, formatKm, formatNumber, placeName, ringRange,
} from './messages.js';
import { dateKey } from './daily.js';
import { currentPrize, MAX_SCORE, scoreOf } from './scoring.js';
import { guessCounts, guessLog } from './summary.js';

const TONE_CLASSES = {
  info: 'text-info',
  miss: 'text-bad font-semibold',
  success: 'text-good font-semibold',
};

// Pixels kept clear at the bottom for the guess panel, at minimum. Enough for
// the taller answer panel on a desktop screen, since revealing an answer
// doesn't move the camera.
const MIN_PANEL_SPACE = 310;

// Below this width the info card stretches across the top (Tailwind's "lg").
const SIDE_CARD_WIDTH = 1024;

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
export function createHud(matcher, { onGuess, onHint, onSkip, onNext, onPlayAgain, onPlayUnlimited, onMenu }) {
  const find = (id) => document.querySelector(`#${id}`);
  const form = find('guess-form');
  const input = find('guess-input');
  const nextButton = find('next-button');
  const results = find('results');
  const autocomplete = createAutocomplete(input, find('suggestions'), matcher);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    autocomplete.close();
    onGuess(input.value);
  });
  find('hint-button').addEventListener('click', onHint);
  // The second click of a double-click would skip two circles at once, and so
  // would a held-down Enter.
  find('skip-button').addEventListener('click', (event) => {
    if (event.detail <= 1) onSkip();
  });
  find('skip-button').addEventListener('keydown', (event) => {
    if (event.repeat) event.preventDefault();
  });
  nextButton.addEventListener('click', onNext);
  // A held-down Enter must not skip straight past the answer.
  nextButton.addEventListener('keydown', (event) => {
    if (event.repeat) event.preventDefault();
  });
  find('play-again').addEventListener('click', () => {
    results.close('leave');
    onPlayAgain();
  });
  find('play-unlimited').addEventListener('click', () => {
    results.close('leave');
    onPlayUnlimited();
  });
  find('menu-button').addEventListener('click', () => {
    results.close('leave');
    onMenu();
  });
  // Closing with Escape would strand the player on a finished game. Blocking
  // the 'cancel' event isn't enough (browsers let a second Escape through), so
  // reopen the results unless one of their buttons is what closed them.
  results.addEventListener('close', () => {
    if (results.returnValue !== 'leave') results.showModal();
  });

  const showStats = (game) => {
    const ring = currentRing(game);
    find('stat-round').textContent = `${ring.round} / ${game.rings.length}`;
    find('stat-start').textContent = placeName(game.startCity);
    find('stat-ring').textContent = ringRange(ring);
    showScore(scoreOf(game));
    showPrize(game);
    showLives(game.lives);
  };

  let shownScore = 0;
  let stopCounting = () => {};

  /** Count up to a higher score; a new game drops straight back to 0. */
  const showScore = (score) => {
    if (score === shownScore) return;
    stopCounting();
    const show = (value) => {
      find('stat-score').textContent = formatNumber(value);
    };
    if (score > shownScore) stopCounting = countUp(shownScore, score, show);
    else show(score);
    shownScore = score;
  };

  /** What this circle is still worth, or what it just paid. */
  const showPrize = (game) => {
    const prize = currentPrize(game);
    find('stat-prize-label').textContent = prize === null ? 'Awarded' : 'This circle';
    find('stat-prize').textContent =
      prize === null
        ? `+${formatNumber(game.results.at(-1).points)}`
        : formatNumber(prize);
  };

  /** Show or hide the hint and skip buttons, which only work while guessing. */
  const showRoundButtons = (visible) => {
    find('hint-button').hidden = !visible;
    find('skip-button').hidden = !visible;
  };

  /** The health bar: a lit slot for each life left, an offline one for each lost. */
  const showLives = (lives) => {
    const bar = find('lives');
    if (bar.children.length !== MAX_LIVES) {
      bar.replaceChildren(
        ...Array.from({ length: MAX_LIVES }, () => {
          const slot = element('span', '', 'life');
          slot.addEventListener('animationend', () => slot.classList.remove('life-failing'));
          return slot;
        }),
      );
    }
    [...bar.children].forEach((slot, i) => {
      slot.classList.toggle('life-offline', i >= lives);
      // A refilled slot (new game) mustn't carry on failing.
      if (i < lives) slot.classList.remove('life-failing');
    });
    bar.setAttribute('aria-label', `${lives} of ${MAX_LIVES} lives left`);
  };

  const setMessage = ({ tone, text }) => {
    const message = find('feedback');
    message.textContent = text;
    message.className = TONE_CLASSES[tone];
  };

  return {
    showStats,
    setMessage,

    /** The date shown at the top of the info card. */
    setDate(date) {
      find('info-date').textContent = formatDate(date);
      find('info-date').dateTime = dateKey(date);
    },

    /** Shake and flash the screen, and fail the life slot just lost. */
    showDamage(game) {
      // Lives are lost from the right, so that slot sits at index `lives`.
      find('lives').children[game.lives].classList.add('life-failing');
      takeDamage();
    },

    /** Send the points just earned floating up to the score. */
    showAward(points) {
      if (points > 0) {
        floatPoints(find('answer-city'), find('stat-score'), `+${formatNumber(points)}`);
      }
    },

    /** The game just ended: stop input and show `text` before the results. */
    showEnding(game, text) {
      showStats(game);
      form.hidden = true;
      showRoundButtons(false);
      find('hint-text').textContent = '';
      setMessage({ tone: 'info', text });
    },

    /**
     * How many pixels the panels cover at the top and bottom of the screen, so
     * the globe can be framed in the space between them.
     */
    coveredArea() {
      const panel = find('panel').getBoundingClientRect();
      // Always leave room for the panel to grow as feedback appears.
      // In narrow windows the info card spans the top of the screen. In wide
      // ones it sits in the corner, clear of the ring.
      const strip = window.innerWidth < SIDE_CARD_WIDTH;
      return {
        top: strip ? find('info').getBoundingClientRect().bottom : 0,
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
      showRoundButtons(true);
      find('hint-text').textContent = '';
      find('answer').hidden = true;
      form.hidden = false;
      input.value = '';
      find('panel').hidden = false;
      find('info').hidden = false;
      input.focus({ preventScroll: true });
    },

    /** Keep earlier misses on screen while the player tries again. */
    addToHistory(city) {
      find('history').append(
        element('li', city.name, 'border border-bad/50 bg-field px-2 py-0.5 font-semibold text-bad line-through'),
      );
    },

    /** Swap the button for the hint, and put the player back in the box. */
    showHint(game, hint) {
      find('hint-button').hidden = true;
      find('hint-text').textContent = `💡 ${hint.text}`;
      if (hint.flag) {
        const flag = element('img', '', 'ml-2 inline-block h-9 w-12 align-middle ring-1 ring-line');
        flag.src = `${import.meta.env.BASE_URL}flags/${hint.flag}.svg`;
        // Naming the country here would turn the hint into a bigger one.
        flag.alt = 'Flag of the answer’s country';
        find('hint-text').append(flag);
      }
      showStats(game);
      input.focus({ preventScroll: true });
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
      // Green only for an answer the player got; a revealed one stays pale.
      const color = solved ? 'text-good' : 'text-fg';
      const heading = find('answer-heading');
      heading.textContent = solved ? 'Correct!' : 'The answer was';
      heading.className = solved ? 'font-bold text-good' : 'text-fg-muted';
      find('answer-city').textContent = placeName(city);
      find('answer-city').className = `text-lg font-bold ${color}`;
      find('answer-detail').textContent =
        `${formatNumber(city.population)} people · ${formatKm(distanceKm)} from ${game.startCity.name}`;
      const includes = find('answer-includes');
      includes.textContent = city.includes ? `Includes ${listSome(city.includes)}` : '';
      nextButton.textContent = isLastRound(game) ? 'See results' : 'Next round';
      form.hidden = true;
      showRoundButtons(false);
      find('hint-text').textContent = '';
      find('answer').hidden = false;
      nextButton.focus({ preventScroll: true });
    },

    /** Hide the game's panels, on the way back to the title screen. */
    hideGame() {
      autocomplete.close();
      find('panel').hidden = true;
      find('info').hidden = true;
    },

    focusInput() {
      input.focus({ preventScroll: true });
    },

    /**
     * The end screen: the score, then the guesses behind it. `label` names the
     * kind of game. After a daily game, Play Unlimited is offered too.
     */
    showResults(game, { label, isDaily }) {
      find('results-mode').textContent = label;
      find('play-unlimited').hidden = !isDaily;
      results.returnValue = '';
      find('panel').hidden = true;
      find('info').hidden = true;
      find('results-title').textContent = game.lives === 0 ? 'Out of lives' : 'Final score';
      find('results-score').textContent = formatNumber(scoreOf(game));
      find('results-max').textContent = `/ ${formatNumber(MAX_SCORE)}`;

      const { correct, incorrect } = guessCounts(game);
      find('results-correct').textContent = `${correct} correct`;
      find('results-incorrect').textContent = `${incorrect} incorrect`;
      const skipped = game.results.filter((result) => result.skipped).length;
      find('results-skipped').textContent = skipped ? `${skipped} skipped` : '';

      find('results-guesses').replaceChildren(
        ...guessLog(game).map((entry) => {
          const row = element('li', '', 'flex gap-3 py-1.5');
          const guesses = element('span', '', 'flex min-w-0 flex-1 flex-wrap gap-x-3');
          guesses.append(
            ...entry.guesses.map((guess) =>
              // A mark as well as a color, for players who can't tell them apart.
              element('span', `${guess.correct ? '✓' : '✗'} ${guess.name}`,
                guess.correct ? 'text-good' : 'text-bad')),
          );
          // The city that was skipped, rather than just the word "Skipped".
          if (entry.skipped) {
            guesses.append(element('span', `${entry.skippedCity} (Skipped)`, 'text-fg-muted'));
          }
          const points = element('span', `+${formatNumber(entry.points)}`,
            `font-bold tabular-nums ${entry.points ? 'text-good' : 'text-fg-muted'}`);
          row.append(
            element('span', String(entry.round).padStart(2, '0'), 'text-fg-muted'),
            guesses,
            points,
          );
          return row;
        }),
      );
      results.showModal();
      // Start at the top on short screens.
      find('play-again').focus({ preventScroll: true });
      results.scrollTop = 0;
    },
  };
}
