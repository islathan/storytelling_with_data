// Game mode: a Higher/Lower story quiz in 10 rounds (PLAN.md "Game").
// Each round shows a known card and a hidden one (or asks for a year); the globe
// then reveals the answer with the real launches.
//
// Phases: START -> LOBBY -> QUESTION -> REVEAL -> RESULT -> ... -> SUMMARY -> FINALE -> explore.
// Driven by the phone (src/phone/phone.js via src/net/link.js) or by the big screen
// alone: ↑/H higher, ↓/L lower, ←/→ year, Enter lock in / next, Esc explore.
import { latLonToVec3, R } from '../scene/globe.js';
import { createFilter } from '../data.js';
import { BLOC_COLORS } from '../lib/colors.js';
import { FLIGHT_S } from '../explore/playback.js';
import { HL_POINTS, hlCorrect, yearPoints, yearCorrect, newScore, applyAnswer } from './rules.js';
import { createGrid } from './grid.js';
import QRCode from 'qrcode';

const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString('en-US');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const REVEAL_S = 6;
const FINALE_S = 4;

export function createGame({ data, view, launches, playback, link, audio, onExit }) {
  const { launches: L, levels, cats, quiz } = data;
  const grid = createGrid($('g-grid'), data);
  const s = {
    phase: 'OFF',
    round: 0,
    yearGuess: 0,
    guess: null, // 'higher' | 'lower' | year
    score: newScore(),
    history: quiz.map(() => null), // true / false per round
    result: null,
    controller: null, // phone id that plays
    t0: 0,
    reveal: null, // per-round reveal data
  };
  const now = () => performance.now() / 1000;
  const q = () => quiz[s.round];

  // --- launch matching for the reveal ------------------------------------------
  const matches = (m, i) =>
    L.year[i] >= m.from && L.year[i] <= m.to &&
    (!m.blocs || m.blocs.includes(L.bloc[i])) &&
    (!m.sites || m.sites.includes(L.site[i])) &&
    (m.crewed === null || L.crewed[i] === m.crewed);

  function revealData(round) {
    const m = round.hidden.match;
    const times = [];
    const failed = [];
    for (const i of data.order) {
      if (!matches(m, i)) continue;
      times.push(data.tY[i]);
      failed.push(1 - L.success[i]);
    }
    return { match: m, times, failed };
  }
  const countUntil = (arr, y) => { let lo = 0, hi = arr.length; while (lo < hi) { const k = (lo + hi) >> 1; if (arr[k] <= y) lo = k + 1; else hi = k; } return lo; };

  // --- UI helpers ------------------------------------------------------------------
  const show = (el, on) => ($(el).hidden = !on);
  function card({ eyebrow = '', title, body = '', actions = [] }) {
    $('g-card-eyebrow').textContent = eyebrow;
    $('g-card-title').textContent = title;
    $('g-card-body').innerHTML = body;
    const box = $('g-card-actions');
    box.innerHTML = '';
    actions.forEach(([label, fn], i) => {
      const b = document.createElement('button');
      b.textContent = label;
      if (i === 0) b.classList.add('primary');
      b.addEventListener('click', fn);
      box.append(b);
    });
    show('g-card', true);
  }
  const hideCard = () => show('g-card', false);
  const chapterTitle = (c) => `Chapter ${c + 1} · ${levels[c].title} (${levels[c].from}–${levels[c].to})`;

  function renderProgress() {
    $('g-progress').innerHTML = quiz.map((r, i) => {
      const cls = s.history[i] === true ? 'ok' : s.history[i] === false ? 'bad' : i === s.round && s.phase !== 'SUMMARY' ? 'now' : '';
      const gap = i > 0 && quiz[i - 1].chapter !== r.chapter ? ' gap' : '';
      return `<i class="${cls}${gap}" title="${esc(levels[r.chapter].title)}"></i>`;
    }).join('');
    $('g-score').textContent = `${fmt(s.score.score)} points` + (s.score.streak > 1 ? ` · streak ${s.score.streak}` : '');
  }

  function setPhase(p) {
    s.phase = p;
    s.t0 = now();
    document.body.dataset.phase = p;
    sendState();
  }

  function sendState() {
    const screen = {
      OFF: 'explore', START: 'wait', LOBBY: 'ready', QUESTION: q()?.type === 'year' ? 'question-year' : 'question-hl',
      REVEAL: 'reveal', RESULT: 'result', SUMMARY: 'summary', FINALE: 'finale',
    }[s.phase];
    const r = q();
    link.send('state', {
      screen,
      controller: s.controller,
      round: r && s.phase !== 'OFF' ? {
        index: s.round,
        total: quiz.length,
        chapter: chapterTitle(r.chapter),
        type: r.type,
        prompt: r.prompt,
        known: r.type === 'hl' ? { label: r.known.label, display: r.known.display } : null,
        hiddenLabel: r.type === 'hl' ? r.hidden.label : null,
        from: r.from,
        to: r.to,
      } : null,
      result: s.phase === 'RESULT' ? s.result : null,
      score: s.score,
      total: quiz.length,
    });
  }

  // --- phases --------------------------------------------------------------------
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
      $('qr-box').innerHTML = '<p class="muted">Phone play needs <code>npm run dev</code>. Start here and use the keyboard: ↑/↓ for higher/lower, ←/→ for years, Enter to continue.</p>';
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
      ? 'Phone connected. Press Start on the phone (or here).'
      : 'Scan the code with your phone, or start here and play with the keyboard.';
  }

  function startRun() {
    if (s.phase !== 'LOBBY' && s.phase !== 'FINALE' && s.phase !== 'SUMMARY') return;
    document.activeElement?.blur();
    s.round = 0;
    s.score = newScore();
    s.history = quiz.map(() => null);
    launches.setFilter(createFilter(data));
    playback.play(false);
    show('lobby', false);
    show('g-grid', false);
    show('g-hud', true);
    hideCard();
    question();
  }

  /**
   * Every round moves the camera to the launches it is about (`focus` from prep-data):
   * close in when they cluster in one region, farther out when they are spread, and a
   * fixed overview when they come from all over the world. The caption names the
   * busiest site, so e.g. a view of Kourou (French Guiana) for Europe explains itself.
   */
  function flyToFocus(f) {
    const spread = f.strength < 0.5;
    const target = spread ? latLonToVec3(35, 20, R) : latLonToVec3(f.lat, f.lon, R);
    const distance = spread ? 4.4 : f.strength > 0.85 ? 3.0 : 3.8;
    view.flyTo(target, { distance, ms: 1400 });
    const site = data.sites[f.site];
    $('g-focus').textContent = spread
      ? 'Launch sites all over the world'
      : `Busiest launch site: ${site.name} (${site.country})`;
  }

  function question() {
    const r = q();
    s.guess = null;
    hideCard();
    $('g-chapter').textContent = chapterTitle(r.chapter);
    $('g-prompt').textContent = r.prompt;
    $('g-round').textContent = `Round ${s.round + 1} of ${quiz.length}`;
    show('q-hl-area', r.type === 'hl');
    show('q-year-area', r.type === 'year');
    show('q-chart', false);
    if (r.type === 'hl') {
      $('q-known-label').textContent = r.known.label;
      $('q-known-value').textContent = r.known.display;
      $('q-hidden-label').textContent = r.hidden.label;
      $('q-hidden-value').textContent = '?';
      $('q-guess-tag').textContent = '';
      $('q-bar').hidden = true;
      $('q-hidden-card').className = 'q-card';
      show('q-hl-buttons', true);
      playback.seek(r.hidden.match.from);
      $('g-year').textContent = r.hidden.match.from === r.hidden.match.to ? r.hidden.match.from : `${r.hidden.match.from}–${r.hidden.match.to}`;
    } else {
      s.yearGuess = Math.round((r.from + r.to) / 2);
      $('q-year-range').textContent = `Pick a year between ${r.from} and ${r.to}`;
      renderYearGuess();
      show('q-year-buttons', true);
      playback.seek(r.from);
      $('g-year').textContent = `${r.from}–${r.to}`;
    }
    flyToFocus(r.focus);
    renderProgress();
    setPhase('QUESTION');
  }

  function renderYearGuess() { $('q-year-value').textContent = s.yearGuess; }
  function nudgeYear(d) {
    const r = q();
    if (s.phase !== 'QUESTION' || r.type !== 'year') return;
    s.yearGuess = Math.min(r.to, Math.max(r.from, s.yearGuess + d));
    renderYearGuess();
  }

  function answer(guess) {
    const r = q();
    if (s.phase !== 'QUESTION') return;
    if (r.type === 'hl' && guess !== 'higher' && guess !== 'lower') return;
    if (r.type === 'year') {
      const y = Number(guess);
      if (!Number.isFinite(y)) return;
      s.yearGuess = Math.min(r.to, Math.max(r.from, Math.round(y)));
      renderYearGuess();
      guess = s.yearGuess;
    }
    s.guess = guess;
    show('q-hl-buttons', false);
    show('q-year-buttons', false);
    reveal();
  }

  function reveal() {
    const r = q();
    audio.reveal();
    if (r.type === 'hl') {
      s.reveal = revealData(r);
      const span = r.hidden.match.to - r.hidden.match.from + 1;
      playback.seek(r.hidden.match.from);
      playback.setTravelOverride(FLIGHT_S * (span / REVEAL_S));
      $('q-guess-tag').textContent = `Your guess: ${s.guess}`;
      $('q-bar').hidden = false;
      const max = Math.max(r.known.value, r.hidden.value) * 1.12;
      $('q-bar-mark').style.left = `${(r.known.value / max) * 100}%`;
      $('q-bar-fill').style.width = '0%';
      s.reveal.max = max;
      s.reveal.travel = FLIGHT_S * (span / REVEAL_S);
    } else {
      s.reveal = { lastYear: null };
      playback.seek(r.from);
      playback.setTravelOverride(FLIGHT_S * ((r.answer - r.from + 1) / REVEAL_S));
      $('q-year-value').textContent = `You: ${s.guess}`;
      show('q-chart', true);
    }
    setPhase('REVEAL');
  }

  function hiddenValueAt(y) {
    const { times, failed } = s.reveal;
    const n = countUntil(times, y);
    if (q().hidden.metric !== 'failRate') return { value: n, display: fmt(n) };
    let f = 0;
    for (let k = 0; k < n; k++) f += failed[k];
    const v = n ? f / n : 0;
    return { value: v, display: `${Math.round(v * 100)}%` };
  }

  function drawChart(upTo) {
    const r = q();
    const { years, a, b } = r.series;
    const W = 340, H = 120, pad = 6, base = H - 16;
    const max = Math.max(...a, ...(b ?? [0]));
    const bw = (W - 2 * pad) / years.length;
    const x = (i) => pad + i * bw;
    const yv = (v) => base - (v / max) * (base - 22);
    let out = '';
    years.forEach((yr, i) => {
      if (yr > upTo) return;
      if (b) {
        out += `<rect x="${x(i) + 1}" y="${yv(a[i])}" width="${bw / 2 - 1}" height="${base - yv(a[i])}" fill="${BLOC_COLORS[2]}"/>`;
        out += `<rect x="${x(i) + bw / 2}" y="${yv(b[i])}" width="${bw / 2 - 1}" height="${base - yv(b[i])}" fill="${BLOC_COLORS[0]}"/>`;
      } else {
        out += `<rect x="${x(i) + 1}" y="${yv(a[i])}" width="${bw - 2}" height="${base - yv(a[i])}" fill="#74c0fc"/>`;
      }
    });
    const mark = (yr, cls, label) => {
      const cx = x(years.indexOf(yr)) + bw / 2;
      return `<line class="${cls}" x1="${cx}" x2="${cx}" y1="14" y2="${base}"/><text class="${cls}" x="${cx}" y="10" text-anchor="middle">${label}</text>`;
    };
    if (upTo >= r.answer && r.answer !== s.guess) out += mark(r.answer, 'answer', `${r.answer}`);
    out += mark(s.guess, upTo >= r.answer && r.answer === s.guess ? 'answer' : 'guess', `you: ${s.guess}`);
    out += `<text class="axis" x="${pad}" y="${H - 3}">${years[0]}</text><text class="axis" x="${W - pad}" y="${H - 3}" text-anchor="end">${years.at(-1)}</text>`;
    if (b) out += `<text class="axis" x="${W / 2}" y="${H - 3}" text-anchor="middle"><tspan fill="${BLOC_COLORS[2]}">■</tspan> ${esc(r.series.aLabel)}   <tspan fill="${BLOC_COLORS[0]}">■</tspan> ${esc(r.series.bLabel)}</text>`;
    $('q-chart').innerHTML = out;
  }

  function result() {
    const r = q();
    playback.setTravelOverride(null);
    let correct, points, title, numbers;
    if (r.type === 'hl') {
      playback.seek(r.hidden.match.to + 0.999);
      correct = hlCorrect(r.known.value, r.hidden.value, s.guess);
      points = correct ? HL_POINTS : 0;
      title = correct ? 'Correct!' : 'Wrong';
      $('q-hidden-value').textContent = r.hidden.display;
      $('q-bar-fill').style.width = `${(r.hidden.value / s.reveal.max) * 100}%`;
      $('q-hidden-card').className = `q-card ${correct ? 'ok' : 'bad'}`;
      numbers = `${esc(r.hidden.label)}: <b>${esc(r.hidden.display)}</b>, ${r.answer} than ${esc(r.known.label)} (${esc(r.known.display)}).`;
    } else {
      playback.seek(r.answer + 0.999);
      drawChart(r.to);
      correct = yearCorrect(s.guess, r.answer);
      points = yearPoints(s.guess, r.answer);
      const off = Math.abs(s.guess - r.answer);
      title = off === 0 ? 'Spot on!' : correct ? 'So close!' : `Off by ${off} years`;
      numbers = `The answer is <b>${r.answer}</b>. You said ${s.guess}.`;
    }
    const { state, gained } = applyAnswer(s.score, correct, points);
    s.score = state;
    s.history[s.round] = correct;
    (correct ? audio.unlock : audio.miss)();
    const last = s.round === quiz.length - 1;
    s.result = { correct, title, gained, insight: r.insight, numbers: numbers.replace(/<[^>]+>/g, ''), last };
    renderProgress();
    card({
      eyebrow: `Round ${s.round + 1} of ${quiz.length}`,
      title,
      body: `<p>${numbers}</p>
        <p class="gain">+${gained} points${s.score.streak > 1 ? ` · streak ${s.score.streak}` : ''}</p>
        <p>${esc(r.insight)}</p>`,
      actions: [[last ? 'See your score' : 'Next round', next], ['Explore', exit]],
    });
    setPhase('RESULT');
  }

  function next() {
    if (s.phase === 'RESULT') {
      if (s.round < quiz.length - 1) { s.round++; question(); } else summary();
    } else if (s.phase === 'SUMMARY') {
      finale();
    }
  }

  function summary() {
    show('q-hl-area', false);
    show('q-year-area', false);
    show('q-chart', false);
    $('g-prompt').textContent = 'Your result';
    $('g-focus').textContent = '';
    $('g-chapter').textContent = '';
    $('g-round').textContent = '';
    const { correct, score, best } = s.score;
    const verdict = correct >= 9 ? 'Space historian!' : correct >= 6 ? 'Mission control material.' : correct >= 3 ? 'Liftoff, at least.' : 'Scrubbed launch.';
    setPhase('SUMMARY');
    renderProgress();
    card({
      eyebrow: 'Game over',
      title: `${correct} / ${quiz.length} correct`,
      body: `<div class="score">
          <div><span>Points</span><b>${fmt(score)}</b></div>
          <div><span>Correct</span><b>${correct}/${quiz.length}</b></div>
          <div><span>Best streak</span><b>${best}</b></div>
        </div><p>${verdict}</p>`,
      actions: [['To the finale', finale], ['Play again', startRun]],
    });
  }

  /** Finale without playing first (the "Finale" button in explore mode). */
  function showFinale() {
    document.body.classList.add('mode-game');
    show('game', true);
    show('start', false);
    show('lobby', false);
    show('g-hud', true);
    show('q-hl-area', false);
    show('q-year-area', false);
    show('q-chart', false);
    $('g-progress').innerHTML = '';
    $('g-score').textContent = '';
    finale();
  }

  function finale() {
    hideCard();
    playback.setTravelOverride(null);
    playback.seek(playback.end);
    view.flyTo(view.camera.position.clone(), { distance: 6, ms: FINALE_S * 1000 });
    $('g-chapter').textContent = '';
    $('g-round').textContent = '';
    $('g-prompt').textContent = 'Orbit of History';
    $('g-focus').textContent = '';
    $('g-year').textContent = `${data.minYear}–${data.maxYear}`;
    show('g-grid', true);
    grid.render({ unlocked: cats.bloc.map(() => levels.map(() => true)), bloc: -1, level: -1, revealAll: true });
    setPhase('FINALE');
  }

  function finaleCard() {
    const caveats = [
      'The dataset is partly synthetic: there is a crewed "Juno I" launch in 1988, and Sputnik\'s fuel is listed as LOX/LH2.',
      'It has more crewed launches in the 1960s than in 2010–2024, which real history contradicts.',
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

  // --- frame update ------------------------------------------------------------------
  function update(t) {
    const e = t - s.t0;
    if (s.phase === 'REVEAL') {
      const r = q();
      const p = Math.min(1, e / REVEAL_S);
      if (r.type === 'hl') {
        const m = r.hidden.match;
        const y = m.from + p * (m.to - m.from + 0.999);
        playback.advanceTo(y, t, { filter: (i) => matches(m, i) });
        // The counter follows the rockets' arrival, so it lags the time by the flight time.
        const v = hiddenValueAt(y - s.reveal.travel);
        $('q-hidden-value').textContent = v.display;
        $('q-bar-fill').style.width = `${Math.min(100, (v.value / s.reveal.max) * 100)}%`;
        $('g-year').textContent = Math.floor(y);
      } else {
        const y = r.from + p * (r.answer - r.from + 0.999);
        playback.advanceTo(y, t);
        const yr = Math.floor(y);
        if (yr !== s.reveal.lastYear) { s.reveal.lastYear = yr; audio.tick(); drawChart(yr); }
        $('g-year').textContent = yr;
      }
      if (e >= REVEAL_S + FLIGHT_S) result();
    } else if (s.phase === 'FINALE' && e >= FINALE_S && $('g-card').hidden) {
      finaleCard();
    }
  }

  // --- input: phone and keyboard ---------------------------------------------------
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
  link.on('start', (_, from) => { if (fromController(from)) startRun(); });
  link.on('answer', ({ guess, year }, from) => { if (fromController(from)) answer(year ?? guess); });
  link.on('choice', ({ action }, from) => {
    if (!fromController(from)) return;
    if (action === 'next') next();
    else if (action === 'again') startRun();
    else if (action === 'explore' && s.phase !== 'OFF') exit();
  });

  addEventListener('keydown', (e) => {
    if (s.phase === 'OFF' || (e.repeat && !e.code.startsWith('Arrow'))) return;
    const key = e.code;
    if (s.phase === 'QUESTION' && q().type === 'hl') {
      if (key === 'ArrowUp' || key === 'KeyH') { e.preventDefault(); answer('higher'); return; }
      if (key === 'ArrowDown' || key === 'KeyL') { e.preventDefault(); answer('lower'); return; }
    }
    if (s.phase === 'QUESTION' && q().type === 'year') {
      if (key === 'ArrowLeft') { e.preventDefault(); nudgeYear(-1); return; }
      if (key === 'ArrowRight') { e.preventDefault(); nudgeYear(1); return; }
      if (key === 'Enter') { e.preventDefault(); answer(s.yearGuess); return; }
    }
    if (key === 'Enter' && s.phase === 'LOBBY') { e.preventDefault(); startRun(); return; }
    if (key === 'Enter' && !$('g-card').hidden) { e.preventDefault(); $('g-card-actions').querySelector('button.primary')?.click(); return; }
    if (key === 'Escape') exit();
  });

  $('start-play').addEventListener('click', lobby);
  $('start-explore').addEventListener('click', exit);
  $('lobby-start').addEventListener('click', startRun);
  $('lobby-back').addEventListener('click', exit);
  $('q-higher').addEventListener('click', () => answer('higher'));
  $('q-lower').addEventListener('click', () => answer('lower'));
  $('q-minus').addEventListener('click', () => nudgeYear(-1));
  $('q-plus').addEventListener('click', () => nudgeYear(1));
  $('q-lock').addEventListener('click', () => answer(s.yearGuess));

  return { open, showFinale, update, get phase() { return s.phase; } };
}
