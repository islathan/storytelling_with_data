// "Draw the Space Race" (the Play mode): four rounds where the player draws what they
// think happened, then the globe replays history while the real line draws itself over
// theirs. Round 4 is the twist: the dataset's crewed launches contradict real history,
// so it isn't scored and the player "catches the data lying".
//
// Phases: OFF -> START -> DRAW -> REVEAL -> RESULT -> ... -> SUMMARY.
import { latLonToVec3 } from '../scene/globe.js';
import { createFilter, passesFilter } from '../data.js';
import { FLIGHT_S } from '../explore/playback.js';
import { buildRounds } from './rounds.js';
import { createChart, miniChart } from './chart.js';
import { accuracy, biggestMiss, rank, total, pct, shareText } from './rules.js';

const $ = (id) => document.getElementById(id);
const REVEAL_S = 7;
const COUNT_S = 1;
const BEST = 'swd-draw-best';

export function createDraw({ data, view, launches, playback, audio, toast }) {
  const rounds = buildRounds(data);
  const s = { phase: 'OFF', round: 0, scores: [], guesses: [], t0: 0, acc: 0 };
  const R = () => rounds[s.round];
  const startYear = data.minYear + 5; // first drawn year (rounds.js ANCHOR_YEARS)

  const chart = createChart($('d-chart'), data, {
    onDraw: (line) => syncReveal(line),
    onYear: () => audio.tick(),
  });

  function setPhase(p) {
    s.phase = p;
    s.t0 = performance.now() / 1000;
    document.body.dataset.phase = p;
  }
  const screens = ['d-start', 'd-play', 'd-summary'];
  const showOnly = (...ids) => screens.forEach((id) => ($(id).hidden = !ids.includes(id)));

  function syncReveal(line) {
    const btn = $('d-reveal');
    btn.disabled = !line.complete;
    btn.textContent = line.complete ? 'Show me what happened' : `Keep drawing to ${data.maxYear}`;
    $('d-clear').hidden = line.last < 0;
  }

  // --- start -------------------------------------------------------------------
  function showStart() {
    setPhase('START');
    launches.setFilter(createFilter(data));
    playback.setTravelOverride(null);
    playback.seek(playback.end);
    view.setAutoRotate(true);
    view.flyTo(latLonToVec3(25, 10), { distance: 4.8, ms: 1600 });
    let best = null;
    try { best = JSON.parse(localStorage.getItem(BEST)); } catch { /* storage blocked */ }
    $('d-best').hidden = !best;
    if (best) $('d-best').textContent = `Your best so far: ${pct(best)} right`;
    showOnly('d-start');
  }

  function start() {
    s.round = 0;
    s.scores = [];
    s.guesses = [];
    nextRound();
  }

  // --- rounds ------------------------------------------------------------------
  function renderDots() {
    $('d-dots').innerHTML = rounds.map((_, i) => {
      const sc = s.scores[i];
      const cls = i < s.scores.length ? (sc === null ? 'done twist' : `done t${sc >= 0.75 ? 3 : sc >= 0.5 ? 2 : 1}`) : i === s.round ? 'now' : '';
      return `<i class="${cls}"></i>`;
    }).join('');
  }

  function nextRound() {
    const r = R();
    setPhase('DRAW');
    $('d-round').textContent = `Round ${s.round + 1} of ${rounds.length}`;
    $('d-question').textContent = r.question;
    $('d-unit').textContent = r.unit;
    $('d-globe').textContent = `Globe: ${r.globe}`;
    $('d-actions').hidden = false;
    $('d-result').hidden = true;
    $('d-panel').classList.remove('twist');
    chart.setRound(r);
    chart.setEnabled(true);
    syncReveal(chart.line);
    renderDots();
    showOnly('d-play');
    // The sky as it was when the player takes over, filtered to this round's story.
    launches.setFilter(r.filter);
    playback.setTravelOverride(null);
    playback.seek(startYear);
    view.setAutoRotate(true);
    view.flyTo(latLonToVec3(30, [60, -60, 50, -95][s.round]), { distance: 4.6, ms: 1500 });
  }

  function reveal(skipped = false) {
    if (s.phase !== 'DRAW') return;
    if (!skipped && !chart.line.complete) return;
    chart.setEnabled(false);
    s.guesses[s.round] = skipped ? null : chart.line.values.slice();
    $('d-actions').hidden = true;
    audio.reveal();
    const span = data.maxYear + 1 - startYear;
    playback.setTravelOverride(FLIGHT_S * (span / REVEAL_S));
    playback.seek(startYear);
    setPhase('REVEAL');
  }

  function result() {
    const r = R();
    const guess = s.guesses[s.round];
    playback.setTravelOverride(null);
    playback.seek(playback.end);
    chart.setTruthUntil(data.years.length - 1);
    const acc = guess ? accuracy(guess, r.truth, chart.start, r.yMax) : 0;
    s.acc = r.twist ? null : guess ? acc : 0;
    if (guess) chart.showMiss(biggestMiss(guess, r.truth, chart.start));
    s.scores.push(r.twist ? null : s.acc);
    renderDots();
    setPhase('RESULT');

    const last = s.round === rounds.length - 1;
    $('d-next').textContent = last ? 'See your results' : 'Next round →';
    $('d-result').hidden = false;
    $('d-panel').classList.toggle('twist', !!r.twist);
    if (r.twist) {
      // How did the player's 1960s compare with the dataset's?
      const yrs = (lo, hi) => [lo - data.minYear, hi - data.minYear];
      const [a, b] = yrs(1962, 1969);
      const mean = (arr) => arr.slice(a, b + 1).reduce((x, v) => x + v, 0) / (b - a + 1);
      const beatData = guess && mean(guess) < mean(r.truth) * 0.6;
      $('d-pct').textContent = '🕵️';
      $('d-verdict').textContent = 'Plot twist: the data is wrong';
      $('d-insight').innerHTML = `${r.insight} Real history counts only <b>a few dozen</b> crewed launches in the whole 1960s, and far more people fly today. `
        + (beatData
          ? 'You drew it lower than the dataset, so <b>your intuition beat the data</b>.'
          : guess ? 'You trusted the data, and that is exactly how bad numbers spread.' : 'The dataset is partly synthetic, and here it shows.')
        + ' <span class="muted">Like spinach\'s famous iron content, a wrong number repeated often enough starts to feel like knowledge. This round doesn\'t count.</span>';
      audio.unlock();
    } else {
      $('d-pct').textContent = guess ? '0%' : '–';
      $('d-verdict').textContent = !guess ? 'Skipped' : acc >= 0.85 ? 'Spot on!' : acc >= 0.7 ? 'Pretty close' : acc >= 0.5 ? 'Not bad' : 'The data surprised you';
      $('d-insight').textContent = r.insight;
      (guess && acc >= 0.6 ? audio.unlock : audio.miss)();
    }
    $('d-next').focus({ preventScroll: true });
  }

  function next() {
    if (s.phase !== 'RESULT') return;
    if (s.round < rounds.length - 1) { s.round++; nextRound(); } else summary();
  }

  // --- summary -------------------------------------------------------------------
  function summary() {
    setPhase('SUMMARY');
    launches.setFilter(createFilter(data));
    playback.seek(playback.end);
    view.flyTo(view.camera.position.clone(), { distance: 5.4, ms: 2200 });
    const t = total(s.scores);
    let best = 0;
    try { best = JSON.parse(localStorage.getItem(BEST)) || 0; } catch { /* storage blocked */ }
    if (t > best) try { localStorage.setItem(BEST, JSON.stringify(t)); } catch { /* storage blocked */ }
    $('d-sum-total').textContent = pct(t);
    $('d-sum-rank').textContent = rank(t);
    $('d-sum-best').textContent = t > best && best ? `New personal best (was ${pct(best)})` : best ? `Your best: ${pct(Math.max(best, t))}` : '';
    $('d-sum-rounds').innerHTML = rounds.map((r, i) => `
      <li class="${r.twist ? 'twist' : ''}">
        ${miniChart(r, s.guesses[i], chart.start)}
        <span class="label">${r.short}</span>
        <b>${r.twist ? '🕵️ data lied' : s.guesses[i] ? pct(s.scores[i]) : 'skipped'}</b>
      </li>`).join('');
    showOnly('d-summary');
    $('d-share').focus({ preventScroll: true });
  }

  const url = () => `${location.origin}${location.pathname}#play`;

  /** Renders the result as a 1200×630 PNG for sharing (fonts are the page's own). */
  async function shareImage() {
    const c = document.createElement('canvas');
    c.width = 1200;
    c.height = 630;
    const g = c.getContext('2d');
    const bg = g.createRadialGradient(900, 120, 50, 700, 300, 900);
    bg.addColorStop(0, '#16264d');
    bg.addColorStop(1, '#02040a');
    g.fillStyle = bg;
    g.fillRect(0, 0, 1200, 630);
    for (let k = 0; k < 220; k++) { // stars
      g.fillStyle = `rgba(255,255,255,${Math.random() * 0.5})`;
      g.fillRect(Math.random() * 1200, Math.random() * 630, 1.5, 1.5);
    }
    g.fillStyle = '#8d9bbb';
    g.font = '600 20px "Inter Variable", sans-serif';
    g.fillText('ORBIT OF HISTORY · DRAW THE SPACE RACE', 60, 74);
    g.fillStyle = '#ffffff';
    g.font = '600 96px "Space Grotesk Variable", sans-serif';
    g.fillText(pct(total(s.scores)), 60, 190);
    g.font = '500 34px "Space Grotesk Variable", sans-serif';
    g.fillStyle = '#ffd27a';
    g.fillText(rank(total(s.scores)), 60, 240);
    g.fillStyle = '#c3cee8';
    g.font = '400 24px "Inter Variable", sans-serif';
    g.fillText('…and I caught the dataset lying.', 60, 285);
    // four mini charts
    rounds.forEach((r, i) => {
      const x0 = 60 + (i % 2) * 560, y0 = 330 + Math.floor(i / 2) * 140, w = 520, h = 100;
      const ix = x0 + 12, iw = w - 24, iy = y0 + 40, ih = h - 50; // plot area below the label
      const N = r.truth.length;
      const px = (k) => ix + (k / (N - 1)) * iw;
      const py = (v) => iy + ih - (Math.min(v, r.yMax) / r.yMax) * ih;
      g.strokeStyle = 'rgba(255,255,255,0.08)';
      g.strokeRect(x0, y0, w, h);
      g.lineWidth = 3;
      g.strokeStyle = '#ffb36b';
      g.beginPath();
      r.truth.forEach((v, k) => (k ? g.lineTo(px(k), py(v)) : g.moveTo(px(k), py(v))));
      g.stroke();
      const guess = s.guesses[i];
      if (guess) {
        g.strokeStyle = '#ffffff';
        g.beginPath();
        g.moveTo(px(chart.start - 1), py(r.truth[chart.start - 1]));
        for (let k = chart.start; k < N; k++) if (guess[k] !== null) g.lineTo(px(k), py(guess[k]));
        g.stroke();
      }
      g.fillStyle = '#e9eefb';
      g.font = '600 18px "Inter Variable", sans-serif';
      g.fillText(`${r.short}  ${r.twist ? '🕵️ data lied' : guess ? pct(s.scores[i]) : 'skipped'}`, x0 + 10, y0 + 26);
    });
    g.fillStyle = '#8d9bbb';
    g.font = '400 18px "Inter Variable", sans-serif';
    g.fillText('white: my guess   orange: the data', 60, 612);
    g.textAlign = 'right';
    g.fillText(url().replace(/^https?:\/\//, ''), 1140, 612);
    return new Promise((resolve) => c.toBlob(resolve, 'image/png'));
  }

  async function share() {
    const text = shareText({ rounds, scores: s.scores, url: url() });
    try {
      const blob = await shareImage();
      const file = new File([blob], 'draw-the-space-race.png', { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ text, files: [file] });
        return;
      }
      await navigator.clipboard.writeText(text);
      toast('Result copied. Paste it anywhere.');
    } catch (err) {
      if (err?.name !== 'AbortError') toast('Could not share. Try "Save image".');
    }
  }

  async function saveImage() {
    const blob = await shareImage();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'draw-the-space-race.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // --- frame update ------------------------------------------------------------------
  function update(now) {
    const t = now - s.t0;
    if (s.phase === 'REVEAL') {
      const p = Math.min(1, t / REVEAL_S);
      const year = startYear + p * (data.maxYear + 0.999 - startYear);
      const f = R().filter;
      playback.advanceTo(year, now, { filter: (i) => passesFilter(data, f, i) });
      chart.setTruthUntil(year - data.minYear);
      if (p >= 1) result();
    } else if (s.phase === 'RESULT' && s.acc !== null && s.guesses[s.round]) {
      const p = Math.min(1, t / COUNT_S);
      $('d-pct').textContent = pct(s.acc * (1 - (1 - p) ** 3));
    }
  }

  // --- input ---------------------------------------------------------------------
  $('d-start-btn').addEventListener('click', start);
  $('d-reveal').addEventListener('click', () => reveal());
  $('d-skip').addEventListener('click', () => reveal(true));
  $('d-clear').addEventListener('click', () => chart.clear());
  $('d-next').addEventListener('click', next);
  $('d-again').addEventListener('click', start);
  $('d-share').addEventListener('click', share);
  $('d-save').addEventListener('click', saveImage);
  addEventListener('keydown', (e) => {
    if (s.phase === 'OFF' || e.repeat || e.target.closest('input, textarea, dialog')) return;
    if (e.code !== 'Enter' || e.target.closest('button, a')) return;
    if (s.phase === 'DRAW' && chart.line.complete) { e.preventDefault(); reveal(); }
    else if (s.phase === 'RESULT') { e.preventDefault(); next(); }
  });

  return {
    enter() {
      document.body.classList.add('mode-draw');
      $('draw').hidden = false;
      playback.play(false);
      view.setShift(0, 0.22);
      showStart();
    },
    leave() {
      setPhase('OFF');
      delete document.body.dataset.phase;
      playback.setTravelOverride(null);
      launches.setFilter(createFilter(data));
      view.setShift(0, 0);
      $('draw').hidden = true;
      document.body.classList.remove('mode-draw');
    },
    update,
    shareImage, // exposed for scripted checks
  };
}
