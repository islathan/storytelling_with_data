import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const R = 1; // globe radius
const $ = (id) => document.getElementById(id);

const latLonToVec3 = (lat, lon, r = R) => {
  const phi = THREE.MathUtils.degToRad(90 - lat);
  const theta = THREE.MathUtils.degToRad(lon + 180);
  return new THREE.Vector3(
    -r * Math.sin(phi) * Math.cos(theta),
    r * Math.cos(phi),
    r * Math.sin(phi) * Math.sin(theta),
  );
};

// --- scene ---------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ canvas: $('scene'), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
camera.position.set(0, 1.2, 3.2);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.minDistance = 1.5;
controls.maxDistance = 8;

scene.add(new THREE.Mesh(
  new THREE.SphereGeometry(R, 64, 64),
  new THREE.MeshBasicMaterial({ color: 0x0b1424 }),
));

// Graticule stands in for a Earth texture until we have one.
const grid = [];
for (let lat = -80; lat <= 80; lat += 20) {
  for (let lon = -180; lon < 180; lon += 4) {
    grid.push(latLonToVec3(lat, lon, R * 1.001), latLonToVec3(lat, lon + 4, R * 1.001));
  }
}
for (let lon = -180; lon < 180; lon += 20) {
  for (let lat = -88; lat < 88; lat += 4) {
    grid.push(latLonToVec3(lat, lon, R * 1.001), latLonToVec3(lat + 4, lon, R * 1.001));
  }
}
scene.add(new THREE.LineSegments(
  new THREE.BufferGeometry().setFromPoints(grid),
  new THREE.LineBasicMaterial({ color: 0x1c2b47 }),
));

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// --- data ----------------------------------------------------------------
const data = await (await fetch('/data/launches.json')).json();
const { cats, sites, launches: L } = data;
const [minYear, maxYear] = [Math.min(...L.year), Math.max(...L.year)];

const palette = [0xff6b6b, 0x4dabf7, 0xffd43b, 0x69db7c, 0xda77f2, 0xffa94d, 0x3bc9db, 0xced4da];
const countryColor = (i) => new THREE.Color(palette[i % palette.length]);

// One point per launch, sitting above its launch site at a random height
// so dense sites read as a column instead of a single dot.
const pos = new Float32Array(L.n * 3);
const col = new Float32Array(L.n * 3);
const year = new Float32Array(L.n);
const country = new Float32Array(L.n);
const failed = new Float32Array(L.n);
const tmp = new THREE.Vector3();
for (let i = 0; i < L.n; i++) {
  const s = sites[L.site[i]];
  tmp.copy(latLonToVec3(s.lat, s.lon, R * (1.005 + Math.random() * 0.08)));
  tmp.toArray(pos, i * 3);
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

// Filtering happens in the shader so scrubbing the timeline never touches JS per launch.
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
  vertexColors: true,
}));
scene.add(points);

// Site markers (pickable, unlike the 7500 launch points).
const siteMeshes = sites.map((s) => {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(0.012, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  );
  m.position.copy(latLonToVec3(s.lat, s.lon, R * 1.003));
  m.userData.site = sites.indexOf(s);
  scene.add(m);
  return m;
});

// --- HUD -----------------------------------------------------------------
$('range').textContent = `${minYear}–${maxYear}`;
$('year').min = minYear;
$('year').max = maxYear;
cats.country.forEach((c, i) => {
  const o = new Option(c, i);
  $('country').add(o);
});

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
$('play').addEventListener('click', () => {
  playing = !playing;
  $('play').textContent = playing ? '⏸' : '▶';
  if (playing && uniforms.uYear.value >= maxYear) setYear(minYear);
});

// Hover tooltip on site markers.
const ray = new THREE.Raycaster();
const mouse = new THREE.Vector2();
const tip = $('tooltip');
addEventListener('pointermove', (e) => {
  mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(mouse, camera);
  const hit = ray.intersectObjects(siteMeshes)[0];
  if (!hit) return void (tip.hidden = true);
  const s = sites[hit.object.userData.site];
  const n = L.site.filter((si, i) => si === hit.object.userData.site && L.year[i] <= uniforms.uYear.value).length;
  tip.hidden = false;
  tip.style.left = `${e.clientX + 12}px`;
  tip.style.top = `${e.clientY + 12}px`;
  tip.textContent = `${s.name} (${s.country}) · ${n} launches`;
});

setYear(maxYear);

renderer.setAnimationLoop((t) => {
  if (playing && t - last > 150) {
    last = t;
    const y = uniforms.uYear.value + 1;
    if (y > maxYear) { playing = false; $('play').textContent = '▶'; }
    else setYear(y);
  }
  controls.update();
  renderer.render(scene, camera);
});
