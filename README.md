# Expanding Ring Population Game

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
| `src/game.js` | Guesses, strikes and round progression |
| `src/match.js` | Forgiving city-name matching and suggestions |
| `src/messages.js` | Feedback wording |
| `src/hud.js` | On-screen panels and results |
| `src/markers.js` | Which cities are pinned on the globe, and their labels |
| `src/share.js`, `src/shareCard.js` | The "Share Results" card |
| `src/autocomplete.js` | Suggestion list under the guess box |
| `tests/` | Tests for everything that doesn't need a browser |
| `src/cities.js` | Loads and validates the city data |
| `src/data/cities.json` | City list (generated, don't edit by hand) |
| `src/camera.js` | Math for the camera glide |
| `scripts/` | Builds the city list |
| `src/style.css` | The game's color theme |
| `public/textures/` | Earth and sky images, copied from the `three-globe` examples |

## Ring rules

- Round 1 starts at 250 km. Each later ring starts 100 km past the previous one.
- A ring grows in 100 km steps until it holds at least 3 cities.
- A ring covers `previous radius < distance <= current radius`. The start city
  is never a candidate.
- The answer is the most populous candidate. If two tie, the nearer one wins.
- `plan.md` says to re-roll a start city with nothing inside 250 km. Instead,
  Round 1 grows like any other ring, so every city can be a starting city.

## Camera

- A new game opens centered on its starting city.
- When a new round expands the ring, the camera glides out to it over about
  three seconds. Dragging or scrolling stops the glide.
- Guessing and revealing answers never move the camera. With the system
  "reduce motion" setting on, the camera moves without gliding.

## Guessing rules

- You get 3 guesses per round. After 3 misses the answer is revealed.
- These cost no guess: empty input, a name not in the dataset, the starting
  city, and a city you already tried this round.
- Matching ignores case, accents, punctuation and spacing, and accepts aliases
  and "City, Country".
- Small typos are accepted (1 for names of 5–8 letters, 2 for longer ones) only
  if the first letter is right and exactly one city is closest. The game says
  when it has done this. A typo that is accepted counts as a guess.
- A candidate with the same population as the answer is also correct.
- Suggestions list exact names first, then names starting with the text, each
  group alphabetical. They never show populations or use them for order.
- Wrong guesses get red markers that stay until the game ends. Answers you guess
  are green; answers revealed after a missed round are cream.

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

Corrections to names and location matching are in `scripts/city-matching.json`.
The script stops, without writing anything, if an area has no location or two
areas match the same one. It only reads local files. Don't automate downloads
from `citypopulation.de`: its `robots.txt` blocks a number of automated tools.

## Status

All four phases are in place: the globe, ring math and overlays, guessing and
game flow, and the larger dataset, camera glide and "Share Results" card.
