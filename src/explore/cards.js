// Detail-on-demand cards for a launch site or a single launch (PLAN.md §4).
// Each card returns { title, subtitle, rows, html }: `rows` is plain data (also sent
// to the phone in M3), `html` adds small inline-SVG charts for the big screen.
import { passesFilter } from '../data.js';
import { BLOC_COLORS, FAIL_COLOR } from '../lib/colors.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fmt = (n) => n.toLocaleString('en-US');
const pctStr = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : '–');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function rowsHtml(rows) {
  return `<dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;
}

/** Stacked horizontal bar: [[label, count, color], ...] */
function barSvg(parts, width = 268) {
  const total = parts.reduce((s, p) => s + p[1], 0) || 1;
  let x = 0;
  const rects = parts.map(([label, n, color]) => {
    const w = (n / total) * width;
    const r = `<rect x="${x.toFixed(1)}" width="${Math.max(0, w - 1).toFixed(1)}" height="12" rx="2" fill="${color}"><title>${esc(label)}: ${n}</title></rect>`;
    x += w;
    return r;
  });
  return `<svg class="bar" viewBox="0 0 ${width} 12" width="${width}" height="12" role="img">${rects.join('')}</svg>`;
}

/** Launches per year as bars, with a marker at the current time. */
function seriesSvg(counts, years, timeY, color, width = 268, height = 46) {
  const max = Math.max(1, ...counts);
  const bw = width / counts.length;
  const bars = counts.map((c, i) => {
    const h = (c / max) * (height - 4);
    return c ? `<rect x="${(i * bw).toFixed(1)}" y="${(height - h).toFixed(1)}" width="${Math.max(1, bw - 0.6).toFixed(1)}" height="${h.toFixed(1)}" fill="${color}"/>` : '';
  });
  const mx = ((timeY - years[0]) / (years.length)) * width;
  return `<svg class="series" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Launches per year">
    ${bars.join('')}<line x1="${mx.toFixed(1)}" x2="${mx.toFixed(1)}" y1="0" y2="${height}" stroke="#fff" stroke-opacity=".6"/>
    <text x="0" y="10" class="axis">max ${max}/yr</text></svg>`;
}

const ORBIT_SHADES = ['#1c7ed6', '#339af0', '#4dabf7', '#74c0fc', '#a5d8ff', '#3bc9db', '#66d9e8', '#99e9f2', '#c5f6fa'];

export function siteCard(data, si, { timeY, filter }) {
  const { launches: L, cats, rockets, years } = data;
  const s = data.sites[si];
  let n = 0, ok = 0;
  const rocketC = new Map();
  const orbitC = new Array(cats.orbit.length).fill(0);
  const blocC = new Array(cats.bloc.length).fill(0);
  const perYear = new Array(years.length).fill(0);
  for (let i = 0; i < L.n; i++) {
    if (L.site[i] !== si || data.tY[i] > timeY || !passesFilter(data, filter, i)) continue;
    n++;
    ok += L.success[i];
    rocketC.set(L.rocket[i], (rocketC.get(L.rocket[i]) || 0) + 1);
    orbitC[L.orbit[i]]++;
    blocC[L.bloc[i]]++;
    perYear[L.year[i] - years[0]]++;
  }
  const topRockets = [...rocketC.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const year = Math.floor(timeY);
  const rows = [
    ['Country', s.country],
    ['Operator', s.operator],
    [`Launches until ${year}`, fmt(n)],
    ['Successful', pctStr(ok, n)],
    ['Top rockets', topRockets.map(([r, c]) => `${rockets[r].name} (${c})`).join(', ') || '–'],
  ];
  const orbitParts = orbitC.map((c, o) => [cats.orbit[o], c, ORBIT_SHADES[o % ORBIT_SHADES.length]])
    .filter((p) => p[1]).sort((a, b) => b[1] - a[1]);
  const mainBloc = blocC.indexOf(Math.max(...blocC));
  const html = `
    ${rowsHtml(rows)}
    <h4>Orbits</h4>
    ${n ? barSvg(orbitParts) : '<p class="muted">No launches match the filters.</p>'}
    <p class="legend">${orbitParts.slice(0, 4).map(([o, c, col]) => `<span><i style="background:${col}"></i>${esc(o)} ${pctStr(c, n)}</span>`).join('')}</p>
    <h4>Launches per year</h4>
    ${seriesSvg(perYear, years, timeY, BLOC_COLORS[Math.max(0, mainBloc)])}
    <p class="source">According to the dataset, filters applied.</p>`;
  return { title: s.name, subtitle: 'Launch site', rows, html };
}

export function launchCard(data, i) {
  const { launches: L, cats, rockets } = data;
  const r = rockets[L.rocket[i]];
  const site = data.sites[L.site[i]];
  const failed = !L.success[i];
  const rows = [
    ['Date', `${MONTHS[L.month[i] - 1]} ${L.year[i]}`],
    ['Rocket', r.name],
    ['Rocket specs', `${fmt(r.payloadLeoKg)} kg to LEO · ${r.heightM} m · ${r.reusable ? 'reusable' : 'expendable'}`],
    ['Site', site.name],
    ['Country', `${cats.country[L.country[i]]} (${cats.bloc[L.bloc[i]]})`],
    ['Operator', L.operator[i] >= 0 ? cats.operator[L.operator[i]] : '–'],
    ['Mission', cats.mission_type[L.mission_type[i]]],
    ['Orbit', cats.orbit[L.orbit[i]]],
    ['Payload', L.mass[i] != null ? `${fmt(L.mass[i])} kg` : '–'],
    ['Crewed', L.crewed[i] ? 'yes' : 'no'],
    ['Outcome', failed ? `Failure: ${cats.failure_mode[L.failure_mode[i]] ?? 'unknown'}` : 'Success'],
  ];
  const badge = failed
    ? `<p class="badge" style="--c:${FAIL_COLOR}">Failed</p>`
    : `<p class="badge" style="--c:${BLOC_COLORS[L.bloc[i]]}">Reached ${esc(cats.orbit[L.orbit[i]])}</p>`;
  const html = `${badge}${rowsHtml(rows)}<p class="source">Launch ${esc(L.id[i])}, according to the dataset.</p>`;
  return { title: `${r.name}, ${L.year[i]}`, subtitle: 'Launch', rows, html };
}
