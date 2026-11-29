// Converts the raw CSVs into one compact JSON file for the browser
// (public/data/launches.json, gitignored). See PLAN.md §1 for the schema.
//
// - launches are stored column-wise, sorted by time, categorical columns as
//   indices into `cats`, site/rocket resolved to indices into `sites`/`rockets`
// - per-site figures are recomputed from launches.csv (the CSV totals are inconsistent)
// - chapters, story figures, yearly series, coastlines and land dots for the globe
// - assertions throw so a broken dataset fails `npm run dev` / `npm run build`
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { csvParse, autoType } from 'd3-dsv';
import { mesh, feature } from 'topojson-client';

const require = createRequire(import.meta.url);
const SRC = 'Space_Missions_and_Launches_1957_to_2024';
const OUT = 'public/data';
const read = (f) => csvParse(readFileSync(`${SRC}/${f}`, 'utf8'), autoType);
const assert = (ok, msg) => { if (!ok) throw new Error(`prep-data: ${msg}`); };
const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);

const sitesCsv = read('launch_sites.csv');
const rocketsCsv = read('rockets.csv');
const launches = read('launches.csv').sort(
  (a, b) => a.year - b.year || a.month - b.month || a.launch_id.localeCompare(b.launch_id),
);

// --- lookups ---------------------------------------------------------------
// Fixed order: also the palette order and the unlock-grid row order.
const BLOCS = ['USSR/Russia', 'USA', 'China', 'Europe', 'Japan', 'India', 'Other'];
const blocOf = (country) => (country === 'USSR' || country === 'Russia' ? 0 : BLOCS.indexOf(country));

const dict = (key) => [...new Set(launches.map((l) => l[key]).filter((v) => v !== null && v !== ''))].sort();
const cats = {
  bloc: BLOCS,
  country: dict('country'),
  mission_type: dict('mission_type'),
  orbit: dict('orbit'),
  rocket_era: dict('rocket_era'),
  failure_mode: dict('failure_mode'),
  operator: dict('operator'),
};
const idx = (key, v) => (v === null || v === '' ? -1 : cats[key].indexOf(v));

const siteIndex = new Map(sitesCsv.map((s, i) => [s.site_name, i]));
const usedRockets = [...new Set(launches.map((l) => l.rocket))];
const rocketCsvByName = new Map(rocketsCsv.map((r) => [r.rocket, r]));
const missingRockets = usedRockets.filter((r) => !rocketCsvByName.has(r));
assert(!missingRockets.length, `unknown rockets: ${missingRockets.join(', ')}`);
const rocketIndex = new Map(usedRockets.map((r, i) => [r, i]));

const missingSites = launches.filter((l) => !siteIndex.has(l.launch_site));
assert(!missingSites.length, `${missingSites.length} launches reference an unknown site`);
const unknownBloc = launches.filter((l) => blocOf(l.country) < 0);
assert(!unknownBloc.length, `unknown country bucket: ${unknownBloc[0]?.country}`);

// --- launches (column-wise) -----------------------------------------------
const col = (fn) => launches.map(fn);
const L = {
  n: launches.length,
  id: col((l) => l.launch_id),
  year: col((l) => l.year),
  month: col((l) => l.month),
  site: col((l) => siteIndex.get(l.launch_site)),
  bloc: col((l) => blocOf(l.country)),
  country: col((l) => idx('country', l.country)),
  operator: col((l) => idx('operator', l.operator)),
  mission_type: col((l) => idx('mission_type', l.mission_type)),
  orbit: col((l) => idx('orbit', l.orbit)),
  rocket_era: col((l) => idx('rocket_era', l.rocket_era)),
  rocket: col((l) => rocketIndex.get(l.rocket)),
  success: col((l) => (l.launch_success ? 1 : 0)),
  failure_mode: col((l) => (l.launch_success ? -1 : idx('failure_mode', l.failure_mode))),
  crewed: col((l) => (l.crewed ? 1 : 0)),
  mass: col((l) => l.payload_mass_kg),
};
assert(L.n === 7500, `expected 7500 launches, got ${L.n}`);

// --- rockets / sites --------------------------------------------------------
const rockets = usedRockets.map((name) => {
  const r = rocketCsvByName.get(name);
  return {
    name,
    payloadLeoKg: r.payload_to_leo_kg,
    heightM: r.height_m,
    massT: r.mass_tonnes,
    propellant: r.propellant,
    reusable: r.reusable ? 1 : 0,
    era: r.era,
  };
});

const siteCount = new Array(sitesCsv.length).fill(0);
const siteOk = new Array(sitesCsv.length).fill(0);
for (let i = 0; i < L.n; i++) {
  siteCount[L.site[i]]++;
  siteOk[L.site[i]] += L.success[i];
}
const sites = sitesCsv.map((s, i) => ({
  name: s.site_name,
  country: s.country,
  lat: s.latitude,
  lon: s.longitude,
  operator: s.operator,
  launches: siteCount[i],
  successRate: siteCount[i] ? +(siteOk[i] / siteCount[i]).toFixed(3) : null,
  latitudeAdvantage: s.latitude_advantage,
}));

// --- chapters ---------------------------------------------------------------
const levels = [
  { id: 1, title: 'The Race', from: 1957, to: 1969 },
  { id: 2, title: 'Cold War Routine', from: 1970, to: 1989 },
  { id: 3, title: 'The Slump', from: 1990, to: 2009 },
  { id: 4, title: 'The New Boom', from: 2010, to: 2024 },
];
const [minYear, maxYear] = [L.year[0], L.year[L.n - 1]];
assert(levels[0].from === minYear && levels.at(-1).to === maxYear, 'levels do not span the data');
levels.forEach((lv, i) => i && assert(lv.from === levels[i - 1].to + 1, `gap before level ${lv.id}`));

// --- yearly series ----------------------------------------------------------
const years = [];
for (let y = minYear; y <= maxYear; y++) years.push(y);
const yearly = years.map(() => BLOCS.map(() => 0));
const yearlyOk = years.map(() => 0);
for (let i = 0; i < L.n; i++) {
  yearly[L.year[i] - minYear][L.bloc[i]]++;
  yearlyOk[L.year[i] - minYear] += L.success[i];
}
const yearTotal = (y) => yearly[y - minYear].reduce((a, b) => a + b, 0);

// --- story insights (numbers from the v2 storyboard, recomputed and checked) --
const inRange = (from, to, pred = () => true) => {
  let n = 0, hit = 0;
  for (let i = 0; i < L.n; i++) {
    if (L.year[i] < from || L.year[i] > to) continue;
    n++;
    if (pred(i)) hit++;
  }
  return [hit, n];
};
const ussrShare6569 = pct(...inRange(1965, 1969, (i) => L.bloc[i] === 0));
const success60s = pct(...inRange(1960, 1969, (i) => L.success[i] === 1));
let peakYear = 1970;
for (let y = 1970; y <= 1989; y++) if (yearTotal(y) > yearTotal(peakYear)) peakYear = y;
const success70s = pct(...inRange(1970, 1979, (i) => L.success[i] === 1));
const success80s = pct(...inRange(1980, 1989, (i) => L.success[i] === 1));
const avg0004 = Math.round([2000, 2001, 2002, 2003, 2004].reduce((s, y) => s + yearTotal(y), 0) / 5);
const share2024 = (b) => pct(...inRange(2020, 2024, (i) => L.bloc[i] === b));
const russiaShare = pct(...inRange(2020, 2024, (i) => cats.country[L.country[i]] === 'Russia'));

// First year China (bloc 2) launched more rockets than USSR/Russia (bloc 0).
const chinaOverRussia = years.find((y) => y >= 2000 && yearly[y - minYear][2] > yearly[y - minYear][0]);

const story = {
  ussrShare6569, success60s, peakYear, peak: yearTotal(peakYear), success70s, success80s,
  avg0004, n2024: yearTotal(2024), usa2024: share2024(1), china2024: share2024(2), russia2024: russiaShare,
  chinaOverRussia,
};
// The concept text and the intro captions quote these figures. If the data changes, check the text.
const expected = { ussrShare6569: 62, success60s: 66, peakYear: 1982, peak: 165, n2024: 265, usa2024: 46, china2024: 30, russia2024: 9, chinaOverRussia: 2016 };
for (const [k, v] of Object.entries(expected)) assert(story[k] === v, `story figure ${k} is ${story[k]}, concept says ${v}`);

const levelInsights = [
  `The USSR and the USA dominate: the USSR has ${story.ussrShare6569}% of all launches in 1965–1969. Only ${story.success60s}% of launches in the 1960s succeed.`,
  `Routine sets in: up to ${story.peak} launches per year (${story.peakYear}), and the success rate climbs to ${Math.min(success70s, success80s)}–${Math.max(success70s, success80s)}%.`,
  `After the Cold War the number of launches drops to about ${story.avg0004} per year (2000–2004).`,
  `A new boom: a record ${story.n2024} launches in 2024. In 2020–2024, ${story.usa2024}% come from the USA, ${story.china2024}% from China and only ${story.russia2024}% from Russia.`,
];


// --- coastlines -------------------------------------------------------------
const land = require('world-atlas/land-110m.json');
const coastlines = mesh(land, land.objects.land).coordinates.map((line) =>
  line.map(([lon, lat]) => [+lon.toFixed(2), +lat.toFixed(2)]),
);

// --- land dots: the globe's dot-matrix continents ----------------------------
// Rows of evenly spaced dots, kept where they fall on land (planar point-in-polygon
// on lon/lat; Natural Earth polygons are cut at the antimeridian, so this holds).
const DOT_DEG = 1.3;
const polys = feature(land, land.objects.land).features.flatMap((f) =>
  f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates);
const boxes = polys.map((rings) => {
  const xs = rings[0].map((p) => p[0]), ys = rings[0].map((p) => p[1]);
  return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
});
const inRing = (ring, x, y) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const onLand = (lon, lat) => polys.some((rings, k) => {
  const [x0, x1, y0, y1] = boxes[k];
  if (lon < x0 || lon > x1 || lat < y0 || lat > y1) return false;
  return rings.reduce((inside, ring) => inside !== inRing(ring, lon, lat), false); // even-odd: holes cancel
});
const landDots = [];
for (let lat = -84; lat <= 84; lat += DOT_DEG) {
  const n = Math.round((360 * Math.cos((lat * Math.PI) / 180)) / DOT_DEG);
  for (let k = 0; k < n; k++) {
    const lon = -180 + ((k + (Math.round(lat / DOT_DEG) % 2) * 0.5) * 360) / n;
    if (onLand(lon, lat)) landDots.push(+lat.toFixed(1), +lon.toFixed(1));
  }
}
assert(onLand(10, 50) && !onLand(-30, 30) && onLand(0, -80), 'land test: Germany, Atlantic, Antarctica');

// --- write ------------------------------------------------------------------
const data = { cats, sites, rockets, launches: L, levels, levelInsights, years, yearly, yearlyOk, story, coastlines, landDots };
mkdirSync(OUT, { recursive: true });
const json = JSON.stringify(data);
writeFileSync(`${OUT}/launches.json`, json);
console.log(
  `prep-data: ${L.n} launches, ${sites.length} sites, ${rockets.length} rockets, ` +
  `${landDots.length / 2} land dots -> ${OUT}/launches.json (${Math.round(json.length / 1024)} KB)`,
);
