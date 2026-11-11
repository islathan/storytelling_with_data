// Faint orbit-shell guides with labels (PLAN.md §3). Radii are not to scale.
import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { ORBIT_RADIUS, ESCAPE_ORBITS } from '../data.js';

// LEO, ISS and SSO are too close together to label separately.
const LABELS = [['LEO · ISS · SSO', ORBIT_RADIUS.ISS], ['MEO', ORBIT_RADIUS.MEO], ['HEO', ORBIT_RADIUS.HEO],
  ['GTO', ORBIT_RADIUS.GTO], ['GEO', ORBIT_RADIUS.GEO]];

export function createShells() {
  const group = new THREE.Group();
  const mat = new THREE.LineBasicMaterial({ color: 0x5c7cfa, transparent: true, opacity: 0.18 });
  for (const [name, r] of Object.entries(ORBIT_RADIUS)) {
    if (ESCAPE_ORBITS.has(name)) continue;
    const pts = [];
    for (let a = 0; a <= 128; a++) {
      const t = (a / 128) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(t) * r, 0, Math.sin(t) * r));
    }
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat));
  }
  for (const [text, r] of LABELS) {
    const el = document.createElement('div');
    el.className = 'shell-label';
    el.textContent = text;
    const label = new CSS2DObject(el);
    label.position.set(r * Math.cos(-0.5), 0, r * Math.sin(-0.5));
    group.add(label);
  }
  return group;
}
