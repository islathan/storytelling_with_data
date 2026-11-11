// Game mode (PLAN.md §7): guess how many launches your bloc made in each era by
// tapping (1 tap = 10 launches), then watch the real launches and compare.
//
// Phases: START -> LOBBY (QR, pick a bloc) -> INTRO -> PLAY -> REVEAL -> RESULT
//         -> INTRO of the next level ... -> FINALE -> explore mode.
// Empty levels (the bloc had no launches) show an explanation and count as unlocked.
// Everything can also be driven from the big screen alone: mouse for buttons,
// Space to tap, Enter for the main button.
import { latLonToVec3, R } from '../scene/globe.js';
import { createFilter } from '../data.js';
import { BLOC_COLORS, PLAYER_COLOR } from '../lib/colors.js';
import { mulberry32, weightedPick } from '../lib/rng.js';
import { FLIGHT_S } from '../explore/playback.js';
import { LAUNCHES_PER_TAP, accuracy, withinWindow, isEmptyLevel } from './rules.js';
import { createGrid } from './grid.js';
import QRCode from 'qrcode';

const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString('en-US');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const REVEAL_S = 8;
const EMPTY_S = 4;
const FINALE_S = 4;

export function createGame({ data, view, launches, rockets, playback, link, audio, onExit }) {
  const { launches: L, levels, cats } = data;
  const grid = createGrid($('g-grid'), data);
  const rng = mulberry32(Date.now() >>> 0);
  const s = {
    phase: 'OFF',
    bloc: -1,
    level: 0,
    taps: 0,
    t0: 0, // phase start, seconds
    controller: null, // phone id that plays
    lastSeq: 0,
    unlocked: cats.bloc.map(() => levels.map(() => false)),
    result: null,
    lastYear: 0, // for the yearly tick during PLAY
  };

  // Sorted launch times per bloc and level, for the reveal counter.
  const times = cats.bloc.map((_, b) => levels.map((lv) => {
    const t = [];
    for (let i = 0; i < L.n; i++) if (L.bloc[i] === b && L.year[i] >= lv.from && L.year[i] <= lv.to) t.push(data.tY[i]);
    return t.sort((a, c) => a - c);
  }));
  const countUntil = (arr, y) => { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] <= y) lo = m + 1; else hi = m; } return lo; };

  const now = () => performance.now() / 1000;
  const cell = () => data.game[s.bloc][s.level];
  const lv = () => levels[s.level];

  // --- UI helpers ------------------------------------------------------------
  function show(el, on) { $(el).hidden = !on; }
  function card({ eyebrow = '', title, body = '', actions = [] }) {
    $('g-card-eyebrow').textContent = eyebrow;
    $('g-card-title').textContent = title;
    $('g-card-body').innerHTML = body;
    const box = $('g-card-actions');
    box.innerHTML = '';
    actions.forEach(([label, fn, primary], i) => {
      const b = document.createElement('button');
      b.textContent = label;
      if (primary || i === 0) b.classList.add('primary');
      b.addEventListener('click', fn);
      box.append(b);
    });
    show('g-card', true);
  }
  const hideCard = () => show('g-card', false);
  const renderGrid = (revealAll = false) => grid.render({ unlocked: s.unlocked, bloc: s.bloc, level: s.level, revealAll });

  function setPhase(p) {
    s.phase = p;
    s.t0 = now();
    document.body.dataset.phase = p;
    sendState();
  }

  function sendState(extra = {}) {
    const screen = {
      OFF: 'explore', START: 'wait', LOBBY: s.controller ? 'pick' : 'wait', INTRO: 'ready', EMPTY: 'wait',
      PLAY: 'play', REVEAL: 'reveal', RESULT: 'result', FINALE: 'finale',
    }[s.phase];
    link.send('state', {
      screen,
      controller: s.controller,
      bloc: s.bloc,
      blocs: cats.bloc.map((name, i) => ({ name, color: BLOC_COLORS[i] })),
      level: s.phase === 'OFF' ? null : { index: s.level, ...lv() },
      result: s.phase === 'RESULT' ? s.result : null,
      ...extra,
    });
  }

  // --- phases ------------------------------------------------------------------
  function open() {
    document.body.classList.add('mode-game');
    show('game', true);
    show('start', true);
    show('lobby', false);
    show('g-hud', false);
    hideCard();
    setPhase('START');
  }

  async function lobby() {
    show('start', false);
    show('lobby', true);
    setPhase('LOBBY');
    renderLobby();
    // The firewall hint names the port this dev server actually runs on (Vite may pick 5174 etc.).
    document.querySelectorAll('.lobby-port').forEach((el) => (el.textContent = location.port || '80'));
    if (!link.available) {
      $('qr-box').innerHTML = '<p class="muted">Phone play needs <code>npm run dev</code>. Pick a country here and use Space to launch.</p>';
      return;
    }
    const draw = async () => {
      if (!link.room) return;
      let urls = [];
      try { urls = (await (await fetch('/__swd/info')).json()).urls; } catch { /* dev server only */ }
      const url = urls[0] ? `${urls[0]}?room=${link.room}` : null;
      $('qr-code').textContent = link.room;
      $('qr-url').textContent = url ?? 'No network address found. Connect the laptop to Wi-Fi or a hotspot.';
      if (url) await QRCode.toCanvas($('qr'), url, { width: 220, margin: 1, color: { dark: '#05070d', light: '#ffffff' } });
    };
    if (link.room) draw(); else link.onRoom(draw);
  }

  function renderLobby() {
    $('lobby-status').textContent = s.controller
      ? 'Phone connected. Pick your country on the phone (or here).'
      : 'Scan the code with your phone, or pick a country here to play with Space.';
    const box = $('lobby-blocs');
    box.innerHTML = '';
    cats.bloc.forEach((name, b) => {
      const btn = document.createElement('button');
      btn.innerHTML = `<i style="background:${BLOC_COLORS[b]}"></i>${esc(name)}`;
      btn.addEventListener('click', () => pick(b));
      box.append(btn);
    });
  }

  function pick(b) {
    s.bloc = b;
    s.level = 0;
    s.unlocked = cats.bloc.map(() => levels.map(() => false));
    launches.setFilter(createFilter(data));
    playback.play(false);
    playback.seek(data.minYear);
    const busiest = data.game[b].reduce((best, c) => (c.launches > best.launches ? c : best));
    const site = data.sites[busiest.topSite];
    view.flyTo(latLonToVec3(site.lat, site.lon, R), { distance: 3.0, ms: 1500 });
    show('lobby', false);
    show('g-hud', true);
    $('g-bloc').innerHTML = `<i style="background:${BLOC_COLORS[b]}"></i>${esc(cats.bloc[b])}`;
    intro();
  }

  function intro() {
    const l = lv();
    $('g-level').textContent = `Level ${s.level + 1} · ${l.title}`;
    $('g-years').textContent = `${l.from}–${l.to}`;
    $('g-year').textContent = l.from;
    $('g-taps').textContent = '';
    $('g-timer-bar').style.transform = 'scaleX(0)';
    renderGrid();
    if (isEmptyLevel(data.game, s.bloc, s.level)) {
      s.unlocked[s.bloc][s.level] = 'empty';
      const first = cell().firstYear;
      card({
        eyebrow: `Level ${s.level + 1} · ${l.title}`,
        title: `${cats.bloc[s.bloc]} is not in space yet`,
        body: `<p>According to the dataset, ${esc(cats.bloc[s.bloc])} made no launches in ${l.from}–${l.to}.` +
          (first ? ` Its first launch comes in ${first}.` : '') + ' Watch the others.</p>',
        actions: [['Continue', next]],
      });
      setPhase('EMPTY');
      return;
    }
    card({
      eyebrow: `Level ${s.level + 1} of ${levels.length} · ${l.from}–${l.to}`,
      title: l.title,
      body: `<p>How many rockets did <b>${esc(cats.bloc[s.bloc])}</b> launch in ${l.from}–${l.to}?</p>
        <p>Tap <b>LAUNCH</b> once for every <b>${LAUNCHES_PER_TAP} launches</b>. You have ${l.durationS} seconds.</p>
        <p class="muted">Close enough (±25%, at least ±2 taps) unlocks the next era.</p>`,
      actions: [['Start', play]],
    });
    setPhase('INTRO');
  }

  function play() {
    document.activeElement?.blur(); // Space must tap, not re-click a focused button
    hideCard();
    s.taps = 0;
    s.lastSeq = 0;
    playback.seek(lv().from); // the sky so far
    $('g-taps').textContent = 'You: 0 taps';
    setPhase('PLAY');
    sendState({ durationS: lv().durationS });
  }

  function tap() {
    if (s.phase !== 'PLAY') return;
    s.taps++;
    const c = cell();
    const site = data.sites[weightedPick(rng, c.siteWeights)];
    const orbit = weightedPick(rng, c.orbitWeights);
    const from = latLonToVec3(site.lat, site.lon, R * 1.003);
    const to = latLonToVec3(site.lat + (rng() - 0.5) * 6, site.lon + rng() * 360, data.orbitRadius[orbit]);
    if (data.orbitEscape[orbit]) to.setLength(3.4);
    const exploded = rng() < c.failRate;
    rockets.fire({ from, to, color: PLAYER_COLOR, fail: exploded, failAt: 0.25 + rng() * 0.45, kind: 1, now: now() });
    $('g-taps').textContent = `You: ${s.taps} tap${s.taps === 1 ? '' : 's'}`;
    link.send('tapAck', { count: s.taps, exploded }, s.controller ?? 'phones');
  }

  function reveal() {
    $('g-taps').textContent = `You: ${s.taps} taps = ${fmt(s.taps * LAUNCHES_PER_TAP)} launches`;
    playback.setTravelOverride(FLIGHT_S * ((lv().to - lv().from + 1) / REVEAL_S));
    audio.reveal();
    setPhase('REVEAL');
  }

  function result() {
    playback.setTravelOverride(null);
    playback.seek(lv().to + 0.999);
    const c = cell();
    const ok = withinWindow(s.taps, c.targetTaps);
    if (ok) s.unlocked[s.bloc][s.level] = true;
    (ok ? audio.unlock : audio.miss)();
    const acc = Math.round(accuracy(s.taps, c.targetTaps) * 100);
    const l = lv();
    const insight = `${data.levelInsights[s.level]} ${cats.bloc[s.bloc]} made ${Math.round(c.shareOfLevel * 100)}% of all launches in ${l.from}–${l.to}; ${Math.round(c.failRate * 100)}% of them failed.`;
    s.result = { guess: s.taps, target: c.targetTaps, launches: c.launches, accuracy: acc, withinWindow: ok, insight, last: s.level === levels.length - 1 };
    renderGrid();
    const nextLabel = s.level === levels.length - 1 ? 'Finish' : 'Next era';
    card({
      eyebrow: `Level ${s.level + 1} · ${l.title}`,
      title: ok ? 'Unlocked!' : 'Not quite',
      body: `<div class="score">
          <div><span>You</span><b>${s.taps}</b><small>taps · ${fmt(s.taps * LAUNCHES_PER_TAP)} launches</small></div>
          <div><span>Dataset</span><b>${c.targetTaps}</b><small>taps · ${fmt(c.launches)} launches</small></div>
          <div><span>Accuracy</span><b>${acc}%</b><small>${ok ? 'within the window' : `needed ±${c.tolerance} taps`}</small></div>
        </div>
        <p>${esc(insight)}</p><p class="muted">According to the dataset.</p>`,
      actions: ok
        ? [[nextLabel, next], ['Explore', exit]]
        : [['Retry', intro], ['Skip', next], ['Explore', exit]],
    });
    setPhase('RESULT');
  }

  function next() {
    if (s.phase === 'EMPTY') playback.seek(lv().to + 0.999);
    hideCard();
    if (s.level < levels.length - 1) { s.level++; intro(); } else finale();
  }

  /** Finale without playing first (the "Finale" button in explore mode). */
  function showFinale() {
    document.body.classList.add('mode-game');
    show('game', true);
    show('start', false);
    show('lobby', false);
    show('g-hud', true);
    s.bloc = -1;
    s.level = levels.length - 1;
    $('g-bloc').textContent = '';
    $('g-level').textContent = 'Orbit of History';
    $('g-years').textContent = `${data.minYear}–${data.maxYear}`;
    $('g-year').textContent = data.maxYear;
    $('g-taps').textContent = '';
    $('g-timer-bar').style.transform = 'scaleX(0)';
    finale();
  }

  function finale() {
    hideCard();
    playback.seek(playback.end);
    view.flyTo(view.camera.position.clone(), { distance: 6, ms: FINALE_S * 1000 });
    renderGrid(true);
    setPhase('FINALE');
  }

  function finaleCard() {
    const caveats = [
      'The dataset is partly synthetic: there is a crewed "Juno I" launch in 1988, and Sputnik\'s fuel is listed as LOX/LH2.',
      'Launch costs are missing for 64% of launches, so we left them out.',
      'Totals per launch site and per organization in the source files do not match the launch list. We counted from the launch list.',
    ];
    card({
      eyebrow: 'The sky is full',
      title: 'How much should you trust this dataset?',
      body: `<p>${fmt(L.n)} launches from 1957 to 2024. The grid shows how they split by country and era.</p>
        <ul>${caveats.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
        <p class="muted">Everything here describes the dataset, not verified history.</p>`,
      actions: [['Explore freely', exit]],
    });
  }

  function exit() {
    hideCard();
    playback.setTravelOverride(null);
    show('game', false);
    document.body.classList.remove('mode-game');
    delete document.body.dataset.phase;
    s.phase = 'OFF';
    sendState();
    onExit();
  }

  // --- frame update ------------------------------------------------------------
  function update(t) {
    const e = t - s.t0;
    if (s.phase === 'PLAY') {
      const l = lv();
      const p = Math.min(1, e / l.durationS);
      const year = Math.min(l.to, Math.floor(l.from + p * (l.to - l.from + 1)));
      if (year !== s.lastYear) { s.lastYear = year; audio.tick(); }
      $('g-year').textContent = year;
      $('g-timer-bar').style.transform = `scaleX(${p})`;
      if (p >= 1) reveal();
    } else if (s.phase === 'REVEAL') {
      const l = lv();
      const p = Math.min(1, e / REVEAL_S);
      const y = l.from + p * (l.to - l.from + 0.999);
      playback.advanceTo(y, t, { filter: (i) => L.bloc[i] === s.bloc });
      $('g-year').textContent = Math.floor(y);
      $('g-taps').textContent = `You: ${fmt(s.taps * LAUNCHES_PER_TAP)} · Dataset: ${fmt(countUntil(times[s.bloc][s.level], y))} launches`;
      if (e >= REVEAL_S + FLIGHT_S) result();
    } else if (s.phase === 'EMPTY') {
      const l = lv();
      const p = Math.min(1, e / EMPTY_S);
      const y = l.from + p * (l.to - l.from + 0.999);
      playback.advanceTo(y, t, { rockets: false });
      $('g-year').textContent = Math.floor(y);
    } else if (s.phase === 'FINALE' && e >= FINALE_S && $('g-card').hidden) {
      finaleCard();
    }
  }

  // --- input: phone and keyboard ---------------------------------------------
  link.on('join', (_, from) => {
    if (!s.controller || s.controller === from) s.controller = from;
    if (s.phase === 'LOBBY') renderLobby();
    sendState();
  });
  link.onPeer(({ id, up }) => {
    if (!up && id === s.controller) {
      s.controller = null;
      if (s.phase === 'LOBBY') renderLobby();
    }
  });
  const fromController = (from) => !s.controller || from === s.controller;
  link.on('pick', ({ bloc }, from) => { if (s.phase === 'LOBBY' && fromController(from)) pick(bloc); });
  link.on('start', (_, from) => { if (s.phase === 'INTRO' && fromController(from)) play(); });
  link.on('tap', ({ seq }, from) => {
    if (!fromController(from) || seq <= s.lastSeq) return;
    s.lastSeq = seq;
    tap();
  });
  link.on('choice', ({ action }, from) => {
    if (!fromController(from)) return;
    if (s.phase === 'RESULT' || s.phase === 'EMPTY' || s.phase === 'FINALE') {
      ({ next, retry: intro, skip: next, explore: exit })[action]?.();
    }
  });

  addEventListener('keydown', (e) => {
    if (s.phase === 'OFF' || e.repeat) return;
    if (e.code === 'Space' && s.phase === 'PLAY') { e.preventDefault(); tap(); }
    else if (e.code === 'Enter' && !$('g-card').hidden) { e.preventDefault(); $('g-card-actions').querySelector('button.primary')?.click(); }
    else if (e.code === 'Escape') exit();
  });

  $('start-play').addEventListener('click', lobby);
  $('start-explore').addEventListener('click', exit);
  $('lobby-back').addEventListener('click', exit);

  return { open, showFinale, update, get phase() { return s.phase; } };
}
