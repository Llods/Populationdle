// The "Share Results" summary. No DOM code here, so it can be tested.
//
// It names the starting city but no answers or ring sizes, so sharing it
// doesn't spoil the game for someone who gets the same start.
import { MAX_GUESSES, score } from './game.js';
import { placeName } from './messages.js';

const SQUARES = { wrong: '🟥', correct: '🟩', unused: '⬜' };

/** One square per guess allowed: misses, then the hit, then any left unused. */
export function roundSquares({ solved, guessesUsed }) {
  const misses = solved ? guessesUsed - 1 : guessesUsed;
  const hit = solved ? 1 : 0;
  return (
    SQUARES.wrong.repeat(misses) +
    SQUARES.correct.repeat(hit) +
    SQUARES.unused.repeat(MAX_GUESSES - misses - hit)
  );
}

/** Plain text, so it pastes cleanly into messages and social posts. */
export function buildShareText(game) {
  return [
    `Expanding Ring: ${score(game)}/${game.results.length}`,
    `Start: ${placeName(game.startCity)}`,
    ...game.results.map(
      (result) => `Round ${result.ring.round} ${roundSquares(result)}`,
    ),
  ].join('\n');
}
