// The landing page: an autoplaying replay of every launch from 1957 to 2024, with a
// big year counter, a live launch count, chapter captions that move the camera, and
// the calls to action. Loops after a pause at the end.
import { latLonToVec3 } from '../scene/globe.js';
import { createFilter } from '../data.js';
import { colorizeBlocs } from '../lib/colors.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString('en-US');
const SPEED = 2.1; // playback speed: 1.4 years per second, about 48 s for the whole history
const HOLD_S = 9; // pause on the full sky before the loop restarts
const OVERVIEW = 4.4;

export function createIntro({ data, view, launches, playback }) {
  const { story, levels, levelInsights } = data;
  const n = data.launches.n;
  const captions = [
    { y: data.minYear, kicker: `${data.minYear}`, title: 'One rocket', focus: [46, 64], dist: 3.6,
      text: 'The dataset begins with a single launch. Every point you will see is a payload in orbit, every red flash a failure.' },
    ...levels.map((lv, i) => ({
      y: i === 0 ? data.minYear + 3 : lv.from,
      kicker: `${lv.from}–${lv.to}`,
      title: lv.title,
      text: levelInsights[i],
      focus: [[45, -10], [58, 45], null, [30, -60]][i],
      dist: [4.1, 3.9, OVERVIEW, 4.1][i],
    })),
    { y: story.chinaOverRussia, kicker: `${story.chinaOverRussia}`, title: 'China takes the lead', focus: [36, 105], dist: 3.9,
      text: 'For the first time, China launches more rockets than Russia, according to the dataset.' },
  ].sort((a, b) => a.y - b.y);
  const ending = { kicker: `${data.minYear}–${data.maxYear}`, title: `${fmt(n)} launches later`,
    text: 'The sky is full. Can you tell the decades apart? Play Guess the Sky, or explore every launch yourself.' };

  let active = false;
  let shown = -1;
  let endT = null;

  // Launches up to time y, by binary search over the time-sorted launch times.
  const sortedT = Float64Array.from(data.order, (i) => data.tY[i]);
  const countUntil = (y) => { let lo = 0, hi = sortedT.length; while (lo < hi) { const m = (lo + hi) >> 1; if (sortedT[m] <= y) lo = m + 1; else hi = m; } return lo; };

  function caption(c) {
    const el = $('i-caption');
    el.classList.remove('in');
    void el.offsetWidth; // restart the CSS transition
    $('i-kicker').textContent = c.kicker;
    $('i-title').textContent = c.title;
    $('i-text').innerHTML = colorizeBlocs(c.text);
    el.classList.add('in');
  }

  function restart() {
    shown = -1;
    endT = null;
    launches.setFilter(createFilter(data));
    playback.setSpeed(SPEED);
    playback.seek(data.minYear);
    playback.play(true);
    document.body.classList.remove('intro-ended');
  }

  // Chapter ticks on the progress line.
  $('i-ticks').innerHTML = levels.map((lv) =>
    `<span style="left:${((lv.from - data.minYear) / (data.maxYear + 1 - data.minYear)) * 100}%">${lv.title}</span>`).join('');

  return {
    enter() {
      active = true;
      document.body.classList.add('mode-intro');
      view.setAutoRotate(true);
      if (innerWidth > 860) view.setShift(0.17);
      else view.setShift(0, innerWidth < innerHeight ? 0.13 : 0);
      view.flyTo(latLonToVec3(30, 20), { distance: OVERVIEW, ms: 2200 });
      restart();
    },
    leave() {
      active = false;
      playback.play(false);
      playback.setSpeed(1);
      document.body.classList.remove('mode-intro', 'intro-ended');
      view.setShift(0);
    },
    update(now) {
      if (!active) return;
      const t = playback.timeY;
      $('i-year').textContent = Math.floor(Math.min(t, data.maxYear));
      $('i-count').textContent = fmt(countUntil(t));
      $('i-progress').style.transform = `scaleX(${(t - data.minYear) / (playback.end - data.minYear)})`;
      const next = shown + 1;
      if (next < captions.length && t >= captions[next].y) {
        shown = next;
        const c = captions[next];
        caption(c);
        // Fly only when the visitor hasn't just moved the globe themselves.
        if (view.idleFor() > 5) view.flyTo(c.focus ? latLonToVec3(...c.focus) : view.camera.position.clone(), { distance: c.dist, ms: 2600 });
      }
      if (!playback.playing && endT === null) {
        endT = now;
        caption(ending);
        document.body.classList.add('intro-ended');
        view.flyTo(view.camera.position.clone(), { distance: OVERVIEW + 0.6, ms: 3000 });
      }
      if (endT !== null && now - endT > HOLD_S) restart();
    },
  };
}
