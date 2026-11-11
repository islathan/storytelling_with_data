// Phone controller (PLAN.md §8). Shows whatever the big screen's `state` says,
// sends picks, taps and choices back. Talks through the Vite dev server (src/net/link.js).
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
let seq = 0;
let taps = 0;
let playTimer = null;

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
link.on('tapAck', ({ exploded }) => {
  if (!exploded) return;
  vibrate(40);
  $('launch').classList.add('boom');
  setTimeout(() => $('launch').classList.remove('boom'), 180);
});

function render() {
  const st = state;
  if (st.screen !== 'explore' && st.controller && st.controller !== id) return view('busy');
  clearInterval(playTimer);
  switch (st.screen) {
    case 'pick': {
      const box = $('blocs');
      box.innerHTML = '';
      st.blocs.forEach((b, i) => {
        const btn = document.createElement('button');
        btn.style.borderColor = b.color;
        btn.innerHTML = `<i style="background:${b.color}"></i>${esc(b.name)}`;
        btn.addEventListener('click', () => { blip(520); link.send('pick', { bloc: i }); });
        box.append(btn);
      });
      return view('pick');
    }
    case 'ready':
      $('ready-eyebrow').textContent = `${st.blocs[st.bloc].name} · Level ${st.level.index + 1}`;
      $('ready-title').textContent = st.level.title;
      $('ready-text').textContent = `How many rockets did ${st.blocs[st.bloc].name} launch in ${st.level.from}–${st.level.to}? Tap once for every 10 launches. You have ${st.level.durationS} seconds.`;
      return view('ready');
    case 'play': {
      taps = 0;
      seq = 0;
      $('play-count').textContent = '0 taps';
      const end = performance.now() + (st.durationS ?? st.level.durationS) * 1000;
      const tick = () => { $('play-time').textContent = `${Math.max(0, Math.ceil((end - performance.now()) / 1000))} s left`; };
      tick();
      playTimer = setInterval(tick, 250);
      return view('play');
    }
    case 'reveal':
      $('reveal-guess').textContent = `Your guess: ${taps} taps = ${(taps * 10).toLocaleString('en-US')} launches`;
      return view('reveal');
    case 'result': {
      const r = st.result;
      $('result-title').textContent = r.withinWindow ? 'Unlocked!' : 'Not quite';
      $('r-guess').textContent = r.guess;
      $('r-target').textContent = r.target;
      $('r-acc').textContent = `${r.accuracy}%`;
      $('result-insight').textContent = r.insight;
      const actions = r.withinWindow
        ? [[r.last ? 'Finish' : 'Next era', 'next', true], ['Explore', 'explore']]
        : [['Retry', 'retry', true], ['Skip', 'skip'], ['Explore', 'explore']];
      $('result-actions').innerHTML = actions.map(([label, a, primary]) =>
        `<button data-choice="${a}" class="${primary ? 'primary' : ''}">${label}</button>`).join('');
      return view('result');
    }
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

// pointerdown, not click: no 300 ms delay and every finger press counts.
$('launch').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (state.screen !== 'play') return;
  taps++;
  seq++;
  link.send('tap', { seq });
  $('play-count').textContent = `${taps} tap${taps === 1 ? '' : 's'}`;
  blip(440 + Math.min(taps, 200) * 2, 50);
  vibrate(15);
  const b = $('launch');
  b.classList.add('hit');
  setTimeout(() => b.classList.remove('hit'), 60);
});

document.addEventListener('click', (e) => {
  const c = e.target.closest('[data-choice]');
  if (!c) return;
  blip(520);
  link.send('choice', { action: c.dataset.choice });
});
