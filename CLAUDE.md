# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Status

Branch `experimental-redesign-1`: the course prototype redesigned as a public website (see the top section of `PLAN.md`). Vite + Three.js (vanilla JS, no framework). Four modes routed by URL hash: Story (`#`, landing page), Play (`#play`, "Draw the Space Race", the main game), the daily side game "Guess the Sky" (`#sky`, shown under the Play tab) and Explore (`#explore`). No linter; unit tests only for the pure game rules. Requires Node 20+ (Vite is pinned to 6.x so Node 20 keeps working). No Blender models or image textures: rockets are GPU points, the Earth is dot-matrix land plus coastlines from world-atlas.

## Commands

- `npm install`
- `npm run dev`: runs `prep-data`, then starts the Vite dev server on the LAN. Required for "Play together": phones open `/phone.html?room=CODE` (QR in the lobby); on networks that block device-to-device traffic, use a hotspot
- `npm run build`: runs `prep-data`, then builds a static site to `dist/` (relative paths, `base: './'`, deployable anywhere)
- `npm run preview`: serves the build
- `npm run prep-data`: regenerates `public/data/launches.json` from the CSVs
- `npm test`: runs `node --test` on `test/**/*.test.mjs` (the glob needs Node 21+)
- Deploy: `.github/workflows/pages.yml` builds and publishes to GitHub Pages on every push to `main` or `experimental-redesign-1`. Builds leave out `phone.html` and hide the "Play together" button (no relay without the dev server)

`public/data/` is generated and gitignored. If the app fails to load `data/launches.json`, run `prep-data`. `public/og.jpg` is the link-preview image (a screenshot of the Story mode at 2024).

UI changes were checked with puppeteer-core driving the system Chrome (SwiftShader WebGL) from outside the repo; there are no committed UI tests. `window.swd` gives such scripts access to the app's objects (data, view, playback, intro, game, explore, …).

## Code layout

- `scripts/prep-data.mjs` turns the CSVs into one compact JSON file. Launches are sorted by time and stored column-wise; categorical columns are indices into `cats`; `site`/`rocket` are indices into `sites`/`rockets`; `bloc` merges USSR+Russia (7 blocs). It also outputs the 4 chapters (`levels`) with `levelInsights`, `story` figures (asserted, e.g. peak year 1982, China first out-launches Russia in 2016), yearly series, coastlines and `landDots` (lat/lon pairs on a 1.3° grid kept by planar point-in-polygon on world-atlas land), and throws if any quoted figure stops matching.
- `src/main.js` boots: loads data (`src/data.js`, fetched relative to `import.meta.env.BASE_URL`), builds the scene, routes between the modes by `location.hash` (each mode has `enter()`/`leave()`), owns the sound toggle, toast, legend and About dialog, and runs the render loop. Playback uses explore's filter only in explore; the other modes always show everything. Uses top-level `await`, which is why `vite.config.js` sets `build.target` to `es2022`.
- `src/scene/camera.js`: renderer, `UnrealBloomPass` at half resolution, OrbitControls (auto-rotate when idle), camera flights (`flyTo` returns a promise), `setShift(fx, fy)` to move the globe on screen via `setViewOffset` (picking still works because the projection includes it), `idleFor()` seconds since the visitor last moved the globe.
- `src/scene/globe.js`: shaded ocean sphere, dot-matrix land, faint coastlines, atmosphere, `createStars()`. Point sizes are capped so they don't balloon when zoomed in.
- `src/data.js` derives per-launch values on load: fractional year `tY`, resting position `rest` (shell point for successes, red ground mark near the site for failures), pad position `surface`, time-sorted `order`. It also holds `ORBIT_RADIUS` (not to scale) and `passesFilter` (bloc, orbit, mission, era, outcome, `crewedOnly`), which must stay in sync with the point shader.
- `src/scene/launches.js`: all launch points; time, travel delay and filter bitmasks are uniforms (three r170 compiles ShaderMaterial as GLSL ES 3.00, so `int` bit ops work). `src/scene/rockets.js`: GPU ring buffer of 1,024 rockets with trails. `src/explore/playback.js`: continuous time, fires rockets as time passes; shared by all modes.
- `src/intro/intro.js`: Story mode. Plays the whole history at speed 2.1 (about 48 s), shows captions at chapter starts with camera flights (skipped if the visitor moved the globe in the last 5 s), holds 9 s on the full sky, loops.
- `src/draw/*`: Draw the Space Race (OFF → START → DRAW → REVEAL → RESULT → … → SUMMARY). `rounds.js` builds the 4 rounds from the data (series, y-axis, globe filter, insight copy with computed numbers); `chart.js` is the SVG drawing chart (pointer/touch drawing with gap interpolation via `fillLine`, given anchor years 1957–1961, progressive truth reveal, shaded gap, biggest-miss marker) plus `miniChart()` for the summary; `draw.js` runs the flow, replays the globe filtered per round in sync with the real line (7 s), best score in localStorage (`swd-draw-best`), share text and a canvas-rendered 1200×630 share PNG. `rules.js` is pure and tested in `test/draw.test.mjs`.
- "Play together" (local only): `scripts/vite-relay.mjs` is a Vite plugin that relays `swd:*` events between the screen and phones over Vite's own WebSocket (4-letter rooms, 2 s pings, 6 s timeout) and serves `/__swd/info` (LAN URLs for the QR); `src/net/link.js` wraps `import.meta.hot` and is a stub in builds. `src/draw/together.js` owns players (max 8, colors, scores), messages (`state` to phones; `join`, `line` from phones) and the lobby; `draw.js` runs the rounds in team mode (screen not drawable, `chart.setOthers()` shows all lines at the reveal, leaderboards). `phone.html` + `src/phone/*` is the drawing pad: it renders `state` and reuses `createChart`; it imports only `chart.js`/`rules.js` (no three.js). `ANCHOR_YEARS` lives in `rules.js` for that reason. Shared CSS: `src/tokens.css` (design tokens) and `src/draw/chart.css` (the drawing chart).
- `src/game/game.js`: Guess the Sky (OFF → START → GUESS → REVEAL → RESULT → … → SUMMARY). The secret year replays in a 6 s loop under every phase of a round; the year picker is a custom `role="slider"` over the per-year histogram so the handle lines up with the bars. Daily result is stored in localStorage (`swd-daily`). `src/game/rules.js` (score, year picking, daily seed and number from 2026-11-29, tiles, ranks, share text) is pure and tested in `test/rules.test.mjs`. `src/facts.js` builds the result card's facts for a year.
- `src/explore/explore.js` + `cards.js`: filters, timeline with chapter bands, stats line, site/launch detail cards, click picking (sites by ray distance, launches by screen-space nearest point with globe occlusion). Site markers are only visible in explore.
- `src/scene/heatmap.js`: surface heat from per-site launch counts in a 5-year window; `src/scene/sites.js` merges sites within 3° into clusters when the camera is farther than 3.0. Both get their counts from `explore.js` `updateStats()`. `src/audio.js`: all sound is synthesized (no files): ambience of brown-noise wind, a slow pad, random telemetry pings and a generated convolution reverb; rockets are brown-noise rumbles panned randomly, failures a low boom. Muted by default (choice stored in `swd-muted`), fades in and out; M toggles. `src/explore/linechart.js`: the Explore *Trends* chart (launches per year per bloc for the current filters, recomputed in `explore.js` `updateTrends()` on filter change, cursor at the playback year).
- `src/lib/colors.js` (bloc palette, failure red, heat ramp, `colorizeBlocs()` for story text), `src/lib/histogram.js` (stacked per-year bars, used by explore and the game), `src/lib/rng.js` (seeded RNG, string hash). `scripts/fix-concept-v2-pdf.py` (PyMuPDF) produced the fixed v2 concept PDF; it is not part of the app.
- Design system (`src/style.css` header): ink/paper with one accent `--accent`, `--serif` Instrument Serif (headlines, big numbers), `--mono` JetBrains Mono (labels, data), `--sans` Inter Tight (text); square corners and hairlines, no UI gradients/glows. Scene colors in shaders are linear (the output pass converts to sRGB, lifting darks), so keep dark shader values tiny; the clear color is pure black.
- `index.html` and `src/style.css` hold the loader, nav, Story HUD, game screens, explore HUD, About dialog and toast. Body classes `mode-intro` / `mode-game` / `mode-explore` and `data-phase` (game) switch what is visible; layouts change at 860 px for phones.

## Context: university assignment

Course "Storytelling with Data" (FHV, WiSe 2026, Dr. Peter Hoffmann). Team of 2. Brief is in `swd-ws2026-formales.pdf` (German). The task is a concept plus a mock-up/prototype for an **immersive, interactive visualization** of one dataset. This project uses Dataset 1, the space missions data. Only a subset of the data is required.

Deliverables:
- Concepts live in `concepts/` (see `concepts/README.md`): `v1_2026-10-07_submitted/` is the submitted concept, `v2_2026-11-11_game-mode/` ("Orbit of History", adds a phone game mode) is the current concept, with its tapping game since replaced by a Higher/Lower quiz. `concepts/README.md` also lists what changed between the 07.10 plan and the prototype, for the video's reflection.
- **Written concept, due 2026-10-07 23:59** (ILIAS upload): done, submitted as v1.
- **Video presentation, due 2026-11-29**, about 10 min (mock-up description and demo) plus 2 min reflecting on the 07.10 plan.

Expected interaction types: spatial navigation (VR, WebXR, or 3D mock-up), filtering, detail-on-demand, heatmaps/cluster views. The prototype should support these, and storytelling matters as much as the tech. Spatial navigation is covered by the 3D globe (orbit camera, camera flights); WebXR was dropped (see `concepts/README.md`).

## Data (`Space_Missions_and_Launches_1957_to_2024/`)

Five CSVs, all keyed by name strings rather than IDs, except payloads:

| File | Rows | Notes |
|---|---|---|
| `launches.csv` | 7500 | Main fact table. `launch_id`, `date`/`year`/`month`, `rocket`, `launch_site`, `country`, `operator`, `mission_type`, `orbit`, `payload_mass_kg`, `launch_success`, `failure_mode`, `crewed`, `crew_size`, `booster_reused`, `launch_cost_m_usd`, `rocket_era`, `rocket_type` |
| `launch_sites.csv` | 35 | Has `latitude`/`longitude`, so it maps directly onto a globe. Also `total_launches`, `success_rate`, `latitude_advantage`, active years |
| `rockets.csv` | 92 | Specs: `payload_to_leo_kg`, `height_m`, `mass_tonnes`, `propellant`, `reusable`, cost, era |
| `organizations.csv` | 81 | Budget, success rate, sector |
| `payloads.csv` | 10000 | Not linked to launches by any key (only `year`, `orbit`, `owner_country` overlap). Treat as an independent table |

Join keys: `launches.launch_site` → `launch_sites.site_name` and `launches.rocket` → `rockets.rocket`. Both were checked and resolve with no orphans (35 sites, 89 of 92 rockets used).

Caveats to keep in mind when telling stories:
- The data looks **synthetic or noisy**, not real history. Examples: a 1988 "Juno I" human-spaceflight launch, and Sputnik's propellant listed as LOX/LH2. On branch `experimental-redesign-1` the team decided to present the dataset as is on the site: no "according to the dataset" wording or data-trust notes in the UI. Keep the caveats in developer docs only.
- `launch_cost_m_usd` is missing for about 64% of launches (4831/7500). `failure_mode` is only populated for failures (blank means success).
- Per-entity aggregates in `launch_sites.csv` and `organizations.csv` (`total_launches`, `launches_total`) don't necessarily match counts derived from `launches.csv`. Recompute from the fact table when consistency matters.
- `country` in `launches.csv` is a coarse bucket (USA, USSR, Russia, China, Europe, Japan, India, Other).
- Oddities the app points out: the busiest US site in 1957–1969 is Mahia Peninsula LC-1 (New Zealand); there are more crewed launches in 1957–1969 (226) than in 2010–2024 (120); Plesetsk is busier than Baikonur in 1970–1989 (517 vs 490). All European launches in 1990–2009 leave from Kourou (French Guiana), which is why the quiz camera shows South America for Europe.
- Categorical vocabularies: 9 `orbit` values (LEO, SSO, GEO, ISS, GTO, MEO, TLI, HEO, Interplanetary), 18 `mission_type` values, 5 `rocket_era` values (Cold War, Post-Cold War, Post-Soviet, Modern, New Space).

## Design direction

- Launch sites have real lat/lon, so the globe with sites as anchors is the spatial base. Time (1957–2024, via `year`) is the animation and filter axis.
- Keep the data layer separate from rendering. Extend `prep-data.mjs` when a view needs new fields.
- Everything runs locally: no CDN fetches at runtime (fonts come from `@fontsource/*` packages and are bundled). The site must work as a static build.
