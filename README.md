# Orbit of History: Space Launches 1957–2024

Immersive, interactive 3D visualization of the [Space Missions and 7500 Launches](https://www.kaggle.com/datasets/sergionefedov/space-missions-and-7500-launches-1957-2024) dataset, built for the *Storytelling with Data* course (FHV, WiSe 2026).

All 7,500 launches fly as rockets from their launch sites on a globe into orbit. The app has two modes:

- **Game:** a Higher/Lower quiz in 10 rounds through the four chapters of spaceflight history. Each round shows a known card ("USA, 1957–1969: 318 launches") and a hidden one; you answer Higher or Lower on your phone (or pick a year in two rounds), and the globe reveals the answer with the real launches.
- **Explore:** timeline playback, filters (country, outcome, orbit, mission type, era), detail cards for sites and launches, a heatmap of launch activity and site clusters.

The concepts are in `concepts/`, the implementation plan in `PLAN.md`.

## Getting started

Requires Node 20+.

```sh
npm install
npm run dev
```

Then open the URL Vite prints. The app starts on the game's start screen; choose "Just explore" to skip the game.

| Command | What it does |
|---|---|
| `npm run dev` | Prepares the data and starts the dev server (also on the local network, for the phone) |
| `npm run build` | Prepares the data and builds to `dist/` |
| `npm run preview` | Serves the production build (no phone play, see below) |
| `npm run prep-data` | Regenerates `public/data/launches.json` from the CSVs |
| `npm test` | Runs the unit tests for the quiz rules |

## Playing with a phone

The phone talks to the laptop through the Vite dev server, so phone play only works with `npm run dev`. There is no separate backend.

1. Put the laptop and the phone on the same network. University Wi-Fi often blocks traffic between devices, so a **phone hotspot** that the laptop joins is the safest choice.
2. Allow the dev server's port through the laptop's firewall. On Ubuntu with ufw:

   ```sh
   sudo ufw allow 5173/tcp
   ```

   Close it again when you are done: `sudo ufw delete allow 5173/tcp`. If Vite picked another port (e.g. 5174 because 5173 was busy), use that one; the lobby shows the right command.
3. Run `npm run dev`, click **Play with your phone** and scan the QR code. Or open the URL shown under the QR code and enter the 4-letter room code.

Without a phone, the game also works on the laptop alone: click **Start on this screen**, then **↑/↓** (or H/L) for higher/lower, **←/→** to pick a year, **Enter** to lock in or continue and **Esc** to go to explore mode. For testing, `phone.html?room=CODE` can also be opened in a second browser window on the laptop.

## VR (WebXR)

In explore mode, **Enter VR** shows the globe in a headset, about 50 cm across at chest height. Controllers: **grip + move** to rotate the globe, **thumbstick ←/→** to scrub time, **↑/↓** to resize, **trigger** on a launch site for its details, **trigger** elsewhere to play or pause. The filters keep their explore-mode values.

Without a headset:

- open `http://localhost:5173/?xr-emulator` under `npm run dev`. It loads Meta's emulated WebXR runtime ([iwer](https://www.npmjs.com/package/iwer)) and pretends to be a Quest 3. Or
- install the "Immersive Web Emulator" browser extension, which adds a panel to move the emulated headset and controllers.

A real headset needs to reach the laptop over HTTPS, which the dev server does not provide; on the laptop itself, `localhost` works.

## Project layout

- `Space_Missions_and_Launches_1957_to_2024/`: raw CSV data
- `scripts/prep-data.mjs`: converts the CSVs to one compact JSON file (quiz rounds, story figures, coastlines included)
- `scripts/vite-relay.mjs`: Vite plugin that relays messages between big screen and phone
- `src/main.js`: boot and render loop; `src/scene/*`: globe, launch points, rockets, sites, heatmap, WebXR (`xr.js`)
- `src/explore/*`: explore mode (timeline, filters, detail cards); `src/game/*`: game mode and rules
- `src/phone/*`, `phone.html`: phone controller
- `index.html`, `src/style.css`: big-screen page and HUD

## Data notes

The dataset looks partly synthetic (e.g. implausible rocket and mission combinations), so findings describe what the dataset says, not verified space history. Launch cost is missing for about 64% of launches and is not used.
