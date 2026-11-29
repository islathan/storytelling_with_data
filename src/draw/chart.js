// The drawing chart: an SVG line chart over 1957–2024 where the player draws their
// guess with mouse, pen or finger. The first ANCHOR_YEARS are given; the real line is
// revealed progressively (setTruthUntil) with the gap between both lines shaded.
import { fillLine, ANCHOR_YEARS } from './rules.js';

const M = { l: 46, r: 16, t: 22, b: 28 };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function createChart(svg, data, { onDraw = () => {}, onYear = () => {} } = {}) {
  const N = data.years.length;
  const start = ANCHOR_YEARS;
  let W = 600, H = 260;
  let round = null;
  let drawn = [];
  let line = { values: [], last: -1, complete: false };
  let truthUntil = -1; // last revealed index
  let miss = null;
  let enabled = false;
  let drawing = false;
  let prev = null;
  let lastYearTick = -1;
  let others = []; // other players' lines: { values, color, name } ("Play together")
  let hint = null; // replaces the drawing hint when the chart isn't drawable here

  const x = (i) => M.l + (i / (N - 1)) * (W - M.l - M.r);
  const y = (v) => M.t + (1 - v / round.yMax) * (H - M.t - M.b);
  const fmt = (v) => `${Math.round(v)}${round.suffix}`;
  const path = (pts) => pts.map(([px, py], k) => `${k ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join('');

  function render() {
    if (!round) return;
    const t = round.truth;
    let out = '';
    // grid and axes
    for (const v of round.ticks) {
      out += `<line class="grid" x1="${M.l}" x2="${W - M.r}" y1="${y(v)}" y2="${y(v)}"/>`;
      out += `<text class="tick" x="${M.l - 8}" y="${y(v) + 4}" text-anchor="end">${v}${round.suffix}</text>`;
    }
    for (let yr = 1960; yr <= data.maxYear; yr += 10) {
      out += `<text class="tick" x="${x(yr - data.minYear)}" y="${H - 8}" text-anchor="middle">${yr}</text>`;
    }
    // the player's zone
    const zx = x(start - 0.5);
    out += `<rect class="zone" x="${zx}" y="${M.t}" width="${W - M.r - zx}" height="${H - M.t - M.b}" rx="8"/>`;
    // given years
    const anchor = [];
    for (let i = 0; i < start; i++) anchor.push([x(i), y(t[i])]);
    out += `<path class="truth" d="${path(anchor)}"/>`;
    const ax = x(start - 1), ay = y(t[start - 1]);
    if (line.last < 0 && (enabled || hint) && !others.length) {
      if (enabled) out += `<circle class="pulse" cx="${ax}" cy="${ay}" r="7"/>`;
      out += `<text class="hint" x="${(zx + W - M.r) / 2}" y="${(M.t + H - M.b) / 2}" text-anchor="middle">${hint ?? `Draw your line from here to ${data.maxYear} →`}</text>`;
    }
    out += `<circle class="dot-truth" cx="${ax}" cy="${ay}" r="4"/>`;
    // gap between the lines, up to what has been revealed
    if (truthUntil >= start && line.last >= start) {
      const end = Math.min(truthUntil, line.last);
      const top = [], bottom = [];
      for (let i = start - 1; i <= end; i++) {
        const g = i < start ? t[i] : line.values[i];
        top.push([x(i), y(g)]);
        bottom.unshift([x(i), y(t[i])]);
      }
      out += `<path class="gap" d="${path([...top, ...bottom])}Z"/>`;
    }
    // the player's line
    if (line.last >= start) {
      const pts = [[ax, ay]];
      for (let i = start; i <= line.last; i++) pts.push([x(i), y(line.values[i])]);
      out += `<path class="user" d="${path(pts)}"/>`;
      const hx = x(line.last), hy = y(line.values[line.last]);
      out += `<circle class="dot-user" cx="${hx}" cy="${hy}" r="5"/>`;
      if (drawing || truthUntil < start) {
        const right = hx > W - 150;
        out += `<text class="head-label" x="${hx + (right ? -10 : 10)}" y="${hy - 10}" text-anchor="${right ? 'end' : 'start'}">${data.years[line.last]} · ${fmt(line.values[line.last])}</text>`;
      }
    }
    // other players' lines, each with its name at the end (labels pushed apart vertically)
    if (others.length) {
      const ends = [];
      for (const o of others) {
        const pts = [[ax, ay]];
        for (let i = start; i < N; i++) if (o.values[i] !== null && o.values[i] !== undefined) pts.push([x(i), y(o.values[i])]);
        out += `<path class="other" stroke="${o.color}" d="${path(pts)}"/>`;
        ends.push({ y: pts.at(-1)[1], name: o.name, color: o.color });
      }
      ends.sort((a, b) => a.y - b.y);
      for (let k = 1; k < ends.length; k++) ends[k].y = Math.max(ends[k].y, ends[k - 1].y + 13);
      for (const e of ends) out += `<text class="other-label" x="${W - M.r - 8}" y="${e.y - 6}" text-anchor="end" fill="${e.color}">${e.name}</text>`;
    }
    // the real line, revealed up to truthUntil
    if (truthUntil >= start) {
      const pts = [];
      for (let i = start - 1; i <= truthUntil; i++) pts.push([x(i), y(t[i])]);
      out += `<path class="truth" d="${path(pts)}"/>`;
      const tx = x(truthUntil), ty = y(t[truthUntil]);
      out += `<circle class="dot-truth" cx="${tx}" cy="${ty}" r="5"/>`;
      out += `<text class="truth-label" x="${tx - 8}" y="${ty - 10}" text-anchor="end">${data.years[truthUntil]} · ${fmt(t[truthUntil])}</text>`;
    }
    // biggest miss
    if (miss !== null && line.last >= start) {
      const g = line.values[miss], v = t[miss];
      const mx = x(miss);
      out += `<line class="miss" x1="${mx}" x2="${mx}" y1="${y(g)}" y2="${y(v)}"/>`;
      const ly = Math.max(M.t + 12, Math.min(y(g), y(v)) - 10);
      const right = mx > W * (W < 560 ? 0.5 : 0.7);
      const label = W < 560 ? `Miss ${data.years[miss]}: ${fmt(g)} vs ${fmt(v)}` : `Biggest miss · ${data.years[miss]}: you ${fmt(g)}, data ${fmt(v)}`;
      out += `<text class="miss-label" x="${mx + (right ? -8 : 8)}" y="${ly}" text-anchor="${right ? 'end' : 'start'}">${label}</text>`;
    }
    svg.innerHTML = out;
  }

  // --- drawing input ---------------------------------------------------------------
  function point(e) {
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const py = ((e.clientY - r.top) / r.height) * H;
    const i = clamp(Math.round(((px - M.l) / (W - M.l - M.r)) * (N - 1)), start, N - 1);
    const v = clamp((1 - (py - M.t) / (H - M.t - M.b)) * round.yMax, 0, round.yMax);
    if (prev && Math.abs(i - prev.i) > 1) {
      const step = i > prev.i ? 1 : -1;
      for (let k = prev.i + step; k !== i; k += step) drawn[k] = prev.v + ((v - prev.v) * (k - prev.i)) / (i - prev.i);
    }
    drawn[i] = v;
    prev = { i, v };
    line = fillLine(drawn, start, round.truth[start - 1]);
    if (i !== lastYearTick && i % 3 === 0) { lastYearTick = i; onYear(); }
    render();
    onDraw(line);
  }
  svg.addEventListener('pointerdown', (e) => {
    if (!enabled) return;
    e.preventDefault();
    drawing = true;
    prev = null;
    svg.setPointerCapture(e.pointerId);
    point(e);
  });
  svg.addEventListener('pointermove', (e) => { if (drawing) point(e); });
  const stop = () => { if (drawing) { drawing = false; render(); } };
  svg.addEventListener('pointerup', stop);
  svg.addEventListener('pointercancel', stop);

  new ResizeObserver(() => {
    const r = svg.getBoundingClientRect();
    if (!r.width || !r.height) return;
    W = r.width;
    H = r.height;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    render();
  }).observe(svg);

  return {
    setRound(r) {
      round = r;
      drawn = new Array(N).fill(null);
      line = fillLine(drawn, start, r.truth[start - 1]);
      truthUntil = -1;
      miss = null;
      others = [];
      render();
    },
    clear() {
      drawn = new Array(N).fill(null);
      line = fillLine(drawn, start, round.truth[start - 1]);
      render();
      onDraw(line);
    },
    setEnabled(on) { enabled = on; svg.classList.toggle('drawable', on); render(); },
    /** Reveals the real line up to fractional year index `i`. */
    setTruthUntil(i) { truthUntil = Math.min(N - 1, Math.floor(i)); render(); },
    showMiss(i) { miss = i; render(); },
    setOthers(list) { others = list; render(); },
    setHint(text) { hint = text; render(); },
    get line() { return line; },
    get start() { return start; },
  };
}

/** A small static chart (no labels) of a finished round, as an SVG string. */
export function miniChart(round, guess, start, w = 240, h = 96) {
  const N = round.truth.length;
  const x = (i) => 4 + (i / (N - 1)) * (w - 8);
  const y = (v) => 4 + (1 - Math.min(v, round.yMax) / round.yMax) * (h - 8);
  const p = (pts) => pts.map(([px, py], k) => `${k ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join('');
  const truth = round.truth.map((v, i) => [x(i), y(v)]);
  let user = '';
  if (guess) {
    const pts = [[x(start - 1), y(round.truth[start - 1])]];
    for (let i = start; i < N; i++) if (guess[i] !== null) pts.push([x(i), y(guess[i])]);
    user = `<path class="user" d="${p(pts)}"/>`;
  }
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" class="mini" aria-hidden="true"><path class="truth" d="${p(truth)}"/>${user}</svg>`;
}
