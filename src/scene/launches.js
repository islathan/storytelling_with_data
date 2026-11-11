// One point per launch (PLAN.md §2: moved unchanged from main.js; §3 replaces the
// random-height columns with orbit shells and bloc colors).
import * as THREE from 'three';
import { R, latLonToVec3 } from './globe.js';

const palette = [0xff6b6b, 0x4dabf7, 0xffd43b, 0x69db7c, 0xda77f2, 0xffa94d, 0x3bc9db, 0xced4da];
const countryColor = (i) => new THREE.Color(palette[i % palette.length]);

export function createLaunchPoints(data, renderer) {
  const { sites, launches: L, maxYear } = data;

  // Each point sits above its launch site at a random height,
  // so dense sites read as a column instead of a single dot.
  const pos = new Float32Array(L.n * 3);
  const col = new Float32Array(L.n * 3);
  const year = new Float32Array(L.n);
  const country = new Float32Array(L.n);
  const failed = new Float32Array(L.n);
  for (let i = 0; i < L.n; i++) {
    const s = sites[L.site[i]];
    latLonToVec3(s.lat, s.lon, R * (1.005 + Math.random() * 0.08)).toArray(pos, i * 3);
    countryColor(L.country[i]).toArray(col, i * 3);
    year[i] = L.year[i];
    country[i] = L.country[i];
    failed[i] = L.success[i] ? 0 : 1;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aYear', new THREE.BufferAttribute(year, 1));
  geo.setAttribute('aCountry', new THREE.BufferAttribute(country, 1));
  geo.setAttribute('aFailed', new THREE.BufferAttribute(failed, 1));

  // Filtering happens in the shader, so scrubbing the timeline never touches JS per launch.
  const uniforms = {
    uYear: { value: maxYear },
    uCountry: { value: -1 },
    uFailedOnly: { value: 0 },
    uSize: { value: 6 * renderer.getPixelRatio() },
  };
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
    vertexShader: /* glsl */ `
      attribute float aYear; attribute float aCountry; attribute float aFailed;
      uniform float uYear; uniform float uCountry; uniform float uFailedOnly; uniform float uSize;
      varying vec3 vColor; varying float vVisible;
      void main() {
        vColor = color;
        vVisible = step(aYear, uYear)
          * (uCountry < 0.0 ? 1.0 : step(abs(aCountry - uCountry), 0.5))
          * (uFailedOnly > 0.5 ? aFailed : 1.0);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = uSize * vVisible * (2.0 / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor; varying float vVisible;
      void main() {
        if (vVisible < 0.5) discard;
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        gl_FragColor = vec4(vColor, 0.8 * (1.0 - d * 1.5));
      }`,
  }));

  return { points, uniforms };
}
