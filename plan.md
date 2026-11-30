# Project Plan: Expanding Ring Population Game

## 1. Project Overview
A 3D globe-based geography guessing game. Players are given a random starting city and an initial radius circle around it. In each of the 5 rounds, the player must type the name of the **most populous city** located inside the active ring. Guessing correctly expands the circle outward, creating a new "donut" search zone (outside the previous circle, inside the new circle) to prevent repeat answers.

## 2. Tech Stack & Rules
* **Framework:** Vite + Vanilla JavaScript (or React)
* **Styling:** Tailwind CSS
* **3D Globe Engine:** `Globe.gl` (built on Three.js)
* **Spatial Math:** `Turf.js` (or custom Haversine distance calculations) for exact kilometer radius math and ring boundary checks
* **Architecture:** 100% client-side static web app (no backend server required)
* **Code Style:** Modular files, clear comments explaining spatial math, and clean error handling for user text input

## 3. Data Strategy (`cities.json`)
* **Source:** Population figures from `citypopulation.de`, "Major Agglomerations of the World", so every entry is an urban agglomeration. Coordinates come from GeoNames.
* **Schema per city:**
  ```json
  {
    "id": "tokyo-jp",
    "name": "Tokyo",
    "country": "Japan",
    "lat": 35.6762,
    "lng": 139.6503,
    "population": 37400000,
    "aliases": ["Tokyo-to"]
  }
  ```
* **Note for Phase 1:** Start with a mock dataset of ~50–100 major global cities to test the math before importing the full dataset of the top 400 cities.

## 4. Core Game Loop & Ring Mechanics
1. **Initialization:**
   * Pick a random starting city ($C_0$) from the dataset.
   * Center the 3D globe camera on $C_0$ and draw an initial circle with radius $R_1$ (e.g., 250 km).
   * Ensure at least one valid target city exists inside $R_1$ before starting; if not, re-roll $C_0$.
2. **Round Loop (Repeats 5 Times: Rounds 1 to 5):**
   * **Valid Zone:** Distance $d$ from $C_0$ must satisfy $R_{prev} < d \le R_{current}$ (for Round 1, $0 < d \le R_1$).
   * **Target Answer:** The city inside the Valid Zone with the highest `population` value.
   * **User Action:** User pans/zooms the 3D globe freely to inspect the ring and types a city name into an autocomplete or forgiving text input box.
   * **Validation:** Normalize text (ignore case, accents/diacritics, and extra spaces; check `aliases`).
   * **On Correct Guess:**
     * Reveal the winning city pin and population on the globe.
     * Expand the circle to $R_{next}$ (dynamically scaled in 100 km increments until at least 3 candidate cities exist in the new donut ring).
     * Render the previous circle boundary as a faint inner border so the player clearly sees the "donut" zone.
   * **On Incorrect Guess:**
     * Show feedback (e.g., distance from center, whether the guessed city is outside the ring, or its population compared to the target) and allow retries (up to 3 strikes per round).
3. **Game Over:**
   * Display summary of all 5 rounds, target cities, populations, and a "Play Again" button.

## 5. Development Milestones (Phases)

### Phase 1: Project Setup & 3D Globe
* Initialize Vite + Tailwind CSS project.
* Render an interactive `Globe.gl` instance that fills the viewport and allows smooth panning and zooming.
* Load a sample `cities.json` (30–50 world cities) and render a test marker on the globe.

### Phase 2: Ring Math & Visual Overlays
* Implement Haversine distance calculation between the starting city and all other cities in the dataset.
* Render the active circle polygon (and inner ring boundary for Rounds 2–5) directly onto the 3D globe surface.
* Write the logic that filters cities inside the active donut zone ($R_{prev} < d \le R_{current}$) and identifies the highest-population city.
* Include dynamic radius expansion so isolated starting cities (e.g., near oceans or deserts) always expand until at least 3 candidate cities exist inside the new donut ring.

### Phase 3: Guessing UI & Text Matching
* Build a clean floating HUD over the globe showing: Current Round (1/5), Starting City name, Ring Radius (km), and remaining guesses.
* Add a text input field with fuzzy/accent-insensitive matching (and optional city autocomplete dropdown without revealing populations).
* Wire up win/loss state transitions and the 5-round progression loop.

### Phase 4: Dataset Scaling & Polish
* Expand `cities.json` with `citypopulation.de` data for the top 400 urban agglomerations (cities tied at rank 400 are all included).
* Add smooth camera fly-to animations when the circle expands.
* Add a "Share Results" summary card at the end of Round 5.