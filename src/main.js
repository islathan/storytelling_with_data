// Boot: load data, build the scene, route between the three modes and run the render loop.
// Modes: the intro story (#), the game (#play) and explore (#explore), switched by the
// URL hash so every mode has a shareable link. Uses top-level await, which is why
// vite.config.js sets build.target to es2022.
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource-variable/inter-tight';
import '@fontsource-variable/jetbrains-mono';
import { createView } from './scene/camera.js';
import { createGlobe, createStars } from './scene/globe.js';
import { createLaunchPoints } from './scene/launches.js';
import { createRockets } from './scene/rockets.js';
import { createShells } from './scene/shells.js';
import { createSites } from './scene/sites.js';
import { createHeatmap } from './scene/heatmap.js';
import { createAudio } from './audio.js';
import { createPlayback } from './explore/playback.js';
import { createExplore } from './explore/explore.js';
import { createIntro } from './intro/intro.js';
import { createGame } from './game/game.js';
import { createDraw } from './draw/draw.js';
import { loadData, createFilter } from './data.js';
import { connect } from './net/link.js';
import { BLOC_COLORS, FAIL_COLOR } from './lib/colors.js';

const $ = (id) => document.getElementById(id);

let data;
try {
  data = await loadData();
} catch (err) {
  $('loader-text').textContent = `Could not load the data. ${err.message}`;
  throw err;
}

const view = createView($('scene'));
const { renderer, scene } = view;
scene.add(createStars());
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

// --- sound: off until the visitor turns it on; remembered -------------------------
const audio = createAudio();
rockets.onFire = (r) => audio.rocket(r);
const syncSound = () => {
  $('sound').classList.toggle('off', audio.muted);
  $('sound').setAttribute('aria-pressed', String(!audio.muted));
  $('sound-state').textContent = audio.muted ? 'Off' : 'On';
  $('sound').title = audio.muted ? 'Sound on (M)' : 'Sound off (M)';
};
const toggleSound = () => { audio.setMuted(!audio.muted); syncSound(); };
$('sound').addEventListener('click', toggleSound);
addEventListener('keydown', (e) => {
  if (e.code === 'KeyM' && !e.target.closest('input, textarea')) toggleSound();
});
syncSound();

// --- small shared UI: toast, legend, about ------------------------------------------
let toastTimer;
function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}
$('legend').innerHTML = data.cats.bloc.map((b, i) => `<span><i style="background:${BLOC_COLORS[i]}"></i>${b}</span>`).join('')
  + `<span><i style="background:${FAIL_COLOR}"></i>Failure</span>`;
$('about-open').addEventListener('click', () => $('about').showModal());
$('about').addEventListener('click', (e) => { if (e.target === $('about')) $('about').close(); }); // click on backdrop

// --- modes --------------------------------------------------------------------------
// Explore's filters only apply in explore; the story and the game always show everything.
let explore = null;
let current = null;
const showAll = createFilter(data);
const playback = createPlayback({ data, launches, rockets, getFilter: () => (current === 'explore' ? explore.filter : showAll) });
explore = createExplore({ data, view, launches, playback, sites, shells, heatmap });
const intro = createIntro({ data, view, launches, playback });
const game = createGame({ data, view, launches, playback, audio, toast });
// Phones join "Play together" through the Vite dev server; in a static build this is a stub.
const link = connect({ role: 'screen' });
const draw = createDraw({ data, view, launches, playback, audio, toast, link });
const modes = { intro, draw, game, explore };
const routes = { '': 'intro', '#play': 'draw', '#sky': 'game', '#explore': 'explore' };

function route() {
  const name = routes[location.hash] ?? 'intro';
  if (name === current) return;
  modes[current]?.leave();
  current = name;
  const tab = name === 'game' ? 'draw' : name; // the daily sky lives under Play too
  document.querySelectorAll('#nav a[data-mode]').forEach((a) => a.setAttribute('aria-current', a.dataset.mode === tab ? 'page' : 'false'));
  sites.group.visible = name === 'explore'; // markers are for clicking; elsewhere the rockets show the sites
  modes[name].enter();
}
addEventListener('hashchange', route);
route();

// Reveal the page once the first frames are drawn.
requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('ready')));

// Camera position as a coordinate readout (bottom right), a small instrument detail.
const coordsEl = $('coords');
let coordsFrame = 0;
function updateCoords() {
  const p = view.camera.position;
  const r = p.length();
  const lat = (Math.asin(p.y / r) * 180) / Math.PI;
  const lon = ((((Math.atan2(p.z, -p.x) * 180) / Math.PI - 180) % 360) + 540) % 360 - 180;
  const f = (v, w) => Math.abs(v).toFixed(2).padStart(w, '0');
  coordsEl.textContent = `${lat >= 0 ? 'N' : 'S'} ${f(lat, 5)}°  ${lon >= 0 ? 'E' : 'W'} ${f(lon, 6)}°  ALT ${r.toFixed(2)} R`;
}

let last = performance.now();
renderer.setAnimationLoop(() => {
  const nowMs = performance.now();
  const dt = Math.min(0.1, (nowMs - last) / 1000); // clamp after tab switches
  last = nowMs;
  const now = nowMs / 1000;
  playback.update(dt, now);
  intro.update(now);
  game.update(now);
  draw.update(now);
  rockets.update(now);
  sites.update(view.camera);
  view.update();
  if (++coordsFrame % 6 === 0) updateCoords();
  view.render();
});

// Handy for debugging in the browser console and for scripted UI checks.
Object.assign(window, { swd: { data, view, playback, explore, intro, game, draw, link, rockets, launches, sites, heatmap, audio } });
