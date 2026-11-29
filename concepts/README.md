# Concepts

| Folder | Date | Status | Summary |
|---|---|---|---|
| `v1_2026-10-07_submitted/` | 2026-10-07 | Submitted to ILIAS (written concept deliverable) | Globe with launches as columns of light (height = year), guided story mode in 4 chapters, free explore mode. |
| `v2_2026-11-11_game-mode/` | 2026-11-11 | Current concept, by Matthias Hefel & Elias Sohm; its game was changed since (below) | "Orbit of History": same globe and 4 eras, plus a smartphone game mode (guess launch counts by tapping, reveal, unlock) before explore mode. Rockets fly into orbit shells (height = orbit). Adds a phone controller and WebSocket relay. |

v1 is the plan that the video's 2-minute reflection ("07.10 plan") refers to. v2 is what the prototype was built from, with two changes since (below). There is no written v3; the changes are documented here and in `PLAN.md`. The German video script is `video-script_2026-11-29.md`.

## Change 2: public website with Story mode and "Draw the Space Race" (2026-11-29)

Matthias's redesign (branch `experimental-redesign-1`, merged into `main` on 2026-11-29, see the top section of `PLAN.md`) turned the prototype into a static website with three tabs:

- **Story** (`#`, landing page): automatic replay of 1957–2024 with the 4 chapter captions from v1, camera flights and a closing caption. This is v1's guided story mode, now autoplaying.
- **Play** (`#play`), "Draw the Space Race": the visitor draws 1962–2024 for four series (launches per year, failure share, USSR/Russia share, crewed launches) and then sees the real line, while the globe replays the matching launches. Prediction before reveal follows Kim et al. 2017 and the NYT "You Draw It". The daily side game "Guess the Sky" (`#sky`) asks for the year of a replayed sky.
- **Explore** (`#explore`): as before, plus the crewed filter and a *Trends* line chart (launches per year by country).

Removed with it: the Higher/Lower quiz with its 7×4 finale grid. The phone controller was first removed (it only works under `npm run dev`, not on a static host) and then came back as **Play together** for Draw the Space Race: up to 8 phones join by QR and become drawing pads, the screen shows all lines at the reveal and leaderboards (local only). Changed look: dot-matrix land, monochrome globe, "mission archive" design with one accent colour, synthesized space ambience.

## Change 1 after v2: Higher/Lower quiz instead of the tapping game (2026-11, replaced again by change 2)

After playing v2's tapping game on a real phone, the team dropped it: you can't tap as fast as the rockets fire (the busiest era needs about 150 taps in 30 seconds), and guessing a raw count by tapping didn't feel like a good way to learn the story.

The prototype now has a **Higher/Lower story quiz** of 10 rounds in chronological order through the same four chapters. Each round shows a known card and a hidden card (for example "USA, 1957–1969: 318 launches" vs "USSR, 1957–1969"); the player answers Higher or Lower on the phone, and the globe replays the hidden card's launches while its counter climbs past or stays below the known value. Two rounds ask for a year instead (Cold War peak year; first year China out-launched Russia). The finale still asks "How much should you trust this dataset?", and the last round (more crewed launches in the 1960s than in 2010–2024) sets it up.

Kept from v2: globe, orbit shells, rockets, explore mode, phone via QR (now through the Vite dev server instead of a separate relay server), the 7×4 country × era grid (now shown in the finale). The rounds and their figures are defined in `scripts/prep-data.mjs` (`QUIZ`) and asserted at build time. This change is material for the video's reflection.

## From the 07.10 plan (v1) to the prototype

A checklist for the 2-minute reflection, comparing `v1_2026-10-07_submitted/` with `main` as of 2026-11-29 (after change 2).

| v1 plan | Prototype | |
|---|---|---|
| Globe, launch sites as anchors, time 1957–2024 as animation axis | Same | kept |
| Earth with texture | Dot-matrix land and faint coastlines (world-atlas), shaded ocean, atmosphere, starfield; no texture files | changed |
| Launches as columns of light above the site (height = year) | Rockets fly into orbit shells (height = orbit type); failures leave a red mark at the site | changed (from v2) |
| Bloc colours (8), failures as red pulsing points | 7 bloc colours (USSR and Russia merged), red for failures; the globe itself is monochrome so only data is coloured | kept |
| Guided story mode in 4 chapters with text overlays and camera flights | Story mode as the landing page: autoplaying replay with the same 4 chapter captions, camera flights and a "China takes the lead" caption (2016); loops | kept |
| (Story mode only tells) | Draw the Space Race: the visitor draws the curve first, then sees the real line and the globe replays it (4 rounds) | added |
| Spatial navigation: orbit camera, camera flights, WebXR walk-around/grab | Orbit camera and camera flights. **WebXR dropped**: it was built (grab-to-rotate, time scrubbing, site cards, tested in an emulator) but removed again; without a headset it could only be shown in an emulator | changed |
| Filters: country, failures, orbit, mission type, crewed, era | All six: country, outcome, crewed only, orbit, mission type, era | kept |
| Detail panel for sites and single launches (success rate, top rockets, orbits, mini time series) | Site card with exactly these fields, launch card with rocket, mission, orbit, payload, failure mode | kept |
| Heatmap and clusters | Heatmap (5-year window) and site clusters when zoomed out | kept |
| Blender rockets (GLB) | Not used; rockets are GPU points with trails | dropped |
| Demo via link without installation | Static build (`npm run build`), deployable anywhere | kept |
| Not in v1 | Trends line chart in explore, daily game "Guess the Sky", synthesized sound | added |
| Not in v1 | Play together: up to 8 phones as drawing pads via QR, all lines and leaderboards on the big screen (local only, `npm run dev`) | added |
| Not in v1, built and removed again | Phone controller for the whole app (v2), tapping game (v2), Higher/Lower quiz (change 1) | dropped |

### Interaction types from the brief

| Interaction type | Story / Play | Explore |
|---|---|---|
| Spatial navigation | Camera flights to the chapter regions; the visitor can rotate the globe at any time | Rotate/zoom the 3D globe, camera flights to sites, clusters split when zooming in |
| Filtering | Each Draw round filters the globe (all, failed only, USSR/Russia only, crewed only) | Country, outcome, crewed, orbit, mission type, era; timeline; Trends legend toggles blocs |
| Detail on demand | Insight text after each Draw round, summary with mini charts; in Play together all players' lines and leaderboards | Site and launch cards, hover tooltips, Trends tooltip |
| Heatmap / clusters | – | Surface heatmap of launch activity, site clusters |

Reasons worth mentioning: the v2 tapping game failed in a real test on a phone; the quiz worked but asked for single numbers, while drawing asks for the whole curve and shows the gap between expectation and data (Kim et al. 2017); the phone controller could not run on a static host, so it came back only as an optional local multiplayer mode while the website stays installation-free (the v1 goal); WebXR could only be shown in an emulator. The dataset's oddities (synthetic data, e.g. more crewed launches in 1957–1969 than in 2010–2024) show up in Draw round 4.

## v2 files

- `Orbit_of_History_Storytelling_with_data_Hefel_Sohm.pdf`: original Google Docs export, unchanged.
- `Orbit_of_History_Storytelling_with_data_Hefel_Sohm_fixed.pdf`: same content with formal fixes applied to the PDF (2026-11-11): course name on the cover ("Storytelling with Data" instead of "Embedded Programming"), "Inhaltsverzeichnis"/"Seite" translated to "Contents"/"Page", storyboard periods no longer split mid-number, stray space in "web page ." removed, and a new Sources section on page 8 (Kim et al. 2017, Shneiderman 1996, Kaggle dataset) with a TOC entry. Generated by `scripts/fix-concept-v2-pdf.py`. The Google Doc source still has the old text, so re-exporting it would undo these fixes.
