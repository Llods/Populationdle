// What the final screen lists. No DOM code here, so it can be tested.

/**
 * One entry per circle reached: its number, the player's guesses in order as
 * `{ name, correct }`, whether it was skipped (and if so, the name of the city
 * that was skipped), and the points it earned.
 */
export const guessLog = (game) =>
  game.results.map(({ ring, wrongCities, correctCity, skipped, points }) => ({
    round: ring.round,
    points,
    guesses: [
      ...wrongCities.map((city) => ({ name: city.name, correct: false })),
      ...(correctCity ? [{ name: correctCity.name, correct: true }] : []),
    ],
    skipped,
    skippedCity: skipped ? ring.target.city.name : null,
  }));

/** Totals across the whole game. */
export function guessCounts(game) {
  const guesses = guessLog(game).flatMap((entry) => entry.guesses);
  const correct = guesses.filter((g) => g.correct).length;
  return { correct, incorrect: guesses.length - correct };
}
