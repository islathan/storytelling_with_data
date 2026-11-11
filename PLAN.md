# Plan: "Orbit of History" prototype (game mode + explore mode), local-only

## Context

The team submitted concept v1 on 2026-10-07 (`concepts/v1_2026-10-07_submitted/`). Since then, the v2 concept "Orbit of History" (`concepts/v2_2026-11-11_game-mode/…_fixed.pdf`) adds a smartphone guessing game in front of free exploration. The prototype (`src/main.js`, about 210 lines) has only a globe with a graticule, launch points, a year slider, country and failures-only filters, and site hover tooltips. The video (due **2026-11-29**) needs a working demo of everything in v2. This plan specifies every feature well enough to implement it step by step.

**Decisions already made**
- Everything runs locally. There is **no separate backend**: the phone talks to the big screen through the **Vite dev server's own WebSocket**, using a small Vite plugin. The demo always runs `npm run dev`.
- Game balancing: the guess window is **±25% or ±2 taps, whichever is larger**. Levels where a bloc had 0 launches are **skipped with an explanation card**, and they count as unlocked.
- WebXR is included as the **last** step.
- USSR and Russia are merged into one bloc, "USSR/Russia", giving 7 blocs: USSR/Russia, USA, China, Europe, Japan, India, Other.
- Statements are always framed as "according to the dataset" (the data is partly synthetic, see CLAUDE.md).

## Target file layout

```
index.html                 big screen (start screen, game HUD, explore HUD)
phone.html                 phone controller page
vite.config.js             + relay plugin, multi-page input, server.host
scripts/prep-data.mjs      extended (see §1)
scripts/vite-relay.mjs     Vite plugin: WebSocket relay + /__swd/info endpoint
src/main.js                boot only: load data, create scene, start mode router
src/data.js                load JSON, derived lookups, filter predicate shared with the shader
src/lib/rng.js             mulberry32 seeded RNG
src/lib/colors.js          bloc palette (7), failure red, player white, heat ramp
src/scene/globe.js         sphere, coastlines, graticule, atmosphere rim
src/scene/launches.js      7,500 launch points in orbit shells (shader filtering)
src/scene/rockets.js       GPU rocket/trail pool (ring buffer)
src/scene/shells.js        faint orbit shell guides plus labels
src/scene/heatmap.js       surface heat shader
src/scene/sites.js         site markers, clusters, picking
src/scene/camera.js        OrbitControls wrapper plus camera flights
src/scene/xr.js            WebXR (last step)
src/explore/explore.js     timeline playback, filters, detail cards
src/explore/cards.js       site/launch detail card rendering (DOM plus SVG)
src/game/rules.js          PURE functions: targets, tolerance, accuracy, unlock (unit-tested)
src/game/game.js           state machine, level flow, scoring
src/game/grid.js           7×4 unlock grid (heatmap)
src/net/link.js            wraps import.meta.hot messaging for both pages
src/audio.js               WebAudio synth sounds (no asset files)
src/ui/*.js                start screen, QR overlay, HUD widgets, data notice
src/phone/phone.js         phone controller logic
src/phone/phone.css
src/style.css              big-screen styles
test/rules.test.mjs        node --test
```

New dependencies (install with exact versions, `npm i -E`): `qrcode` (QR on the big screen), `world-atlas` plus `topojson-client` (coastlines, converted at build time, not shipped raw). Everything else is already present (three 0.170.0, vite 6.4.3, d3-dsv).

---

## §0 Setup

1. `package.json` scripts: `"dev": "npm run prep-data && vite"`, add `"test": "node --test test/"`.
2. `vite.config.js`:
   - `server: { host: true }` so the phone on the same Wi-Fi or hotspot can reach the server.
   - `build.rollupOptions.input = { main: 'index.html', phone: 'phone.html' }`.
   - `plugins: [swdRelay()]` from `scripts/vite-relay.mjs`.
   - Keep `build.target: 'es2022'`.
3. Update CLAUDE.md "Requires Node 20". The machine runs Node 24.22.1, and Vite 6 works on both, so write "Node 20+".

## §1 Data layer: `scripts/prep-data.mjs`

Keep the existing structure (column-wise launches, `cats` lookups, site index join, orphan check). Changes:

**Launch columns.** Add `month`, `bloc` (index into `cats.bloc`), `failure_mode` (cat, `-1` if successful), `crewed` (0/1), `operator` (cat), and `rocket` as an index into a new `rockets` table instead of a string. Keep `country`, `mission_type`, `orbit`, `rocket_era`, `success`, `mass`. Sort launches by `(year, month, launch_id)` so playback can walk a pointer forward.
- `cats.bloc = ['USSR/Russia','USA','China','Europe','Japan','India','Other']`. Fixed order, because it is also the grid row order and the palette order.
- Abort if a rocket name has no match in `rockets.csv`, the same way as for sites.

**`rockets` table** (only the 89 used): `name, payload_leo_kg, height_m, mass_t, propellant, reusable, era`.

**`sites` table.** Add recomputed `launches` (count from the fact table) and `successRate`, replacing the CSV values, which are inconsistent. Keep `latitudeAdvantage` and `operator`.

**`levels`** (shared by game and explore chapter markers):
```js
[{ id:1, title:'The Race',          from:1957, to:1969, durationS:20 },
 { id:2, title:'Cold War Routine',  from:1970, to:1989, durationS:30 },
 { id:3, title:'The Slump',         from:1990, to:2009, durationS:25 },
 { id:4, title:'The New Boom',      from:2010, to:2024, durationS:30 }]
```

**`game[bloc][level]`**, computed here so the browser does no aggregation:
`{ launches, failures, failRate, targetTaps: round(launches/10), tolerance: max(2, round(0.25*targetTaps)), shareOfLevel, topSite, topRocket, firstYear, siteWeights:[[siteIdx,count]…], orbitWeights:[[orbitIdx,count]…] }`.
Reference values: launch counts and failure rates were counted from `launches.csv` with an ad-hoc Python script in this session; taps and tolerances were computed with JS `Math.round`, which rounds .5 up. Format: launches → target taps ± tolerance, failure rate.

| Bloc | L1 1957–69 | L2 1970–89 | L3 1990–2009 | L4 2010–24 |
|---|---|---|---|---|
| USSR/Russia | 533 → 53±13, 31% fail | 1499 → 150±38, 14% | 619 → 62±16, 6% | 360 → 36±9, 2% |
| USA | 318 → 32±8, 41% | 800 → 80±20, 26% | 541 → 54±14, 18% | 895 → 90±23, 17% |
| China | 0 (skip) | 116 → 12±3, 17% | 173 → 17±4, 6% | 534 → 53±13, 7% |
| Europe | 0 (skip) | 159 → 16±4, 19% | 178 → 18±5, 9% | 150 → 15±4, 9% |
| Japan | 0 (skip) | 62 → 6±2, 40% | 83 → 8±2, 29% | 72 → 7±2, 29% |
| India | 0 (skip) | 0 (skip) | 21 → 2±2, 29% | 85 → 9±2, 26% |
| Other | 15 → 2±2, 13% | 65 → 7±2, 9% | 125 → 13±3, 19% | 97 → 10±3, 13% |

**`levelInsights`**: one string per level from the v2 storyboard, with numbers filled in from data. Assert at build time that they still match: 62% USSR share 1965–69, 66% success in the 1960s, peak of 165 in 1982, 265 in 2024, 46/30/9% shares in 2020–24.

**`yearly`**: launches per year per bloc (68 × 7). Used for the timeline sparkline and the finale.

**`coastlines`**: from `world-atlas/land-110m.json`, converted with `topojson-client.mesh` to arrays of `[lon,lat]` polylines. Round to 2 decimals and write to the same JSON (small, about 100 KB).

**Build-time assertions** (throw and fail the build): total of 7,500 launches; the `game` totals sum to 7,500; no orphan sites or rockets; the level ranges cover 1957–2024 with no gaps.

Output: still one file, `public/data/launches.json`.

## §2 Refactor `src/main.js` into modules (no behaviour change first)

Move the existing code without changing what it does, then commit:
- `latLonToVec3` (main.js:7) → `src/scene/globe.js` (exported).
- Renderer, camera and OrbitControls setup (main.js:18–26) → `src/scene/camera.js`.
- Sphere and graticule (main.js:28–48) → `globe.js`.
- Data fetch (main.js:59) → `src/data.js`.
- Points and shader (main.js:66–126) → `src/scene/launches.js`.
- Site markers and tooltip (main.js:129–197) → `src/scene/sites.js`.
- HUD (main.js:140–180) → `src/explore/explore.js`.

`main.js` keeps the render loop and a `modes` router. Check by running `npm run dev`: it should look identical to before.

## §3 Globe and visual encoding

**Globe** (`globe.js`): keep the dark sphere. Draw the coastlines as `LineSegments` at R·1.001 in a muted blue, and fade the graticule to 30% opacity. Add an atmosphere rim: a back-side sphere at R·1.04 with a fresnel shader (additive, light blue). No texture files.

**Orbit shells** (not to scale, for readability; the legend says "altitude not to scale"):

| Orbit | Radius (R=1) |
|---|---|
| LEO | 1.08 |
| ISS | 1.10 |
| SSO | 1.12 |
| MEO | 1.40 |
| HEO | 1.55 |
| GTO | 1.65 |
| GEO | 1.85 |
| TLI | 2.4, fading out |
| Interplanetary | 3.0, fading out (leaves the scene) |

`shells.js` draws one faint wireframe ring per shell in the equatorial plane plus a CSS2D label. It can be toggled.

**Launch points** (`launches.js`). Each launch's resting position is the site direction rotated about the Earth's Y axis by a hashed angle (from `launch_id`), with ±3° latitude jitter, at the shell radius. Over time this forms rings at the site's latitude band. TLI and Interplanetary points get alpha 0 at rest (they "left").
- Attributes: `aT` (year + (month−1)/12 + hash·(1/12)), `aBloc`, `aOrbit`, `aMission`, `aEra`, `aFailed`, `aIdx`.
- Color: bloc palette. Failed launches never reach orbit, so they have no resting point; they appear only as a burst in rockets.js.
- Shader filter: `visible = (aT + travel <= uTimeY) * blocMask * orbitMask * missionMask * eraMask * outcome`, where `travel` is 0.08 years so a point appears when its rocket arrives. Masks are `int` uniforms tested with bit operations (WebGL2/GLSL3 via `glslVersion: THREE.GLSL3`): `uBlocMask` (7 bits), `uOrbitMask` (9), `uMissionMask` (18), `uEraMask` (5), and `uOutcome` (0 = all, 1 = success only, 2 = failures only; failures-only mode shows red crash markers on the surface at the site instead).
- `src/data.js` exports `passesFilter(i, state)`, which mirrors the shader logic for the HUD stats and picking. Both must use the same state object.

**Rockets** (`rockets.js`). A GPU ring buffer of 1,024 slots × 8 trail vertices in one `Points` object.
- Per-slot attributes: `aStart` (seconds), `aDur` (1.2 s), `aFrom` (site position), `aTo` (resting position or escape point), `aColor`, `aFail` (0/1), `aFailAt` (0.25–0.7), `aKind` (0 = real, 1 = player/white).
- Vertex shader: progress `t = (uNow − aStart)/aDur`, with trail vertex k sampled at `t − k·0.035` and alpha falling off. The path is a quadratic Bézier from `aFrom` through control point `normalize(aFrom)·(|aTo|·0.8)` to `aTo`.
- Failure: after `aFailAt`, the color lerps to red, the trail head falls back to the surface along a gravity curve, and a burst sprite (size pulse over 0.4 s) appears at the failure point.
- API: `fire({from,to,color,fail,failAt,kind})` writes the next slot and marks the attribute update range with `addUpdateRange`.

**Playback driver** (shared by explore and the game): continuous `uTimeY`. Each frame, walk a pointer through the sorted launches. For every launch with `aT` ≤ `uTimeY` that passes the filter, call `rockets.fire(...)`. When more than 60 launches fall in one frame (fast scrubbing), skip the rockets and only show the points.

## §4 Explore mode

**Layout** (`index.html` plus `style.css`). Top-left panel: title, data notice button ⓘ, filters. Bottom: full-width timeline. Right: detail card (slides in). Top-right toggles: Heatmap, Orbit shells, Labels, "Play game". Panels become semi-transparent while playback runs.

**Timeline**: range slider over 1957.0–2024.99 with chapter bands from `levels`, a stacked sparkline of `yearly` per bloc (inline SVG), play/pause, speed 0.5×/1×/2×/4× (1× = 1.5 s per year), year counter. Dragging sets `uTimeY` directly; playing advances it each frame.

**Filters**:
- Bloc: 7 colored toggle chips, all on by default.
- Outcome: segmented control (All / Successful / Failed).
- Orbit: 9 chips.
- Mission type: dropdown with checkboxes (18 values).
- Era: 5 chips.
- "Reset filters" button.

Each change updates the uniform masks and recomputes the stats line ("1,234 launches · 83% successful · according to the dataset") using `passesFilter`.

**Detail on demand**:
- Hovering a site shows a tooltip (keep the current one, extended with the success rate up to the current year).
- Clicking a site triggers a camera flight to the site and opens a site card. The card shows the name, operator, launches up to the current year (filtered), success rate, top 3 rockets, an orbit distribution bar (SVG), and a mini time series (launches per year at this site).
- Clicking a launch picks it on the CPU: project the visible launches that pass `passesFilter` and have `aT` ≤ `uTimeY` to screen space, then take the nearest within 10 px. The launch card shows date, rocket (with specs from the `rockets` table), site, operator, mission type, orbit, payload mass, crewed or not, and the outcome with failure mode.
- If a phone is connected, cards are also sent to it (`card` message, §6).

**Camera** (`camera.js`): `flyTo(dirOrSite, distance=2.2, ms=1200)` eases both the camera position and the controls target, and disables the controls during the flight. Keep the damping and min/max distance from main.js:24–26.

**Heatmap and clusters**:
- `heatmap.js`: a sphere at R·1.002 with a fragment shader. It sums Gaussian contributions over 35 site uniforms (`vec4 dir+weight`). The weight is the filtered launch count in the window [uTimeY−5, uTimeY], recomputed in JS when the time or filters change, throttled to 10 Hz. The colors come from a sequential ramp in `colors.js`, and the result is blended additively.
- Clusters (`sites.js`): precompute a greedy grouping of the sites into clusters within 3° (the Florida pads, Baikonur and its neighbours, and so on). When the camera distance is above 3.0, show one marker per cluster, sized by count, with a CSS2D count label. Below that, show the individual markers with names.

**Data notice**: shown once on first entry (and through ⓘ). Text: "This dataset is partly synthetic (e.g. a crewed Juno I in 1988). Numbers describe the dataset, not verified history. Launch cost is missing for 64% of launches and is not used."

## §5 Story elements shared by both modes

- Chapter markers on the timeline show the level title plus its insight string on hover.
- **Finale** (end of the game, or "Story finale" in explore): the camera pulls back to distance 6 over 4 s while all launches up to 2024 are visible. Then the card from the concept appears: **"How much should you trust this dataset?"** It lists the 3 data-quality caveats and has a button to enter explore mode.

## §6 Phone link: `scripts/vite-relay.mjs` and `src/net/link.js`

**Plugin** `swdRelay()`, inside `configureServer(server)`:
- `server.middlewares.use('/__swd/info', …)` returns `{ urls: ['http://<lan-ip>:<port>/phone.html'] }` from `os.networkInterfaces()` (IPv4, non-internal) and `server.httpServer.address().port`.
- Room registry `Map<room, {screen, phones:Set}>` keyed by Vite ws client objects.
- `server.ws.on('swd:hello', ({role, room}, client) => …)` registers the client. The screen creates the room with a random 4-letter code. A phone joining a missing room gets `swd:error {code:'no-room'}`.
- `server.ws.on('swd:msg', ({room, to, type, payload}, client) => …)` forwards to the screen or to all phones in that room via `client.send('swd:msg', …)`.

**Liveness**: clients send `swd:ping` every 2 s. The relay and the screen treat a phone as gone after 6 s of silence. This is independent of Vite internals.

**`link.js`** (both pages): `connect(role, room) → { send(type, payload), on(type, cb), onStatus(cb) }`, built on `import.meta.hot.send`/`.on`. If `import.meta.hot` is undefined (production build), `connect` returns a stub. The UI then shows "Phone play needs `npm run dev`", and the space bar still works.

**Message protocol** (`type: payload`):

| Direction | Type | Payload |
|---|---|---|
| phone → screen | `join` | `{ name? }` |
| screen → phone | `state` | `{ screen:'pick'|'ready'|'play'|'reveal'|'result'|'explore', level?, bloc?, unlocked:[[bool×4]×7], timeLeft? }` |
| phone → screen | `pick` | `{ bloc }` |
| phone → screen | `start` | `{}` (player is ready for the level) |
| phone → screen | `tap` | `{ seq }` (seq makes the screen ignore duplicates) |
| screen → phone | `tapAck` | `{ count, exploded }` (phone vibrates longer on explosion) |
| screen → phone | `result` | `{ guess, target, accuracy, withinWindow, insight }` |
| phone → screen | `choice` | `{ action:'next'|'retry'|'skip'|'explore' }` |
| screen → phone | `card` | `{ title, rows:[[k,v]…] }` (detail card mirror) |

**Network note for the video**: university Wi-Fi may block device-to-device traffic. Use the laptop's hotspot, or the phone's hotspot with the laptop joined to it. Fallback: open `phone.html?room=XXXX` in a second browser window on the laptop. That uses the same code path, and the space bar works too.

## §7 Game mode: `src/game/*`

**rules.js** (pure, unit-tested):
- `tolerance(targetTaps) = max(2, round(0.25*targetTaps))`
- `withinWindow(guess, target) = |guess−target| <= tolerance(target)`
- `accuracy(guess, target) = target === 0 ? (guess === 0 ? 1 : 0) : max(0, 1 − |guess−target|/target)`
- `isEmptyLevel(game, bloc, level) = game[bloc][level].launches === 0`
- `nextPlayableLevel(game, bloc, from)` skips empty levels.

**State machine** (game.js). States: `ATTRACT → PAIRED → PICK → INTRO → PLAY → REVEAL → RESULT → (INTRO of next level | FINALE) → EXPLORE`.
- **ATTRACT**: start screen with two buttons, "Play with your phone" and "Explore". The first one creates a room, fetches `/__swd/info`, and renders a QR code for `<url>?room=CODE` with `qrcode.toCanvas`, plus the code in large type. Clicking Start also unlocks the AudioContext.
- **PAIRED**: a phone joined. Show "Pick your country on the phone". The phone shows 7 bloc buttons in bloc colors.
- **PICK**: on `pick`, the camera flies to that bloc's busiest site (from `game[bloc][*].topSite`).
- **INTRO** (level card, 4 s or a phone `start`): title, years, "Tap once for every 10 launches you think <bloc> made." If `isEmptyLevel`, the card instead says "<Bloc> had no launches in <from>–<to>, according to the dataset. First launch: <firstYear>." It marks the cell unlocked and goes on to the next level after 5 s.
- **PLAY** (`durationS` from `levels`): the year counter runs from→to and the points of all blocs before `from` are visible (the sky so far). Each `tap` (or Space) fires a white rocket from a site drawn from `siteWeights` to an orbit drawn from `orbitWeights` (seeded RNG). It explodes with probability `failRate`. Send `tapAck` and play the launch sound. A tap counter "You: N" is shown at the bottom.
- **REVEAL** (8 s): the real launches of the bloc in the level fire in bloc color, spread over 8 s, with a counter going up to the real number. The other blocs' launches of the period appear as points without rockets, so the sky fills.
- **RESULT**: on screen and phone: "You: 92 taps (920 launches) · Dataset: 150 taps (1,499 launches) · accuracy 61%", plus the insight (level insight plus a bloc line, e.g. "USSR/Russia made 62% of all launches in this period; 14% failed."). If `withinWindow`, the cell unlocks and the options are Next/Explore. If not, the options are Retry/Skip/Explore. Skip moves on without unlocking, so nobody gets stuck.
- **FINALE** after level 4 (§5), then EXPLORE with all filters reset and the phone in `explore` mode (it receives detail cards).

**Unlock grid** (`grid.js`): a 7×4 HTML grid on the right during the game, also shown in the finale.
- Unlocked cells are filled with a sequential color by real launches (log scale, legend 0–1,499) and show the number.
- Locked cells are outlined, the current one pulses, and empty levels show "—".
- The player's row is highlighted. The grid can unlock other rows too: after the finale, all cells are revealed, so it becomes the space-race heatmap from the concept.

**Single player**: one phone per room. A second phone joining gets "Game in progress" and can watch the results.

## §8 Phone page: `phone.html`, `src/phone/*`

Mobile-first, full screen, no scrolling, large touch targets. It reads `room` from the URL; if missing, it shows an input for the 4-letter code.

Screens, driven by `state.screen`:
- **Connecting**: shows the connection status.
- **pick**: 7 bloc buttons.
- **ready**: level title plus a "Start" button.
- **play**: a huge round LAUNCH button. Each `pointerdown` sends `tap` (not `click`, which has latency), plays a short WebAudio blip, and calls `navigator.vibrate(15)` (40 on an explosion `tapAck`). Shows the tap count and time left.
- **reveal**: "Watch the big screen".
- **result**: the numbers, accuracy, insight, and choice buttons.
- **explore**: shows the latest detail `card`.

Add `touch-action: manipulation` and `user-select: none` so fast taps don't zoom or select text. Vibration works on Android Chrome only, not on iOS; the UI does not depend on it. Reconnect: on status loss, show a banner and resend `join` when the connection is back. The screen then sends the current `state`.

## §9 Audio: `src/audio.js`

All sounds are synthesized with WebAudio, no files:
- `launch()`: filtered noise sweep, 0.6 s.
- `explode()`: low noise burst plus a lowpass drop, 0.5 s.
- `reveal()`: rising two-tone chime.
- `tick()`: a quiet tick each year during PLAY.
- `unlock()`: arpeggio.

Master gain with a mute toggle in the HUD. Limit to 12 simultaneous voices, so 150 taps don't clip.

## §10 WebXR (last): `src/scene/xr.js`

- `renderer.xr.enabled = true`, and add `VRButton` from `three/examples/jsm/webxr/VRButton.js` to the top-right toggles.
- In XR, put the globe group in front of the user at 1.2 m height, with scale 0.25 (globe about 0.5 m across).
- Controllers (`XRControllerModelFactory`): squeeze plus move rotates the globe; thumbstick X scrubs the time, Y scales the globe.
- Select on a site marker (raycast from the controller) shows the site card as a `CanvasTexture` plane next to the globe.
- HUD panels are not available in XR. Filters keep their last values from explore mode.
- Test with the "Immersive Web Emulator" browser extension (local, no headset). WebXR needs a secure context, so the emulator test uses `http://localhost`, which counts as secure. A real headset over the LAN would need HTTPS, which is out of scope.

## §11 Docs to update when done

- `README.md`: modes, how to run the demo (`npm run dev`, hotspot tip, phone fallback), the new scripts.
- `CLAUDE.md`: code layout (new modules), Node 20+, the relay plugin, the game rules.
- `concepts/README.md`: note the balancing change (±2-tap minimum, empty-level skip) and the dropped separate relay server, as material for the 2-minute reflection on the 07.10 plan.

## Order and milestones (today 2026-11-11, video due 2026-11-29)

| # | Days | Work | Done when |
|---|---|---|---|
| M1 | 11–13 Nov | §0, §1, §2 (refactor), coastlines and atmosphere | App looks the same plus coastlines; prep-data assertions pass; `npm test` passes for rules.js |
| M2 | 14–17 Nov | §3 shells, points, rockets, playback; §4 timeline, filters, cards, camera flights | Explore playback 1957→2024 with rockets; all filters work; site and launch cards open |
| M3 | 18–21 Nov | §6 relay, §8 phone, §7 game loop and grid | A full game with a real phone over a hotspot, levels 1–4 plus the empty-level skip |
| M4 | 22–24 Nov | §4 heatmap and clusters, §9 audio, §5 finale, data notice | All 4 interaction types in both modes, as in the v2 table |
| M5 | 25–26 Nov | §10 WebXR | Globe viewable and rotatable in the emulator |
| M6 | 27–29 Nov | §11 docs, record the video, buffer | Video uploaded |

If time runs short, cut from the end: WebXR first, then clusters, then audio polish. The game loop and explore mode are the core.

## Verification

1. `npm run prep-data`: assertions pass; spot-check `launches.json` → `game[0][1].launches === 1499`, `game[2][0].launches === 0`.
2. `npm test`: rules.js cases include tolerance(0)=2, tolerance(150)=38 (round(37.5)), tolerance(6)=2; withinWindow(2, 0) is true and withinWindow(3, 0) is false, though empty levels are skipped anyway; accuracy(92,150)≈0.61.
3. `npm run dev`, desktop check: explore playback, each filter (stats line matches a filtered count), site and launch cards, camera flight, heatmap window, clusters when zoomed out, data notice.
4. Phone check: laptop hotspot, scan the QR code, play USSR/Russia through all 4 levels. Check vibration (Android), explosions at roughly the failure rate, the reveal count, the unlock and retry paths, and a phone reconnect after locking the screen. Then play India to see the empty levels 1 and 2 skipped.
5. Fallback check: open `phone.html?room=CODE` in a second laptop window, and use the space bar.
6. `npm run build && npm run preview`: the app loads, explore mode works, and the game shows the "needs npm run dev" notice instead of crashing.
7. WebXR: enter VR in the Immersive Web Emulator, then rotate, scrub and pick a site.
8. Performance: 60 fps at 4× playback in 2020–2024 (busiest years) on the laptop used for the video (Chrome DevTools performance panel).
