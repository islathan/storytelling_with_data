// Renderer, scene, camera, orbit controls, the CSS2D label layer and camera flights
// (PLAN.md §2, §4). The camera always orbits the globe center; flights move it around
// the globe on a great-circle path and ease the distance.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(0, 1.2, 3.2);

  const labels = new CSS2DRenderer();
  labels.domElement.id = 'labels';
  document.body.appendChild(labels.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.minDistance = 1.5;
  controls.maxDistance = 8;

  function resize() {
    if (renderer.xr.isPresenting) return; // the headset owns the framebuffer size
    renderer.setSize(innerWidth, innerHeight, false);
    labels.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  let flight = null;

  return {
    renderer, scene, camera, controls,
    /** Flies the camera to look at `point` (a position on or above the globe) from `distance`. */
    flyTo(point, { distance = 2.2, ms = 1200 } = {}) {
      flight = {
        fromDir: camera.position.clone().normalize(),
        toDir: point.clone().normalize(),
        fromDist: camera.position.length(),
        toDist: distance,
        t0: performance.now(),
        ms,
      };
      controls.enabled = false;
    },
    get flying() { return flight !== null; },
    /** Call once per frame before rendering. */
    update() {
      if (renderer.xr.isPresenting) return; // the headset drives the camera
      if (flight) {
        const t = Math.min(1, (performance.now() - flight.t0) / flight.ms);
        const e = ease(t);
        const q = new THREE.Quaternion().setFromUnitVectors(flight.fromDir, flight.toDir);
        const dir = flight.fromDir.clone().applyQuaternion(new THREE.Quaternion().slerp(q, e));
        camera.position.copy(dir.multiplyScalar(THREE.MathUtils.lerp(flight.fromDist, flight.toDist, e)));
        camera.lookAt(controls.target);
        if (t >= 1) { flight = null; controls.enabled = true; }
      } else {
        controls.update();
      }
    },
    render() {
      renderer.render(scene, camera);
      if (!renderer.xr.isPresenting) labels.render(scene, camera); // HTML labels can't show in VR
    },
  };
}
