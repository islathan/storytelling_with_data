// Globe: dark sphere, coastlines, faint graticule and an atmosphere rim (PLAN.md §3).
// No texture files: coastlines come from world-atlas via scripts/prep-data.mjs.
import * as THREE from 'three';

export const R = 1; // globe radius in scene units

export const latLonToVec3 = (lat, lon, r = R) => {
  const phi = THREE.MathUtils.degToRad(90 - lat);
  const theta = THREE.MathUtils.degToRad(lon + 180);
  return new THREE.Vector3(
    -r * Math.sin(phi) * Math.cos(theta),
    r * Math.cos(phi),
    r * Math.sin(phi) * Math.sin(theta),
  );
};

function graticule() {
  const pts = [];
  const r = R * 1.001;
  for (let lat = -80; lat <= 80; lat += 20) {
    for (let lon = -180; lon < 180; lon += 4) pts.push(latLonToVec3(lat, lon, r), latLonToVec3(lat, lon + 4, r));
  }
  for (let lon = -180; lon < 180; lon += 20) {
    for (let lat = -88; lat < 88; lat += 4) pts.push(latLonToVec3(lat, lon, r), latLonToVec3(lat + 4, lon, r));
  }
  return new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: 0x1c2b47, transparent: true, opacity: 0.3 }),
  );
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
    new THREE.LineBasicMaterial({ color: 0x3d5a8a }),
  );
}

// Back-side shell with a fresnel falloff: bright at the limb, invisible in the middle.
function atmosphere() {
  return new THREE.Mesh(
    new THREE.SphereGeometry(R * 1.04, 64, 64),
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
          float rim = pow(1.0 - abs(dot(vNormal, vView)), 3.0);
          gl_FragColor = vec4(vec3(0.35, 0.6, 1.0), rim * 0.9);
        }`,
    }),
  );
}

export function createGlobe(data) {
  const group = new THREE.Group();
  group.add(new THREE.Mesh(new THREE.SphereGeometry(R, 64, 64), new THREE.MeshBasicMaterial({ color: 0x0b1424 })));
  group.add(graticule());
  group.add(coastlines(data.coastlines));
  group.add(atmosphere());
  return group;
}
