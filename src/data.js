// Loads the JSON written by scripts/prep-data.mjs (schema: PLAN.md §1).
// The filter predicate shared with the shader (passesFilter) arrives with §3.

export async function loadData() {
  const res = await fetch('/data/launches.json');
  if (!res.ok) throw new Error(`/data/launches.json: ${res.status} (run npm run prep-data)`);
  const data = await res.json();
  data.minYear = data.years[0];
  data.maxYear = data.years.at(-1);
  return data;
}
