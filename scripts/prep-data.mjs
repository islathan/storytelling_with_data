// Converts the raw CSVs into compact JSON for the browser and resolves the
// launches -> launch_sites join. Output goes to public/data/ (gitignored).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { csvParse, autoType } from 'd3-dsv';

const SRC = 'Space_Missions_and_Launches_1957_to_2024';
const OUT = 'public/data';
const read = (f) => csvParse(readFileSync(`${SRC}/${f}`, 'utf8'), autoType);

const sites = read('launch_sites.csv');
const launches = read('launches.csv');
const siteIndex = new Map(sites.map((s, i) => [s.site_name, i]));

// Categorical columns are stored as index + lookup table to keep the file small.
const dict = (key) => [...new Set(launches.map((l) => l[key]))].sort();
const cats = {
  country: dict('country'),
  mission_type: dict('mission_type'),
  orbit: dict('orbit'),
  rocket_era: dict('rocket_era'),
};

const data = {
  cats,
  sites: sites.map((s) => ({
    name: s.site_name,
    country: s.country,
    lat: s.latitude,
    lon: s.longitude,
    operator: s.operator,
    successRate: s.success_rate,
    latitudeAdvantage: s.latitude_advantage,
  })),
  launches: {
    n: launches.length,
    year: launches.map((l) => l.year),
    site: launches.map((l) => siteIndex.get(l.launch_site)),
    country: launches.map((l) => cats.country.indexOf(l.country)),
    mission_type: launches.map((l) => cats.mission_type.indexOf(l.mission_type)),
    orbit: launches.map((l) => cats.orbit.indexOf(l.orbit)),
    rocket_era: launches.map((l) => cats.rocket_era.indexOf(l.rocket_era)),
    success: launches.map((l) => l.launch_success),
    rocket: launches.map((l) => l.rocket),
    mass: launches.map((l) => l.payload_mass_kg),
  },
};

const orphans = data.launches.site.filter((i) => i === undefined).length;
if (orphans) throw new Error(`${orphans} launches reference an unknown site`);

mkdirSync(OUT, { recursive: true });
writeFileSync(`${OUT}/launches.json`, JSON.stringify(data));
console.log(`prep-data: ${launches.length} launches, ${sites.length} sites -> ${OUT}/launches.json`);
