# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Status

Prototype in progress: Vite + Three.js (vanilla JS, no framework). Implementation follows `PLAN.md` (M1–M6 done: data, explore, phone link, sound, Higher/Lower quiz, WebXR; M7 = docs and video, due 2026-11-29). No linter; unit tests only for the pure quiz rules. Requires Node 20+ (Vite is pinned to 6.x so Node 20 keeps working). No Blender models are used: rockets are GPU points, the Earth is coastlines from world-atlas.

## Commands

- `npm install`
- `npm run dev`: runs `prep-data`, then starts the Vite dev server on the LAN. Required for phone play: the phone opens `/phone.html?room=CODE` (QR on the start screen). On networks that block device-to-device traffic (university Wi-Fi), use a laptop or phone hotspot.
- `npm run build`: runs `prep-data`, then builds to `dist/`
- `npm run preview`: serves the build; phone play and `?xr-emulator` only work under `npm run dev`
- `npm run prep-data`: regenerates `public/data/launches.json` from the CSVs
- `npm test`: runs `node --test` on `test/**/*.test.mjs`

`public/data/` is generated and gitignored. If the app 404s on `/data/launches.json`, run `prep-data`.

UI changes were checked with Playwright (headless Chromium with SwiftShader WebGL, a second page as the phone, iwer for VR), driven from outside the repo; there are no committed UI tests. `window.swd` gives such scripts access to the app's objects.

## Code layout

- `scripts/prep-data.mjs` turns the CSVs into one compact JSON file (schema in `PLAN.md` §1). Launches are sorted by time and stored column-wise; categorical columns are indices into `cats`; `site`/`rocket` are indices into `sites`/`rockets`; `bloc` merges USSR+Russia (7 blocs). It also precomputes the 10 quiz rounds (`QUIZ` spec → values, answers, `match` filters for the reveal), the 7×4 bloc×era grid, story insights, yearly series and coastlines, and throws if the data, the concept's quoted figures or any quiz answer stop matching.
- `src/main.js` only boots: loads data (`src/data.js`), builds the scene from `src/scene/*` and runs the render loop. Uses top-level `await`, which is why `vite.config.js` sets `build.target` to `es2022`. `window.swd` exposes data, view, playback etc. for console debugging and Playwright checks.
- `src/data.js` derives per-launch values on load: fractional year `tY`, resting position `rest` (shell point for successes, red ground mark near the site for failures), pad position `surface`, time-sorted `order`. It also holds `ORBIT_RADIUS` (not to scale) and `passesFilter`, which must stay in sync with the point shader.
- `src/scene/launches.js`: all launch points; time, travel delay and filter bitmasks are uniforms (three r170 compiles ShaderMaterial as GLSL ES 3.00, so `int` bit ops work). `src/scene/rockets.js`: GPU ring buffer of 1,024 rockets with trails, motion computed in the vertex shader from the fire time. `src/explore/playback.js`: continuous time, fires rockets as time passes; shared with the game.
- `src/explore/explore.js` + `cards.js`: filters, timeline with chapter bands, stats line, site/launch detail cards, click picking (sites by ray distance, launches by screen-space nearest point with globe occlusion).
- `src/game/rules.js` holds the pure quiz rules (higher/lower check, year points 100 − 25·|off|, ±1 year counts as correct, +50 streak bonus), tested in `test/rules.test.mjs`.
- Phone link: `scripts/vite-relay.mjs` is a Vite plugin that relays `swd:*` custom events between the screen and phones over Vite's own WebSocket (rooms with 4-letter codes, 2 s pings, 6 s timeout) and serves `/__swd/info` (LAN URLs for the QR). `src/net/link.js` wraps `import.meta.hot` on both pages and is a stub in production builds. No separate backend.
- `src/game/game.js`: Higher/Lower quiz state machine (START → LOBBY → QUESTION → REVEAL → RESULT → … → SUMMARY → FINALE → explore), driven by phone messages or ↑/↓, ←/→, Enter, Esc on the big screen. The HL reveal replays only the hidden card's launches (`match`) while its counter climbs against the known value; year rounds scrub the timeline and draw an SVG chart. Every round flies the camera to its precomputed `focus` (launch-weighted center of the round's sites; zooms out when the launches are spread) and names the busiest site in a caption, because e.g. Europe's launches leave from Kourou in French Guiana. `grid.js` renders the 7×4 space-race grid in the finale. `phone.html` + `src/phone/*` is the controller; it only renders the screen's `state` messages.
- `src/scene/heatmap.js`: surface heat from per-site launch counts in a 5-year window (Gaussian per site in the fragment shader); `src/scene/sites.js` merges sites within 3° into clusters when the camera is farther than 3.0. Both get their counts from the single pass in `explore.js` `updateStats()`. `src/audio.js`: synthesized WebAudio effects hooked to `rockets.onFire` and game events; M mutes.
- `src/scene/xr.js`: WebXR. All visualization objects live in a `world` group (main.js) that VR shrinks (scale 0.25) and places at 1.25 m height; `uPointScale` in the launch/rocket shaders keeps point sizes right. Controllers are drawn as simple rays (no downloaded models), panels are CanvasTextures. `?xr-emulator` under `npm run dev` installs iwer (dev dependency, dynamically imported only in dev, so it stays out of the build).
- Modes: the app opens on the game start screen; `body.mode-game` / `body.mode-explore` switch which HUD is visible. `explore.enter()` / `leave()` restore explore filters and pause playback.
- `index.html` and `src/style.css` hold the HUD: filter panel, toggles, detail card, timeline, data notice dialog, and the game's start screen, QR lobby (with a firewall hint), question cards, progress strip and result card.

## Context: university assignment

Course "Storytelling with Data" (FHV, WiSe 2026, Dr. Peter Hoffmann). Team of 2. Brief is in `swd-ws2026-formales.pdf` (German). The task is a concept plus a mock-up/prototype for an **immersive, interactive visualization** of one dataset. This project uses Dataset 1, the space missions data. Only a subset of the data is required.

Deliverables:
- Concepts live in `concepts/` (see `concepts/README.md`): `v1_2026-10-07_submitted/` is the submitted concept, `v2_2026-11-11_game-mode/` ("Orbit of History", adds a phone game mode) is the current concept, with its tapping game since replaced by a Higher/Lower quiz. `concepts/README.md` also lists what changed between the 07.10 plan and the prototype, for the video's reflection.
- **Written concept, due 2026-10-07 23:59** (ILIAS upload): done, submitted as v1.
- **Video presentation, due 2026-11-29**, about 10 min (mock-up description and demo) plus 2 min reflecting on the 07.10 plan.

Expected interaction types: spatial navigation (VR, WebXR, or 3D mock-up), filtering, detail-on-demand, heatmaps/cluster views. The prototype should support these, and storytelling matters as much as the tech.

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
- The data looks **synthetic or noisy**, not real history. Examples: a 1988 "Juno I" human-spaceflight launch, and Sputnik's propellant listed as LOX/LH2. Don't present findings as factual space history. Frame them as "what the dataset says", or sanity-check first.
- `launch_cost_m_usd` is missing for about 64% of launches (4831/7500). `failure_mode` is only populated for failures (blank means success).
- Per-entity aggregates in `launch_sites.csv` and `organizations.csv` (`total_launches`, `launches_total`) don't necessarily match counts derived from `launches.csv`. Recompute from the fact table when consistency matters.
- `country` in `launches.csv` is a coarse bucket (USA, USSR, Russia, China, Europe, Japan, India, Other).
- Oddities the app points out: the busiest US site in 1957–1969 is Mahia Peninsula LC-1 (New Zealand); there are more crewed launches in 1957–1969 (226) than in 2010–2024 (120); Plesetsk is busier than Baikonur in 1970–1989 (517 vs 490). All European launches in 1990–2009 leave from Kourou (French Guiana), which is why the quiz camera shows South America for Europe.
- Categorical vocabularies: 9 `orbit` values (LEO, SSO, GEO, ISS, GTO, MEO, TLI, HEO, Interplanetary), 18 `mission_type` values, 5 `rocket_era` values (Cold War, Post-Cold War, Post-Soviet, Modern, New Space).

## Design direction

- Launch sites have real lat/lon, so the globe with sites as anchors is the spatial base. Time (1957–2024, via `year`) is the animation and filter axis.
- Keep the data layer separate from rendering. Extend `prep-data.mjs` when a view needs new fields.
- Everything runs locally: no CDN fetches at runtime (e.g. WebXR controllers are drawn, not loaded via XRControllerModelFactory). Phone play goes through the Vite dev server, not a separate backend.
