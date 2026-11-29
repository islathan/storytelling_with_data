// Launches per year as stacked bars by bloc, drawn into an <svg>. Shared by the explore
// timeline and the game's year slider, so both read the same way.
import { BLOC_COLORS } from './colors.js';

/** Draws data.yearly into `svg` (viewBox units: one per year, height H). */
export function drawHistogram(svg, data, { H = 40, bands = true, opacity = 0.8 } = {}) {
  const W = data.years.length;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  const max = Math.max(...data.yearly.map((row) => row.reduce((a, b) => a + b, 0)));
  let out = '';
  if (bands) {
    data.levels.forEach((lv, li) => {
      if (li % 2) return;
      out += `<rect class="band" x="${lv.from - data.minYear}" y="0" width="${lv.to - lv.from + 1}" height="${H}"/>`;
    });
  }
  data.yearly.forEach((row, yi) => {
    let y = H;
    row.forEach((c, b) => {
      if (!c) return;
      const h = (c / max) * (H - 2);
      y -= h;
      out += `<rect x="${yi + 0.12}" y="${y.toFixed(2)}" width="0.76" height="${h.toFixed(2)}" fill="${BLOC_COLORS[b]}" fill-opacity="${opacity}"/>`;
    });
  });
  svg.innerHTML = out;
}
