# Concepts

| Folder | Date | Status | Summary |
|---|---|---|---|
| `v1_2026-10-07_submitted/` | 2026-10-07 | Submitted to ILIAS (written concept deliverable) | Globe with launches as columns of light (height = year), guided story mode in 4 chapters, free explore mode. |
| `v2_2026-11-11_game-mode/` | 2026-11-11 | Current concept, by Matthias Hefel & Elias Sohm; its game was changed since (below) | "Orbit of History": same globe and 4 eras, plus a smartphone game mode (guess launch counts by tapping, reveal, unlock) before explore mode. Rockets fly into orbit shells (height = orbit). Adds a phone controller and WebSocket relay. |

v1 is the plan that the video's 2-minute reflection ("07.10 plan") refers to. v2 is what the prototype was built from, with one change since (below). There is no written v3; the change is documented here and in `PLAN.md`.

## Change after v2: Higher/Lower quiz instead of the tapping game (2026-11)

After playing v2's tapping game on a real phone, the team dropped it: you can't tap as fast as the rockets fire (the busiest era needs about 150 taps in 30 seconds), and guessing a raw count by tapping didn't feel like a good way to learn the story.

The prototype now has a **Higher/Lower story quiz** of 10 rounds in chronological order through the same four chapters. Each round shows a known card and a hidden card (for example "USA, 1957–1969: 318 launches" vs "USSR, 1957–1969"); the player answers Higher or Lower on the phone, and the globe replays the hidden card's launches while its counter climbs past or stays below the known value. Two rounds ask for a year instead (Cold War peak year; first year China out-launched Russia). The finale still asks "How much should you trust this dataset?", and the last round (more crewed launches in the 1960s than in 2010–2024) sets it up.

Kept from v2: globe, orbit shells, rockets, explore mode, phone via QR (now through the Vite dev server instead of a separate relay server), the 7×4 country × era grid (now shown in the finale). The rounds and their figures are defined in `scripts/prep-data.mjs` (`QUIZ`) and asserted at build time. This change is material for the video's reflection.

## From the 07.10 plan (v1) to the prototype

A checklist for the 2-minute reflection, comparing `v1_2026-10-07_submitted/` with what the prototype does now.

| v1 plan | Prototype | |
|---|---|---|
| Globe, launch sites as anchors, time 1957–2024 as animation axis | Same | kept |
| Earth with texture | Coastlines (world-atlas) and an atmosphere rim, no texture | changed |
| Launches as columns of light above the site (height = year) | Rockets fly into orbit shells (height = orbit type); failures explode and leave a red mark | changed (from v2) |
| Guided story mode in 4 chapters with text overlays and camera flights | The same 4 chapters as a 10-round Higher/Lower quiz with camera flights and insight cards; chapter bands on the explore timeline | changed |
| Spatial navigation: orbit camera, camera flights, WebXR walk-around/grab | Orbit camera and camera flights. **WebXR dropped**: it was built (grab-to-rotate, time scrubbing, site cards, tested in an emulator) but removed again; without a headset it could only be shown in an emulator | changed |
| Filters: country, failures, orbit, mission type, crewed, era | Country, outcome, orbit, mission type, era. **Crewed/uncrewed filter not built** | mostly kept |
| Detail panel for sites and single launches | Site and launch cards, also mirrored on the phone | kept |
| Heatmap and clusters | Heatmap (5-year window) and site clusters when zoomed out | kept |
| Blender rockets (GLB) | Not used; rockets are GPU points with trails | dropped |
| Demo via link without installation | Runs locally with `npm run dev`; phone joins by QR over a hotspot | changed |
| Not in v1 | Phone controller, sound, "How much should you trust this dataset?" finale with the country × era grid | added |

### Interaction types from the brief

| Interaction type | Game | Explore |
|---|---|---|
| Spatial navigation | Camera flies to each round's launch sites | Rotate/zoom the 3D globe, camera flights to sites, clusters split when zooming in |
| Filtering | Each round narrows the globe to one country, site or period | Country, outcome, orbit, mission type, era; timeline |
| Detail on demand | Result card with insight; phone shows the round | Site and launch cards (mirrored on the phone), hover tooltips |
| Heatmap / clusters | Finale: country × era grid as a heatmap | Surface heatmap of launch activity, site clusters |

Reasons worth mentioning: the tapping game from v2 failed in a real test (see above); a quiz keeps the story's chronology but makes the audience commit to a guess first (Kim et al. 2017, cited in v2); the dataset's oddities (synthetic data) became part of the story instead of being hidden.

## v2 files

- `Orbit_of_History_Storytelling_with_data_Hefel_Sohm.pdf`: original Google Docs export, unchanged.
- `Orbit_of_History_Storytelling_with_data_Hefel_Sohm_fixed.pdf`: same content with formal fixes applied to the PDF (2026-11-11): course name on the cover ("Storytelling with Data" instead of "Embedded Programming"), "Inhaltsverzeichnis"/"Seite" translated to "Contents"/"Page", storyboard periods no longer split mid-number, stray space in "web page ." removed, and a new Sources section on page 8 (Kim et al. 2017, Shneiderman 1996, Kaggle dataset) with a TOC entry. Generated by `scripts/fix-concept-v2-pdf.py`. The Google Doc source still has the old text, so re-exporting it would undo these fixes.
