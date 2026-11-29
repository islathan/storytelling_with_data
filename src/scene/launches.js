// All 7,500 launches as points resting in their orbit shells (PLAN.md §3).
// Successful launches sit in their shell in bloc color; failures leave a small red
// mark on the ground near the site; TLI/interplanetary launches have left the scene.
// Time and filters are uniforms, so scrubbing and filtering never touch per-launch JS.
import * as THREE from 'three';
import { BLOC_COLORS, FAIL_COLOR } from '../lib/colors.js';

export function createLaunchPoints(data, renderer) {
  const { launches: L } = data;
  const color = new Float32Array(L.n * 3);
  const attr = (fn) => Float32Array.from({ length: L.n }, (_, i) => fn(i));
  const blocColors = BLOC_COLORS.map((c) => new THREE.Color(c));
  const fail = new THREE.Color(FAIL_COLOR);
  for (let i = 0; i < L.n; i++) (L.success[i] ? blocColors[L.bloc[i]] : fail).toArray(color, i * 3);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(data.rest, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geo.setAttribute('aT', new THREE.BufferAttribute(attr((i) => data.tY[i]), 1));
  geo.setAttribute('aBloc', new THREE.BufferAttribute(attr((i) => L.bloc[i]), 1));
  geo.setAttribute('aOrbit', new THREE.BufferAttribute(attr((i) => L.orbit[i]), 1));
  geo.setAttribute('aMission', new THREE.BufferAttribute(attr((i) => L.mission_type[i]), 1));
  geo.setAttribute('aEra', new THREE.BufferAttribute(attr((i) => L.rocket_era[i]), 1));
  geo.setAttribute('aFailed', new THREE.BufferAttribute(attr((i) => 1 - L.success[i]), 1));
  geo.setAttribute('aCrewed', new THREE.BufferAttribute(attr((i) => L.crewed[i]), 1));
  geo.setAttribute('aEscape', new THREE.BufferAttribute(attr((i) => (L.success[i] && data.orbitEscape[L.orbit[i]] ? 1 : 0)), 1));

  const uniforms = {
    uTimeY: { value: data.maxYear + 1 },
    uTravel: { value: 0 }, // years between launch and arrival in the shell (matches rocket flight time)
    uBlocMask: { value: 0 },
    uOrbitMask: { value: 0 },
    uMissionMask: { value: 0 },
    uEraMask: { value: 0 },
    uOutcome: { value: 0 },
    uCrewedOnly: { value: 0 },
    uSize: { value: 5 * renderer.getPixelRatio() },
    uDim: { value: 1 }, // global brightness, the game dims the sky during reveals
  };

  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
    // Compiled as GLSL ES 3.00 by three r170 (WebGLProgram.js), so int bit ops work.
    vertexShader: /* glsl */ `
      attribute float aT, aBloc, aOrbit, aMission, aEra, aFailed, aEscape, aCrewed;
      uniform float uTimeY, uTravel, uSize, uCrewedOnly;
      uniform int uBlocMask, uOrbitMask, uMissionMask, uEraMask, uOutcome;
      varying vec3 vColor; varying float vFresh;
      bool bit(int mask, float i) { return ((mask >> int(i + 0.5)) & 1) == 1; }
      void main() {
        float age = uTimeY - (aT + (aFailed > 0.5 ? 0.5 : 1.0) * uTravel);
        bool ok = age >= 0.0 && aEscape < 0.5
          && bit(uBlocMask, aBloc) && bit(uOrbitMask, aOrbit) && bit(uMissionMask, aMission) && bit(uEraMask, aEra)
          && (uOutcome == 0 || (uOutcome == 1 && aFailed < 0.5) || (uOutcome == 2 && aFailed > 0.5))
          && (uCrewedOnly < 0.5 || aCrewed > 0.5);
        vColor = color;
        vFresh = ok ? exp(-age * 4.0) : 0.0; // newly arrived points flare up briefly
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float size = uSize * (aFailed > 0.5 ? 0.7 : 1.0) * (1.0 + 1.5 * vFresh);
        gl_PointSize = ok ? min(size * (2.0 / -mv.z), size * 1.6) : 0.0;
        gl_Position = ok ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uDim;
      varying vec3 vColor; varying float vFresh;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        vec3 c = mix(vColor, vec3(1.0), vFresh * 0.6);
        gl_FragColor = vec4(c, uDim * 0.85 * (1.0 - d * 1.6));
      }`,
  }));
  points.frustumCulled = false;

  return {
    points,
    uniforms,
    /** Copies a filter object (src/data.js createFilter) into the shader uniforms. */
    setFilter(f) {
      uniforms.uBlocMask.value = f.blocMask;
      uniforms.uOrbitMask.value = f.orbitMask;
      uniforms.uMissionMask.value = f.missionMask;
      uniforms.uEraMask.value = f.eraMask;
      uniforms.uOutcome.value = f.outcome;
      uniforms.uCrewedOnly.value = f.crewedOnly ? 1 : 0;
    },
  };
}
