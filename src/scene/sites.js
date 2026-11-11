// Launch site markers, name labels for the busiest sites, hover and pick helpers
// (PLAN.md §4). Clusters for the zoomed-out view come in M4.
import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { R, latLonToVec3 } from './globe.js';

const LABELLED_SITES = 10;

export function createSites(data) {
  const group = new THREE.Group();
  const geo = new THREE.SphereGeometry(1, 12, 12);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const meshes = data.sites.map((s, i) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(latLonToVec3(s.lat, s.lon, R * 1.003));
    m.scale.setScalar(0.005 + 0.0004 * Math.sqrt(s.launches)); // marker size ~ sqrt(total launches)
    m.userData.site = i;
    group.add(m);
    return m;
  });

  const busiest = data.sites.map((s, i) => [s.launches, i]).sort((a, b) => b[0] - a[0]).slice(0, LABELLED_SITES);
  const labels = busiest.map(([, i]) => {
    const el = document.createElement('div');
    el.className = 'site-label';
    el.textContent = data.sites[i].name;
    const label = new CSS2DObject(el);
    label.center.set(0, 0.5); // anchor at the left edge, so the name sits right of the marker
    label.position.copy(meshes[i].position).multiplyScalar(1.02);
    group.add(label);
    return label;
  });
  labels.enabled = true;

  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  return {
    group,
    meshes,
    /** Site index under the pointer (client coordinates), or -1. */
    pick(clientX, clientY, camera) {
      ndc.set((clientX / innerWidth) * 2 - 1, -(clientY / innerHeight) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      // Generous hit area: distance from the ray to each marker center, 1.8x its radius.
      let best = -1, bestD = Infinity;
      const tmp = new THREE.Vector3();
      for (const m of meshes) {
        const d = ray.ray.distanceSqToPoint(m.position);
        const r = m.scale.x * 1.8;
        if (d < r * r && tmp.subVectors(m.position, ray.ray.origin).length() < bestD) {
          bestD = tmp.length();
          best = m.userData.site;
        }
      }
      // Ignore sites on the far side of the globe.
      if (best >= 0 && ray.ray.intersectSphere(new THREE.Sphere(new THREE.Vector3(), R * 0.999), tmp)
          && tmp.distanceTo(ray.ray.origin) < bestD - 0.01) return -1;
      return best;
    },
    setLabelsVisible(v) { labels.enabled = v; },
    /** Hides labels on the far side of the globe. Call once per frame. */
    update(camera) {
      const camDir = camera.position.clone().normalize();
      for (const l of labels) {
        l.visible = labels.enabled && l.position.clone().normalize().dot(camDir) > 0.15;
      }
    },
  };
}
