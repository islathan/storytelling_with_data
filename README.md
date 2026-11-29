# Orbit of History: 7,500 rocket launches, 1957–2024

Every launch in the [Space Missions and 7500 Launches](https://www.kaggle.com/datasets/sergionefedov/space-missions-and-7500-launches-1957-2024) dataset, replayed on a 3D globe. Rockets fly from their launch sites into orbit shells (LEO low, GEO high, not to scale), payloads stay there as glowing points, and failures explode and leave a red mark. Built for the *Storytelling with Data* course (FHV, WiSe 2026).

The site has three modes, each with its own link:

- **Story** (`#`, the landing page): an autoplaying replay of 1957–2024 with a year counter, a live launch count and chapter captions (The Race, Cold War Routine, The Slump, The New Boom) that move the camera. Loops after a pause on the full sky.
- **Play** (`#play`): *Draw the Space Race*. Four rounds in the "You Draw It" style: draw what you think happened (launches per year, share of failures, Soviet/Russian share, crewed launches), then the globe replays history, filtered to that round, while the real line draws itself over yours. You get an accuracy score, the shaded gap, your biggest miss and one sentence on what the data says. The summary shows all four guesses against reality, with a shareable text and a 1200×630 result image.
- **Play together** (from the Play start screen, local only): the big screen shows a QR code, up to 8 phones join and become drawing pads (`phone.html`). Everyone draws each round on their phone, the screen shows who has locked in, reveals history with all players' lines on the chart, and ranks them per round and at the end. Needs `npm run dev` (the phones talk to the screen through the Vite dev server); both devices must be on the same network, a phone hotspot works. If phones can't open the page, allow the port: `sudo ufw allow 5173/tcp`.
- **Daily sky** (`#sky`, linked from Play): *Guess the Sky*. Five rounds, each showing the sky at a secret year while that year's launches replay; place the year on a timeline of launches per year. The same five years for everyone each day, with a shareable emoji result.
- **Explore** (`#explore`): timeline playback with chapter bands, filters (country, outcome, crewed, orbit, mission type, era), a *Trends* line chart of launches per year by country (follows the filters and the timeline; hover for numbers, click to jump to a year), detail cards for sites and single launches, a heatmap of launch activity and site clusters when zoomed out.

The concepts are in `concepts/`, the implementation history in `PLAN.md`.

## Getting started

Requires Node 20+.

```sh
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev` | Prepares the data and starts the dev server |
| `npm run build` | Prepares the data and builds a static site to `dist/` |
| `npm run preview` | Serves the build locally |
| `npm run prep-data` | Regenerates `public/data/launches.json` from the CSVs |
| `npm test` | Runs the unit tests for the game rules |

## Publishing

`npm run build` produces a fully static site in `dist/` with relative paths, so it works from any folder: GitHub Pages, Netlify, any web server. No backend, no external requests at runtime (fonts are bundled). `public/og.jpg` is the preview image for links shared on forums and social media.

## Controls

- **Globe:** drag to rotate, scroll or pinch to zoom.
- **Play:** draw with mouse, pen or finger from 1962 to 2024 (draw over a part again to correct it), then *Show me what happened*; Enter also reveals and continues.
- **Daily sky:** drag on the timeline (or ←/→, Shift for 10 years), Enter to lock in and continue.
- **Explore:** click a launch site to fly there and open its card, click a point for that launch. Space or ▶ plays the timeline (½× to 4×). Top right: orbit shells, labels, heatmap. On phones, filters open from the *Filters* button.
- **Sound** is off by default; the speaker button or **M** turns it on (remembered). It is all synthesized in the browser (space ambience, rocket rumble, effects), so there are no audio files and nothing to license. The **i** button explains the data and its caveats.

## Project layout

- `Space_Missions_and_Launches_1957_to_2024/`: raw CSV data
- `scripts/prep-data.mjs`: converts the CSVs into one compact JSON file (launches, sites, chapters, story figures, yearly series, coastlines, land dots) and checks the figures the story quotes
- `src/main.js`: boot, mode router (URL hash), render loop
- `src/scene/*`: renderer with bloom, camera and flights, globe (dot-matrix land, atmosphere, stars), launch points, rockets, orbit shells, sites and clusters, heatmap
- `src/intro/intro.js`: the Story landing page
- `src/draw/*`: Draw the Space Race: `rounds.js` (the four rounds computed from the data), `chart.js` (SVG drawing chart), `draw.js` (game flow, globe reveal, sharing), `rules.js` (pure scoring, tested in `test/draw.test.mjs`)
- `src/game/*`: Guess the Sky (`game.js`) and its pure rules (`rules.js`, tested in `test/rules.test.mjs`)
- `src/explore/*`: explore mode (filters, timeline, detail cards, playback shared by all modes)
- `src/facts.js`: what the dataset says about one year (used by the game's result card)
- `src/audio.js`: synthesized sound effects and ambient drone (no audio files); `src/lib/*`: colors, histogram, seeded random
- `index.html`, `src/style.css`: page, HUD and layout for desktop and phones

## Data notes

The site presents the dataset as it is, without caveats in the UI (a team decision for this branch). For developers: the dataset is partly synthetic, so its figures are not verified space history. Examples: a crewed "Juno I" launch in 1988, Sputnik's fuel listed as LOX/LH2, a New Zealand launch site as the busiest US site in 1957–1969, and more crewed launches in the 1960s than in 2010–2024. Launch cost is missing for about 64% of launches and is not used. Per-site and per-organization totals in the source files don't match the launch list, so all counts are recomputed from `launches.csv`.
