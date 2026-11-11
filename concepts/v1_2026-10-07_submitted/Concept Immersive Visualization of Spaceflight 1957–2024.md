# Concept: Immersive Visualization of Spaceflight 1957–2024

## Formal pages

**Written report (concept)**

|            |                                                                                                                                                            |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Course     | Storytelling with Data (SwD), winter semester 2026                                                                                                         |
| Lecturer   | Dr. Peter Hoffmann                                                                                                                                         |
| University | Vorarlberg University of Applied Sciences (FHV), Master's in Computer Science                                                                              |
| Team       | Elias Sohm, Matthias Hefel                                                                                                                                 |
| Dataset    | Dataset 1: Space Missions and 7500 Launches 1957–2024 ([Kaggle](https://www.kaggle.com/datasets/sergionefedov/space-missions-and-7500-launches-1957-2024)) |
| Submission | 7 Oct 2026, ILIAS                                                                                                                                          |

**Summary.** We plan "Orbit of History", an explorable 3D visualization of all 7,500 rocket launches in the dataset. A globe serves as the spatial anchor: each launch rises as a point of light above its launch site, and time runs as an animation from 1957 to 2024. The story leads in four chapters from the superpower race, through the slump after 1990, to the boom of the 2020s. Users navigate freely in space (mouse, touch, optionally WebXR), filter by country, orbit and success, open details on launch sites and switch on a heatmap of launch activity.

**Contents**

1. Introduction and objectives
2. Dataset
3. Data preparation
4. Visualization metaphor
5. Planned interactions
6. Mock-up and storyboard
7. Technical implementation and schedule
8. Sources

## 1 Introduction and objectives

Our guiding question is: **How has access to space shifted between 1957 and 2024, and who launches from where?** Tables with 7,500 rows do not answer this at a glance. A globe above which launches rise year by year makes place, volume and time tangible at once.

The core message of the story: spaceflight was first a duel between two superpowers, collapsed after the end of the Cold War, and has seen a new boom with more players since 2020. According to the dataset, 62% of all launches in 1965–1969 came from the USSR, but only 9% came from Russia in 2020–2024.

**Target audience** is interested non-experts, for example visitors to an exhibition or a website. They need no prior knowledge. A guided mode tells the story; a free mode invites them to explore on their own.

**Goals of the prototype:**

- Combine the temporal development and the spatial distribution of launches in one scene
- Cover the four interaction types from the assignment: spatial navigation, filters, detail information, heatmap/clusters
- Offer a guided narrative in four chapters without blocking free exploration

## 2 Dataset

We use Dataset 1, "Space Missions and 7500 Launches 1957–2024" from Kaggle. It consists of five CSV files that are linked by names rather than IDs.

| File                | Rows  | Contents                                                                                                                                        | Use in the concept                    |
| ------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `launches.csv`      | 7500  | One launch per row: date, rocket, launch site, country, operator, mission type, orbit, payload, success, failure mode, crewed, cost, rocket era | Fact table, core of the visualization |
| `launch_sites.csv`  | 35    | Launch sites with latitude and longitude, operator, active years                                                                                | Spatial anchors on the globe          |
| `rockets.csv`       | 92    | Rockets with payload to LEO, height, mass, propellant, reusability                                                                              | Detail view per launch                |
| `organizations.csv` | 81    | Organizations with budget, sector, success rate                                                                                                 | Optional, detail view                 |
| `payloads.csv`      | 10000 | Payloads with year, orbit, owner country                                                                                                        | Not used: no key to the launches      |

**Linking.** `launches.launch_site` refers to `launch_sites.site_name`, and `launches.rocket` to `rockets.rocket`. We checked both joins: all 35 launch sites and 89 of the 92 rockets are referenced, and there are no orphaned entries.

**Key figures according to the dataset.** 6,229 of 7,500 launches (83%) were successful, 658 were crewed, and only 20 used a reused booster. The most common orbits are LEO (2,570), SSO (1,403) and GEO (1,146). The most active launch sites are Baikonur (1,045) and Plesetsk (1,015).

**Data quality.** The dataset appears partly synthetic and is not a reliable historical source:

- Implausible combinations, e.g. a crewed "Juno I" launch in 1988, or Sputnik's propellant listed as LOX/LH2
- `launch_cost_m_usd` is missing for 4,831 launches (64%)
- `failure_mode` is only filled for failures; empty means success
- The totals in `launch_sites.csv` and `organizations.csv` do not match the counts from `launches.csv`
- `country` is coarsely grouped into 8 categories (USA, USSR, Russia, China, Europe, Japan, India, Other)

For the story, this means we phrase statements as "what the dataset shows" and display this notice in the application as well.

## 3 Data preparation

We use all 7,500 launches, but only some of the columns and tables. On every build, a Node script (`scripts/prep-data.mjs`) turns them into a compact JSON file for the browser.

**Selection (subset).**

- From `launches.csv`: year, launch site, country, mission type, orbit, rocket era, success, rocket, payload mass. For the detail view, failure mode, crewed and operator are added.
- From `launch_sites.csv`: name, coordinates, country, operator.
- From `rockets.csv`: payload to LEO, height, reusability, only for the detail tooltip.
- Not used: `payloads.csv` (no link) and launch costs (64% empty).

**Pipeline steps.**

1. Read the CSVs and detect types automatically (`d3-dsv`, `autoType`).
2. Resolve each launch's site by name into an index into the launch-site table. The script aborts if a launch refers to an unknown site.
3. Store categorical columns (country, orbit, mission type, era) as indices into a lookup table. This keeps the file small.
4. Store launches column by column (one array per attribute), so they can be passed directly to the GPU as vertex attributes.
5. Recompute figures such as launches per site and success rate from the fact table, instead of taking over the inconsistent totals from `launch_sites.csv`.

**Derived values.** For the story we add aggregates per year and country, and merge USSR and Russia into one "USSR/Russia" block so the time series does not break off in 1991. The heatmap additionally needs launch counts per site and time window.

## 4 Visualization metaphor

Our metaphor is a **view of Earth from orbit**, with launches rising from it like tracer trails. The viewer floats in space and sees the planet as a whole. This answers the spatial question "from where?" immediately, and the scene evokes what the data is about.

**Why a globe?** The launch sites have real coordinates. A flat map distorts the polar regions where Plesetsk lies. The globe also lets the camera "travel" between regions, which feels natural in an immersive environment.

**Visual encoding.**

| Data attribute        | Visual encoding                                                                    |
| --------------------- | ---------------------------------------------------------------------------------- |
| Launch site (lat/lon) | Position on the globe's surface                                                    |
| Single launch         | Point of light above the launch site                                               |
| Year                  | Height above the site (older launches sit lower) and animation along the timeline  |
| Country / bloc        | Color of the point (8 colors, constant across all views)                           |
| Success / failure     | Failures as red, pulsing points                                                    |
| Orbit                 | Optional: arc from the surface to orbital altitude (LEO, MEO, GEO, interplanetary) |
| Launches per site     | Size of the launch-site marker or heatmap intensity                                |

Over time, each site's launches form a **column of light**. Its height shows how active a place was, its color who launched there. Baikonur grows to 950 launches by 2014, with only 95 added after that. The Chinese sites Taiyuan, Jiuquan and Wenchang, by contrast, had about half of their launches only from 2015 onward, according to the dataset.

**Link to immersion.** The user does not stand in front of a chart but moves around the Earth. In WebXR mode they can walk around the globe like an object in the room. Time unfolds around them, accompanied by a year counter and short text overlays.

## 5 Planned interactions

The prototype covers all four interaction types named in the assignment and adds a time control and a story mode.

| Interaction            | Implementation                                                                                                                                                                                                                                                                                         | Status in the prototype                             |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| **Spatial navigation** | Rotate, zoom and tilt the globe with mouse, touch or trackpad (orbit camera). In WebXR mode, walk around the globe with the headset and grab it with the controller. Camera flights to a launch site on click.                                                                                         | Orbit camera done, WebXR and camera flights planned |
| **Time control**       | Timeline 1957–2024 with slider and play button. During playback, launches appear year by year.                                                                                                                                                                                                         | Done                                                |
| **Filters**            | By country/bloc, success (failures only), orbit, mission type, crewed/uncrewed and rocket era. Filtered points are hidden and the HUD statistics adjust.                                                                                                                                               | Country and failures done, others planned           |
| **Detail information** | Hovering over a launch site shows its name, country and number of launches up to the selected year. A click opens a panel with success rate, most frequent rockets, orbit distribution and a mini time series. Clicking a single launch shows rocket, mission, orbit, payload and failure mode if any. | Hover tooltip done, panel planned                   |
| **Heatmap/clusters**   | Toggle a heatmap on the globe's surface: intensity = launches per region in the selected time window. Neighboring sites (e.g. the launch pads in Florida) merge into one cluster in the distant view and separate when zooming in.                                                                     | Planned                                             |
| **Story mode**         | Guided tour through four chapters (section 6). Next button or automatic playback, switch to free exploration at any time.                                                                                                                                                                              | Planned                                             |

**Design principle.** We follow Shneiderman's mantra "Overview first, zoom and filter, then details on demand". The application starts with the whole globe and all launches. Filters and zoom narrow the view; details appear only on demand.

**Technical basis of the filters.** All 7,500 launches live in a single point object. Filtering happens in the shader via uniforms (year, country, failures only). This keeps filters and the time animation smooth even on weaker devices.

## 6 Mock-up and storyboard

The story mode follows the number of launches per year and splits it into four chapters. The curve has three turning points where the chapters change.

&#91;embedded content: launches.csv · 7,500 launches, 1957–2024, counted per year\]

**Storyboard.** Each chapter sets the time window, camera and filters automatically and shows a short text.

| Chapter            | Period    | Message according to the dataset                                                                                         | Camera and view                                                             |
| ------------------ | --------- | ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| 1 The race         | 1957–1969 | USSR and USA dominate. The USSR accounts for 62% of launches in 1965–1969. Only 66% of launches in the 1960s succeed.    | Camera over Eurasia, then pan to Florida. Failures highlighted in red.      |
| 2 Cold War routine | 1970–1989 | Up to 165 launches per year (1982). The success rate rises to 80–83%.                                                    | Time lapse, the columns of light grow. Heatmap shows the focus on the USSR. |
| 3 The slump        | 1990–2009 | After 1990 the number of launches falls to around 60 per year (2000–2004).                                               | "USSR/Russia" filter active, the columns stop growing.                      |
| 4 The new boom     | 2010–2024 | Record of 265 launches in 2024. In 2020–2024, 46% of launches come from the USA and 30% from China, only 9% from Russia. | Camera to Florida and China, then transition to free exploration.           |

**Mock-up of the main view.** The globe fills the center of the screen. All controls sit at the edges to keep the scene clear.

&#91;embedded content: Sketched mock-up · main view in story mode, chapter 1\]

The story box at the top left narrates the current chapter. The filters and the heatmap toggle sit on the right. Clicking a launch site opens the detail panel, and the timeline with chapter markers runs along the bottom. In WebXR mode, the story box and filters become panels floating in space next to the globe.

## 7 Technical implementation and schedule

The prototype runs in the browser and can be demonstrated via a link without installation. A working foundation already exists: a globe with graticule, all 7,500 launches as points, a timeline with play button, country and failure filters, and tooltips on the launch sites.

**Technology.**

- **Three.js** for the 3D scene, **Vite** as build tool, plain JavaScript without a framework
- **WebXR** (integrated in Three.js) for the immersive mode on VR headsets
- **Node script** for data preparation, separate from rendering
- **Blender** for individual 3D models (e.g. stylized rockets in story mode), exported as compressed GLB

**Schedule up to the video presentation on 29 Nov 2026.**

1. by 18 Oct: Earth with texture, orbit arcs, further filters (orbit, mission type, era)
2. by 1 Nov: detail panel for launch sites and individual launches, heatmap and clustering
3. by 15 Nov: story mode with four chapters, text overlays, camera flights
4. by 22 Nov: WebXR mode, performance tests, polishing
5. by 29 Nov: record and edit the video (10 min demo + 2 min reflection on this concept)

**Division of work.** Person 1 handles data preparation, filter logic and the detail panel. Person 2 handles the 3D scene, heatmap, story mode and WebXR. We develop the concept, storyboard and video together.

**Risks.** WebXR depends on available hardware. If no headset is available, we show the immersive mode via the WebXR emulator in the browser and focus on 3D navigation on screen.

## 8 Sources

- Nefedov, S.: [Space Missions and 7500 Launches 1957–2024](https://www.kaggle.com/datasets/sergionefedov/space-missions-and-7500-launches-1957-2024). Kaggle. Accessed 7 Oct 2026.
- Hoffmann, P.: Storytelling with Data, slides on the assessment, winter semester 2026. FHV.
- Shneiderman, B. (1996): The Eyes Have It: A Task by Data Type Taxonomy for Information Visualizations. Proceedings IEEE Symposium on Visual Languages, pp. 336–343.
- [Three.js](https://threejs.org/) and [WebXR Device API](https://www.w3.org/TR/webxr/), documentation.
