// "Draw the Space Race" (the Play mode): four rounds where the player draws what they
// think happened, then the globe replays history while the real line draws itself over
// theirs. "Play together" (together.js) moves the drawing to phones: the big screen shows
// the question, who has locked in, everyone's lines at the reveal and a leaderboard.
//
// Phases: OFF -> START (-> LOBBY) -> DRAW -> REVEAL -> RESULT -> ... -> SUMMARY.
import { latLonToVec3 } from '../scene/globe.js';
import { createFilter, passesFilter } from '../data.js';
import { FLIGHT_S } from '../explore/playback.js';
import { buildRounds } from './rounds.js';
import { createChart, miniChart } from './chart.js';
import { accuracy, biggestMiss, rank, total, pct, shareText, ANCHOR_YEARS } from './rules.js';
import { createTogether } from './together.js';

const $ = (id) => document.getElementById(id);
const REVEAL_S = 7;
const COUNT_S = 1;
const BEST = 'swd-draw-best';
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function createDraw({ data, view, launches, playback, audio, toast, link }) {
  const rounds = buildRounds(data);
  const s = { phase: 'OFF', round: 0, scores: [], guesses: [], t0: 0, acc: 0, team: false };
  const R = () => rounds[s.round];
  const startYear = data.minYear + ANCHOR_YEARS; // first drawn year
  const team = createTogether({
    link,
    onChange: () => { if (s.phase === 'LOBBY') team.renderLobby(); if (s.phase === 'DRAW' && s.team) renderTeam(); },
    onAllLocked: () => { if (s.team && s.phase === 'DRAW') reveal(); },
  });

  const chart = createChart($('d-chart'), data, {
    onDraw: (line) => syncReveal(line),
    onYear: () => audio.tick(),
  });

  function setPhase(p) {
    s.phase = p;
    s.t0 = performance.now() / 1000;
    document.body.dataset.phase = p;
  }
  const screens = ['d-start', 'd-lobby', 'd-play', 'd-summary'];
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

  function openLobby() {
    setPhase('LOBBY');
    showOnly('d-lobby');
    if (!team.available) {
      $('t-box').innerHTML = '<p class="lead">Play together needs the local dev server: run <code>npm run dev</code> on this computer, then open this page from there.</p>';
      $('t-start').hidden = true;
      return;
    }
    team.openLobby();
    $('t-start').focus({ preventScroll: true });
  }

  function startTogether() {
    if (!team.online.length) return;
    s.team = true;
    team.restart();
    begin();
  }

  function start() {
    if (s.team) team.stop();
    s.team = false;
    begin();
  }

  function begin() {
    s.round = 0;
    s.scores = [];
    s.guesses = [];
    nextRound();
  }

  // --- rounds ------------------------------------------------------------------
  function renderDots() {
    $('d-dots').innerHTML = rounds.map((_, i) => {
      const sc = s.scores[i];
      const cls = i < s.scores.length ? (sc === null ? 'done' : `done t${sc >= 0.75 ? 3 : sc >= 0.5 ? 2 : 1}`) : i === s.round ? 'now' : '';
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
    $('d-result').hidden = true;
    chart.setRound(r);
    $('d-actions').hidden = s.team;
    $('d-team').hidden = !s.team;
    $('d-panel').classList.toggle('team-mode', s.team);
    chart.setEnabled(!s.team);
    chart.setHint(s.team ? 'Draw your guess on your phone' : null);
    if (s.team) { team.startRound(s.round, r, rounds.length, ANCHOR_YEARS, [data.minYear, data.maxYear]); renderTeam(); } else syncReveal(chart.line);
    renderDots();
    showOnly('d-play');
    // The sky as it was when the player takes over, filtered to this round's story.
    launches.setFilter(r.filter);
    playback.setTravelOverride(null);
    playback.seek(startYear);
    view.setAutoRotate(true);
    view.flyTo(latLonToVec3(30, [60, -60, 50, -95][s.round]), { distance: 4.6, ms: 1500 });
  }

  // Who has locked in (together mode).
  function renderTeam() {
    $('d-team-list').innerHTML = team.online.map((p) =>
      `<li class="${p.line ? 'done' : ''}"><i style="background:${p.color}"></i>${esc(p.name)} <span>${p.line ? 'locked in' : 'drawing…'}</span></li>`).join('');
    const n = team.lockedCount;
    $('d-team-reveal').disabled = !n;
    $('d-team-reveal').textContent = n ? `Reveal now (${n}/${team.online.length})` : 'Waiting for lines';
  }

  function reveal(skipped = false) {
    if (s.phase !== 'DRAW') return;
    if (s.team) {
      if (!team.lockedCount) return;
      chart.setOthers(team.lines());
      chart.setHint(null);
      s.guesses[s.round] = null;
      $('d-team').hidden = true;
      team.reveal();
    } else if (!skipped && !chart.line.complete) return;
    chart.setEnabled(false);
    if (!s.team) s.guesses[s.round] = skipped ? null : chart.line.values.slice();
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
    const last = s.round === rounds.length - 1;
    $('d-next').textContent = last ? (s.team ? 'Final ranking' : 'See your results') : 'Next round →';
    $('d-result').hidden = false;
    $('d-insight').textContent = r.insight;
    $('d-board').hidden = !s.team;
    if (s.team) {
      const board = team.score(r, chart.start);
      s.acc = board[0]?.acc ?? 0;
      s.scores.push(s.acc);
      $('d-pct').textContent = '0%';
      $('d-verdict').textContent = board[0] ? `${board[0].name} wins the round` : '';
      $('d-board').innerHTML = board.map((p, i) =>
        `<li><span class="pos">${i + 1}</span><i style="background:${p.color}"></i>${esc(p.name)}<b>${p.drew ? pct(p.acc) : '—'}</b></li>`).join('');
      audio.unlock();
    } else {
      const acc = guess ? accuracy(guess, r.truth, chart.start, r.yMax) : 0;
      s.acc = guess ? acc : 0; // a skipped round counts as 0
      if (guess) chart.showMiss(biggestMiss(guess, r.truth, chart.start));
      s.scores.push(s.acc);
      $('d-pct').textContent = guess ? '0%' : '–';
      $('d-verdict').textContent = !guess ? 'Skipped' : acc >= 0.85 ? 'Spot on!' : acc >= 0.7 ? 'Pretty close' : acc >= 0.5 ? 'Not bad' : 'History surprised you';
      (guess && acc >= 0.6 ? audio.unlock : audio.miss)();
    }
    renderDots();
    setPhase('RESULT');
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
    for (const id of ['d-sum-rounds', 'd-share', 'd-save']) $(id).hidden = s.team;
    $('d-sum-board').hidden = !s.team;
    $('d-sum-note').hidden = s.team;
    $('d-again').textContent = s.team ? 'Play again together' : 'Play again';
    if (s.team) {
      const board = team.finish();
      $('d-sum-total').textContent = pct(board[0]?.acc ?? 0);
      $('d-sum-rank').textContent = board[0] ? `${board[0].name} wins` : '';
      $('d-sum-best').textContent = `${board.length} players · average accuracy over ${rounds.length} rounds`;
      $('d-sum-board').innerHTML = board.map((p, i) =>
        `<li><span class="pos">${String(i + 1).padStart(2, '0')}</span><i style="background:${p.color}"></i>${esc(p.name)}<b>${pct(p.acc)}</b></li>`).join('');
      showOnly('d-summary');
      $('d-again').focus({ preventScroll: true });
      return;
    }
    const t = total(s.scores);
    let best = 0;
    try { best = JSON.parse(localStorage.getItem(BEST)) || 0; } catch { /* storage blocked */ }
    if (t > best) try { localStorage.setItem(BEST, JSON.stringify(t)); } catch { /* storage blocked */ }
    $('d-sum-total').textContent = pct(t);
    $('d-sum-rank').textContent = rank(t);
    $('d-sum-best').textContent = t > best && best ? `New personal best (was ${pct(best)})` : best ? `Your best: ${pct(Math.max(best, t))}` : '';
    $('d-sum-rounds').innerHTML = rounds.map((r, i) => `
      <li>
        ${miniChart(r, s.guesses[i], chart.start)}
        <span class="label">${r.short}</span>
        <b>${s.guesses[i] ? pct(s.scores[i]) : 'skipped'}</b>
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
    const INK = '#060607', PAPER = '#ecebe6', MUTED = '#84827c', ACCENT = '#ff5b22', LINE = 'rgba(236,235,230,0.14)';
    const MONO = '"JetBrains Mono Variable", monospace', SERIF = '"Instrument Serif", serif';
    g.fillStyle = INK;
    g.fillRect(0, 0, 1200, 630);
    g.strokeStyle = LINE;
    g.lineWidth = 1;
    const rule = (y) => { g.beginPath(); g.moveTo(60, y + 0.5); g.lineTo(1140, y + 0.5); g.stroke(); };
    g.fillStyle = MUTED;
    g.font = `500 15px ${MONO}`;
    g.fillText('ORBIT OF HISTORY — DRAW THE SPACE RACE', 60, 64);
    rule(84);
    g.fillStyle = PAPER;
    g.font = `400 132px ${SERIF}`;
    g.fillText(pct(total(s.scores)), 56, 214);
    g.fillStyle = ACCENT;
    g.font = `italic 400 40px ${SERIF}`;
    g.fillText(rank(total(s.scores)), 60, 262);
    g.fillStyle = MUTED;
    g.font = `400 15px ${MONO}`;
    g.fillText('HOW WELL DO YOU KNOW THE SPACE RACE?', 60, 296);
    // four mini charts
    rounds.forEach((r, i) => {
      const x0 = 60 + (i % 2) * 560, y0 = 330 + Math.floor(i / 2) * 140, w = 520, h = 100;
      const ix = x0 + 12, iw = w - 24, iy = y0 + 40, ih = h - 50; // plot area below the label
      const N = r.truth.length;
      const px = (k) => ix + (k / (N - 1)) * iw;
      const py = (v) => iy + ih - (Math.min(v, r.yMax) / r.yMax) * ih;
      g.strokeStyle = LINE;
      g.lineWidth = 1;
      g.strokeRect(x0 + 0.5, y0 + 0.5, w, h);
      g.lineWidth = 2.5;
      g.strokeStyle = ACCENT;
      g.beginPath();
      r.truth.forEach((v, k) => (k ? g.lineTo(px(k), py(v)) : g.moveTo(px(k), py(v))));
      g.stroke();
      const guess = s.guesses[i];
      if (guess) {
        g.strokeStyle = PAPER;
        g.beginPath();
        g.moveTo(px(chart.start - 1), py(r.truth[chart.start - 1]));
        for (let k = chart.start; k < N; k++) if (guess[k] !== null) g.lineTo(px(k), py(guess[k]));
        g.stroke();
      }
      g.fillStyle = MUTED;
      g.font = `400 14px ${MONO}`;
      g.fillText(r.short.toUpperCase(), x0 + 12, y0 + 24);
      g.fillStyle = PAPER;
      g.font = `400 26px ${SERIF}`;
      g.textAlign = 'right';
      g.fillText(guess ? pct(s.scores[i]) : '—', x0 + w - 12, y0 + 28);
      g.textAlign = 'left';
    });
    g.fillStyle = MUTED;
    g.font = `400 14px ${MONO}`;
    g.fillText('WHITE — MY GUESS   ORANGE — WHAT HAPPENED', 60, 606);
    g.textAlign = 'right';
    g.fillText(url().replace(/^https?:\/\//, '').toUpperCase(), 1140, 606);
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
    } else if (s.phase === 'RESULT' && (s.team || s.guesses[s.round])) {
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
  $('d-again').addEventListener('click', () => (s.team ? startTogether() : start()));
  $('d-together').addEventListener('click', openLobby);
  $('t-start').addEventListener('click', startTogether);
  $('t-back').addEventListener('click', () => { team.stop(); showStart(); });
  $('d-team-reveal').addEventListener('click', () => reveal());
  $('d-share').addEventListener('click', share);
  $('d-save').addEventListener('click', saveImage);
  addEventListener('keydown', (e) => {
    if (s.phase === 'OFF' || e.repeat || e.target.closest('input, textarea, dialog')) return;
    if (e.code !== 'Enter' || e.target.closest('button, a')) return;
    if (s.phase === 'LOBBY') { e.preventDefault(); startTogether(); }
    else if (s.phase === 'DRAW' && (s.team ? team.lockedCount : chart.line.complete)) { e.preventDefault(); reveal(); }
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
      if (s.team || s.phase === 'LOBBY') team.stop();
      s.team = false;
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
