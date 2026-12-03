// Connects the game rules (game.js) to the globe and the on-screen panels.
import { loadCities } from './cities.js';
import {
  dailyHintRandom, dailyNumber, dailyStartCity, dateKey,
} from './daily.js';
import { customLabel, DIFFICULTIES, startChoices } from './custom.js';
import { createCustomScreen } from './customScreen.js';
import { createExplore } from './explore.js';
import { advance, createGame, currentRing, skipRound, submitGuess, takeHint } from './game.js';
import { createCameraDirector, createGlobe, showMarkers } from './globe.js';
import { createHud } from './hud.js';
import { buildMarkers } from './markers.js';
import { createMatcher } from './match.js';
import { feedbackFor, skippedMessage } from './messages.js';
import { createRingOverlay } from './ringOverlay.js';
import { buildRings, pickStartCity } from './rings.js';
import { bindMuteButton, installButtonSounds, playSound } from './sound.js';
import { createTileLayer } from './tileLayer.js';
import { createTitleScreen, setGameLocked } from './titleScreen.js';

try {
  const cities = loadCities();
  // Custom games use a bigger city list. It loads, with its own name search,
  // when the Custom screen is first opened.
  const ownMatcher = createMatcher(cities);
  let customCities;
  let customMatcher;
  const loadCustomCities = async () => {
    if (!customCities) {
      const { default: data } = await import('./data/cities-all.json');
      customCities = loadCities(data);
      customMatcher = createMatcher(customCities);
    }
    return customCities;
  };
  // Name search for whichever list this game uses. The guess box keeps one
  // object, so it forwards each call to the current list's search.
  const currentMatcher = () => (mode?.type === 'custom' ? customMatcher : ownMatcher);
  const matcher = {
    find: (...args) => currentMatcher().find(...args),
    suggest: (...args) => currentMatcher().suggest(...args),
    suggestedPart: (...args) => currentMatcher().suggestedPart(...args),
    similar: (...args) => currentMatcher().similar(...args),
  };
  const globe = createGlobe(document.querySelector('#globe'));
  // Start listening at once: it fires a single time, when the globe appears.
  const globeReady = new Promise((resolve) => globe.onGlobeReady(resolve));
  createTileLayer(globe);
  const overlay = createRingOverlay(globe);
  const camera = createCameraDirector(globe);
  let game;
  // 'daily', 'unlimited' or 'custom'. A daily game also keeps the day it was
  // started, so that playing past midnight doesn't change it. A custom game
  // keeps its difficulty and region.
  let mode;
  // The longest a game waits for the globe image before flying in anyway.
  const GLOBE_WAIT_MS = 3000;
  // The whole "boot-on" flicker in style.css: 1.5s, plus up to 0.6s of delay.
  const FLICKER_MS = 2100;
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  // How long the final moment stays on screen before the results cover it.
  const GAME_OVER_DELAY_MS = 1400;
  const LAST_SKIP_DELAY_MS = 2500; // longer: there's an answer to read

  /** How the end screen describes this game. */
  const modeSummary = () => {
    if (mode.type === 'daily') {
      return { label: `Daily #${dailyNumber(mode.date)} · ${dateKey(mode.date)}`, isDaily: true };
    }
    if (mode.type === 'custom') return { label: customLabel(mode), isDaily: false };
    return { label: 'Unlimited', isDaily: false };
  };
  const showResults = () => {
    hud.showResults(game, modeSummary());
    playSound(game.lives === 0 ? 'defeat' : 'victory');
  };

  /** Pins for the start city, wrong guesses and revealed answers. */
  const drawMarkers = () => showMarkers(globe, buildMarkers(game));

  // Neither of these moves the camera by itself.
  const showRound = () => {
    overlay.update(game.startCity, currentRing(game));
    drawMarkers();
    hud.startRound(game);
  };

  const revealAnswer = () => {
    overlay.clearGuide(); // the answer pin replaces any hint drawn on the ring
    drawMarkers();
    hud.showStats(game); // counts the score up
    hud.showAnswer(game);
    hud.showAward(game.results.at(-1).points);
  };

  // The ring has grown: show it and ease the camera out to it.
  const startNextRound = () => {
    showRound();
    camera.glide(game.startCity, currentRing(game).outerKm, hud.coveredArea());
  };

  /** Stop play, leave `text` up for a moment, then show the results. */
  const endGame = (text, delayMs) => {
    overlay.clearGuide();
    drawMarkers();
    hud.showEnding(game, text);
    setTimeout(showResults, delayMs);
  };

  const handleSkip = () => {
    const skipped = skipRound(game);
    if (!skipped) return;
    const message = skippedMessage(skipped);
    if (game.status === 'over') {
      endGame(message, LAST_SKIP_DELAY_MS);
    } else {
      startNextRound(); // pins the skipped answer along with the new ring
      hud.setMessage({ tone: 'info', text: message });
    }
  };

  const handleGuess = (text) => {
    const result = submitGuess(game, text, matcher);
    if (result.type === 'ignored') return;

    hud.setMessage(feedbackFor(result));
    if (result.type === 'wrong' || result.type === 'game-over') {
      playSound('wrong');
      hud.addToHistory(result.city);
      drawMarkers(); // after the last life, this also pins the answer
      hud.showStats(game);
      hud.showDamage(game);
      hud.clearInput();
      // The game is already over; just let the hit land before the results.
      if (result.type === 'game-over') {
        endGame(`${feedbackFor(result).text} 💀 Out of lives!`, GAME_OVER_DELAY_MS);
      }
    } else if (result.type === 'correct') {
      playSound('correct');
      revealAnswer();
    } else {
      playSound('nope'); // not accepted, and it cost nothing
      hud.selectInput(); // an input problem: make it easy to retype
    }
  };

  /** Set up a new game of the current mode and show its panels. */
  const newGame = () => {
    if (mode.type === 'custom') {
      newCustomGame();
      return;
    }
    const start =
      mode.type === 'daily'
        ? dailyStartCity(cities, mode.date)
        : // Don't hand out the same starting city twice in a row.
          pickStartCity(cities, { excludeId: game?.startCity.id });
    game = createGame(start, buildRings(start, cities));
    // A daily game keeps its own date, even if played past midnight.
    hud.setDate(mode.date ?? new Date());
    showRound();
  };

  /** A custom game: its own ring rules, starting in the chosen region. */
  const newCustomGame = () => {
    const { rules } = DIFFICULTIES[mode.difficulty];
    const from = startChoices(customCities, mode.region);
    // Avoid repeating the last start, unless the region has only one city.
    const excludeId = from.length > 1 ? game?.startCity.id : undefined;
    const start = pickStartCity(customCities, { rules, from, excludeId });
    game = createGame(start, buildRings(start, customCities, rules));
    hud.setDate(new Date());
    showRound();
  };

  /**
   * Where the camera should be for this game's first circle. Call after
   * `newGame`, so the panels' sizes are known.
   */
  const openingView = () => [game.startCity, currentRing(game).outerKm, hud.coveredArea()];

  const playAgain = () => {
    newGame();
    camera.jump(...openingView());
  };

  /**
   * From the title screen into a game: the globe glides to the starting city,
   * then the interface flickers on.
   */
  const play = async (type, settings = {}) => {
    mode = type === 'daily' ? { type, date: new Date() } : { type, ...settings };
    title.hide();
    customScreen?.hide();
    // Nothing to click or drag until the flight is over. (From the title
    // screen it's locked already; from a debrief, it isn't.)
    setGameLocked(true);
    // Keep the interface dark during the flight.
    document.body.classList.add('booting');
    newGame();
    overlay.hide();
    await Promise.race([globeReady, wait(GLOBE_WAIT_MS)]);
    await camera.flyIn(...openingView());
    overlay.update(game.startCity, currentRing(game));
    document.body.classList.replace('booting', 'boot-on');
    playSound('boot');
    // With "reduce motion" on there is no flicker to wait for.
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    await wait(still ? 0 : FLICKER_MS);
    document.body.classList.remove('boot-on');
    setGameLocked(false);
    hud.focusInput();
  };

  const title = createTitleScreen((type) => {
    if (type === 'explore') openExplore();
    else if (type === 'custom') openCustom().catch(showStartError);
    else play(type).catch(showStartError);
  });

  let customScreen;
  const openCustom = async () => {
    customScreen ??= createCustomScreen(await loadCustomCities(), {
      onStart: (settings) => play('custom', settings).catch(showStartError),
      onBack: () => {
        customScreen.hide();
        title.show();
      },
    });
    title.hide();
    customScreen.show();
  };

  /** From the title screen into Explore mode: no ring, pins or game panels. */
  const openExplore = () => {
    title.hide();
    overlay.hide();
    showMarkers(globe, []);
    setGameLocked(false); // let the player turn the globe and hover
    camera.explore();
    explore.show();
  };

  const explore = createExplore(globe, cities, {
    onBack: () => {
      explore.hide();
      showTitle();
    },
  });

  const hud = createHud(matcher, {
    onGuess: handleGuess,
    onHint: () => {
      // In the daily game everyone gets the same hint for each circle.
      const hint = takeHint(
        game,
        mode.type === 'daily' ? dailyHintRandom(mode.date, game.roundIndex) : Math.random,
        // A custom game's answers are mostly in the starting country, so the
        // flag would give little away.
        { exclude: mode.type === 'custom' ? ['flag'] : [] },
      );
      if (!hint) return;
      if (hint.guide) overlay.showGuide(hint.guide);
      hud.showHint(game, hint);
    },
    onSkip: handleSkip,
    onNext: () => {
      advance(game);
      if (game.status === 'over') showResults();
      else if (game.status === 'guessing') startNextRound();
    },
    onPlayAgain: playAgain,
    // After a daily game: go on to a random one, with the usual flight.
    onPlayUnlimited: () => play('unlimited').catch(showStartError),
    onMenu: () => {
      hud.hideGame();
      showTitle();
    },
  });

  /** A bare, spinning globe behind the title: no ring or pins from any game. */
  const showTitle = () => {
    overlay.hide();
    showMarkers(globe, []);
    camera.showcase();
    title.show();
  };

  installButtonSounds();
  bindMuteButton(document.querySelector('#mute-button'));
  showTitle();
} catch (error) {
  showStartError(error);
}

// Covers both bad data and browsers where WebGL is unavailable.
function showStartError(error) {
  console.error(error);
  document.body.classList.remove('booting', 'boot-on');
  document.body.classList.remove('on-title');
  document.querySelector('#title').hidden = true;
  document.querySelector('#custom').hidden = true;
  const message = document.querySelector('#error');
  message.textContent = `Could not start the game: ${error.message}`;
  message.hidden = false;
}
