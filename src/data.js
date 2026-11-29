// Loads the JSON written by scripts/prep-data.mjs (schema: PLAN.md §1) and derives
// per-launch values the scene needs: time as a fractional year, resting positions
// in the orbit shells, a time-sorted index, and the filter predicate that mirrors
// the point shader (PLAN.md §3).
import * as THREE from 'three';
import { R, latLonToVec3 } from './scene/globe.js';
import { hashString } from './lib/rng.js';

/** Shell radii in globe radii. Not to scale; chosen for readability. */
export const ORBIT_RADIUS = {
  LEO: 1.08, ISS: 1.1, SSO: 1.12, MEO: 1.4, HEO: 1.55, GTO: 1.65, GEO: 1.85, TLI: 2.4, Interplanetary: 3.0,
};
/** Orbits that leave the scene: rockets fly out and fade, no resting point. */
export const ESCAPE_ORBITS = new Set(['TLI', 'Interplanetary']);

export async function loadData() {
  const url = `${import.meta.env.BASE_URL}data/launches.json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status} (run npm run prep-data)`);
  const data = await res.json();
  derive(data);
  return data;
}

function derive(data) {
  const { launches: L, sites, cats } = data;
  data.minYear = data.years[0];
  data.maxYear = data.years.at(-1);
  data.orbitRadius = cats.orbit.map((o) => ORBIT_RADIUS[o]);
  data.orbitEscape = cats.orbit.map((o) => ESCAPE_ORBITS.has(o));
  if (data.orbitRadius.some((r) => r === undefined)) throw new Error(`orbit without radius in ${cats.orbit}`);
  for (const key of ['orbit', 'mission_type', 'rocket_era']) {
    if (L[key].some((v) => v < 0)) throw new Error(`launch without ${key}`);
  }

  const tY = new Float64Array(L.n); // fractional year, e.g. 1969.54
  const hash = new Float32Array(L.n); // stable per-launch random in [0,1)
  const rest = new Float32Array(L.n * 3); // resting position (shell point, or crash mark for failures)
  const surface = new Float32Array(L.n * 3); // launch pad position (rocket start)
  const v = new THREE.Vector3();
  for (let i = 0; i < L.n; i++) {
    const h1 = hashString(L.id[i]);
    const h2 = hashString(`${L.id[i]}#`);
    const s = sites[L.site[i]];
    hash[i] = h1;
    tY[i] = L.year[i] + (L.month[i] - 1) / 12 + h1 / 12;
    latLonToVec3(s.lat, s.lon, R * 1.003).toArray(surface, i * 3);
    if (L.success[i]) {
      // A ring at the site's latitude band: spread around the Earth's axis.
      const lat = THREE.MathUtils.clamp(s.lat + (h2 - 0.5) * 6, -85, 85);
      v.copy(latLonToVec3(lat, s.lon + h1 * 360, data.orbitRadius[L.orbit[i]]));
    } else {
      // Failures leave a red mark on the ground near the site.
      v.copy(latLonToVec3(s.lat + (h2 - 0.5) * 3, s.lon + (h1 - 0.5) * 3, R * 1.004));
    }
    v.toArray(rest, i * 3);
  }
  const order = Uint32Array.from({ length: L.n }, (_, i) => i).sort((a, b) => tY[a] - tY[b]);
  Object.assign(data, { tY, hash, rest, surface, order });
}

/** Where a launch's rocket flies to: its shell point, a point far out for escapes,
 *  or (for failures) the orbit it was aiming for. */
export function flightTarget(data, i, out = new THREE.Vector3()) {
  const L = data.launches;
  const o = L.orbit[i];
  if (!L.success[i]) {
    const s = data.sites[L.site[i]];
    return out.copy(latLonToVec3(s.lat, s.lon + data.hash[i] * 60, data.orbitRadius[o]));
  }
  out.fromArray(data.rest, i * 3);
  if (data.orbitEscape[o]) out.setLength(3.4);
  return out;
}

// --- filtering (mirrors the shader in src/scene/launches.js) ----------------
export const OUTCOME = { ALL: 0, SUCCESS: 1, FAILED: 2 };

export function createFilter(data) {
  const all = (n) => (n >= 31 ? 0x7fffffff : (1 << n) - 1);
  return {
    blocMask: all(data.cats.bloc.length),
    orbitMask: all(data.cats.orbit.length),
    missionMask: all(data.cats.mission_type.length),
    eraMask: all(data.cats.rocket_era.length),
    outcome: OUTCOME.ALL,
    crewedOnly: false,
  };
}

export function passesFilter(data, f, i) {
  const L = data.launches;
  return (
    ((f.blocMask >> L.bloc[i]) & 1) === 1 &&
    ((f.orbitMask >> L.orbit[i]) & 1) === 1 &&
    ((f.missionMask >> L.mission_type[i]) & 1) === 1 &&
    ((f.eraMask >> L.rocket_era[i]) & 1) === 1 &&
    (f.outcome === OUTCOME.ALL || (f.outcome === OUTCOME.SUCCESS) === (L.success[i] === 1)) &&
    (!f.crewedOnly || L.crewed[i] === 1)
  );
}
