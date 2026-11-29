// Launch site markers, name labels, clusters and picking (PLAN.md §4).
// Sites within 3° of each other (e.g. the Florida pads) merge into one cluster marker
// with a launch count when the camera is far away, and split again when zooming in.
import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { R, latLonToVec3 } from './globe.js';

const LABELLED_SITES = 10;
const CLUSTER_DEG = 3;
export const CLUSTER_DISTANCE = 3.0; // camera distance above which clusters are shown

const markerSize = (launches) => 0.005 + 0.0004 * Math.sqrt(launches);

function makeLabel(text, className, position, center = [0, 0.5]) {
  const el = document.createElement('div');
  el.className = className;
  el.textContent = text;
  const label = new CSS2DObject(el);
  label.center.set(...center);
  label.position.copy(position);
  return label;
}

export function createSites(data) {
  const group = new THREE.Group();
  const geo = new THREE.SphereGeometry(1, 12, 12);
  const mat = new THREE.MeshBasicMaterial({ color: 0x9b998f }); // not pure white, or bloom turns markers into suns
  const meshes = data.sites.map((s, i) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(latLonToVec3(s.lat, s.lon, R * 1.003));
    m.scale.setScalar(markerSize(s.launches)); // marker size ~ sqrt(total launches)
    m.userData.site = i;
    group.add(m);
    return m;
  });
  const near = (i, j) => meshes[i].position.angleTo(meshes[j].position) < THREE.MathUtils.degToRad(CLUSTER_DEG);
  const byLaunches = data.sites.map((s, i) => i).sort((a, b) => data.sites[b].launches - data.sites[a].launches);

  // --- clusters: greedy, busiest site first ---------------------------------
  const clusterOf = new Array(data.sites.length).fill(-1);
  const clusters = [];
  for (const i of byLaunches) {
    if (clusterOf[i] >= 0) continue;
    const members = byLaunches.filter((j) => clusterOf[j] < 0 && near(i, j));
    if (members.length < 2) continue;
    const k = clusters.length;
    members.forEach((j) => (clusterOf[j] = k));
    const total = members.reduce((s, j) => s + data.sites[j].launches, 0);
    const center = members.reduce((v, j) => v.addScaledVector(meshes[j].position, data.sites[j].launches), new THREE.Vector3())
      .setLength(R * 1.003);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xcfc8b0 }));
    mesh.position.copy(center);
    mesh.scale.setScalar(markerSize(total) * 1.1);
    mesh.userData.cluster = k;
    mesh.visible = false;
    group.add(mesh);
    const label = makeLabel('', 'cluster-label', center.clone().multiplyScalar(1.02));
    label.visible = false;
    group.add(label);
    clusters.push({ members, mesh, label, name: `${data.sites[members[0]].name} +${members.length - 1}` });
  }

  // --- labels for the busiest sites, skipping near-duplicates ----------------
  const labelled = [];
  for (const i of byLaunches) {
    if (labelled.length === LABELLED_SITES) break;
    if (!labelled.some((j) => near(i, j))) labelled.push(i);
  }
  const labels = labelled.map((i) => {
    const l = makeLabel(data.sites[i].name, 'site-label', meshes[i].position.clone().multiplyScalar(1.02));
    l.userData.site = i;
    group.add(l);
    return l;
  });
  let labelsOn = true;
  let clustered = false;

  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const globe = new THREE.Sphere(new THREE.Vector3(), R * 0.999);
  const tmp = new THREE.Vector3();

  return {
    group,
    meshes,
    clusters,
    clusterOf,
    get clustered() { return clustered; },
    /**
     * Marker under the pointer: { kind: 'site', index } or { kind: 'cluster', index }, or null.
     * Uses a generous hit area (1.8x the marker radius) and ignores the far side of the globe.
     */
    pick(clientX, clientY, camera) {
      ndc.set((clientX / innerWidth) * 2 - 1, -(clientY / innerHeight) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      let best = null, bestD = Infinity;
      const test = (m, hit) => {
        if (!m.visible) return;
        const r = m.scale.x * 1.8;
        if (ray.ray.distanceSqToPoint(m.position) >= r * r) return;
        const d = tmp.subVectors(m.position, ray.ray.origin).length();
        if (d < bestD) { bestD = d; best = hit; }
      };
      meshes.forEach((m, i) => test(m, { kind: 'site', index: i }));
      clusters.forEach((c, k) => test(c.mesh, { kind: 'cluster', index: k }));
      if (best && ray.ray.intersectSphere(globe, tmp) && tmp.distanceTo(ray.ray.origin) < bestD - 0.01) return null;
      return best;
    },
    /** World position of a pick result. */
    positionOf(hit) { return hit.kind === 'site' ? meshes[hit.index].position : clusters[hit.index].mesh.position; },
    setLabelsVisible(v) { labelsOn = v; },
    /** Launch counts per site (filtered, up to the current time) for the cluster labels. */
    setCounts(counts) {
      for (const c of clusters) {
        const n = c.members.reduce((s, j) => s + counts[j], 0);
        c.label.element.textContent = `${c.name} · ${n.toLocaleString('en-US')} launches`;
      }
    },
    /** Switches between clusters and single sites by camera distance, hides far-side labels. */
    update(camera) {
      clustered = camera.position.length() > CLUSTER_DISTANCE;
      const camDir = camera.position.clone().normalize();
      const facing = (p) => p.clone().normalize().dot(camDir) > 0.15;
      meshes.forEach((m, i) => (m.visible = !(clustered && clusterOf[i] >= 0)));
      for (const c of clusters) {
        c.mesh.visible = clustered;
        c.label.visible = clustered && labelsOn && facing(c.label.position);
      }
      for (const l of labels) {
        const hiddenByCluster = clustered && clusterOf[l.userData.site] >= 0;
        l.visible = labelsOn && !hiddenByCluster && facing(l.position);
      }
    },
  };
}
