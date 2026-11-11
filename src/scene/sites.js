// Launch site markers and the hover tooltip (PLAN.md §2; clusters and clicks come in §4).
import * as THREE from 'three';
import { R, latLonToVec3 } from './globe.js';

export function createSites(data) {
  const group = new THREE.Group();
  const geo = new THREE.SphereGeometry(0.012, 8, 8);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const meshes = data.sites.map((s, i) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(latLonToVec3(s.lat, s.lon, R * 1.003));
    m.userData.site = i;
    group.add(m);
    return m;
  });
  return { group, meshes };
}

/** Shows "<site> (<country>) · N launches" for the site under the pointer, counting up to getYear(). */
export function attachSiteTooltip({ camera, meshes, data, tip, getYear }) {
  const { sites, launches: L } = data;
  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  addEventListener('pointermove', (e) => {
    mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObjects(meshes)[0];
    if (!hit) return void (tip.hidden = true);
    const si = hit.object.userData.site;
    const y = getYear();
    let n = 0;
    for (let i = 0; i < L.n; i++) if (L.site[i] === si && L.year[i] <= y) n++;
    tip.hidden = false;
    tip.style.left = `${e.clientX + 12}px`;
    tip.style.top = `${e.clientY + 12}px`;
    tip.textContent = `${sites[si].name} (${sites[si].country}) · ${n} launches`;
  });
}
