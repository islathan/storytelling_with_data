# Orbit of History: Space Launches 1957–2024

Immersive, interactive 3D visualization of the [Space Missions and 7500 Launches](https://www.kaggle.com/datasets/sergionefedov/space-missions-and-7500-launches-1957-2024) dataset, built for the *Storytelling with Data* course (FHV, WiSe 2026).

All 7,500 launches fly as rockets from their launch sites on a globe into orbit shells (LEO low, GEO high, not to scale); failures explode and leave a red mark near the site. The app has three ways in:

- **Game:** a Higher/Lower quiz in 10 rounds through the four chapters of spaceflight history (The Race, Cold War Routine, The Slump, The New Boom). Each round shows a known card ("USA, 1957–1969: 318 launches") and a hidden one; you answer Higher or Lower on your phone (or pick a year in two rounds). The camera flies to the launch sites the round is about, and the globe replays the hidden card's launches while its counter climbs. Score and streak, a summary, and a finale that asks "How much should you trust this dataset?".
- **Explore:** timeline playback with chapter bands, filters (country, outcome, orbit, mission type, era), detail cards for sites and single launches, a heatmap of launch activity and site clusters when zoomed out.
- **VR:** the explore globe in a WebXR headset (or an emulator).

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

## Explore controls

- **Drag / scroll** to rotate and zoom the globe. Zoomed out, nearby sites (e.g. the Florida pads) merge into clusters; click one to zoom in.
- **Click a launch site** to fly there and open its card (launches, success rate, top rockets, orbits, launches per year). **Click a launch point** for that launch's details.
- **Timeline** at the bottom: drag, or **Space** / ▶ to play, with ½× to 4× speed.
- Top right: **Orbit shells**, **Labels**, **Heatmap** (launches per site in the last 5 years), **Finale** (jump to the end of the story), **Play the game**, **Enter VR**.
- **♪** button or **M** mutes the sound. The **i** button shows the note about the data.
- If a phone is connected, the cards you open also appear on the phone.

## VR (WebXR)

In explore mode, **Enter VR** shows the globe in a headset, about 50 cm across at chest height. Controllers: **grip + move** to rotate the globe, **thumbstick ←/→** to scrub time, **↑/↓** to resize, **trigger** on a launch site for its details, **trigger** elsewhere to play or pause. The filters keep their explore-mode values.

Without a headset:

- open `http://localhost:5173/?xr-emulator` under `npm run dev`. It loads Meta's emulated WebXR runtime ([iwer](https://www.npmjs.com/package/iwer)) and pretends to be a Quest 3. Or
- install the "Immersive Web Emulator" browser extension, which adds a panel to move the emulated headset and controllers.

A real headset needs to reach the laptop over HTTPS, which the dev server does not provide; on the laptop itself, `localhost` works.

## Project layout

- `Space_Missions_and_Launches_1957_to_2024/`: raw CSV data
- `scripts/prep-data.mjs`: converts the CSVs to one compact JSON file (quiz rounds with camera focus, story figures, country × era grid, coastlines) and checks the figures the story quotes
- `scripts/vite-relay.mjs`: Vite plugin that relays messages between big screen and phone; `src/net/link.js` is the client side
- `src/main.js`: boot and render loop; `src/scene/*`: globe, launch points, rockets, orbit shells, sites and clusters, heatmap, camera, WebXR (`xr.js`)
- `src/explore/*`: explore mode (timeline, filters, detail cards, playback)
- `src/game/*`: quiz (`game.js`), rules (`rules.js`, tested in `test/`), finale grid (`grid.js`)
- `src/phone/*`, `phone.html`: phone controller
- `src/audio.js`: synthesized sound effects (no audio files)
- `index.html`, `src/style.css`: big-screen page and HUD
- `concepts/`: the written concepts and what changed since (see `concepts/README.md`); `PLAN.md`: implementation plan

## Data notes

The dataset is partly synthetic, so everything in the app describes what the dataset says, not verified space history. Examples: a crewed "Juno I" launch in 1988, Sputnik's fuel listed as LOX/LH2, a New Zealand launch site as the busiest US site in 1957–1969, and more crewed launches in the 1960s than in 2010–2024. Launch cost is missing for about 64% of launches and is not used. Per-site and per-organization totals in the source files don't match the launch list, so all counts are recomputed from `launches.csv`.
