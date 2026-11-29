// "Play together": phones join the big screen's room by QR code and become drawing pads
// for Draw the Space Race. This module owns the players, the messages and the lobby;
// draw.js runs the rounds and asks it for the locked lines and scores.
//
// Messages go through the Vite dev server (scripts/vite-relay.mjs, src/net/link.js), so
// this only works under `npm run dev`; the phones open /phone.html?room=CODE.
// Screen -> phones: 'state' (everything a phone needs to render, sent on every change).
// Phone -> screen: 'join' { name }, 'line' { round, values }.
import QRCode from 'qrcode';
import { accuracy, total } from './rules.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const MAX_PLAYERS = 8;
const COLORS = ['#ecebe6', '#7cc4ff', '#7fd69b', '#f2c14e', '#c49cff', '#ff8fb1', '#5fd3d3', '#d0a47a'];

export function createTogether({ link, onChange = () => {}, onAllLocked = () => {} }) {
  const players = new Map(); // id -> { id, name, color, online, line, scores: [] }
  const s = { phase: 'idle', round: null, roundIndex: -1, truth: null, insight: '' };

  const list = () => [...players.values()];
  const online = () => list().filter((p) => p.online);
  const lockedCount = () => online().filter((p) => p.line).length;

  function nextColor() {
    const used = new Set(list().map((p) => p.color));
    return COLORS.find((c) => !used.has(c)) ?? COLORS[players.size % COLORS.length];
  }

  /** Sends the full state to every phone; each phone finds itself by id. */
  function broadcast() {
    link.send('state', {
      phase: s.phase,
      round: s.round,
      truth: s.phase === 'result' || s.phase === 'summary' ? s.truth : null,
      insight: s.phase === 'result' ? s.insight : '',
      players: list().map((p) => ({
        id: p.id, name: p.name, color: p.color, online: p.online, locked: !!p.line,
        last: p.scores.at(-1) ?? null, total: total(p.scores), rounds: p.scores.length,
      })),
    });
    onChange();
  }

  link.on('join', ({ name }, from) => {
    const clean = String(name ?? '').trim().slice(0, 14) || `Player ${players.size + 1}`;
    const p = players.get(from);
    if (p) { p.name = clean; p.online = true; }
    else if (players.size < MAX_PLAYERS) players.set(from, { id: from, name: clean, color: nextColor(), online: true, line: null, scores: [] });
    broadcast();
  });
  link.on('line', ({ round, values }, from) => {
    const p = players.get(from);
    if (!p || s.phase !== 'draw' || round !== s.roundIndex || !Array.isArray(values)) return;
    p.line = values.map((v) => (v === null ? null : Number(v)));
    broadcast();
    if (lockedCount() === online().length) onAllLocked();
  });
  link.onPeer(({ id, up }) => {
    const p = players.get(id);
    if (!p) return;
    p.online = up;
    broadcast();
    if (!up && s.phase === 'draw' && online().length && lockedCount() === online().length) onAllLocked();
  });

  // --- lobby (big screen) --------------------------------------------------------
  async function drawQr() {
    if (!link.room) return;
    let urls = [];
    try { urls = (await (await fetch('/__swd/info')).json()).urls; } catch { /* dev server only */ }
    const url = urls[0] ? `${urls[0]}?room=${link.room}` : null;
    $('t-code').textContent = link.room;
    $('t-url').textContent = url ?? 'No network address found. Connect this computer to Wi-Fi or a hotspot.';
    if (url) await QRCode.toCanvas($('t-qr'), url, { width: 200, margin: 1, color: { dark: '#060607', light: '#ecebe6' } });
  }

  function renderLobby() {
    const ps = list();
    $('t-players').innerHTML = ps.length
      ? ps.map((p) => `<li class="${p.online ? '' : 'off'}"><i style="background:${p.color}"></i>${esc(p.name)}</li>`).join('')
      : '<li class="empty">Nobody here yet. Scan the code with your phone.</li>';
    $('t-count').textContent = `${online().length} / ${MAX_PLAYERS}`;
    $('t-start').disabled = !online().length;
  }

  return {
    available: link.available,
    get players() { return list(); },
    get online() { return online(); },
    get lockedCount() { return lockedCount(); },
    openLobby() {
      s.phase = 'lobby';
      document.querySelectorAll('.lobby-port').forEach((el) => (el.textContent = location.port || '80'));
      if (link.room) drawQr(); else link.onRoom(drawQr);
      broadcast();
      renderLobby();
    },
    renderLobby,
    /** Starts a round: clears everyone's line and sends the round to the phones (no spoilers). */
    startRound(index, r, totalRounds, anchorYears, [minYear, maxYear]) {
      for (const p of players.values()) p.line = null;
      s.phase = 'draw';
      s.roundIndex = index;
      s.truth = r.truth;
      s.insight = r.insight;
      s.round = {
        index, total: totalRounds, question: r.question, unit: r.unit, short: r.short,
        yMax: r.yMax, ticks: r.ticks, suffix: r.suffix, anchor: r.truth.slice(0, anchorYears), minYear, maxYear,
      };
      broadcast();
    },
    /** Locked lines for the chart: [{ values, color, name }]. */
    lines() { return online().filter((p) => p.line).map((p) => ({ values: p.line, color: p.color, name: p.name })); },
    reveal() { s.phase = 'reveal'; broadcast(); },
    /** Scores the round (no line = 0) and returns the round's ranking. */
    score(r, start) {
      for (const p of players.values()) p.scores.push(p.line ? accuracy(p.line, r.truth, start, r.yMax) : 0);
      s.phase = 'result';
      broadcast();
      return list().map((p) => ({ name: p.name, color: p.color, acc: p.scores.at(-1), drew: !!p.line })).sort((a, b) => b.acc - a.acc);
    },
    /** Final ranking by average accuracy over all rounds. */
    finish() {
      s.phase = 'summary';
      broadcast();
      return list().map((p) => ({ name: p.name, color: p.color, acc: total(p.scores) })).sort((a, b) => b.acc - a.acc);
    },
    /** Same players, fresh scores. */
    restart() { for (const p of players.values()) { p.scores = []; p.line = null; } },
    stop() { s.phase = 'idle'; s.round = null; broadcast(); },
  };
}
