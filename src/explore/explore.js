// Explore HUD: year slider, play button, country and failures-only filters, stats line.
// PLAN.md §2: moved unchanged from main.js; §4 replaces it with the full timeline and filters.
const $ = (id) => document.getElementById(id);

export function createExplore({ data, uniforms }) {
  const { cats, launches: L, minYear, maxYear } = data;

  $('range').textContent = `${minYear}–${maxYear}`;
  $('year').min = minYear;
  $('year').max = maxYear;
  cats.country.forEach((c, i) => $('country').add(new Option(c, i)));

  function updateStats() {
    const y = uniforms.uYear.value;
    const c = uniforms.uCountry.value;
    let n = 0, ok = 0;
    for (let i = 0; i < L.n; i++) {
      if (L.year[i] > y || (c >= 0 && L.country[i] !== c)) continue;
      n++;
      ok += L.success[i];
    }
    $('stats').textContent = `${n} launches · ${n ? Math.round((100 * ok) / n) : 0}% successful`;
  }

  function setYear(y) {
    uniforms.uYear.value = y;
    $('year').value = y;
    $('year-out').textContent = y;
    updateStats();
  }

  $('year').addEventListener('input', (e) => setYear(+e.target.value));
  $('country').addEventListener('change', (e) => {
    uniforms.uCountry.value = e.target.value === '' ? -1 : +e.target.value;
    updateStats();
  });
  $('failed').addEventListener('change', (e) => (uniforms.uFailedOnly.value = e.target.checked ? 1 : 0));

  let playing = false;
  let last = 0;
  const setPlaying = (p) => { playing = p; $('play').textContent = p ? '⏸' : '▶'; };
  $('play').addEventListener('click', () => {
    setPlaying(!playing);
    if (playing && uniforms.uYear.value >= maxYear) setYear(minYear);
  });

  setYear(maxYear);

  return {
    getYear: () => uniforms.uYear.value,
    /** Called every frame with the animation-loop timestamp (ms). */
    update(t) {
      if (!playing || t - last <= 150) return;
      last = t;
      const y = uniforms.uYear.value + 1;
      if (y > maxYear) setPlaying(false);
      else setYear(y);
    },
  };
}
