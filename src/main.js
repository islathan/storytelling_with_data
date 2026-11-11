// Boot: load data, build the scene, start the render loop (PLAN.md §2).
// Uses top-level await, which is why vite.config.js sets build.target to es2022.
import { createView } from './scene/camera.js';
import { createGlobe } from './scene/globe.js';
import { createLaunchPoints } from './scene/launches.js';
import { createRockets } from './scene/rockets.js';
import { createShells } from './scene/shells.js';
import { createSites } from './scene/sites.js';
import { createPlayback } from './explore/playback.js';
import { createExplore } from './explore/explore.js';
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

let explore = null;
const playback = createPlayback({ data, launches, rockets, getFilter: () => explore.filter });
explore = createExplore({ data, view, launches, playback, sites, shells });

let last = performance.now();
renderer.setAnimationLoop(() => {
  const nowMs = performance.now();
  const dt = Math.min(0.1, (nowMs - last) / 1000); // clamp after tab switches
  last = nowMs;
  const now = nowMs / 1000;
  playback.update(dt, now);
  rockets.update(now);
  sites.update(view.camera);
  view.update();
  view.render();
});

// Handy for debugging in the browser console.
Object.assign(window, { swd: { data, view, playback, explore, rockets, launches } });
