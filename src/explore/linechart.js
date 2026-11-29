// Explore's trend chart: launches per year as one line per country/bloc, for the launches
// that pass the current filters. The part after the current time is dimmed, a cursor
// follows the playback, hovering shows that year's numbers and clicking jumps there.
import { BLOC_COLORS } from '../lib/colors.js';

const M = { l: 34, r: 10, t: 10, b: 20 };
// Axis maxima that split into 4 round ticks.
const niceMax = (v) => [4, 8, 12, 20, 40, 60, 80, 100, 120, 160, 200, 240, 280, 320].find((x) => x >= v) ?? Math.ceil(v / 40) * 40;

export function createLineChart(root, data, { onSeek = () => {}, onToggleBloc = () => {} } = {}) {
  const N = data.years.length;
  const svg = root.querySelector('svg');
  const tip = root.querySelector('.lc-tip');
  const legend = root.querySelector('.lc-legend');
  let series = data.cats.bloc.map(() => new Array(N).fill(0));
  let blocMask = 0;
  let timeY = data.maxYear;
  let hover = -1;
  let W = 400, H = 180, yMax = 100;

  const x = (i) => M.l + (i / (N - 1)) * (W - M.l - M.r);
  const y = (v) => M.t + (1 - v / yMax) * (H - M.t - M.b);
  const on = (b) => ((blocMask >> b) & 1) === 1;
  const path = (row, from, to) => {
    let d = '';
    for (let i = from; i <= to; i++) d += `${i === from ? 'M' : 'L'}${x(i).toFixed(1)},${y(row[i]).toFixed(1)}`;
    return d;
  };

  function render() {
    const now = Math.max(0, Math.min(N - 1, Math.floor(timeY) - data.minYear));
    let out = '';
    for (let k = 0; k <= 4; k++) {
      const v = (yMax * k) / 4;
      out += `<line class="grid" x1="${M.l}" x2="${W - M.r}" y1="${y(v)}" y2="${y(v)}"/>`;
      out += `<text class="tick" x="${M.l - 6}" y="${y(v) + 3}" text-anchor="end">${v}</text>`;
    }
    for (let yr = 1960; yr <= data.maxYear; yr += 20) out += `<text class="tick" x="${x(yr - data.minYear)}" y="${H - 5}" text-anchor="middle">${yr}</text>`;
    // dim the future, draw the past solid
    out += `<rect class="future" x="${x(now)}" y="${M.t}" width="${W - M.r - x(now)}" height="${H - M.t - M.b}"/>`;
    series.forEach((row, b) => {
      if (!on(b)) return;
      out += `<path class="line faint" stroke="${BLOC_COLORS[b]}" d="${path(row, now, N - 1)}"/>`;
      out += `<path class="line" stroke="${BLOC_COLORS[b]}" d="${path(row, 0, now)}"/>`;
      out += `<circle cx="${x(now)}" cy="${y(row[now])}" r="2.6" fill="${BLOC_COLORS[b]}"/>`;
    });
    out += `<line class="cursor" x1="${x(now)}" x2="${x(now)}" y1="${M.t}" y2="${H - M.b}"/>`;
    if (hover >= 0) out += `<line class="hover" x1="${x(hover)}" x2="${x(hover)}" y1="${M.t}" y2="${H - M.b}"/>`;
    svg.innerHTML = out;

    // legend: this year's numbers per bloc
    legend.innerHTML = data.cats.bloc.map((name, b) =>
      `<button class="${on(b) ? 'on' : ''}" data-b="${b}" title="Show or hide ${name}"><i style="background:${BLOC_COLORS[b]}"></i>${name} <b>${series[b][now]}</b></button>`).join('');
    root.querySelector('.lc-year').textContent = data.years[now];
  }

  function renderTip() {
    if (hover < 0) { tip.hidden = true; return; }
    const rows = series.map((row, b) => [b, row[hover]]).filter(([b, v]) => on(b) && v > 0).sort((a, b) => b[1] - a[1]);
    const sum = rows.reduce((s, [, v]) => s + v, 0);
    tip.innerHTML = `<b>${data.years[hover]}</b> · ${sum} launches${rows.map(([b, v]) => `<div><i style="background:${BLOC_COLORS[b]}"></i>${data.cats.bloc[b]}<span>${v}</span></div>`).join('')}<p>Click to jump to this year</p>`;
    tip.hidden = false;
    const left = (x(hover) / W) * 100;
    tip.style.left = `${left}%`;
    tip.classList.toggle('flip', left > 60);
  }

  const indexAt = (e) => {
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    return Math.max(0, Math.min(N - 1, Math.round(((px - M.l) / (W - M.l - M.r)) * (N - 1))));
  };
  svg.addEventListener('pointermove', (e) => { const i = indexAt(e); if (i !== hover) { hover = i; render(); renderTip(); } });
  svg.addEventListener('pointerleave', () => { hover = -1; render(); renderTip(); });
  svg.addEventListener('click', (e) => onSeek(data.years[indexAt(e)] + 0.999));
  legend.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) onToggleBloc(+b.dataset.b); });

  new ResizeObserver(() => {
    const r = svg.getBoundingClientRect();
    if (!r.width || !r.height) return;
    W = r.width;
    H = r.height;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    render();
  }).observe(svg);

  let lastYear = null;
  return {
    /** perBloc[b][yearIndex] = filtered launches; mask = which blocs the filter shows. */
    setSeries(perBloc, mask) {
      series = perBloc;
      blocMask = mask;
      const peak = Math.max(1, ...perBloc.flatMap((row, b) => (on(b) ? row : [0])));
      yMax = niceMax(peak);
      render();
    },
    setTime(t) {
      timeY = t;
      const yr = Math.floor(t);
      if (yr !== lastYear) { lastYear = yr; render(); }
    },
  };
}
