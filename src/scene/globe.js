// Globe: shaded ocean sphere, dot-matrix continents, faint coastlines, an atmosphere
// glow and a starfield. No texture files: land dots and coastlines come from
// world-atlas via scripts/prep-data.mjs.
import * as THREE from 'three';
import { mulberry32 } from '../lib/rng.js';

export const R = 1; // globe radius in scene units
const SUN = new THREE.Vector3(-0.6, 0.5, 0.65).normalize(); // fake light, fixed in world space

export const latLonToVec3 = (lat, lon, r = R) => {
  const phi = THREE.MathUtils.degToRad(90 - lat);
  const theta = THREE.MathUtils.degToRad(lon + 180);
  return new THREE.Vector3(
    -r * Math.sin(phi) * Math.cos(theta),
    r * Math.cos(phi),
    r * Math.sin(phi) * Math.sin(theta),
  );
};

function ocean() {
  return new THREE.Mesh(
    new THREE.SphereGeometry(R, 96, 96),
    new THREE.ShaderMaterial({
      uniforms: { uSun: { value: SUN } },
      vertexShader: /* glsl */ `
        varying vec3 vN; varying vec3 vView; varying vec3 vWorldN;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal);
          vWorldN = normalize(mat3(modelMatrix) * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uSun;
        varying vec3 vN; varying vec3 vView; varying vec3 vWorldN;
        void main() {
          float light = smoothstep(-0.35, 1.0, dot(vWorldN, uSun));
          float rim = pow(1.0 - max(dot(vN, vView), 0.0), 2.5);
          vec3 c = mix(vec3(0.008, 0.014, 0.035), vec3(0.03, 0.065, 0.14), light);
          c += vec3(0.12, 0.28, 0.6) * rim * 0.55;
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  );
}

function landDots(flat) {
  const n = flat.length / 2;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) latLonToVec3(flat[2 * i], flat[2 * i + 1], R * 1.002).toArray(pos, i * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: { uSun: { value: SUN }, uSize: { value: 2.4 * Math.min(devicePixelRatio, 2) } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform vec3 uSun; uniform float uSize;
      varying float vLight;
      void main() {
        vLight = smoothstep(-0.5, 1.0, dot(normalize(position), uSun));
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = min(uSize * (3.0 / -mv.z), uSize * 1.4); // don't balloon when zoomed in
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying float vLight;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        vec3 c = mix(vec3(0.09, 0.16, 0.32), vec3(0.32, 0.5, 0.86), vLight);
        gl_FragColor = vec4(c, 1.0 - smoothstep(0.3, 0.5, d));
      }`,
  }));
}

function coastlines(lines) {
  const pts = [];
  const r = R * 1.0015;
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      pts.push(latLonToVec3(line[i - 1][1], line[i - 1][0], r), latLonToVec3(line[i][1], line[i][0], r));
    }
  }
  return new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: 0x2d4f8f, transparent: true, opacity: 0.35 }),
  );
}

// Back-side shell with a fresnel falloff: a soft glow around the limb.
function atmosphere() {
  return new THREE.Mesh(
    new THREE.SphereGeometry(R * 1.12, 64, 64),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        varying vec3 vNormal; varying vec3 vView;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vNormal; varying vec3 vView;
        void main() {
          float k = dot(vNormal, vView);
          float glow = pow(smoothstep(0.0, 0.62, k), 2.2) * (1.0 - smoothstep(0.62, 0.95, k));
          gl_FragColor = vec4(vec3(0.3, 0.55, 1.0), glow * 0.75);
        }`,
    }),
  );
}

/** A static starfield on a far sphere; brightness and size vary per star. */
export function createStars(count = 3500) {
  const rand = mulberry32(7);
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    v.set(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1);
    if (v.lengthSq() > 1 || v.lengthSq() < 0.01) { i--; continue; }
    v.setLength(70 + rand() * 30).toArray(pos, i * 3);
    const b = 0.25 + rand() ** 3 * 0.9;
    const warm = rand();
    col.set([b * (0.85 + warm * 0.15), b * 0.9, b * (1.05 - warm * 0.15)], i * 3);
    size[i] = 0.6 + rand() ** 4 * 2.2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: { uScale: { value: Math.min(devicePixelRatio, 2) } },
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute float aSize; uniform float uScale; varying vec3 vColor;
      void main() {
        vColor = color;
        gl_PointSize = aSize * uScale;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        gl_FragColor = vec4(vColor, 1.0 - d * 2.0);
      }`,
  }));
  points.frustumCulled = false;
  return points;
}

export function createGlobe(data) {
  const group = new THREE.Group();
  group.add(ocean());
  group.add(landDots(data.landDots));
  group.add(coastlines(data.coastlines));
  group.add(atmosphere());
  return group;
}
