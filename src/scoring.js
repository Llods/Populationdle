// The score: players start at 0 and earn points for each circle they solve.
// No DOM code here.
//
// Every circle has a prize. Wrong guesses and hints shrink it, and solving the
// circle adds what's left to the score. A skipped circle, or one left unsolved
// when the lives run out, earns nothing. Earned points are never taken away.

export const PRIZE = {
  full: 1000, // each circle's starting prize; five circles make 5000
  wrongGuess: 150, // a wrong guess also costs a life
  hint: 250, // more than a wrong guess, since it costs no life
  minimum: 100, // so solving a circle always beats skipping it
};

export const MAX_SCORE = 5000;

/** What a circle is worth after `wrongGuesses`, with or without a hint. */
export const prizeAfter = (wrongGuesses, hintUsed) =>
  Math.max(
    PRIZE.minimum,
    PRIZE.full - wrongGuesses * PRIZE.wrongGuess - (hintUsed ? PRIZE.hint : 0),
  );

/** The prize still on offer, or null when no circle is being guessed. */
export const currentPrize = (game) =>
  game.status === 'guessing'
    ? prizeAfter(game.wrongCities.length, game.hint !== null)
    : null;

/** Points earned so far, from 0 to MAX_SCORE. */
export const scoreOf = (game) =>
  game.results.reduce((total, result) => total + result.points, 0);
