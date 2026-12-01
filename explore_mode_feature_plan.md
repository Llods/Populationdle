# Feature Specification: Explore Mode (3D Population Candlesticks)

## 1. Objective
Add an interactive **"Explore"** mode accessible from the main title screen. When activated, it transforms the 3D globe into an interactive data visualization showing 3D vertical bars ("candlesticks") for all loaded cities, scaled proportionally to their population, with an on-hover tooltip card displaying city metadata.

## 2. Title Screen & Navigation Updates
* **Add "Explore" Button:** On the initial title/start screen overlay, add a secondary button labeled **"Explore"** alongside the main **"Play"** button.
* **Mode Switching:**
  * Clicking **"Explore"** hides the game HUD/ring overlays and switches the globe into Explore Mode.
  * Include a clean **"Back to Menu"** (or **"Play Game"**) button in the top corner of Explore Mode so the user can return to the title screen at any time.
  * Ensure switching back to Play Mode cleanly removes the 3D candlesticks and restores the standard game state.

## 3. Data Preparation (`cities.json` & Ranking)
* **World Rank Calculation:** Sort the loaded `cities.json` array in descending order by `population` upon initialization to assign each city a `worldRank` (`1` for the most populous city in the dataset, `2` for the second, etc.).
* **Country Flag Mapping:** Derive or map each city's `country` (or ISO country code, if present) to its corresponding Unicode flag emoji (e.g., `"Japan"` -> `🇯🇵`).
* **Province / Region Field:** Support an optional `province` (or `state`/`region`) property on city objects. If missing or empty, omit that row gracefully in the tooltip.

## 4. 3D Candlestick Visualization (`Globe.gl`)
* **Globe.gl Layer:** Use `Globe.gl`'s built-in `.pointsData()` (or `.hexBinPointsData()` / custom 3D cylinders) configured as vertical 3D bars/candlesticks:
  * **Coordinates:** `.pointLat('lat')` and `.pointLng('lng')`.
  * **Proportional Height (`.pointAltitude`):** Scale altitude proportionally to `population` (e.g., normalizing against the maximum population in the dataset, using a linear or gentle power/square-root curve so mid-sized cities remain clearly visible while megacities stand tallest).
  * **Styling:** Give candlesticks a thin, crisp radius (`.pointRadius`) and a clean color gradient or glowing accent color that stands out against the globe texture.
* **No Default Labels:** Do **not** render permanent floating text labels over the cities in Explore Mode; the globe should remain clean and uncluttered until hovered.

## 5. Hover Tooltip GUI Card
* **Trigger:** Use `Globe.gl`'s `.onPointHover(hoverCity => ...)` callback (and track cursor screen coordinates `mousemove`) to display a sleek floating GUI card whenever the user hovers over a candlestick. Hide the card immediately when the cursor moves off.
* **Tooltip Contents:**
  1. **City Name** (Header, bold)
  2. **Country & Flag:** Country flag emoji + Country name (e.g., `🇯🇵 Japan`)
  3. **Province / State:** Display only if available for that city (e.g., `Province: Ontario` or `State: Illinois`)
  4. **Population:** Formatted with commas (e.g., `37,400,000`)
  5. **World Rank:** Formatted clearly (e.g., `World Rank: #1`)
* **UI Polish:**
  * Use `pointer-events: none` on the tooltip card so it never flickers or blocks cursor interaction with the candlestick underneath.
  * Keep the card positioned neatly near the cursor while ensuring it stays within the viewport edges.

## 6. Implementation Steps for Claude
1. Inspect the existing `cities.json` schema and globe setup files (`src/globe.js`, `src/main.js`, `index.html`).
2. Add the helper utility to compute `worldRank` and map country names to flag emojis.
3. Update `index.html` and UI state logic to support the **"Explore"** button on the title screen and a **"Back to Menu"** button while exploring.
4. Configure the `Globe.gl` candlestick layer and custom floating hover tooltip component.
5. Verify smooth transitions between Title Screen, Explore Mode, and active gameplay without leftover rings or candlesticks.