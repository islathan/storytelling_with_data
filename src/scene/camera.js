// Renderer, bloom post-processing, camera, orbit controls, the CSS2D label layer and
// camera flights. The camera always orbits the globe center; flights move it around
// the globe on a great-circle path and ease the distance.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createView(canvas) {
  const small = Math.min(innerWidth, innerHeight) < 700;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 2));
  renderer.setClearColor(0x000000); // the output pass lifts dark linear values, so true black reads as ink
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  camera.position.set(0, 1.4, 4.6);

  const labels = new CSS2DRenderer();
  labels.domElement.id = 'labels';
  document.body.appendChild(labels.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minDistance = 1.45;
  controls.maxDistance = 9;
  controls.rotateSpeed = 0.6;
  controls.autoRotateSpeed = 0.35;
  let lastInteraction = -Infinity;
  const touch = () => (lastInteraction = performance.now());
  controls.addEventListener('start', touch);
  controls.addEventListener('end', touch);

  // Bloom makes the launch points and rocket trails glow. Half resolution keeps it cheap.
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.45, 0.2);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // Horizontal shift of the rendered image as a fraction of the width (the intro moves
  // the globe right of the hero text). Eased toward `shiftTarget` every frame.
  // shiftY moves it up by a fraction of the height (the intro on phones, above the hero).
  let shift = 0, shiftTarget = 0, shiftY = 0, shiftYTarget = 0;
  const applyShift = () => {
    if (Math.abs(shift) < 1e-4 && Math.abs(shiftY) < 1e-4) camera.clearViewOffset();
    else camera.setViewOffset(innerWidth, innerHeight, -shift * innerWidth, shiftY * innerHeight, innerWidth, innerHeight);
  };

  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    composer.setSize(innerWidth, innerHeight);
    bloom.resolution.set(innerWidth / 2, innerHeight / 2);
    labels.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    // Keep the globe fully visible on portrait phones by widening the vertical FOV.
    camera.fov = camera.aspect < 0.8 ? 60 : 42;
    applyShift();
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  let flight = null;
  const qa = new THREE.Quaternion();

  return {
    renderer, scene, camera, controls, bloom,
    /**
     * Flies the camera so it looks at `point` (a direction from the globe center) from
     * `distance`. Resolves when the flight ends.
     */
    flyTo(point, { distance = 2.2, ms = 1400 } = {}) {
      if (reducedMotion) ms = 0;
      return new Promise((resolve) => {
        flight = {
          fromDir: camera.position.clone().normalize(),
          toDir: point.clone().normalize(),
          fromDist: camera.position.length(),
          toDist: distance,
          t0: performance.now(),
          ms: Math.max(1, ms),
          resolve,
        };
        controls.enabled = false;
      });
    },
    get flying() { return flight !== null; },
    /** Seconds since the visitor last dragged or zoomed the globe. */
    idleFor() { return (performance.now() - lastInteraction) / 1000; },
    setAutoRotate(on) { controls.autoRotate = on && !reducedMotion; },
    /** Shifts the globe on screen: fx of the width to the right, fy of the height up. */
    setShift(fx, fy = 0) { shiftTarget = fx; shiftYTarget = fy; },
    /** Call once per frame before rendering. */
    update() {
      if (shift !== shiftTarget || shiftY !== shiftYTarget) {
        shift += (shiftTarget - shift) * 0.06;
        shiftY += (shiftYTarget - shiftY) * 0.06;
        if (Math.abs(shift - shiftTarget) < 1e-3) shift = shiftTarget;
        if (Math.abs(shiftY - shiftYTarget) < 1e-3) shiftY = shiftYTarget;
        applyShift();
      }
      if (flight) {
        const t = Math.min(1, (performance.now() - flight.t0) / flight.ms);
        const e = ease(t);
        qa.setFromUnitVectors(flight.fromDir, flight.toDir);
        const dir = flight.fromDir.clone().applyQuaternion(new THREE.Quaternion().slerp(qa, e));
        camera.position.copy(dir.multiplyScalar(THREE.MathUtils.lerp(flight.fromDist, flight.toDist, e)));
        camera.lookAt(controls.target);
        if (t >= 1) { const done = flight.resolve; flight = null; controls.enabled = true; done(); }
      } else {
        controls.update();
      }
    },
    render() {
      composer.render();
      labels.render(scene, camera);
    },
  };
}
