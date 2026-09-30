# Space Launches 1957–2024

Immersive, interactive 3D visualization of the [Space Missions and 7500 Launches](https://www.kaggle.com/datasets/sergionefedov/space-missions-and-7500-launches-1957-2024) dataset, built for the *Storytelling with Data* course (FHV, WiSe 2026).

Launches are shown on a globe above their launch sites and can be explored over time, filtered by country and success, and inspected per site.

## Getting started

Requires Node 20+.

```sh
npm install
npm run dev
```

Then open the URL Vite prints.

| Command | What it does |
|---|---|
| `npm run dev` | Prepares the data and starts the dev server |
| `npm run build` | Prepares the data and builds to `dist/` |
| `npm run preview` | Serves the production build |
| `npm run prep-data` | Regenerates `public/data/launches.json` from the CSVs |

## Project layout

- `Space_Missions_and_Launches_1957_to_2024/` – raw CSV data
- `scripts/prep-data.mjs` – converts the CSVs to compact JSON for the browser
- `src/main.js` – Three.js scene, filtering and HUD logic
- `index.html`, `src/style.css` – page and HUD

## Data notes

The dataset looks partly synthetic (e.g. implausible rocket and mission combinations), so findings describe what the dataset says, not verified space history. Launch cost is missing for about 64% of launches.
