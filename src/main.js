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
import { createXR } from './scene/xr.js';
import * as THREE from 'three';
import { createPlayback } from './explore/playback.js';
import { createExplore } from './explore/explore.js';
import { createGame } from './game/game.js';
import { connect } from './net/link.js';
import { loadData } from './data.js';

// Dev only: `?xr-emulator` installs Meta's emulated WebXR runtime (iwer), so VR can be
// tried without a headset. Must run before anything asks navigator.xr for support.
if (import.meta.env.DEV && new URLSearchParams(location.search).has('xr-emulator')) {
  const { XRDevice, metaQuest3 } = await import('iwer');
  const device = new XRDevice(metaQuest3);
  device.installRuntime({ forceInstall: true });
  window.swdXRDevice = device;
}

const view = createView(document.getElementById('scene'));
const { renderer, scene } = view;
const data = await loadData();

// Everything that belongs to the visualization goes into `world`, so WebXR can
// shrink and place it in front of the user (src/scene/xr.js). On desktop it stays at the origin.
const world = new THREE.Group();
scene.add(world);
world.add(createGlobe(data));
const shells = createShells();
world.add(shells);
const launches = createLaunchPoints(data, renderer);
world.add(launches.points);
const rockets = createRockets(renderer);
world.add(rockets.points);
const sites = createSites(data);
world.add(sites.group);
const heatmap = createHeatmap(data);
world.add(heatmap.mesh);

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

const xr = createXR({
  renderer, scene, world, data, playback, launches, rockets, sites,
  getFilter: () => explore.filter,
  button: document.getElementById('t-vr'),
});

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
  xr.update(dt);
  rockets.update(now);
  sites.update(view.camera);
  view.update();
  view.render();
});

// Handy for debugging in the browser console.
Object.assign(window, { swd: { data, view, playback, explore, game, rockets, launches, link, sites, heatmap, audio, xr, world } });
