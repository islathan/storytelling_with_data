// Phone controller for the Higher/Lower quiz (PLAN.md "Phone"). It only renders the
// big screen's `state` messages and sends start, answers and choices back.
// Talks through the Vite dev server (src/net/link.js).
import { connect } from '../net/link.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// A stable id per browser tab, so a reload or reconnect keeps the controller role.
let id;
try { id = sessionStorage.getItem('swd-phone-id'); } catch { /* storage blocked */ }
if (!id) {
  id = `p${Math.random().toString(36).slice(2, 8)}`;
  try { sessionStorage.setItem('swd-phone-id', id); } catch { /* storage blocked */ }
}

const params = new URLSearchParams(location.search);
const link = connect({ role: 'phone', room: params.get('room')?.toUpperCase() || null, id });

let state = { screen: 'wait' };
let lastCard = null;
let lastGuess = null;
let shownRound = -1; // keep the slider position while the same round is re-rendered

function view(name) {
  document.querySelectorAll('[data-view]').forEach((s) => (s.hidden = s.dataset.view !== name));
}

// --- sound and vibration ---------------------------------------------------
let audio = null;
function blip(freq = 660, ms = 70) {
  try {
    audio ??= new AudioContext();
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.15, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + ms / 1000);
    o.connect(g).connect(audio.destination);
    o.start();
    o.stop(audio.currentTime + ms / 1000);
  } catch { /* no audio */ }
}
const vibrate = (ms) => navigator.vibrate?.(ms); // Android Chrome only

// --- connection ------------------------------------------------------------
if (!link.available) {
  view('join');
  $('join-error').textContent = 'The controller needs the dev server (npm run dev).';
  $('join-error').hidden = false;
} else if (!link.room) {
  view('join');
}

$('join-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const code = $('join-code').value.trim().toUpperCase();
  if (code.length !== 4) return;
  $('join-error').hidden = true;
  history.replaceState(null, '', `?room=${code}`);
  link.hello(code);
});

link.onStatus((st) => {
  if (st === 'offline') $('banner').hidden = false;
  if (st === 'online') $('banner').hidden = true;
  if (st === 'joined') { $('banner').hidden = true; link.send('join', {}); }
});
link.onError(({ code }) => {
  if (code !== 'no-room') return;
  view('join');
  $('join-error').textContent = 'Room not found. Check the code on the big screen.';
  $('join-error').hidden = false;
});

// --- state from the big screen ---------------------------------------------
link.on('state', (st) => { state = st; render(); });
link.on('card', (c) => { lastCard = c; if (state.screen === 'explore') renderCard(); });

function render() {
  const st = state;
  if (st.screen !== 'explore' && st.controller && st.controller !== id) return view('busy');
  const r = st.round;
  switch (st.screen) {
    case 'ready':
      return view('ready');
    case 'question-hl':
      $('hl-chapter').textContent = `Round ${r.index + 1}/${r.total} · ${r.chapter}`;
      $('hl-prompt').textContent = r.prompt;
      $('hl-known-label').textContent = r.known.label;
      $('hl-known-value').textContent = r.known.display;
      $('hl-hidden-label').textContent = `${r.hiddenLabel}?`;
      return view('question-hl');
    case 'question-year': {
      $('yr-chapter').textContent = `Round ${r.index + 1}/${r.total} · ${r.chapter}`;
      $('yr-prompt').textContent = r.prompt;
      const slider = $('yr-slider');
      slider.min = r.from;
      slider.max = r.to;
      if (shownRound !== r.index) slider.value = Math.round((r.from + r.to) / 2);
      $('yr-value').textContent = slider.value;
      shownRound = r.index;
      return view('question-year');
    }
    case 'reveal':
      $('reveal-guess').textContent = lastGuess === null ? '' : `Your answer: ${lastGuess}`;
      return view('reveal');
    case 'result': {
      const res = st.result;
      $('result-round').textContent = `Round ${r.index + 1} of ${r.total}`;
      $('result-title').textContent = res.title;
      $('result-numbers').textContent = res.numbers;
      $('result-gain').textContent = `+${res.gained} points · ${st.score.score} total`;
      $('result-insight').textContent = res.insight;
      $('result-next').textContent = res.last ? 'See your score' : 'Next round';
      vibrate(res.correct ? [20, 40, 20] : 120);
      return view('result');
    }
    case 'summary':
      $('summary-title').textContent = `${st.score.correct} / ${st.total} correct`;
      $('s-points').textContent = st.score.score;
      $('s-correct').textContent = `${st.score.correct}/${st.total}`;
      $('s-best').textContent = st.score.best;
      return view('summary');
    case 'finale':
      return view('finale');
    case 'explore':
      renderCard();
      return view('explore');
    default:
      $('wait-text').textContent = 'Connected. Look at the big screen.';
      return view('wait');
  }
}

function renderCard() {
  if (!lastCard) return;
  $('detail').innerHTML = `<p class="eyebrow">${esc(lastCard.subtitle ?? '')}</p><h3>${esc(lastCard.title)}</h3>
    <dl>${lastCard.rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;
}

// --- input -----------------------------------------------------------------
$('ready-start').addEventListener('click', () => { blip(520); link.send('start', {}); });

document.querySelectorAll('[data-answer]').forEach((b) => b.addEventListener('click', () => {
  if (state.screen !== 'question-hl') return;
  lastGuess = b.dataset.answer;
  blip(b.dataset.answer === 'higher' ? 760 : 440);
  vibrate(15);
  link.send('answer', { guess: b.dataset.answer });
}));

const slider = $('yr-slider');
const setYear = (y) => {
  slider.value = Math.min(+slider.max, Math.max(+slider.min, y));
  $('yr-value').textContent = slider.value;
};
slider.addEventListener('input', () => { $('yr-value').textContent = slider.value; });
$('yr-minus').addEventListener('click', () => { setYear(+slider.value - 1); blip(500, 40); });
$('yr-plus').addEventListener('click', () => { setYear(+slider.value + 1); blip(600, 40); });
$('yr-lock').addEventListener('click', () => {
  if (state.screen !== 'question-year') return;
  lastGuess = +slider.value;
  blip(660);
  vibrate(15);
  link.send('answer', { year: +slider.value });
});

document.addEventListener('click', (e) => {
  const c = e.target.closest('[data-choice]');
  if (!c) return;
  blip(520);
  link.send('choice', { action: c.dataset.choice });
});
