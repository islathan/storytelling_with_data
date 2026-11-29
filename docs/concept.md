# Orbit of History – Concept

Matthias Hefel, Elias Sohm

Course: Storytelling with Data, winter semester 2026
Lecturer: Dr. Peter Hoffmann
Dataset: Dataset 1 – Space Missions and 7500 Launches 1957–2024 (Kaggle)
Submission: 7 Oct 2026, ILIAS

[Table of contents]

## Idea

Space race as a game. All 7,500 launches of the dataset fly as rockets from their launch sites on a 3D globe into orbit, and over the decades the sky around the Earth fills up.

The twist: the user doesn't just watch, they play. They connect their smartphone via QR code, pick a country and play through the history of spaceflight in four levels. In each level they tap the phone as often as they think their country launched rockets in that period. After the level, the real launches are revealed next to their own, and a good guess unlocks the next era on the globe. After the game, everything can be explored freely with filters, details and a heatmap.

Why a game? People remember data better when they guessed it first and then see the gap between their guess and reality (Kim et al. 2017). And tapping 150 times in 30 seconds for the Soviet launches of the 1970s makes the volume of the Cold War something you actually feel.

## Dataset

The dataset consists of five CSV files, linked by names instead of IDs.

| File | Rows | Used for |
|---|---|---|
| launches.csv | 7,500 | Main table: one launch per row (year, rocket, site, country, orbit, mission type, success, failure mode, …) |
| launch_sites.csv | 35 | Coordinates of the launch sites, our anchors on the globe |
| rockets.csv | 92 | Rocket specs for the detail cards |
| organizations.csv | 81 | Optional, detail cards |
| payloads.csv | 10,000 | Not used, no key to the launches |

`launches.launch_site` → `launch_sites.site_name` and `launches.rocket` → `rockets.rocket` both resolve without orphans (all 35 sites, 89 of 92 rockets used).

**Key figures.** 83% of all launches succeeded, 658 were crewed, only 20 used a reused booster. Most common orbit is LEO (2,570), busiest sites are Baikonur (1,045) and Plesetsk (1,015).

**Data quality.** The data is partly synthetic, e.g. a crewed "Juno I" launch in 1988. Launch costs are missing for 64% of launches, and the totals in `launch_sites.csv` and `organizations.csv` don't match the counts in `launches.csv`. We therefore always say "according to the dataset" and show this notice in the app.

## Data Preparation

A Node script (`scripts/prep-data.mjs`) turns the CSVs into one compact JSON file on every build:

- **Subset:** only the columns we need (year, site, country, orbit, mission type, success, rocket, failure mode). No payloads, no costs.
- **Joins:** each launch's site is resolved to an index into the site table. The script aborts on unknown sites.
- **Compact format:** categorical columns are stored as indices into lookup tables, launches column by column so they go straight to the GPU.
- **Recomputed figures:** launches per site and success rates come from `launches.csv`, not from the inconsistent totals.
- **USSR/Russia** are merged into one bloc, so the story and the game don't break off in 1991. This leaves 7 playable countries.
- **Game targets:** launches and failure rate per country and level. One tap stands for 10 launches, so the busiest level (USSR/Russia 1970–1989, 1,499 launches) stays playable at about 150 taps.

## Visualization Metaphor

Our metaphor is **Earth seen from orbit, and a sky that fills up**. The viewer floats in space and sees where rockets start and where they end up.

**[Figure 1: Main screen during a level]**

Figure 1 shows the main screen during a level. The globe is in the center, the player's white rockets rise from their country's launch sites, and level title and year counter sit at the top.

- **Launch site:** position on the globe
- **Launch:** rocket trail from the site into its orbit, afterwards a point of light in that orbit
- **Orbit:** altitude of the shell (LEO low, GEO high, interplanetary leaves the scene)
- **Country:** color, the same on the globe and on the phone
- **Failure:** red burst, the trail falls back to Earth
- **Player's rockets:** white, so they can be told apart from the real ones
- **Activity per site:** heatmap on the globe's surface

## Interaction

### Game Mode

**[Figure 2: Phone screens – country selection, LAUNCH button, result, detail card]**

1. **Connect:** scan the QR code on the big screen. The phone opens a web page, no app needed.
2. **Pick a country:** one of the 7 countries/blocs.
3. **Play a level:** the period runs as a 20–30 second time lapse. The player taps the LAUNCH button as often as they think their country launched. Every tap fires a rocket on the globe, with sound and a short vibration on the phone. Some rockets explode, at the real failure rate of that country and period (USA in the 1960s: 41%).
4. **Reveal:** the real launches fire in country color next to the player's. The phone shows the result, e.g. "You: 92, dataset: 150, accuracy 61%", plus a short insight card.
5. **Unlock:** within ±25% unlocks the next level. Otherwise retry or skip, so nobody gets stuck.

**[Figure 3: Reveal and unlock grid]**

The unlock grid (7 countries × 4 levels) shows the progress. Unlocked cells are colored by the real number of launches, so the grid itself becomes a heatmap of the space race (Figure 3).

### Explore Mode

After the game, or at any time via the menu:

- Rotate, zoom and tilt the globe, camera flights to launch sites
- Timeline 1957–2024 with slider and play button
- Filters for country, success/failure, orbit, mission type, era
- Click a site or launch for a detail card, also shown on the phone
- Heatmap of launch activity, nearby launch pads merge into clusters when zoomed out

### Required Interaction Types

| Type | Game mode | Explore mode |
|---|---|---|
| Spatial navigation | Camera follows the action, free rotation between levels | Free 3D navigation, camera flights, optional WebXR |
| Filters | Picking a country and level | Country, success, orbit, mission type, era, timeline |
| Detail on demand | Result and insight card on the phone | Detail cards for sites and launches |
| Heatmap/clusters | Unlock grid | Heatmap and clusters on the globe |

We follow Shneiderman's mantra "overview first, zoom and filter, then details on demand". The game is the guided entry, explore mode the free part.

## Storyboard

**[Figure 4: Launches per year 1957–2024 with level boundaries]**

The levels follow the turning points in the number of launches per year (Figure 4).

| Level | Period | Insight (according to the dataset) | What the player feels |
|---|---|---|---|
| 1 The Race | 1957–1969 | USSR and USA dominate, the USSR has 62% of launches in 1965–1969. Only 66% succeed. | Every third rocket explodes. China, Europe, India: target 0, don't tap at all. |
| 2 Cold War Routine | 1970–1989 | Up to 165 launches per year (1982), success rate 80–83%. | Hardest level: USSR/Russia needs about 150 taps in 30 s. |
| 3 The Slump | 1990–2009 | Down to about 60 launches per year (2000–2004). | Keeping the old pace means overshooting. |
| 4 The New Boom | 2010–2024 | Record 265 launches in 2024. USA 46%, China 30%, Russia only 9% (2020–2024). | China needs three times as many taps as in level 3. |

At the end the camera pulls back, the sky is full, and the app switches to explore mode. A last card asks: "How much should you trust this dataset?"

## Architecture

**[Figure 5: Architecture – prep script → JSON → big screen ↔ relay server ↔ phone]**

Figure 5 shows the architecture. Everything runs in the browser, no installation needed. The big screen and the phone are connected via a small relay server, so it also works when phone and laptop can't see each other directly in the university Wi-Fi.

**Data script:** turns the CSVs into a compact JSON, separate from rendering.

**Scene (big screen):** Three.js and Vite, plain JavaScript.
- Globe, rocket trails, orbit shells, heatmap
- Filters run in the shader via uniforms, so the animation stays smooth with 7,500 launches
- Sound via Web Audio

**Game:** central game logic on the big screen.
- Level flow (play, reveal, unlock)
- Scoring and failure chance from the game targets
- Space bar as fallback LAUNCH button

**Phone controller:** a second web page (`phone.html`).
- QR pairing and country selection
- LAUNCH button, results, detail cards
- Vibration on Android, screen flash and sound on iPhone (no vibration support in the browser)

**Relay server:** small Node WebSocket server. Phone sends taps, big screen sends level state, scores and detail cards.

A globe with all launches, timeline, country and failure filters and site tooltips already works.

## Schedule

- **by 18 Oct:** rocket trails, orbit shells, game targets in the data script
- **by 1 Nov:** phone page, relay server, game loop
- **by 15 Nov:** insight cards, explore mode, heatmap, sound
- **by 22 Nov:** playtesting, tuning taps and thresholds, polishing
- **by 29 Nov:** video (10 min demo with phone and globe in split screen, 2 min reflection)

Matthias: data script, game logic, phone page, relay server. Elias: 3D scene, animations, heatmap, explore mode. Story, storyboard and video together.

## Sources

- Nefedov, S.: Space Missions and 7500 Launches 1957–2024. Kaggle. Accessed 7 Oct 2026.
- Shneiderman, B. (1996): The Eyes Have It: A Task by Data Type Taxonomy for Information Visualizations. IEEE Symposium on Visual Languages, pp. 336–343.
- Kim, Y.-S., Reinecke, K., Hullman, J. (2017): Explaining the Gap: Visualizing One's Predictions Improves Recall and Comprehension of Data. CHI 2017.
