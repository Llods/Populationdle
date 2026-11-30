// Connects the game rules (game.js) to the globe and the on-screen panels.
import { loadCities } from './cities.js';
import { advance, createGame, currentRing, submitGuess } from './game.js';
import { createCameraDirector, createGlobe, showMarkers } from './globe.js';
import { createHud } from './hud.js';
import { buildMarkers } from './markers.js';
import { createMatcher } from './match.js';
import { feedbackFor } from './messages.js';
import { createRingOverlay } from './ringOverlay.js';
import { buildRings, pickStartCity } from './rings.js';

try {
  const cities = loadCities();
  const matcher = createMatcher(cities);
  const globe = createGlobe(document.querySelector('#globe'));
  const overlay = createRingOverlay(globe);
  const camera = createCameraDirector(globe);
  let game;

  /** Pins for the start city, wrong guesses and revealed answers. */
  const drawMarkers = () => showMarkers(globe, buildMarkers(game));

  // Neither of these moves the camera by itself.
  const showRound = () => {
    overlay.update(game.startCity, currentRing(game));
    drawMarkers();
    hud.startRound(game);
  };

  const revealAnswer = () => {
    drawMarkers();
    hud.showStats(game);
    hud.showAnswer(game);
  };

  const handleGuess = (text) => {
    const ring = currentRing(game);
    const result = submitGuess(game, text, matcher);
    if (result.type === 'ignored') return;

    hud.setMessage(feedbackFor(result, ring, game.startCity));
    if (result.type === 'wrong') {
      hud.addToHistory(result.city);
      drawMarkers();
      hud.showStats(game);
      hud.clearInput();
    } else if (result.type === 'correct' || result.type === 'out-of-guesses') {
      if (result.type === 'out-of-guesses') hud.addToHistory(result.city);
      revealAnswer();
    } else {
      hud.selectInput(); // an input problem: make it easy to retype
    }
  };

  const newGame = () => {
    // Don't hand out the same starting city twice in a row.
    const start = pickStartCity(cities, { excludeId: game?.startCity.id });
    game = createGame(start, buildRings(start, cities));
    showRound();
    // Open on the new starting city. This comes after showRound so the
    // panel's size is known.
    camera.jump(start, currentRing(game).outerKm, hud.coveredArea());
  };

  const hud = createHud(matcher, {
    onGuess: handleGuess,
    onNext: () => {
      advance(game);
      if (game.status === 'over') hud.showResults(game);
      else if (game.status === 'guessing') {
        showRound();
        // The ring has grown: ease the camera out to show it.
        camera.glide(game.startCity, currentRing(game).outerKm, hud.coveredArea());
      }
    },
    onPlayAgain: newGame,
  });

  newGame();
} catch (error) {
  // Covers both bad data and browsers where WebGL is unavailable.
  console.error(error);
  const message = document.querySelector('#error');
  message.textContent = `Could not start the game: ${error.message}`;
  message.hidden = false;
}
