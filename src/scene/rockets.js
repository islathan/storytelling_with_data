// GPU rocket pool (PLAN.md §3): a ring buffer of SLOTS rockets, each drawn as
// TRAIL points (head plus fading tail). All motion happens in the vertex shader from
// the launch time, so JS only writes a slot when a rocket fires.
//
// Path: quadratic Bézier from the pad straight up to shell height, then over to the
// target. Failures turn red at `failAt`, fall back to the ground, and the last trail
// vertex is reused as an explosion flash at the failure point.
import * as THREE from 'three';
import { FAIL_COLOR } from '../lib/colors.js';

const SLOTS = 1024;
const TRAIL = 8;

export function createRockets(renderer) {
  const n = SLOTS * TRAIL;
  const from = new Float32Array(n * 3);
  const to = new Float32Array(n * 3);
  const color = new Float32Array(n * 3);
  const start = new Float32Array(n).fill(-1e9); // inactive until fired
  const params = new Float32Array(n * 4); // duration, fail, failAt, kind
  const k = Float32Array.from({ length: n }, (_, i) => i % TRAIL);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); // unused, required by three
  const attrs = {
    aFrom: new THREE.BufferAttribute(from, 3),
    aTo: new THREE.BufferAttribute(to, 3),
    aColor: new THREE.BufferAttribute(color, 3),
    aStart: new THREE.BufferAttribute(start, 1),
    aParams: new THREE.BufferAttribute(params, 4),
  };
  for (const [name, a] of Object.entries(attrs)) {
    a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name, a);
  }
  geo.setAttribute('aK', new THREE.BufferAttribute(k, 1));

  const uniforms = {
    uNow: { value: 0 },
    uSize: { value: 7 * renderer.getPixelRatio() },
    uFail: { value: new THREE.Color(FAIL_COLOR) },
    uPointScale: { value: 1 }, // world scale (WebXR)
  };

  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      #define TRAIL ${TRAIL}.0
      attribute vec3 aFrom, aTo, aColor; attribute float aStart, aK; attribute vec4 aParams;
      uniform float uNow, uSize, uPointScale; uniform vec3 uFail;
      varying vec3 vColor; varying float vAlpha;
      vec3 bezier(float t) {
        vec3 c = normalize(aFrom) * max(length(aTo), 1.05);
        return mix(mix(aFrom, c, t), mix(c, aTo, t), t);
      }
      void main() {
        float dur = aParams.x, fail = aParams.y, failAt = aParams.z, kind = aParams.w;
        float t = (uNow - aStart) / dur;
        float tk = t - aK * 0.035;
        vec3 p = bezier(clamp(tk, 0.0, 1.0));
        vColor = aColor;
        vAlpha = (tk >= 0.0 && tk <= 1.0) ? 1.0 - aK / TRAIL : 0.0;
        float size = uSize * (aK < 0.5 ? 1.3 : 1.0 - aK / (TRAIL + 4.0));
        if (fail > 0.5 && tk > failAt) {
          vec3 p0 = bezier(failAt);
          float f = (tk - failAt) / 0.6; // fall back to the ground
          p = normalize(p0) * mix(length(p0), 1.0, f * f);
          vColor = uFail;
          vAlpha = f <= 1.0 ? vAlpha : 0.0;
        }
        if (fail > 0.5 && aK > TRAIL - 1.5) { // last vertex: explosion flash
          float b = (t - failAt) / 0.35;
          p = bezier(failAt);
          vColor = mix(vec3(1.0, 0.9, 0.6), uFail, b);
          vAlpha = (b >= 0.0 && b <= 1.0) ? 1.0 - b : 0.0;
          size = uSize * (2.0 + 4.0 * b);
        }
        if (length(aTo) > 2.5) vAlpha *= 1.0 - smoothstep(0.6, 1.0, tk); // escapes fade out
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = vAlpha > 0.0 ? size * uPointScale * (2.0 / -mv.z) : 0.0;
        gl_Position = vAlpha > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor; varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        gl_FragColor = vec4(vColor, vAlpha * (1.0 - d * 1.8));
      }`,
  }));
  points.frustumCulled = false;

  let next = 0;
  let dirty = false;
  const c = new THREE.Color();

  const api = {
    points,
    uniforms,
    /** Optional callback for every fired rocket ({ kind, fail, failAt, duration }), used for sound. */
    onFire: null,
    /**
     * Fires one rocket.
     * @param {{from: THREE.Vector3, to: THREE.Vector3, color: string|THREE.Color, fail?: boolean,
     *          failAt?: number, duration?: number, kind?: number, now: number}} r
     *   now/duration in seconds; failAt in 0..1 of the flight; kind 0 = real, 1 = player
     */
    fire({ from: f, to: tgt, color: col, fail = false, failAt = 0.5, duration = 1.2, kind = 0, now }) {
      const slot = next;
      next = (next + 1) % SLOTS;
      c.set(col);
      for (let j = 0; j < TRAIL; j++) {
        const v = slot * TRAIL + j;
        f.toArray(from, v * 3);
        tgt.toArray(to, v * 3);
        c.toArray(color, v * 3);
        start[v] = now;
        params.set([duration, fail ? 1 : 0, failAt, kind], v * 4);
      }
      dirty = true;
      api.onFire?.({ kind, fail, failAt, duration });
    },
    /** Call once per frame with the current time in seconds. */
    update(now) {
      uniforms.uNow.value = now;
      if (!dirty) return;
      for (const a of Object.values(attrs)) a.needsUpdate = true;
      dirty = false;
    },
  };
  return api;
}
