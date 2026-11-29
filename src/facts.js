// What the dataset says about one year: totals, the leading bloc, the busiest site and
// notable firsts. Used by the game's result card.
const firstYearCache = new WeakMap();

function firstYears(data) {
  if (!firstYearCache.has(data)) {
    const first = data.cats.bloc.map((_, b) => data.years.find((y, yi) => data.yearly[yi][b] > 0));
    firstYearCache.set(data, first);
  }
  return firstYearCache.get(data);
}

export function yearFacts(data, y) {
  const { launches: L, cats, story } = data;
  const yi = y - data.minYear;
  const row = data.yearly[yi];
  const total = row.reduce((a, b) => a + b, 0);
  const failed = total - data.yearlyOk[yi];
  const topBloc = row.indexOf(Math.max(...row));
  const siteC = new Map();
  let crewed = 0;
  for (let i = 0; i < L.n; i++) {
    if (L.year[i] !== y) continue;
    siteC.set(L.site[i], (siteC.get(L.site[i]) || 0) + 1);
    crewed += L.crewed[i];
  }
  const topSite = [...siteC.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const max = Math.max(...data.yearly.map((r) => r.reduce((a, b) => a + b, 0)));

  const notes = [];
  if (y === data.minYear) notes.push('The year the dataset begins.');
  if (total === max) notes.push('The busiest year in the whole dataset.');
  if (y === story.peakYear) notes.push('The Cold War peak in this dataset.');
  if (y === story.chinaOverRussia) notes.push('The first year China out-launched Russia.');
  firstYears(data).forEach((fy, b) => { if (fy === y && y !== data.minYear && cats.bloc[b] !== 'Other') notes.push(`${cats.bloc[b]}'s first launch in the dataset.`); });
  if (total && failed / total >= 0.3) notes.push(`${Math.round((100 * failed) / total)}% of launches failed.`);

  return {
    total,
    failed,
    crewed,
    topBloc: cats.bloc[topBloc],
    topBlocIndex: topBloc,
    topBlocShare: total ? Math.round((100 * row[topBloc]) / total) : 0,
    topSite: topSite !== undefined ? data.sites[topSite].name : '–',
    chapter: data.levels.find((lv) => y >= lv.from && y <= lv.to)?.title ?? '',
    notes,
  };
}
