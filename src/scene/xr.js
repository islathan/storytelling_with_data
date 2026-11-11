// WebXR mode (PLAN.md M6): view and handle the globe in VR.
//
// The whole visualization lives in one `world` group. In VR it is shrunk to a
// globe about 50 cm across and placed in front of the user at chest height.
// Controllers (no downloaded models, everything local):
//   grip (squeeze) + move   rotate the globe as if grabbing it
//   thumbstick left/right   scrub time       up/down   resize the globe
//   trigger on a site        site card next to the globe
//   trigger elsewhere        play / pause the timeline
// HTML panels are not visible in VR; filters keep their explore-mode values.
// Without a headset: the "Immersive Web Emulator" browser extension, or `?xr-emulator`
// under `npm run dev` (loads Meta's iwer runtime, see main.js).
import * as THREE from 'three';
import { R } from './globe.js';
import { siteCard } from '../explore/cards.js';
import { passesFilter } from '../data.js';

const WORLD_POS = new THREE.Vector3(0, 1.25, -0.75);
const START_SCALE = 0.25; // globe radius 25 cm
const SCALE_RANGE = [0.12, 0.6];
const fmt = (n) => n.toLocaleString('en-US');

/** A flat panel with a 2D canvas as texture. draw(ctx, w, h) repaints it. */
function canvasPanel(widthM, heightM, px = 900) {
  const canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = Math.round(px * (heightM / widthM));
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(widthM, heightM),
    // Always drawn on top, so launch points never cover the text.
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }),
  );
  mesh.renderOrder = 10;
  const ctx = canvas.getContext('2d');
  return {
    mesh,
    draw(fn) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = 'rgba(10, 14, 24, 0.88)';
      ctx.strokeStyle = '#2c3e5f';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(2, 2, canvas.width - 4, canvas.height - 4, 28);
      ctx.fill();
      ctx.stroke();
      fn(ctx, canvas.width, canvas.height);
      tex.needsUpdate = true;
    },
  };
}

function wrap(ctx, text, x, y, maxW, lineH) {
  let line = '';
  for (const word of String(text).split(' ')) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) { ctx.fillText(line, x, y); y += lineH; line = word; } else line = test;
  }
  if (line) ctx.fillText(line, x, y);
  return y + lineH;
}

export function createXR({ renderer, scene, world, data, playback, launches, rockets, sites, getFilter, button }) {
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local-floor');

  let session = null;
  let selected = -1; // site index shown on the card
  let lastInfo = '';
  const savedPointScale = [];

  // --- panels ----------------------------------------------------------------
  const info = canvasPanel(0.5, 0.12);
  const card = canvasPanel(0.36, 0.3);
  info.mesh.visible = false;
  card.mesh.visible = false;
  scene.add(info.mesh, card.mesh);

  function drawInfo() {
    const year = Math.floor(playback.timeY);
    const f = getFilter();
    let n = 0;
    for (let i = 0; i < data.launches.n; i++) if (data.tY[i] <= playback.timeY && passesFilter(data, f, i)) n++;
    const key = `${year}|${n}|${playback.playing}`;
    if (key === lastInfo) return;
    lastInfo = key;
    info.draw((ctx, w) => {
      ctx.fillStyle = '#dfe6f3';
      ctx.font = '700 64px system-ui, sans-serif';
      ctx.fillText(`${year}`, 36, 80);
      ctx.font = '400 34px system-ui, sans-serif';
      ctx.fillStyle = '#8a9bbd';
      ctx.fillText(`${fmt(n)} launches so far${playback.playing ? '' : ' · paused'}`, 230, 76);
      ctx.font = '400 24px system-ui, sans-serif';
      ctx.fillText('Stick ←→ time · ↑↓ size · Grip rotate · Trigger: site / play', 36, 160);
      ctx.textAlign = 'right';
      ctx.fillText('according to the dataset', w - 36, 200);
      ctx.textAlign = 'left';
    });
  }

  function drawCard(si) {
    const c = siteCard(data, si, { timeY: playback.timeY, filter: getFilter() });
    card.draw((ctx, w) => {
      ctx.fillStyle = '#8a9bbd';
      ctx.font = '600 26px system-ui, sans-serif';
      ctx.fillText(c.subtitle.toUpperCase(), 36, 56);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 44px system-ui, sans-serif';
      let y = wrap(ctx, c.title, 36, 108, w - 72, 50);
      ctx.font = '400 30px system-ui, sans-serif';
      for (const [k, v] of c.rows) {
        ctx.fillStyle = '#8a9bbd';
        ctx.fillText(k, 36, y + 12);
        ctx.fillStyle = '#dfe6f3';
        y = wrap(ctx, v, 330, y + 12, w - 366, 36) + 4;
      }
    });
    card.mesh.visible = true;
  }

  // --- controllers -------------------------------------------------------------
  const rayGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
  const controllers = [0, 1].map((i) => {
    const c = renderer.xr.getController(i);
    const ray = new THREE.Line(rayGeo, new THREE.LineBasicMaterial({ color: 0x74c0fc, transparent: true, opacity: 0.7 }));
    ray.scale.z = 1.5;
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.08), new THREE.MeshBasicMaterial({ color: 0x3d5a8a }));
    c.add(ray, tip);
    c.userData = { source: null, grab: null };
    c.addEventListener('connected', (e) => (c.userData.source = e.data));
    c.addEventListener('disconnected', () => (c.userData.source = null));
    c.addEventListener('selectstart', () => onSelect(c));
    c.addEventListener('squeezestart', () => (c.userData.grab = c.position.clone().sub(world.position).normalize()));
    c.addEventListener('squeezeend', () => (c.userData.grab = null));
    c.visible = false;
    scene.add(c);
    return c;
  });

  const tmpM = new THREE.Matrix4();
  const ray = new THREE.Ray();
  const wp = new THREE.Vector3();
  const hitP = new THREE.Vector3();

  /** Closest site within a few cm of the controller ray that is not behind the globe. */
  function pickSite(c) {
    tmpM.identity().extractRotation(c.matrixWorld);
    ray.origin.setFromMatrixPosition(c.matrixWorld);
    ray.direction.set(0, 0, -1).applyMatrix4(tmpM);
    const globe = new THREE.Sphere(world.position, R * world.scale.x * 0.999);
    const globeHit = ray.intersectSphere(globe, hitP) ? hitP.distanceTo(ray.origin) : Infinity;
    let best = -1, bestD = Infinity;
    sites.meshes.forEach((m, i) => {
      m.getWorldPosition(wp);
      const along = wp.clone().sub(ray.origin).dot(ray.direction);
      if (along <= 0 || along > globeHit + 0.01) return;
      const d = ray.distanceSqToPoint(wp);
      const r = Math.max(0.015, m.scale.x * world.scale.x * 2);
      if (d < r * r && along < bestD) { bestD = along; best = i; }
    });
    return best;
  }

  function onSelect(c) {
    const si = pickSite(c);
    if (si >= 0) {
      selected = si;
      drawCard(si);
    } else {
      playback.play(!playback.playing);
    }
  }

  // Panels sit just outside the globe and move out when it is resized.
  function placePanels() {
    const s = world.scale.x;
    info.mesh.position.set(0, WORLD_POS.y + R * s + 0.32, WORLD_POS.z);
    card.mesh.position.set(R * s + 0.35, WORLD_POS.y + 0.05, WORLD_POS.z + 0.15);
    card.mesh.lookAt(0, WORLD_POS.y + 0.05, 0.4);
  }

  // --- session ----------------------------------------------------------------
  function enterLayout() {
    world.position.copy(WORLD_POS);
    world.scale.setScalar(START_SCALE);
    world.quaternion.identity();
    savedPointScale[0] = launches.uniforms.uPointScale.value;
    savedPointScale[1] = rockets.uniforms.uPointScale.value;
    placePanels();
    info.mesh.visible = true;
    controllers.forEach((c) => (c.visible = true));
    lastInfo = '';
    document.body.classList.add('xr');
  }

  function leaveLayout() {
    world.position.set(0, 0, 0);
    world.scale.setScalar(1);
    world.quaternion.identity();
    launches.uniforms.uPointScale.value = savedPointScale[0] ?? 1;
    rockets.uniforms.uPointScale.value = savedPointScale[1] ?? 1;
    info.mesh.visible = false;
    card.mesh.visible = false;
    controllers.forEach((c) => (c.visible = false));
    selected = -1;
    document.body.classList.remove('xr');
  }

  async function start() {
    if (session) { await session.end(); return; }
    try {
      session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
    } catch (err) {
      button.title = `Could not start VR: ${err.message}`;
      return;
    }
    session.addEventListener('end', () => {
      session = null;
      leaveLayout();
      button.textContent = 'Enter VR';
    });
    await renderer.xr.setSession(session);
    enterLayout();
    button.textContent = 'Exit VR';
  }

  async function detect() {
    const ok = await navigator.xr?.isSessionSupported?.('immersive-vr').catch(() => false);
    button.disabled = !ok;
    button.title = ok
      ? 'View the globe in VR'
      : 'WebXR VR is not available. Use a headset browser, the "Immersive Web Emulator" extension, or ?xr-emulator with npm run dev.';
  }
  button.addEventListener('click', start);
  detect();

  return {
    get presenting() { return renderer.xr.isPresenting; },
    /** Per-frame update while in VR. dt in seconds. */
    update(dt) {
      if (!renderer.xr.isPresenting) return;
      for (const c of controllers) {
        const src = c.userData.source;
        // Grab-rotate: turn the globe by the controller's movement around the globe center.
        if (c.userData.grab) {
          const now = c.position.clone().sub(world.position).normalize();
          world.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(c.userData.grab, now));
          c.userData.grab = now;
        }
        const axes = src?.gamepad?.axes;
        if (!axes || axes.length < 4) continue;
        const [x, y] = [axes[2], axes[3]];
        if (Math.abs(x) > 0.2) {
          playback.play(false);
          playback.seek(playback.timeY + x * 8 * dt); // up to 8 years per second
        }
        if (Math.abs(y) > 0.2) {
          const s = THREE.MathUtils.clamp(world.scale.x * (1 - y * 0.6 * dt), ...SCALE_RANGE);
          world.scale.setScalar(s);
          placePanels();
        }
      }
      launches.uniforms.uPointScale.value = world.scale.x;
      rockets.uniforms.uPointScale.value = world.scale.x;
      drawInfo();
      if (selected >= 0 && card.mesh.visible && Math.floor(playback.timeY) !== card.mesh.userData.year) {
        card.mesh.userData.year = Math.floor(playback.timeY);
        drawCard(selected);
      }
    },
  };
}
