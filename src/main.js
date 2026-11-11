// Boot: load data, build the scene, start the render loop (PLAN.md §2).
// Uses top-level await, which is why vite.config.js sets build.target to es2022.
import { createView } from './scene/camera.js';
import { createGlobe } from './scene/globe.js';
import { createLaunchPoints } from './scene/launches.js';
import { createRockets } from './scene/rockets.js';
import { createShells } from './scene/shells.js';
import { createSites } from './scene/sites.js';
import { createHeatmap } from './scene/heatmap.js';
import { createAudio } from './audio.js';
import { createPlayback } from './explore/playback.js';
import { createExplore } from './explore/explore.js';
import { createGame } from './game/game.js';
import { connect } from './net/link.js';
import { loadData } from './data.js';

const view = createView(document.getElementById('scene'));
const { renderer, scene } = view;
const data = await loadData();

scene.add(createGlobe(data));
const shells = createShells();
scene.add(shells);
const launches = createLaunchPoints(data, renderer);
scene.add(launches.points);
const rockets = createRockets(renderer);
scene.add(rockets.points);
const sites = createSites(data);
scene.add(sites.group);
const heatmap = createHeatmap(data);
scene.add(heatmap.mesh);

// Sound (PLAN.md §9): every rocket can make a sound; M or the ♪ button mutes.
const audio = createAudio();
rockets.onFire = (r) => audio.rocket(r);
const soundButton = document.getElementById('sound');
const syncSound = () => soundButton.classList.toggle('off', audio.muted);
soundButton.addEventListener('click', () => { audio.setMuted(!audio.muted); syncSound(); });
addEventListener('keydown', (e) => {
  if (e.code === 'KeyM' && !e.target.closest('input, textarea')) { audio.setMuted(!audio.muted); syncSound(); }
});
syncSound();

// The phone link only exists under `npm run dev` (Vite's WebSocket); otherwise a stub.
const link = connect({ role: 'screen' });

let explore = null;
const playback = createPlayback({ data, launches, rockets, getFilter: () => explore.filter });
explore = createExplore({
  data, view, launches, playback, sites, shells, heatmap,
  onCard: (card) => link.send('card', card), // mirror detail cards on the phone
  onFinale: () => { explore.leave(); game.showFinale(); },
});
const game = createGame({ data, view, launches, rockets, playback, link, audio, onExit: () => explore.enter() });

// Mode router: the app opens on the game's start screen (PLAN.md §7).
document.getElementById('t-game').addEventListener('click', () => { explore.leave(); game.open(); });
game.open();

let last = performance.now();
renderer.setAnimationLoop(() => {
  const nowMs = performance.now();
  const dt = Math.min(0.1, (nowMs - last) / 1000); // clamp after tab switches
  last = nowMs;
  const now = nowMs / 1000;
  playback.update(dt, now);
  game.update(now);
  rockets.update(now);
  sites.update(view.camera);
  view.update();
  view.render();
});

// Handy for debugging in the browser console.
Object.assign(window, { swd: { data, view, playback, explore, game, rockets, launches, link, sites, heatmap, audio } });
