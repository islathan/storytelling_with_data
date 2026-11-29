// The four rounds of "Draw the Space Race", computed from the data: the series the
// player draws against, the axis, the globe filter for the reveal, and the copy.
// Rates and the crewed count are 5-year centered averages, so the lines are drawable.
import { createFilter, OUTCOME } from '../data.js';
import { rolling } from './rules.js';

export const ANCHOR_YEARS = 5; // 1957–1961 are given, the player draws from 1962 on

const sum = (a) => a.reduce((x, y) => x + y, 0);
const fmtN = (n) => Math.round(n).toLocaleString('en-US');

export function buildRounds(data) {
  const { years, yearly, yearlyOk, launches: L } = data;
  const total = yearly.map(sum);
  const failed = total.map((t, i) => t - yearlyOk[i]);
  const soviet = yearly.map((row) => row[0]);
  const crewed = years.map(() => 0);
  for (let i = 0; i < L.n; i++) crewed[L.year[i] - data.minYear] += L.crewed[i];

  // Share of `part` in all launches over a 5-year window, in percent.
  const rate = (part) => rolling(years, 5, (_, i) => {
    const lo = Math.max(0, i - 2), hi = i + 3;
    return (100 * sum(part.slice(lo, hi))) / Math.max(1, sum(total.slice(lo, hi)));
  });
  const avg = (v) => rolling(v, 5, (s) => sum(s) / s.length);
  const at = (series, y) => series[y - data.minYear];
  const argExt = (series, from, to, cmp) => {
    let best = from;
    for (let y = from; y <= to; y++) if (cmp(at(series, y), at(series, best))) best = y;
    return best;
  };

  const failRate = rate(failed);
  const sovietShare = rate(soviet);
  const crewedAvg = avg(crewed);
  const crewPeakY = argExt(crewedAvg, 1957, 1990, (a, b) => a > b);
  const crewLowY = argExt(crewedAvg, 1990, 2020, (a, b) => a < b);
  const decade = (y0) => sum(crewed.slice(y0 - data.minYear, y0 - data.minYear + 10));

  const peakY = argExt(total, 1957, 1989, (a, b) => a > b);
  const lowY = argExt(total, 1990, 2015, (a, b) => a < b);
  const safestY = argExt(failRate, 1990, 2020, (a, b) => a < b);
  const filter = (patch) => Object.assign(createFilter(data), patch);

  return [
    {
      id: 'launches',
      short: 'Launches',
      question: 'How many rockets were launched each year?',
      unit: 'launches per year',
      suffix: '',
      yMax: 300,
      ticks: [0, 100, 200, 300],
      truth: total,
      filter: filter({}),
      globe: 'Every launch',
      insight: `Most people draw a steady climb. Launches peak at ${at(total, peakY)} launches in ${peakY}, falls to ${at(total, lowY)} in ${lowY}, then explodes to a record ${at(total, data.maxYear)} in ${data.maxYear}.`,
    },
    {
      id: 'failures',
      short: 'Failures',
      question: 'What share of launches failed?',
      unit: '% of launches that failed · 5-year average',
      suffix: '%',
      yMax: 60,
      ticks: [0, 20, 40, 60],
      truth: failRate,
      filter: filter({ outcome: OUTCOME.FAILED }),
      globe: 'Only failed launches',
      insight: `Rockets did get safer: from ${fmtN(at(failRate, 1960))}% failures in 1960 to ${fmtN(at(failRate, safestY))}% around ${safestY}. But then the line turns up again, to ${fmtN(at(failRate, data.maxYear))}% in ${data.maxYear}. Few people see that coming.`,
    },
    {
      id: 'soviet',
      short: 'Soviet share',
      question: 'How much of it was Soviet or Russian?',
      unit: '% of all launches by the USSR / Russia · 5-year average',
      suffix: '%',
      yMax: 100,
      ticks: [0, 25, 50, 75, 100],
      truth: sovietShare,
      filter: filter({ blocMask: 1 }),
      globe: 'Only USSR / Russia',
      insight: `The USSR launched ${fmtN(at(sovietShare, 1965))}% of everything in the mid-1960s. Most people draw a cliff in 1991, but it was a slow, steady fade down to ${fmtN(at(sovietShare, data.maxYear))}% today.`,
    },
    {
      id: 'crewed',
      short: 'Crewed',
      question: 'How many launches carried people?',
      unit: 'crewed launches per year · 5-year average',
      suffix: '',
      yMax: 30,
      ticks: [0, 10, 20, 30],
      truth: crewedAvg,
      filter: filter({ crewedOnly: true }),
      globe: 'Only crewed launches',
      insight: `Crewed spaceflight peaked early: about ${fmtN(at(crewedAvg, crewPeakY))} crewed launches a year around ${crewPeakY}, ${decade(1960)} in the 1960s alone. It then faded to about ${fmtN(at(crewedAvg, crewLowY))} a year around ${crewLowY} and is only now climbing back, to ${fmtN(at(crewedAvg, data.maxYear))} a year.`,
    },
  ];
}
