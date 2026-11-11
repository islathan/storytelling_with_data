// 7×4 unlock grid (PLAN.md §7). Unlocked cells show the real launch count, colored
// on a log scale, so the finished grid doubles as a heatmap of the space race.
import { HEAT_STOPS } from '../lib/colors.js';

const lerpHex = (a, b, t) => {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (s) => Math.round(((pa >> s) & 255) + (((pb >> s) & 255) - ((pa >> s) & 255)) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
};
/** Heat color for t in 0..1. */
export function heat(t) {
  const x = Math.min(1, Math.max(0, t)) * (HEAT_STOPS.length - 1);
  const i = Math.min(HEAT_STOPS.length - 2, Math.floor(x));
  return lerpHex(HEAT_STOPS[i], HEAT_STOPS[i + 1], x - i);
}

export function createGrid(container, data) {
  const max = Math.max(...data.game.flat().map((c) => c.launches));
  const scale = (n) => Math.log1p(n) / Math.log1p(max);
  container.innerHTML = `
    <table>
      <thead><tr><th></th>${data.levels.map((lv) => `<th title="${lv.title}">${lv.from}–${String(lv.to).slice(2)}</th>`).join('')}</tr></thead>
      <tbody>${data.cats.bloc.map((b, bi) => `<tr data-bloc="${bi}"><th>${b}</th>${data.levels.map((_, li) =>
        `<td data-b="${bi}" data-l="${li}"></td>`).join('')}</tr>`).join('')}</tbody>
    </table>
    <p class="grid-legend"><span>0</span><i></i><span>${max.toLocaleString('en-US')} launches</span></p>`;
  container.querySelector('.grid-legend i').style.background =
    `linear-gradient(90deg, ${HEAT_STOPS.join(',')})`;
  const cell = (b, l) => container.querySelector(`td[data-b="${b}"][data-l="${l}"]`);

  return {
    /**
     * @param {{ unlocked: (boolean|'empty')[][], bloc: number, level: number, revealAll?: boolean }} s
     */
    render({ unlocked, bloc, level, revealAll = false }) {
      container.querySelectorAll('tr[data-bloc]').forEach((tr) => tr.classList.toggle('mine', +tr.dataset.bloc === bloc));
      data.game.forEach((row, b) => row.forEach((c, l) => {
        const td = cell(b, l);
        const state = unlocked[b][l];
        const show = revealAll || state === true;
        td.className = '';
        td.style.background = '';
        td.style.color = '';
        if (c.launches === 0) { td.textContent = '—'; td.className = 'empty'; return; }
        if (show) {
          const t = scale(c.launches);
          td.textContent = c.launches.toLocaleString('en-US');
          td.style.background = heat(t);
          td.style.color = t > 0.6 ? '#05070d' : '#fff';
          td.className = 'open';
        } else {
          td.textContent = '';
          td.className = 'locked';
        }
        if (b === bloc && l === level && !revealAll) td.classList.add('current');
      }));
    },
  };
}
