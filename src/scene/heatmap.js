// Launch-activity heatmap on the globe surface (PLAN.md §4). A slightly larger sphere
// whose fragment shader sums a Gaussian bump per launch site. Weights (launches per
// site in a time window, filtered) are set from JS, so the shader only reads 35 uniforms.
import * as THREE from 'three';
import { R, latLonToVec3 } from './globe.js';
import { HEAT_STOPS } from '../lib/colors.js';

export const HEAT_WINDOW_YEARS = 5;

export function createHeatmap(data) {
  const n = data.sites.length;
  const uniforms = {
    uSites: { value: data.sites.map((s) => latLonToVec3(s.lat, s.lon, 1).normalize()) },
    uWeights: { value: new Float32Array(n) },
    uStops: { value: HEAT_STOPS.map((c) => new THREE.Color(c)) },
    uOpacity: { value: 0 },
  };
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(R * 1.002, 128, 64),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        #define N ${n}
        uniform vec3 uSites[N]; uniform float uWeights[N]; uniform vec3 uStops[5]; uniform float uOpacity;
        varying vec3 vDir;
        vec3 ramp(float t) {
          t = clamp(t, 0.0, 1.0) * 4.0;
          int i = int(min(floor(t), 3.0));
          return mix(uStops[i], uStops[i + 1], t - float(i));
        }
        void main() {
          float h = 0.0;
          for (int i = 0; i < N; i++) {
            float d = 1.0 - dot(vDir, uSites[i]); // ~ angle^2 / 2
            h += uWeights[i] * exp(-d * 160.0);   // exp(-theta^2 / (2 sigma^2)), sigma ~ 4.5 degrees
          }
          h = 1.0 - exp(-h * 1.6); // soft saturation where sites overlap
          if (h < 0.02) discard;
          gl_FragColor = vec4(ramp(h), h * uOpacity);
        }`,
    }),
  );
  mesh.visible = false;

  return {
    mesh,
    /** counts[siteIndex] = launches in the window; scaled so the busiest site reads hottest. */
    setCounts(counts) {
      const max = Math.max(1, ...counts);
      counts.forEach((c, i) => (uniforms.uWeights.value[i] = Math.sqrt(c / max)));
    },
    setVisible(v) {
      mesh.visible = v;
      uniforms.uOpacity.value = v ? 0.55 : 0; // bloom brightens it further
    },
  };
}
