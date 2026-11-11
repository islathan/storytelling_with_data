// Converts the raw CSVs into one compact JSON file for the browser
// (public/data/launches.json, gitignored). See PLAN.md §1 for the schema.
//
// - launches are stored column-wise, sorted by time, categorical columns as
//   indices into `cats`, site/rocket resolved to indices into `sites`/`rockets`
// - per-site figures are recomputed from launches.csv (the CSV totals are inconsistent)
// - game targets per bloc and level, story insights, yearly series, coastlines
// - assertions throw so a broken dataset fails `npm run dev` / `npm run build`
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { csvParse, autoType } from 'd3-dsv';
import { mesh } from 'topojson-client';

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

// --- levels and game targets -----------------------------------------------
const levels = [
  { id: 1, title: 'The Race', from: 1957, to: 1969, durationS: 20 },
  { id: 2, title: 'Cold War Routine', from: 1970, to: 1989, durationS: 30 },
  { id: 3, title: 'The Slump', from: 1990, to: 2009, durationS: 25 },
  { id: 4, title: 'The New Boom', from: 2010, to: 2024, durationS: 30 },
];
const [minYear, maxYear] = [L.year[0], L.year[L.n - 1]];
assert(levels[0].from === minYear && levels.at(-1).to === maxYear, 'levels do not span the data');
levels.forEach((lv, i) => i && assert(lv.from === levels[i - 1].to + 1, `gap before level ${lv.id}`));
const levelOf = (y) => levels.findIndex((lv) => y >= lv.from && y <= lv.to);

const top = (counter) => [...counter.entries()].sort((a, b) => b[1] - a[1]);
const levelTotals = levels.map(() => 0);
for (let i = 0; i < L.n; i++) levelTotals[levelOf(L.year[i])]++;

// Launches per bloc and level: the 7×4 space-race grid shown in the finale.
const game = BLOCS.map((_, b) =>
  levels.map((lv, li) => {
    let launchesN = 0, failures = 0;
    const siteC = new Map();
    for (let i = 0; i < L.n; i++) {
      if (L.bloc[i] !== b || levelOf(L.year[i]) !== li) continue;
      launchesN++;
      failures += 1 - L.success[i];
      siteC.set(L.site[i], (siteC.get(L.site[i]) || 0) + 1);
    }
    return {
      launches: launchesN,
      failRate: launchesN ? +(failures / launchesN).toFixed(3) : 0,
      shareOfLevel: +(launchesN / levelTotals[li]).toFixed(3),
      topSite: launchesN ? top(siteC)[0][0] : -1,
    };
  }),
);
const gameTotal = game.flat().reduce((s, c) => s + c.launches, 0);
assert(gameTotal === L.n, `grid cells sum to ${gameTotal}, not ${L.n}`);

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

const story = {
  ussrShare6569, success60s, peakYear, peak: yearTotal(peakYear), success70s, success80s,
  avg0004, n2024: yearTotal(2024), usa2024: share2024(1), china2024: share2024(2), russia2024: russiaShare,
};
// The concept text quotes these figures. If the data changes, update the text in PLAN.md and the concept.
const expected = { ussrShare6569: 62, success60s: 66, peakYear: 1982, peak: 165, n2024: 265, usa2024: 46, china2024: 30, russia2024: 9 };
for (const [k, v] of Object.entries(expected)) assert(story[k] === v, `story figure ${k} is ${story[k]}, concept says ${v}`);

const levelInsights = [
  `The USSR and the USA dominate: the USSR has ${story.ussrShare6569}% of all launches in 1965–1969. Only ${story.success60s}% of launches in the 1960s succeed.`,
  `Routine sets in: up to ${story.peak} launches per year (${story.peakYear}), and the success rate climbs to ${Math.min(success70s, success80s)}–${Math.max(success70s, success80s)}%.`,
  `After the Cold War the number of launches drops to about ${story.avg0004} per year (2000–2004).`,
  `A new boom: a record ${story.n2024} launches in 2024. In 2020–2024, ${story.usa2024}% come from the USA, ${story.china2024}% from China and only ${story.russia2024}% from Russia.`,
];


// --- quiz: 10 story rounds (PLAN.md "The 10 rounds") --------------------------
// HL rounds compare a known card with a hidden one; year rounds ask for a year.
// `expect` pins the answer the round was written for: if the data changes, the
// build fails here instead of the quiz silently telling a different story.
const QUIZ = [
  { chapter: 0, type: 'hl', prompt: 'Who launched more rockets during the space race?',
    known: { label: 'USA, 1957–1969', bloc: 'USA', from: 1957, to: 1969, metric: 'launches' },
    hidden: { label: 'USSR, 1957–1969', bloc: 'USSR/Russia', from: 1957, to: 1969, metric: 'launches' },
    expect: 'higher',
    insight: 'The USSR led the race: in 1965–1969 it made 62% of all launches, according to the dataset.' },
  { chapter: 0, type: 'hl', prompt: 'Whose rockets failed more often?',
    known: { label: 'USSR, 1957–1969', bloc: 'USSR/Russia', from: 1957, to: 1969, metric: 'failRate' },
    hidden: { label: 'USA, 1957–1969', bloc: 'USA', from: 1957, to: 1969, metric: 'failRate' },
    expect: 'higher',
    insight: 'Early American rockets failed even more often than Soviet ones: about two in five, according to the dataset.' },
  { chapter: 1, type: 'year', prompt: 'In which year of the Cold War were the most rockets launched?',
    question: 'peakYear', from: 1970, to: 1989, expectYear: 1982,
    scope: { from: 1970, to: 1989 }, // launches the camera should frame
    insight: 'Launches became routine: 165 in 1982, the Cold War peak in the dataset.' },
  { chapter: 1, type: 'hl', prompt: 'Which cosmodrome was busier during the Cold War?',
    known: { label: 'Baikonur, 1970–1989', sitePrefix: 'Baikonur', from: 1970, to: 1989, metric: 'launches' },
    hidden: { label: 'Plesetsk, 1970–1989', sitePrefix: 'Plesetsk', from: 1970, to: 1989, metric: 'launches' },
    expect: 'higher',
    insight: 'The northern military cosmodrome Plesetsk was the busiest site of the Cold War, according to the dataset.' },
  { chapter: 2, type: 'hl', prompt: 'What happened after the Soviet Union collapsed?',
    known: { label: 'USSR/Russia, 1970–1989', bloc: 'USSR/Russia', from: 1970, to: 1989, metric: 'launches' },
    hidden: { label: 'USSR/Russia, 1990–2009', bloc: 'USSR/Russia', from: 1990, to: 2009, metric: 'launches' },
    expect: 'lower',
    insight: 'Russian launches dropped by more than half after the Cold War, according to the dataset.' },
  { chapter: 2, type: 'hl', prompt: 'A close one: who launched more in the slump years?',
    known: { label: 'China, 1990–2009', bloc: 'China', from: 1990, to: 2009, metric: 'launches' },
    hidden: { label: 'Europe, 1990–2009', bloc: 'Europe', from: 1990, to: 2009, metric: 'launches' },
    expect: 'higher',
    insight: 'Europe edged out China by just five launches in 1990–2009, according to the dataset. China\'s boom was still to come.' },
  { chapter: 3, type: 'year', prompt: 'In which year did China first launch more rockets than Russia?',
    question: 'firstYearAOverB', a: 'China', b: 'USSR/Russia', aLabel: 'China', bLabel: 'Russia', from: 2010, to: 2024, expectYear: 2016,
    scope: { blocs: ['China', 'USSR/Russia'], from: 2010, to: 2024 },
    insight: 'From 2016 on, China launched more rockets than Russia in most years, according to the dataset.' },
  { chapter: 3, type: 'hl', prompt: 'Whose rockets fail more often today?',
    known: { label: 'USA, 2010–2024', bloc: 'USA', from: 2010, to: 2024, metric: 'failRate' },
    hidden: { label: 'China, 2010–2024', bloc: 'China', from: 2010, to: 2024, metric: 'failRate' },
    expect: 'lower',
    insight: 'In the dataset, Chinese rockets fail far less often than American ones in 2010–2024 (7% vs 17%).' },
  { chapter: 3, type: 'hl', prompt: 'Is today busier than the Cold War peak?',
    known: { label: 'All launches in 1982', from: 1982, to: 1982, metric: 'launches' },
    hidden: { label: 'All launches in 2024', from: 2024, to: 2024, metric: 'launches' },
    expect: 'higher',
    insight: '2024 set a new record with 265 launches, 100 more than the Cold War peak, according to the dataset.' },
  { chapter: 3, type: 'hl', prompt: 'Crewed spaceflight: then and now?',
    known: { label: 'Crewed launches, 1957–1969', crewed: true, from: 1957, to: 1969, metric: 'launches' },
    hidden: { label: 'Crewed launches, 2010–2024', crewed: true, from: 2010, to: 2024, metric: 'launches' },
    expect: 'lower',
    insight: 'More crewed launches in the 1960s than today? Real history says otherwise. Keep that in mind for the finale.' },
];

function resolveEntity(e) {
  const match = { from: e.from, to: e.to, blocs: null, sites: null, crewed: null };
  if (e.bloc) {
    const b = BLOCS.indexOf(e.bloc);
    assert(b >= 0, `quiz: unknown bloc ${e.bloc}`);
    match.blocs = [b];
  }
  if (e.sitePrefix) {
    match.sites = sites.map((s, i) => (s.name.startsWith(e.sitePrefix) ? i : -1)).filter((i) => i >= 0);
    assert(match.sites.length, `quiz: no site starts with ${e.sitePrefix}`);
  }
  if (e.crewed) match.crewed = 1;
  let n = 0, failed = 0;
  for (let i = 0; i < L.n; i++) {
    if (L.year[i] < e.from || L.year[i] > e.to) continue;
    if (match.blocs && !match.blocs.includes(L.bloc[i])) continue;
    if (match.sites && !match.sites.includes(L.site[i])) continue;
    if (match.crewed !== null && L.crewed[i] !== match.crewed) continue;
    n++;
    failed += 1 - L.success[i];
  }
  assert(n > 0, `quiz: no launches for ${e.label}`);
  const value = e.metric === 'failRate' ? failed / n : n;
  const display = e.metric === 'failRate' ? `${Math.round(value * 100)}% failed` : `${n.toLocaleString('en-US')} launches`;
  return { label: e.label, metric: e.metric, value, display, match };
}

/**
 * Camera target for a round: the launch-weighted center of the sites the round is
 * about. `strength` near 1 means the launches cluster in one region; near 0 they are
 * spread around the globe and the game zooms out instead. `site` is the busiest site,
 * named in a caption so a view of e.g. Kourou (French Guiana) explains itself.
 */
function focusOf({ blocs = null, sites: siteIdx = null, crewed = null, from, to }) {
  const blocIdx = blocs?.map((b) => (typeof b === 'number' ? b : BLOCS.indexOf(b)));
  const count = new Array(sites.length).fill(0);
  for (let i = 0; i < L.n; i++) {
    if (L.year[i] < from || L.year[i] > to) continue;
    if (blocIdx && !blocIdx.includes(L.bloc[i])) continue;
    if (siteIdx && !siteIdx.includes(L.site[i])) continue;
    if (crewed !== null && crewed !== undefined && L.crewed[i] !== crewed) continue;
    count[L.site[i]]++;
  }
  const rad = Math.PI / 180;
  let x = 0, y = 0, z = 0, n = 0;
  count.forEach((c, i) => {
    if (!c) return;
    const { lat, lon } = sites[i];
    x += c * Math.cos(lat * rad) * Math.cos(lon * rad);
    y += c * Math.cos(lat * rad) * Math.sin(lon * rad);
    z += c * Math.sin(lat * rad);
    n += c;
  });
  assert(n > 0, `quiz focus: no launches ${from}–${to}`);
  const len = Math.hypot(x, y, z) / n;
  const top = count.indexOf(Math.max(...count));
  return {
    lat: +(Math.atan2(z, Math.hypot(x, y)) / rad).toFixed(2),
    lon: +(Math.atan2(y, x) / rad).toFixed(2),
    strength: +len.toFixed(2),
    site: top,
    siteShare: +(count[top] / n).toFixed(2),
  };
}

const blocYear = (b, y) => yearly[y - minYear][BLOCS.indexOf(b)];
const quiz = QUIZ.map((q, idx) => {
  const where = `quiz round ${idx + 1}`;
  if (q.type === 'hl') {
    const known = resolveEntity(q.known);
    const hidden = resolveEntity(q.hidden);
    assert(known.metric === hidden.metric, `${where}: metrics differ`);
    assert(known.value !== hidden.value, `${where}: tie (${known.value})`);
    const answer = hidden.value > known.value ? 'higher' : 'lower';
    assert(answer === q.expect, `${where}: answer is ${answer}, the round was written for ${q.expect}`);
    return { type: 'hl', chapter: q.chapter, prompt: q.prompt, known, hidden, answer, insight: q.insight, focus: focusOf(hidden.match) };
  }
  const span = [];
  for (let y = q.from; y <= q.to; y++) span.push(y);
  let answer, series;
  if (q.question === 'peakYear') {
    const totals = span.map(yearTotal);
    const max = Math.max(...totals);
    assert(totals.filter((t) => t === max).length === 1, `${where}: peak year is not unique`);
    answer = span[totals.indexOf(max)];
    series = { years: span, a: totals, aLabel: 'All launches' };
  } else {
    const a = span.map((y) => blocYear(q.a, y));
    const b = span.map((y) => blocYear(q.b, y));
    const i = span.findIndex((_, k) => a[k] > b[k]);
    assert(i >= 0, `${where}: ${q.a} never exceeds ${q.b}`);
    answer = span[i];
    series = { years: span, a, b, aLabel: q.aLabel, bLabel: q.bLabel };
  }
  assert(answer === q.expectYear, `${where}: answer is ${answer}, the round was written for ${q.expectYear}`);
  return { type: 'year', chapter: q.chapter, prompt: q.prompt, from: q.from, to: q.to, answer, series, insight: q.insight, focus: focusOf(q.scope) };
});

// --- coastlines -------------------------------------------------------------
const land = require('world-atlas/land-110m.json');
const coastlines = mesh(land, land.objects.land).coordinates.map((line) =>
  line.map(([lon, lat]) => [+lon.toFixed(2), +lat.toFixed(2)]),
);

// --- write ------------------------------------------------------------------
const data = { cats, sites, rockets, launches: L, levels, levelInsights, game, quiz, years, yearly, yearlyOk, story, coastlines };
mkdirSync(OUT, { recursive: true });
const json = JSON.stringify(data);
writeFileSync(`${OUT}/launches.json`, json);
console.log(
  `prep-data: ${L.n} launches, ${sites.length} sites, ${rockets.length} rockets, ` +
  `${coastlines.length} coastlines -> ${OUT}/launches.json (${Math.round(json.length / 1024)} KB)`,
);
