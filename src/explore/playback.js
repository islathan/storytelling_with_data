// Playback driver (PLAN.md §3), shared by explore mode and the game.
// Holds the continuous time `timeY` (fractional year), advances it while playing,
// and fires a rocket for every launch the time passes. Seeking jumps without rockets.
import * as THREE from 'three';
import { flightTarget, passesFilter } from '../data.js';
import { BLOC_COLORS } from '../lib/colors.js';

export const SECONDS_PER_YEAR = 1.5; // at 1x speed
export const FLIGHT_S = 1.2;
const MAX_ROCKETS_PER_FRAME = 60; // above this (fast scrubbing) points just appear

export function createPlayback({ data, launches, rockets, getFilter }) {
  const { order, tY, surface, launches: L } = data;
  const end = data.maxYear + 0.999;
  let timeY = end;
  let ptr = L.n; // order[ptr] is the next launch that has not fired yet
  let playing = false;
  let speed = 1;
  let travelOverride = null; // years; set by the game while it drives time itself
  const listeners = new Set();
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();

  const yearsPerSecond = () => speed / SECONDS_PER_YEAR;
  const lowerBound = (y) => {
    let lo = 0, hi = L.n;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (tY[order[mid]] <= y) lo = mid + 1; else hi = mid; }
    return lo;
  };
  const emit = () => listeners.forEach((fn) => fn(api));
  const syncUniforms = () => {
    launches.uniforms.uTimeY.value = timeY;
    // While playing, points appear when their rocket arrives; when paused, immediately.
    launches.uniforms.uTravel.value = travelOverride ?? (playing ? FLIGHT_S * yearsPerSecond() : 0);
  };

  function fireLaunch(i, now, overrides = {}) {
    from.fromArray(surface, i * 3);
    flightTarget(data, i, to);
    rockets.fire({
      from, to, now,
      color: BLOC_COLORS[L.bloc[i]],
      fail: !L.success[i],
      failAt: 0.25 + data.hash[i] * 0.45,
      duration: FLIGHT_S,
      ...overrides,
    });
  }

  const api = {
    get timeY() { return timeY; },
    get playing() { return playing; },
    get speed() { return speed; },
    start: data.minYear,
    end,
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    /** Jump to a time without firing rockets. */
    seek(y) {
      timeY = THREE.MathUtils.clamp(y, data.minYear, end);
      ptr = lowerBound(timeY);
      syncUniforms();
      emit();
    },
    play(p = true) {
      if (p && timeY >= end) api.seek(data.minYear);
      playing = p;
      syncUniforms();
      emit();
    },
    setSpeed(s) { speed = s; syncUniforms(); emit(); },
    /** Rocket travel time in years, or null to derive it from the playback speed. */
    setTravelOverride(years) { travelOverride = years; syncUniforms(); },
    fireLaunch,
    /**
     * Moves time forward to `y`, firing rockets for the launches in between that pass
     * the filter (or `opts.filter(i)` if given). Used by the frame loop and the game.
     */
    advanceTo(y, now, opts = {}) {
      const target = Math.min(y, end);
      const first = ptr;
      while (ptr < L.n && tY[order[ptr]] <= target) ptr++;
      if (opts.rockets !== false && ptr - first <= MAX_ROCKETS_PER_FRAME) {
        const f = getFilter();
        const keep = opts.filter ?? ((i) => passesFilter(data, f, i));
        for (let k = first; k < ptr; k++) if (keep(order[k])) fireLaunch(order[k], now, opts.overrides);
      }
      timeY = target;
      syncUniforms();
      emit();
    },
    /** Frame update for free playback (explore mode). dt and now in seconds. */
    update(dt, now) {
      if (!playing) return;
      api.advanceTo(timeY + dt * yearsPerSecond(), now);
      if (timeY >= end) api.play(false);
    },
  };
  return api;
}
