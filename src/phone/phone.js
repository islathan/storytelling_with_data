// Phone drawing pad for "Play together" (src/draw/together.js on the big screen).
// It renders the screen's `state` messages and sends the player's name and lines back,
// through the Vite dev server (src/net/link.js).
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource-variable/inter-tight';
import '@fontsource-variable/jetbrains-mono';
import './phone.css';
import { connect } from '../net/link.js';
import { createChart, miniChart } from '../draw/chart.js';
import { ANCHOR_YEARS, pct } from '../draw/rules.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ordinal = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { /* storage blocked */ } return null; };

// A stable id per tab, so a reload or reconnect keeps the player and their score.
let id;
try { id = sessionStorage.getItem('swd-phone-id'); } catch { /* storage blocked */ }
if (!id) {
  id = `p${Math.random().toString(36).slice(2, 8)}`;
  try { sessionStorage.setItem('swd-phone-id', id); } catch { /* storage blocked */ }
}

const params = new URLSearchParams(location.search);
const link = connect({ role: 'phone', room: params.get('room')?.toUpperCase() || null, id });
let name = store('swd-name') || '';
let joined = false; // the relay accepted us into the room
let sentJoin = false; // we told the screen our name
let state = null;
let chart = null;
let roundShown = -1;
const myLines = []; // my locked line per round, for the result chart

const vibrate = (p) => navigator.vibrate?.(p); // Android only; iPhones ignore it
let buzzed = null;
const buzzOnce = (key, p) => { if (buzzed !== key) { buzzed = key; vibrate(p); } }; // state is re-sent often
function view(v) { document.querySelectorAll('[data-view]').forEach((s) => (s.hidden = s.dataset.view !== v)); }

// --- joining ------------------------------------------------------------------------
$('join-name').value = name;
$('code-row').hidden = !!link.room;
if (link.room) $('room').textContent = `Room ${link.room}`;
if (!link.available) {
  view('join');
  showError('Play together needs the local dev server (npm run dev).');
} else if (!link.room || !name) view('join');

function showError(text) { $('join-error').textContent = text; $('join-error').hidden = false; }

function sendJoin() {
  if (!joined || !name) return;
  link.send('join', { name });
  sentJoin = true;
}

$('join-form').addEventListener('submit', (e) => {
  e.preventDefault();
  name = $('join-name').value.trim().slice(0, 14);
  if (!name) { $('join-name').focus(); return; }
  store('swd-name', name);
  $('join-error').hidden = true;
  if (joined) return sendJoin();
  const code = (link.room || $('join-code').value).trim().toUpperCase();
  if (code.length !== 4) { showError('Enter the 4-letter code from the big screen.'); return; }
  history.replaceState(null, '', `?room=${code}`);
  link.hello(code);
});

link.onStatus((st) => {
  if (st === 'offline') $('banner').hidden = false;
  if (st === 'online') $('banner').hidden = true;
  if (st === 'joined') {
    $('banner').hidden = true;
    joined = true;
    $('room').textContent = `Room ${link.room}`;
    if (name) sendJoin(); else view('join');
  }
});
link.onError(({ code }) => {
  if (code !== 'no-room') return;
  joined = false;
  $('code-row').hidden = false;
  view('join');
  showError('Room not found. Check the code on the big screen.');
});

// --- state from the big screen --------------------------------------------------------
link.on('state', (st) => { state = st; render(); });

function playersList(el, players, { status = false } = {}) {
  el.innerHTML = players.map((p) =>
    `<li class="${p.id === id ? 'me' : ''} ${p.locked && status ? 'done' : ''} ${p.online ? '' : 'off'}"><i style="background:${p.color}"></i>${esc(p.name)}${status ? `<span>${p.locked ? 'locked' : 'drawing'}</span>` : ''}</li>`).join('');
}

function ensureChart(r) {
  if (chart) return;
  const years = Array.from({ length: r.maxYear - r.minYear + 1 }, (_, i) => r.minYear + i);
  chart = createChart($('p-chart'), { years, minYear: r.minYear, maxYear: r.maxYear }, {
    onDraw: (line) => {
      $('draw-lock').disabled = !line.complete;
      $('draw-lock').textContent = line.complete ? 'Lock in' : `Keep drawing to ${r.maxYear}`;
      $('draw-clear').hidden = line.last < 0;
    },
  });
}

function render() {
  if (!state || !sentJoin) return;
  const me = state.players.find((p) => p.id === id);
  const r = state.round;
  if (!me) return view(state.phase === 'idle' ? 'idle' : 'full');
  switch (state.phase) {
    case 'lobby':
      $('lobby-name').innerHTML = `<i class="swatch" style="background:${me.color}"></i>${esc(me.name)}`;
      playersList($('lobby-players'), state.players);
      return view('lobby');
    case 'draw':
      if (me.locked) { playersList($('locked-players'), state.players.filter((p) => p.online), { status: true }); return view('locked'); }
      ensureChart(r);
      $('draw-round').textContent = `Round ${r.index + 1} of ${r.total}`;
      $('draw-question').textContent = r.question;
      $('draw-unit').textContent = r.unit;
      view('draw'); // before setRound, so the chart can measure its size
      if (roundShown !== r.index) {
        roundShown = r.index;
        const truth = r.anchor.concat(new Array(r.maxYear - r.minYear + 1 - r.anchor.length).fill(0)); // no spoilers: only the given years
        chart.setRound({ ...r, truth });
        chart.setEnabled(true);
        $('draw-lock').disabled = true;
        $('draw-lock').textContent = `Keep drawing to ${r.maxYear}`;
        $('draw-clear').hidden = true;
        vibrate(30);
      }
      return;
    case 'reveal':
      return view('reveal');
    case 'result': {
      const ranked = [...state.players].sort((a, b) => b.last - a.last);
      const place = ranked.findIndex((p) => p.id === id) + 1;
      $('result-round').textContent = `Round ${r.index + 1} of ${r.total} · ${r.short}`;
      $('result-pct').textContent = me.last === null ? '—' : pct(me.last);
      $('result-rank').textContent = `${ordinal(place)} of ${ranked.length}`;
      const line = myLines[r.index];
      $('result-chart').innerHTML = miniChart({ truth: state.truth, yMax: r.yMax }, line, ANCHOR_YEARS, 320, 120);
      $('result-insight').textContent = state.insight;
      buzzOnce(`result${r.index}`, place === 1 ? [40, 60, 40, 60, 120] : 60);
      return view('result');
    }
    case 'summary': {
      const ranked = [...state.players].sort((a, b) => b.total - a.total);
      const place = ranked.findIndex((p) => p.id === id) + 1;
      $('sum-place').textContent = ordinal(place);
      $('sum-total').textContent = `${pct(me.total)} average`;
      $('sum-board').innerHTML = ranked.map((p, i) =>
        `<li class="${p.id === id ? 'me' : ''}"><span class="pos">${String(i + 1).padStart(2, '0')}</span><i style="background:${p.color}"></i>${esc(p.name)}<b>${pct(p.total)}</b></li>`).join('');
      return view('summary');
    }
    default:
      return view('idle');
  }
}

// --- drawing --------------------------------------------------------------------------
$('draw-clear').addEventListener('click', () => chart.clear());
$('draw-lock').addEventListener('click', () => {
  if (!chart?.line.complete || state?.phase !== 'draw') return;
  const values = chart.line.values.map((v) => (v === null ? null : Math.round(v * 100) / 100));
  myLines[state.round.index] = values;
  link.send('line', { round: state.round.index, values });
  chart.setEnabled(false);
  vibrate(25);
});
