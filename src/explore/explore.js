// Explore mode: timeline with chapter bands and per-bloc histogram, filters (bloc,
// outcome, orbit, mission type, era), stats line, detail cards for sites and launches,
// camera flights, and the shells / labels / heatmap layers.
import * as THREE from 'three';
import { createFilter, passesFilter } from '../data.js';
import { R } from '../scene/globe.js';
import { BLOC_COLORS } from '../lib/colors.js';
import { drawHistogram } from '../lib/histogram.js';
import { createLineChart } from './linechart.js';
import { siteCard, launchCard } from './cards.js';
import { HEAT_WINDOW_YEARS } from '../scene/heatmap.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString('en-US');

export function createExplore({ data, view, launches, playback, sites, shells, heatmap }) {
  const { cats, launches: L } = data;
  const filter = createFilter(data);
  let active = false;
  let card = null; // { type: 'site' | 'launch', index }

  // --- filters -------------------------------------------------------------
  const chipGroups = [];
  function chips(container, labels, key, colors) {
    const el = $(container);
    const buttons = labels.map((label, i) => {
      const b = document.createElement('button');
      b.innerHTML = colors ? `<i style="background:${colors[i]}"></i>` : '';
      b.append(label);
      b.classList.add('on');
      b.title = 'Click to toggle, double-click to show only this';
      b.addEventListener('click', () => { filter[key] ^= 1 << i; sync(); });
      b.addEventListener('dblclick', () => { filter[key] = 1 << i; sync(); });
      el.append(b);
      return b;
    });
    const sync = () => {
      buttons.forEach((b, i) => b.classList.toggle('on', ((filter[key] >> i) & 1) === 1));
      applyFilter();
    };
    chipGroups.push(() => buttons.forEach((b, i) => b.classList.toggle('on', ((filter[key] >> i) & 1) === 1)));
  }
  chips('f-bloc', cats.bloc, 'blocMask', BLOC_COLORS);
  chips('f-orbit', cats.orbit, 'orbitMask');
  chips('f-era', cats.rocket_era, 'eraMask');

  const missionBoxes = cats.mission_type.map((m, i) => {
    const label = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = true;
    box.addEventListener('change', () => { filter.missionMask ^= 1 << i; applyFilter(); });
    label.append(box, m);
    $('f-mission-list').append(label);
    return box;
  });
  document.querySelectorAll('.mission-actions button').forEach((b) => b.addEventListener('click', () => {
    filter.missionMask = b.dataset.all === '1' ? (1 << cats.mission_type.length) - 1 : 0;
    applyFilter();
  }));

  const outcomeButtons = [...$('f-outcome').querySelectorAll('button')];
  outcomeButtons.forEach((b) => b.addEventListener('click', () => { filter.outcome = +b.dataset.v; applyFilter(); }));
  const crewButtons = [...$('f-crew').querySelectorAll('button')];
  crewButtons.forEach((b) => b.addEventListener('click', () => { filter.crewedOnly = b.dataset.v === '1'; applyFilter(); }));

  $('reset').addEventListener('click', () => { Object.assign(filter, createFilter(data)); applyFilter(); });
  $('filters-toggle').addEventListener('click', () => document.body.classList.toggle('filters-open')); // small screens

  // --- trends chart: launches per year by bloc for the current filters ------------
  const trends = createLineChart($('trends'), data, {
    onSeek: (y) => { playback.play(false); playback.seek(y); },
    onToggleBloc: (b) => { filter.blocMask ^= 1 << b; applyFilter(); },
  });
  function updateTrends() {
    const perBloc = cats.bloc.map(() => new Array(data.years.length).fill(0));
    const all = { ...filter, blocMask: (1 << cats.bloc.length) - 1 }; // count every bloc, the chart hides the off ones
    for (let i = 0; i < L.n; i++) if (passesFilter(data, all, i)) perBloc[L.bloc[i]][L.year[i] - data.minYear]++;
    trends.setSeries(perBloc, filter.blocMask);
  }

  function applyFilter() {
    chipGroups.forEach((fn) => fn());
    missionBoxes.forEach((box, i) => (box.checked = ((filter.missionMask >> i) & 1) === 1));
    const on = missionBoxes.filter((b) => b.checked).length;
    $('f-mission-count').textContent = on === missionBoxes.length ? '(all)' : `(${on}/${missionBoxes.length})`;
    outcomeButtons.forEach((b) => b.classList.toggle('on', +b.dataset.v === filter.outcome));
    crewButtons.forEach((b) => b.classList.toggle('on', (b.dataset.v === '1') === filter.crewedOnly));
    launches.setFilter(filter);
    updateTrends();
    updateStats();
    renderCard();
  }

  // --- stats line, per-site counts for clusters and heatmap (one pass) ------
  let lastStats = 0;
  const siteTotal = new Array(data.sites.length).fill(0);
  const siteWindow = new Array(data.sites.length).fill(0);
  function updateStats() {
    let n = 0, ok = 0;
    const t = playback.timeY;
    siteTotal.fill(0);
    siteWindow.fill(0);
    for (let i = 0; i < L.n; i++) {
      if (data.tY[i] > t || !passesFilter(data, filter, i)) continue;
      n++;
      ok += L.success[i];
      siteTotal[L.site[i]]++;
      if (data.tY[i] > t - HEAT_WINDOW_YEARS) siteWindow[L.site[i]]++;
    }
    $('stats').textContent = `${fmt(n)} launches · ${n ? Math.round((100 * ok) / n) : 0}% successful`;
    sites.setCounts(siteTotal);
    heatmap.setCounts(siteWindow);
  }

  // --- timeline ------------------------------------------------------------
  const time = $('time');
  time.min = playback.start;
  time.max = playback.end;
  let dragging = false;
  time.addEventListener('pointerdown', () => (dragging = true));
  addEventListener('pointerup', () => (dragging = false));
  time.addEventListener('input', () => playback.seek(+time.value));

  drawHistogram($('spark'), data);
  // Chapter titles as HTML so the stretched SVG does not distort the text.
  for (const lv of data.levels) {
    const span = document.createElement('span');
    span.className = 'chapter';
    span.textContent = lv.title;
    span.style.left = `${((lv.from - data.minYear) / data.years.length) * 100}%`;
    $('track').append(span);
  }

  $('play').addEventListener('click', () => playback.play(!playback.playing));
  const speedButtons = [...$('speed').querySelectorAll('button')];
  speedButtons.forEach((b) => b.addEventListener('click', () => {
    playback.setSpeed(+b.dataset.v);
    speedButtons.forEach((x) => x.classList.toggle('on', x === b));
  }));
  addEventListener('keydown', (e) => {
    if (!active || e.code !== 'Space' || e.target.closest('input, button, select, textarea')) return;
    e.preventDefault();
    playback.play(!playback.playing);
  });

  let lastYear = null;
  playback.onChange(() => {
    const y = Math.floor(playback.timeY);
    $('year-out').textContent = y;
    trends.setTime(playback.timeY);
    if (!dragging) time.value = playback.timeY;
    $('play').classList.toggle('is-playing', playback.playing);
    $('play').setAttribute('aria-label', playback.playing ? 'Pause' : 'Play');
    document.body.classList.toggle('playing', playback.playing);
    const now = performance.now();
    if (now - lastStats > 120 || !playback.playing) { lastStats = now; updateStats(); }
    if (y !== lastYear) { lastYear = y; if (card?.type === 'site') renderCard(); }
  });

  // --- detail cards ---------------------------------------------------------
  function renderCard() {
    if (!card) { $('card').hidden = true; return; }
    const c = card.type === 'site'
      ? siteCard(data, card.index, { timeY: playback.timeY, filter })
      : launchCard(data, card.index);
    $('card-sub').textContent = c.subtitle;
    $('card-title').textContent = c.title;
    $('card-body').innerHTML = c.html;
    $('card').hidden = false;
    return c;
  }
  function openCard(type, index) {
    card = { type, index };
    renderCard();
  }
  $('card-close').addEventListener('click', () => { card = null; renderCard(); });

  // Nearest visible launch point within 10 px of the click, not hidden behind the globe.
  const v = new THREE.Vector3();
  const globe = new THREE.Sphere(new THREE.Vector3(), R * 0.999);
  const ray = new THREE.Ray();
  function pickLaunch(x, y) {
    const { camera } = view;
    const travel = launches.uniforms.uTravel.value;
    let best = -1, bestD = 100; // px²
    for (let i = 0; i < L.n; i++) {
      const travelI = L.success[i] ? travel : travel / 2;
      if (data.tY[i] + travelI > playback.timeY) continue;
      if (L.success[i] && data.orbitEscape[L.orbit[i]]) continue;
      if (!passesFilter(data, filter, i)) continue;
      v.fromArray(data.rest, i * 3).project(camera);
      if (v.z > 1) continue;
      const dx = ((v.x + 1) / 2) * innerWidth - x;
      const dy = ((1 - v.y) / 2) * innerHeight - y;
      const d = dx * dx + dy * dy;
      if (d >= bestD) continue;
      // occlusion: does the globe sit between the camera and the point?
      const p = new THREE.Vector3().fromArray(data.rest, i * 3);
      ray.set(camera.position, p.clone().sub(camera.position).normalize());
      const hit = ray.intersectSphere(globe, new THREE.Vector3());
      if (hit && hit.distanceTo(camera.position) < p.distanceTo(camera.position) - 0.005) continue;
      best = i;
      bestD = d;
    }
    return best;
  }

  let down = null;
  view.renderer.domElement.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
  view.renderer.domElement.addEventListener('pointerup', (e) => {
    if (!active || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
    const hit = sites.pick(e.clientX, e.clientY, view.camera);
    if (hit?.kind === 'site') {
      view.flyTo(sites.positionOf(hit), { distance: 2.2 });
      openCard('site', hit.index);
      return;
    }
    if (hit?.kind === 'cluster') { // zoom in far enough to split the cluster
      view.flyTo(sites.positionOf(hit), { distance: 2.2 });
      return;
    }
    const li = pickLaunch(e.clientX, e.clientY);
    if (li >= 0) openCard('launch', li);
  });

  // Hover tooltip on sites.
  const tip = $('tooltip');
  view.renderer.domElement.addEventListener('pointermove', (e) => {
    const hit = active ? sites.pick(e.clientX, e.clientY, view.camera) : null;
    view.renderer.domElement.style.cursor = hit ? 'pointer' : '';
    if (!hit) return void (tip.hidden = true);
    const members = hit.kind === 'site' ? [hit.index] : sites.clusters[hit.index].members;
    let n = 0, ok = 0;
    for (let i = 0; i < L.n; i++) {
      if (!members.includes(L.site[i]) || data.tY[i] > playback.timeY || !passesFilter(data, filter, i)) continue;
      n++;
      ok += L.success[i];
    }
    const year = Math.floor(playback.timeY);
    const rate = n ? ` · ${Math.round((100 * ok) / n)}% successful` : '';
    tip.hidden = false;
    tip.style.left = `${e.clientX + 14}px`;
    tip.style.top = `${e.clientY + 14}px`;
    if (hit.kind === 'site') {
      const s = data.sites[hit.index];
      tip.textContent = `${s.name} (${s.country}) · ${fmt(n)} launches until ${year}${rate}`;
    } else {
      tip.innerHTML = '';
      const head = document.createElement('b');
      head.textContent = `${members.length} nearby sites · ${fmt(n)} launches until ${year}${rate}`;
      tip.append(head, ...members.map((j) => Object.assign(document.createElement('div'), { textContent: data.sites[j].name })),
        Object.assign(document.createElement('div'), { className: 'muted', textContent: 'Click to zoom in' }));
    }
  });
  view.renderer.domElement.addEventListener('pointerleave', () => (tip.hidden = true));

  // --- toggles and data notice ----------------------------------------------
  function toggle(id, fn) {
    const b = $(id);
    b.addEventListener('click', () => {
      const on = !b.classList.contains('on');
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on);
      fn(on);
    });
  }
  toggle('t-shells', (on) => (shells.visible = on));
  const setTrends = (on) => { $('trends').hidden = !on; document.body.classList.toggle('trends-open', on); };
  toggle('t-chart', setTrends);
  if (innerWidth > 1100) $('t-chart').click(); // open by default where there is room
  toggle('t-labels', (on) => sites.setLabelsVisible(on));
  let heatOn = false;
  const setHeat = (on) => {
    heatmap.setVisible(on);
    launches.uniforms.uDim.value = on ? 0.45 : 1; // let the heat show through the points
  };
  toggle('t-heat', (on) => { heatOn = on; setHeat(on); });

  applyFilter();
  playback.seek(playback.end);

  return {
    filter,
    getFilter: () => filter,
    /** Shows explore mode (again): restores this mode's filters in the shader. */
    enter() {
      active = true;
      document.body.classList.add('mode-explore');
      view.setAutoRotate(false);
      applyFilter();
      setHeat(heatOn);
      playback.seek(playback.end);
    },
    leave() {
      active = false;
      playback.play(false);
      setHeat(false);
      document.body.classList.remove('mode-explore');
      $('tooltip').hidden = true;
      card = null;
      renderCard();
    },
  };
}
