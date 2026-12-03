# POPULATION.DLE

A 3D globe geography game. See [plan.md](plan.md) for the full design.

## Run it

Requires [Node.js](https://nodejs.org) 20.19+ or 22.12+ (the current LTS is fine).

```sh
npm install
npm run dev      # start the dev server, then open the printed URL
npm run build    # write a static build to dist/
npm run preview  # serve that build locally
npm test         # check the distance math, game rules and name matching
```

## Layout

| Path | Purpose |
| --- | --- |
| `src/main.js` | App entry point |
| `src/globe.js` | Globe setup, camera limits, markers |
| `src/geo.js` | Haversine distance math |
| `src/rings.js` | Ring sizes, candidates and answers |
| `src/ringOverlay.js` | Draws the ring on the globe |
| `src/hints.js`, `src/compass.js` | The hints and how often each appears |
| `public/flags/` | Flag images from [flag-icons](https://github.com/lipis/flag-icons) (MIT, license included), copied by the import script |
| `src/daily.js` | The daily game |
| `src/custom.js`, `src/customScreen.js` | Custom games: difficulty levels and setup screen |
| `src/explore.js`, `src/exploreData.js` | Explore mode: the screen, hover card and peak sizes |
| `src/peaks.js` | The sloped, rising 3D peaks |
| `src/borders.js`, `src/borderLines.js` | Country outlines |
| `src/titleScreen.js` | The title screen |
| `src/game.js` | Guesses, strikes and round progression |
| `src/match.js` | Forgiving city-name matching and suggestions |
| `src/messages.js` | Feedback wording |
| `src/hud.js` | On-screen panels and results |
| `src/markers.js` | Which cities are pinned on the globe, and their labels |
| `src/scoring.js`, `src/summary.js` | The score and the final list of guesses |
| `src/sound.js` | The wrong-guess sound |
| `src/effects.js` | Screen shake, red flash and score effects |
| `src/autocomplete.js` | Suggestion list under the guess box |
| `tests/` | Tests for everything that doesn't need a browser |
| `src/tileLayer.js`, `src/tileMath.js` | Sharper imagery when zoomed in |
| `src/cities.js` | Loads and validates the city data |
| `src/data/cities.json` | City list (generated, don't edit by hand) |
| `src/camera.js` | Math for the camera glide |
| `scripts/` | Builds the city list |
| `src/style.css` | The game's font and color theme |
| `public/textures/` | Earth and sky images, copied from the `three-globe` examples |

## Daily and unlimited

The title screen offers two modes, with the globe slowly spinning behind it
(held still with "reduce motion"). Its font is
[Orbitron](https://github.com/theleagueof/orbitron) (SIL Open Font License),
bundled from `@fontsource-variable/orbitron`.

- **Daily:** everyone gets the same starting city, circles, answers and hints.
  They are worked out in the browser from the date (`src/daily.js`), with no
  server. A new game starts at midnight on the player's own clock. No starting
  city repeats until all of them have had a day. Day 1 is 2026-12-01.
- **Unlimited:** a random starting city each time.

The mission debrief offers **Main Menu**, then below it **Play Again** (a new
random game after an unlimited one; the same daily game again after a daily
one) and, after a daily game, **Play Unlimited**.

The daily game can be replayed: nothing records that you've played it, and
reloading the page restarts it. It stays the same only while everyone runs the
same version: changing the city list, ring rules or hints changes the games.
`tests/fixtures/first-dailies.json` makes an accidental change fail the tests.

After either button, the globe glides from the title view to the starting city
(about 2 seconds), then the interface flickers on over about 2 more seconds.
With "reduce motion" set, it goes straight there with no flicker.

## Custom games

The title screen's **Custom** button lets the player choose a difficulty and a
starting region; the game starts from a random city there. Play Again keeps the
same settings. Daily and Unlimited are unchanged.

Custom games use **every area on the saved page: 652 cities**
(`src/data/cities-all.json`), so more cities can be answers than in Daily and
Unlimited (406). The bigger list loads when the Custom screen is first opened.

| Difficulty | Cities each ring needs | Smallest width | Widths may vary by |
|---|---|---|---|
| Easy | 4 | 500 km | 25% |
| Normal | 3 | 250 km | 25% (the Daily and Unlimited rules) |
| Hard | 2 | 150 km | 2× |
| Expert | 2 | 80 km | 3× |

Regions are North America (with Central America and the Caribbean), South
America, Europe, Africa, the Middle East, Central Asia, South Asia, East Asia,
and Southeast Asia & Oceania. Each country belongs to one region: Russia is in
Europe, Turkey and the Caucasus in the Middle East, and Egypt in Africa. The
lists are in `src/custom.js`.

Rings can only shrink so far: each must still hold enough cities, so a start
with few neighbors has wide rings at any difficulty.

## Explore mode

The title screen's **Explore** button shows every city's population on the
globe, with country outlines and no ring or game panels. **Back to Menu**
returns to the title screen.

- Each city is a peak: the ground around it slopes up into a thin pin. Height
  follows the square root of population, so mid-sized cities stay visible: a
  city with a quarter of the largest population gets half the height. Bigger
  cities also have wider bases. Color runs from blue (smallest) through green
  and yellow to orange. In crowded regions, bases overlap.
- Cities start as dots. A peak rises as the camera gets closer to that city, by
  zooming in or turning toward it, and settles over about a second. With
  "reduce motion" set, heights change without that easing. The distances are in
  `src/exploreData.js` (`RISE_FROM`, `RISE_FULL`).
- Outlines are borders and coastlines from
  [Natural Earth](https://www.naturalearthdata.com) (public domain), through the
  [world-atlas](https://github.com/topojson/world-atlas) package (ISC). They
  load when Explore is first opened. Disputed borders are drawn as that data
  has them.
- Hovering a peak or dot (or tapping it on a touch screen) shows a card with the city,
  flag and country, population and world rank. Ranks are within this city list.
  Cities with equal populations share a rank (1, 2, 2, 4).
- A city can have an optional `province`, `state` or `region`, which the card
  shows when present. **No city in the current data has one.** Hand edits to
  `cities.json` are lost on the next import, so adding them for good means
  changing `scripts/import_cities.py`.
- Flags are emoji, as the feature plan asked. Windows shows two letters
  instead of a flag. (The flag hint in games uses images.)
- The camera can't zoom as close as in a game, so it stays above the tallest peak.

## Ring rules

- A ring's width is the distance between its two edges (in round 1, the
  circle's radius). In one game, no ring is more than 25% wider than another
  (`maxWidthRatio` in `src/rings.js`; 1 would make them identical).
- The game picks the smallest widths, at least 250 km and in 50 km steps, that
  give all 5 rings 3 or more cities.
- All 406 shipped cities can start a game. With a different list, a city that
  can't fill 5 similar rings is never picked.
- A start with few neighbors has wide rings in every round. From some, the
  later rings reach the far side of the globe.
- A ring covers `previous radius < distance <= current radius`. The start city
  is never a candidate.
- The answer is the most populous candidate. If two tie, the nearer one wins.
- This replaces the rule in `plan.md` of growing each ring by 100 km until it
  holds 3 cities, which gave a very wide first circle and then thin rings.

## Camera

- A new game opens centered on its starting city.
- When a new round expands the ring, the camera glides out to it over about
  three seconds. Dragging or scrolling stops the glide.
- Guessing and revealing answers never move the camera. With the system
  "reduce motion" setting on, the camera moves without gliding.

## Guessing rules

- You have 9 lives for the whole game. Each wrong guess costs one: the screen
  shakes and flashes red, and one slot of the health bar flickers, dims and goes
  offline. A round has no guess limit of its own, and lives don't refill between
  rounds. The health bar is nine slanted green slots.
- Losing the ninth life ends the game at once. The answer is pinned, and the
  results appear after the damage effect (about a second and a half).
- With the system "reduce motion" setting on, there's a soft red flash only.
- Sounds are made in the browser (`src/sound.js`), with no audio files: starting
  a game, the interface switching on, hints, skips, correct and wrong answers,
  answers that aren't accepted, choosing a suggestion, moving between rounds,
  the end of a game (a jingle, or a sad one after running out of lives), and a
  click for other buttons. The speaker button in the top-right corner turns all
  sound off and on, and the choice is remembered. A button picks its sound with
  `data-sound` in `index.html`.
- On the mission debrief, a skipped circle shows its city, such as
  "Busan (Skipped)".
- **Skip** gives up on a circle: its answer is pinned and named, and the next
  circle starts at once. It costs no life. Skipping the last circle shows the
  answer for a moment, then the results.
- These cost no life: empty input, a name not in the dataset, the starting
  city, and a city you already tried this round.
- Matching ignores case, accents, punctuation and spacing, and accepts aliases
  and "City, Country".
- Small typos are accepted (1 for names of 5–8 letters, 2 for longer ones) only
  if the first letter is right and exactly one city is closest. The game says
  when it has done this. A typo that is accepted counts as a guess.
- A candidate with the same population as the answer is also correct.
- Suggestions list exact names first, then names starting with the text, each
  group alphabetical. They never show populations or use them for order.
- Each round has one optional hint, chosen at random. It costs no life.

  | Hint | Chance | In Custom games |
  |---|---|---|
  | Flag of the answer's country | 3 in 7 | Not offered |
  | First letter of the answer | 1 in 7 | 1 in 4 |
  | Compass direction from the starting city | 1 in 7 | 1 in 4 |
  | A shaded 60° slice of the ring containing the answer | 1 in 7 | 1 in 4 |
  | A dashed line at the answer's exact distance | 1 in 7 | 1 in 4 |

  Custom games leave out the flag because their answers are usually in the
  starting country. There's no population hint in any mode.

  Change a hint's `weight` in `src/hints.js` to change how often it appears. The
  slice is shifted at random so its middle doesn't mark the answer's direction.
  Hints drawn on the globe don't move the camera. For areas that cross a border,
  the flag is for the country the population page lists.
- A hint's direction is the way you'd set off along the shortest path, which is
  how it appears on the globe from above the starting city with north up. If
  two cities tie as the answer, the hint describes the nearer one.
- Wrong guesses get red markers that stay until the game ends. Answers you guess
  are green; answers revealed after a missed round are pale.

## Look

An intelligence-terminal theme: black panels with thin green edges and corner
marks, cyan targets on the globe, and faint grid and scan lines. All text uses
[JetBrains Mono](https://www.jetbrains.com/lp/mono/) (SIL Open Font License),
installed from `@fontsource-variable/jetbrains-mono` and bundled with the game.
Colors and panel styles are in `src/style.css`.

The upper-left card shows the score, the current circle's prize, round,
starting city and ring, under today's date. The date is hidden along with the
card's heading in narrow windows. In windows narrower than 1024px it becomes a strip
across the top.

## Scoring

Players start at 0 and can earn up to 5,000. Each circle has a prize of 1,000,
shown during the game. Solving the circle adds what's left of the prize.

| What happens | Effect |
|---|---|
| Wrong guess (also costs a life) | The prize drops by 150 |
| Hint | The prize drops by 250 |
| Solving the circle | You earn the prize, never less than 100 |
| Skipping it, or running out of lives on it | You earn 0 |

Earned points are never taken away. A correct answer makes the score count up
and sends the points floating to the score. The end screen shows the points for
each circle. Change the values in `src/scoring.js`.

## Performance

The globe is redrawn continuously, which is the game's main cost. To keep it
smooth, it's drawn at no more than 1.5 pixels per screen pixel
(`MAX_PIXEL_RATIO` in `src/globe.js`), and panels don't blur what's behind them.

## Map imagery

- The bundled globe image is used when zoomed out.
- Zooming in fades in sharper tiles from
  [NASA's Global Imagery Browse Services](https://nasa-gibs.github.io/gibs-api-docs/)
  (the "Blue Marble Shaded Relief and Bathymetry" layer, about 600 m per pixel
  at its finest). The colors differ a little from the bundled image: its
  landscape has snow, and the tiles are greener.
- Tiles need an internet connection and have no place labels. If one is slow or
  fails, the bundled image shows there instead.
- We acknowledge the use of imagery provided by services from NASA's Global
  Imagery Browse Services (GIBS), part of NASA's Earth Science Data and
  Information System (ESDIS).

## City data

`src/data/cities.json` holds the 400 largest urban areas, plus the others tied
at rank 400 (406 in all).

- **Population, names and countries:**
  [Thomas Brinkhoff: Major Agglomerations of the World](https://www.citypopulation.de/en/world/agglomerations/),
  reference date 2026-01-01. Its [terms](https://www.citypopulation.de/en/help/termsofuse/)
  allow reuse of the population figures with this credit and link. Keep the
  on-screen credit.
- **Coordinates and English alternate names:**
  [GeoNames](https://www.geonames.org),
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Figures are for whole urban areas, so one entry can cover several well-known
cities (Osaka includes Kyoto and Kobe). Typing an included place counts as its
area, and the game says so. Distances are measured to one point per area: the
GeoNames location of the city it is named for, or Essen for Rhine-Ruhr.

To rebuild, save the page above from your browser into `data-source/` (ignored
by Git). Download `cities15000.zip`, `alternateNamesV2.zip` (about 200 MB),
`countryInfo.txt` and `admin1CodesASCII.txt` from
<https://download.geonames.org/export/dump/> into an empty folder, then run:

```sh
python3 -I scripts/import_cities.py /path/to/that/folder
```

Run the import a second time with `--all` to rebuild `cities-all.json`, the
full list for Custom games. Shuyang isn't in GeoNames' file, so its position is
entered by hand in `scripts/city-matching.json`.

Corrections to names and location matching are in `scripts/city-matching.json`.
The script stops, without writing anything, if an area has no location or two
areas match the same one. It only reads local files. Don't automate downloads
from `citypopulation.de`: its `robots.txt` blocks a number of automated tools.

## Status

All four phases are in place: the globe, ring math and overlays, guessing and
game flow, and the larger dataset and camera glide. The "Share Results" card in
`plan.md` was later removed in favor of a simpler end screen with a score.
