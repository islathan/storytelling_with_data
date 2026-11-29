// "Guess the Sky": five rounds, each showing the sky above Earth at a hidden year while
// that year's launches replay in a loop. The player places the year on a timeline whose
// bars show launches per year; points fall off with the distance. A daily puzzle (same
// years for everyone that day) gives a shareable result; practice runs are random.
//
// Phases: OFF -> START -> GUESS -> REVEAL -> RESULT -> ... -> SUMMARY.
// Keys: ←/→ year (Shift: 10 years), Enter lock in / next.
import { latLonToVec3 } from '../scene/globe.js';
import { createFilter } from '../data.js';
import { FLIGHT_S } from '../explore/playback.js';
import { drawHistogram } from '../lib/histogram.js';
import { colorizeBlocs, BLOC_COLORS } from '../lib/colors.js';
import { yearFacts } from '../facts.js';
import { ROUNDS, MAX_POINTS, roundScore, pickYears, daily, tile, rank, shareText } from './rules.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString('en-US');
const LOOP_S = 6; // one year of launches replays in this time
const PAUSE_S = 1.4; // then the sky holds before the year starts again
const REVEAL_S = 1.6;
const COUNT_S = 0.9;
const STORE = 'swd-daily';

const load = () => { try { return JSON.parse(localStorage.getItem(STORE)); } catch { return null; } };
const save = (v) => { try { localStorage.setItem(STORE, JSON.stringify(v)); } catch { /* storage blocked */ } };

export function createGame({ data, view, launches, playback, audio, toast }) {
  const { minYear, maxYear } = data;
  const N = maxYear - minYear + 1;
  const all = () => true;
  const s = { phase: 'OFF', mode: 'daily', years: [], round: 0, guesses: [], scores: [], guess: 1990, loopT0: 0, t0: 0, pts: 0 };
  const today = () => daily();
  const Y = () => s.years[s.round];

  // --- year picker: a custom slider so the handle lines up with the year bars ---------
  const track = $('g-track');
  drawHistogram($('g-hist'), data, { bands: false, opacity: 0.9 });
  const xOf = (y) => `${((y - minYear + 0.5) / N) * 100}%`;
  const yearAt = (clientX) => {
    const r = track.getBoundingClientRect();
    return Math.min(maxYear, Math.max(minYear, minYear + Math.floor(((clientX - r.left) / r.width) * N)));
  };
  function setGuess(y, sound = true) {
    if (s.phase !== 'GUESS') return;
    y = Math.min(maxYear, Math.max(minYear, y));
    if (y !== s.guess && sound) audio.tick();
    s.guess = y;
    renderGuess();
  }
  function renderGuess() {
    $('g-mark-guess').style.left = xOf(s.guess);
    $('g-guess').textContent = s.guess;
    track.setAttribute('aria-valuenow', s.guess);
  }
  track.setAttribute('aria-valuemin', minYear);
  track.setAttribute('aria-valuemax', maxYear);
  let dragging = false;
  track.addEventListener('pointerdown', (e) => {
    if (s.phase !== 'GUESS') return;
    dragging = true;
    track.setPointerCapture(e.pointerId);
    setGuess(yearAt(e.clientX));
  });
  track.addEventListener('pointermove', (e) => { if (dragging) setGuess(yearAt(e.clientX)); });
  track.addEventListener('pointerup', () => (dragging = false));
  track.addEventListener('pointercancel', () => (dragging = false));
  $('g-axis').innerHTML = [minYear, 1970, 1980, 1990, 2000, 2010, maxYear]
    .map((y) => `<span style="left:${xOf(y)}">${y}</span>`).join('');

  // --- screens -----------------------------------------------------------------
  const screens = ['g-start', 'g-play', 'g-result', 'g-summary'];
  const showOnly = (...ids) => screens.forEach((id) => ($(id).hidden = !ids.includes(id)));
  function setPhase(p) {
    s.phase = p;
    s.t0 = performance.now() / 1000;
    document.body.dataset.phase = p;
  }

  function showStart() {
    setPhase('START');
    playback.setTravelOverride(null);
    playback.seek(playback.end);
    view.setAutoRotate(true);
    view.flyTo(latLonToVec3(25, -30), { distance: 4.6, ms: 1600 });
    const d = today();
    const done = load();
    const played = done?.key === d.key;
    $('g-daily-label').textContent = `Daily sky #${d.number}`;
    $('g-play-daily').hidden = played;
    $('g-daily-done').hidden = !played;
    if (played) {
      $('g-daily-score').textContent = `${fmt(done.total)} / ${fmt(ROUNDS * MAX_POINTS)}`;
      $('g-daily-tiles').textContent = done.scores.map(tile).join('');
    }
    $('g-practice').classList.toggle('primary', played);
    showOnly('g-start');
  }

  function start(mode) {
    if (s.phase === 'OFF') return;
    const d = today();
    s.mode = mode;
    s.years = pickYears(mode === 'daily' ? d.seed : (Math.random() * 2 ** 32) >>> 0, minYear, maxYear);
    s.round = 0;
    s.guesses = [];
    s.scores = [];
    $('g-mode').textContent = mode === 'daily' ? `Daily sky #${d.number}` : 'Practice';
    nextRound();
  }

  function renderDots() {
    $('g-dots').innerHTML = s.years.map((_, i) => {
      const cls = i < s.scores.length ? `done t${s.scores[i] >= 800 ? 3 : s.scores[i] >= 400 ? 2 : 1}` : i === s.round ? 'now' : '';
      return `<i class="${cls}"></i>`;
    }).join('');
    $('g-total').textContent = fmt(s.scores.reduce((a, b) => a + b, 0));
  }

  function nextRound() {
    setPhase('GUESS');
    s.guess = Math.round((minYear + maxYear) / 2);
    $('g-mark-answer').hidden = true;
    $('g-span').hidden = true;
    track.classList.remove('locked');
    $('g-lock').disabled = false;
    $('g-round').textContent = `Round ${s.round + 1} of ${ROUNDS}`;
    renderGuess();
    renderDots();
    showOnly('g-play');
    // New sky: jump to January of the secret year, then let that year play.
    playback.setTravelOverride(FLIGHT_S / LOOP_S);
    playback.seek(Y());
    // The year's launches in time order, for the live counter and color mix.
    s.yearLaunches = [...data.order].filter((i) => data.launches.year[i] === Y());
    s.clueShown = -1;
    s.loopT0 = performance.now() / 1000;
    view.setAutoRotate(true);
    const lat = 15 + Math.random() * 30;
    view.flyTo(latLonToVec3(lat, Math.random() * 360 - 180), { distance: innerWidth < innerHeight ? 6.4 : 5.6, ms: 1500 });
    track.focus({ preventScroll: true });
  }

  function lock() {
    if (s.phase !== 'GUESS') return;
    s.guesses.push(s.guess);
    s.pts = roundScore(s.guess, Y());
    track.classList.add('locked');
    $('g-lock').disabled = true;
    $('g-mark-answer').hidden = false;
    $('g-span').hidden = false;
    audio.reveal();
    setPhase('REVEAL');
  }

  function showResult() {
    const y = Y();
    s.scores.push(s.pts);
    setPhase('RESULT');
    renderDots();
    const off = Math.abs(s.guesses.at(-1) - y);
    const f = yearFacts(data, y);
    $('g-res-eyebrow').textContent = `Round ${s.round + 1} of ${ROUNDS}`;
    $('g-res-off').textContent = off === 0 ? 'Exactly right!' : `${off} year${off === 1 ? '' : 's'} off · you said ${s.guesses.at(-1)}`;
    $('g-res-year').textContent = y;
    $('g-res-chapter').textContent = f.chapter;
    $('g-res-facts').innerHTML = [
      [fmt(f.total), f.total === 1 ? 'launch' : 'launches'],
      [`${f.topBlocShare}%`, colorizeBlocs(f.topBloc)],
      [fmt(f.failed), 'failed'],
      [fmt(f.crewed), 'crewed'],
    ].map(([b, label]) => `<li><b>${b}</b><span>${label}</span></li>`).join('');
    $('g-res-site').textContent = `Busiest launch site: ${f.topSite}`;
    $('g-res-notes').innerHTML = f.notes.map((t) => `<li>${colorizeBlocs(t)}</li>`).join('');
    $('g-next').textContent = s.round === ROUNDS - 1 ? 'See your score' : 'Next sky →';
    $('g-res-pts').textContent = '+0';
    $('g-result').dataset.tier = s.pts >= 800 ? 3 : s.pts >= 400 ? 2 : 1;
    (s.pts >= 400 ? audio.unlock : audio.miss)();
    showOnly('g-play', 'g-result');
    $('g-next').focus({ preventScroll: true });
  }

  function next() {
    if (s.phase !== 'RESULT') return;
    if (s.round < ROUNDS - 1) { s.round++; nextRound(); } else summary();
  }

  function summary() {
    setPhase('SUMMARY');
    playback.setTravelOverride(null);
    playback.seek(playback.end);
    view.flyTo(view.camera.position.clone(), { distance: 5.2, ms: 2400 });
    const total = s.scores.reduce((a, b) => a + b, 0);
    const d = today();
    if (s.mode === 'daily') save({ key: d.key, total, scores: s.scores, years: s.years, guesses: s.guesses });
    $('g-sum-eyebrow').textContent = s.mode === 'daily' ? `Daily sky #${d.number}` : 'Practice run';
    $('g-sum-total').textContent = fmt(total);
    $('g-sum-max').textContent = `/ ${fmt(ROUNDS * MAX_POINTS)}`;
    $('g-sum-rank').textContent = rank(total);
    $('g-sum-rows').innerHTML = s.years.map((y, i) => {
      const off = Math.abs(s.guesses[i] - y);
      return `<li><span class="tile">${tile(s.scores[i])}</span><b>${y}</b><span class="muted">you said ${s.guesses[i]}${off ? ` · ${off} off` : ' · exact'}</span><b class="pts">${fmt(s.scores[i])}</b></li>`;
    }).join('');
    $('g-sum-next').textContent = s.mode === 'daily' ? `A new sky every day. Next: #${d.number + 1}.` : '';
    s.share = shareText({ number: s.mode === 'daily' ? d.number : null, total, scores: s.scores, url: `${location.origin}${location.pathname}#play` });
    showOnly('g-summary');
    $('g-share').focus({ preventScroll: true });
  }

  async function share(text) {
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text);
      toast('Result copied. Paste it anywhere.');
    } catch (err) {
      if (err?.name !== 'AbortError') toast('Could not copy. Select the text and copy it yourself.');
    }
  }

  // Live clue: how many of the year's launches have fired so far, and who fired them.
  function renderClue() {
    const t = playback.timeY;
    let n = 0;
    while (n < s.yearLaunches.length && data.tY[s.yearLaunches[n]] <= t) n++;
    if (n === s.clueShown) return;
    s.clueShown = n;
    $('g-clue-n').textContent = fmt(n);
    const per = data.cats.bloc.map(() => 0);
    for (let k = 0; k < n; k++) per[data.launches.bloc[s.yearLaunches[k]]]++;
    $('g-clue-mix').innerHTML = per.map((c, b) => (c ? `<i style="width:${(100 * c) / n}%;background:${BLOC_COLORS[b]}"></i>` : '')).join('');
  }

  // --- frame update ------------------------------------------------------------
  function update(now) {
    if (s.phase === 'OFF' || s.phase === 'START' || s.phase === 'SUMMARY') return;
    // The secret year replays in a loop under every phase of a round.
    const e = now - s.loopT0;
    if (e < LOOP_S) playback.advanceTo(Y() + (e / LOOP_S) * 0.999, now, { filter: all });
    else if (e > LOOP_S + PAUSE_S) { playback.seek(Y()); s.loopT0 = now; }
    renderClue();

    const t = now - s.t0;
    if (s.phase === 'REVEAL') {
      const g = s.guesses.at(-1);
      const p = Math.min(1, t / REVEAL_S);
      const k = 1 - (1 - p) ** 3;
      const y = Math.round(g + (Y() - g) * k);
      $('g-mark-answer').style.left = xOf(g + (Y() - g) * k);
      $('g-guess').textContent = y;
      const lo = Math.min(g, g + (Y() - g) * k), hi = Math.max(g, g + (Y() - g) * k);
      $('g-span').style.left = `${((lo - minYear + 0.5) / N) * 100}%`;
      $('g-span').style.width = `${((hi - lo) / N) * 100}%`;
      if (p >= 1) showResult();
    } else if (s.phase === 'RESULT') {
      const p = Math.min(1, t / COUNT_S);
      $('g-res-pts').textContent = `+${fmt(Math.round(s.pts * (1 - (1 - p) ** 2)))}`;
    }
  }

  // --- input -------------------------------------------------------------------
  addEventListener('keydown', (e) => {
    if (s.phase === 'OFF' || e.target.closest('input, textarea, dialog')) return;
    if (s.phase === 'GUESS' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
      e.preventDefault();
      setGuess(s.guess + (e.code === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 10 : 1));
    } else if (e.code === 'Enter' && !e.repeat) {
      if (s.phase === 'GUESS') { e.preventDefault(); lock(); }
      else if (s.phase === 'RESULT') { e.preventDefault(); next(); }
    }
  });
  $('g-lock').addEventListener('click', lock);
  $('g-next').addEventListener('click', next);
  $('g-play-daily').addEventListener('click', () => start('daily'));
  $('g-practice').addEventListener('click', () => start('practice'));
  $('g-again').addEventListener('click', () => start('practice'));
  $('g-share').addEventListener('click', () => share(s.share));
  $('g-daily-share').addEventListener('click', () => {
    const d = load();
    share(shareText({ number: today().number, total: d.total, scores: d.scores, url: `${location.origin}${location.pathname}#play` }));
  });

  return {
    enter() {
      document.body.classList.add('mode-game');
      launches.setFilter(createFilter(data));
      playback.play(false);
      $('game').hidden = false;
      setPhase('START');
      showStart();
    },
    leave() {
      setPhase('OFF');
      delete document.body.dataset.phase;
      playback.setTravelOverride(null);
      $('game').hidden = true;
      document.body.classList.remove('mode-game');
    },
    update,
  };
}
