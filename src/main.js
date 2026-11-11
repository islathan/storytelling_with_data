// Boot: load data, build the scene, start the render loop (PLAN.md §2).
// Uses top-level await, which is why vite.config.js sets build.target to es2022.
import { createView } from './scene/camera.js';
import { createGlobe } from './scene/globe.js';
import { createLaunchPoints } from './scene/launches.js';
import { createSites, attachSiteTooltip } from './scene/sites.js';
import { createExplore } from './explore/explore.js';
import { loadData } from './data.js';

const $ = (id) => document.getElementById(id);

const { renderer, scene, camera, controls } = createView($('scene'));
const data = await loadData();

scene.add(createGlobe(data));
const launches = createLaunchPoints(data, renderer);
scene.add(launches.points);
const sites = createSites(data);
scene.add(sites.group);

const explore = createExplore({ data, uniforms: launches.uniforms });
attachSiteTooltip({ camera, meshes: sites.meshes, data, tip: $('tooltip'), getYear: explore.getYear });

renderer.setAnimationLoop((t) => {
  explore.update(t);
  controls.update();
  renderer.render(scene, camera);
});
