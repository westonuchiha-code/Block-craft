// The renderer: owns the Three.js scene, the camera and the meshes of every section of the world, and keeps them up to date.
//
// Sections are meshed on demand: when a chunk arrives (and its neighbours are there, so its edges can be shaded) and when a block
// changes. Meshing is spread over frames, nearest first, within a small time budget, so a burst of new land never stalls a frame.
import * as THREE from 'three';
import { CHUNK_SIZE, SECTIONS_PER_CHUNK } from '../world/constants.js';
import { createBlockTextures } from './textures.js';
import { createBlockMaterials } from './materials.js';
import { createSky } from './sky.js';
import { createClouds, CLOUD_HEIGHT, CLOUD_RANGE } from './clouds.js';
import { FarLand } from './farland.js';
import { Shadows, SHADOW_LAYER } from './shadows.js';
import { Hand } from './hand.js';
import { meshSection, LIQUID_DROP } from './mesher.js';
import { BLOCK } from '../world/blocks.js';

const sectionKey = (cx, cz, sy) => `${cx},${cz},${sy}`;
const MESH_BUDGET_MS = 6;                 // meshing time per frame while playing
const LOADING_MESH_BUDGET_MS = 40;        // ... and behind the loading screen, where a smooth frame rate does not matter

export class Renderer {
  /** @param {HTMLCanvasElement} canvas */
  constructor(canvas, settings) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
    this.gl.outputColorSpace = THREE.LinearSRGBColorSpace;     // our colours are already the colours we want on screen
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(settings.fov, 16 / 9, 0.05, 1000);
    this.camera.rotation.order = 'YXZ';                        // yaw, then pitch: a first-person camera
    this.textures = createBlockTextures(this.gl.capabilities.getMaxAnisotropy());
    this.shadows = new Shadows(this.gl, this.textures.colour);
    this.materials = createBlockMaterials(this.textures, this.shadows.uniforms);
    this.sky = createSky(this.scene);
    this.clouds = createClouds(this.scene);
    this.farLand = new FarLand(this.scene, this.textures.tiles);
    this.hand = new Hand(this.textures.tiles);
    this.world = null;
    /** @type {Map<string, {solid?: THREE.Mesh, liquid?: THREE.Mesh}>} */
    this.sections = new Map();
    this.dirty = new Set();                                    // section keys waiting to be (re)meshed
    this.urgent = new Set();                                   // sections to re-mesh this very frame (the player just changed them)
    this.highlight = makeHighlightBox();
    this.scene.add(this.highlight);
    this.stats = { sections: 0, triangles: 0, meshedThisFrame: 0 };
    this.applySettings(settings);
  }

  applySettings(settings) {
    this.settings = settings;
    this.shadows.setQuality(settings.shadows);
    this.camera.fov = settings.fov;
    this.resize();
  }

  /** Size the drawing buffer to the window, times the render scale (1 = native: every screen pixel drawn). */
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.gl.setPixelRatio((window.devicePixelRatio || 1) * this.settings.renderScale);
    this.gl.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.hand?.setAspect(w / h);
  }

  /**
   * How bright the spot at the eye is, 0..1 for the sky part (after the time of day) and for block light: what the hand and
   * other things drawn without the world's shader are lit by.
   */
  lightAt(x, y, z) {
    if (!this.world) return { sky: 1, glow: 0 };
    const b = this.world.lighting.get(Math.floor(x), Math.floor(y), Math.floor(z));
    const curve = l => l / (3 - 2 * l);
    return { sky: curve((b >> 4) / 15) * (0.2 + 0.8 * this.materials.uniforms.daylight.value), glow: curve((b & 15) / 15) };
  }

  // ---- the world ----

  setWorld(world) {
    for (const s of this.sections.values()) this.disposeSection(s);
    this.sections.clear();
    this.dirty.clear();
    this.farLand.setWorld(world);
    this.world = world;
  }

  /** A chunk arrived: mesh it, and re-mesh its loaded neighbours, whose edges facing it can now be shaded properly. */
  chunkLoaded(chunk) {
    this.markChunk(chunk.cx, chunk.cz);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (this.world.getChunk(chunk.cx + dx, chunk.cz + dz)) this.markChunk(chunk.cx + dx, chunk.cz + dz);
  }

  /** Light changed in a section (a torch placed, light flowing in from a new chunk): draw it again when there is time. */
  lightChanged(cx, cz, sy) {
    if (!this.world?.getChunk(cx, cz)) return;
    const key = sectionKey(cx, cz, sy);
    if (this.sections.has(key) || sy <= this.world.getChunk(cx, cz).topSection() + 1) this.dirty.add(key);
  }

  chunkUnloaded(chunk) {
    for (let sy = 0; sy < SECTIONS_PER_CHUNK; sy++) {
      const key = sectionKey(chunk.cx, chunk.cz, sy), s = this.sections.get(key);
      if (s) { this.disposeSection(s); this.sections.delete(key); }
      this.dirty.delete(key);
    }
  }

  markChunk(cx, cz) {
    const chunk = this.world.getChunk(cx, cz);
    const top = chunk ? chunk.topSection() : -1;
    for (let sy = 0; sy < SECTIONS_PER_CHUNK; sy++) {
      if (sy <= top + 1 || this.sections.has(sectionKey(cx, cz, sy))) this.dirty.add(sectionKey(cx, cz, sy));
    }
  }

  /** A block changed: re-mesh its section, and the neighbouring sections it touches (their faces and shading change too). */
  blockChanged(x, y, z) {
    const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE), sy = y >> 4;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) {
      const ncx = Math.floor((x + dx) / CHUNK_SIZE), ncz = Math.floor((z + dz) / CHUNK_SIZE), nsy = (y + dy) >> 4;
      if (nsy >= 0 && nsy < SECTIONS_PER_CHUNK) this.urgent.add(sectionKey(ncx, ncz, nsy));
    }
    this.urgent.add(sectionKey(cx, cz, sy));
  }

  /** Mesh waiting sections, nearest first, within the frame's time budget. */
  updateMeshes(eye, budgetMs = MESH_BUDGET_MS) {
    const t0 = performance.now();
    let n = 0;
    for (const key of this.urgent) { this.dirty.delete(key); this.rebuild(key); n++; }
    this.urgent.clear();
    if (this.dirty.size) {
      const pcx = eye.x / CHUNK_SIZE, pcz = eye.z / CHUNK_SIZE, psy = eye.y / 16;
      const order = [...this.dirty].map(k => { const [cx, cz, sy] = k.split(',').map(Number); return [k, cx, cz, (cx + 0.5 - pcx) ** 2 + (cz + 0.5 - pcz) ** 2 + 0.3 * (sy + 0.5 - psy) ** 2]; });
      order.sort((a, b) => a[3] - b[3]);
      for (const [key, cx, cz] of order) {
        if (performance.now() - t0 > budgetMs) break;
        if (!this.neighboursLoaded(cx, cz)) continue;          // wait, so its edges are drawn right the first time
        this.dirty.delete(key);
        this.rebuild(key);
        n++;
      }
    }
    this.stats.meshedThisFrame = n;
  }

  /** Is everything within `radius` chunks of this one meshed (nothing there still waiting)? */
  isAreaMeshed(cx, cz, radius) {
    for (const key of this.dirty) {
      const [x, z] = key.split(',').map(Number);
      if (Math.abs(x - cx) <= radius && Math.abs(z - cz) <= radius) return false;
    }
    return true;
  }

  neighboursLoaded(cx, cz) {
    const w = this.world;
    return w.getChunk(cx, cz) && w.getChunk(cx + 1, cz) && w.getChunk(cx - 1, cz) && w.getChunk(cx, cz + 1) && w.getChunk(cx, cz - 1);
  }

  rebuild(key) {
    const [cx, cz, sy] = key.split(',').map(Number);
    // a section redrawn within reach of the shadow map changes the shadows too
    const q = this.shadows.quality, eye = this.camera.position;
    if (q && Math.hypot(cx * CHUNK_SIZE + 8 - eye.x, cz * CHUNK_SIZE + 8 - eye.z) < q.range + 32) this.shadows.invalidate();
    const old = this.sections.get(key);
    if (old) { this.disposeSection(old); this.sections.delete(key); }
    if (!this.world.getChunk(cx, cz)) return;
    const data = meshSection(this.world, cx, cz, sy, this.textures.faceLayer);
    const entry = {};
    for (const kind of ['solid', 'liquid']) {
      if (!data[kind]) continue;
      const mesh = new THREE.Mesh(toGeometry(data[kind]), this.materials[kind]);
      mesh.position.set(cx * CHUNK_SIZE, sy * 16, cz * CHUNK_SIZE);
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      if (kind === 'liquid') mesh.renderOrder = 1;
      else mesh.layers.enable(SHADOW_LAYER);                   // solid blocks cast shadows
      this.scene.add(mesh);
      entry[kind] = mesh;
    }
    if (entry.solid || entry.liquid) this.sections.set(key, entry);
  }

  disposeSection(s) {
    for (const m of [s.solid, s.liquid]) if (m) { this.scene.remove(m); m.geometry.dispose(); }
  }

  // ---- each frame ----

  /** Behind the loading screen: only build meshes (faster), and draw nothing; the screen covers the view. */
  prepare(view) {
    this.camera.position.set(view.x, view.y, view.z);
    this.updateMeshes(this.camera.position, LOADING_MESH_BUDGET_MS);
    this.gl.setClearColor(0x0b0d10);
    this.gl.clear();
  }

  /** Is the eye below the surface of water? (A water block's surface is a little below its top.) */
  eyeUnderWater(view) {
    if (!this.world) return false;
    const x = Math.floor(view.x), y = Math.floor(view.y), z = Math.floor(view.z);
    if (this.world.getBlock(x, y, z) !== BLOCK.water) return false;
    return this.world.getBlock(x, y + 1, z) === BLOCK.water || view.y - y < 1 - LIQUID_DROP;
  }

  /**
   * @param {{x:number,y:number,z:number,yaw:number,pitch:number}} view  where the eye is and where it looks
   * @param {number} time  time of day 0..1
   * @param {{x:number,y:number,z:number}|null} target  the block the player is pointing at, outlined
   */
  render(view, time, target) {
    this.camera.position.set(view.x, view.y, view.z);
    this.camera.rotation.set(view.pitch, view.yaw, 0);
    this.updateMeshes(this.camera.position);

    const sky = this.sky.update(time, this.camera.position);
    const u = this.materials.uniforms;
    u.daylight.value = sky.daylight;
    u.sunTint.value.copy(sky.sunTint);
    u.fogColour.value.copy(sky.fog);
    u.sunDir.value.copy(sky.sunDir);
    u.sunAmount.value = sky.sunAmount;
    u.skyTop.value.copy(sky.top);
    u.skyHorizon.value.copy(sky.horizon);
    u.time.value = (performance.now() / 1000) % 1000;          // for moving water (wrapped: large values lose precision)
    const reach = this.settings.renderDistance * CHUNK_SIZE;
    // with distant land, the view reaches several times further, and the fog moves out to its edge (the real land is clear)
    const far = this.settings.distantLand ? distantRange(reach) : 0;
    u.fogNear.value = far ? far * 0.4 : reach * 0.6;
    u.fogFar.value = far ? far * 0.95 : reach * 0.95;
    // under water: a short murky blue fog instead of the sky, darker in the deep and at night
    const under = this.eyeUnderWater(view);
    this.sky.dome.visible = !under;
    const cloudRange = Math.max(CLOUD_RANGE, far);
    this.clouds.mesh.visible = this.settings.clouds && !under;
    if (this.clouds.mesh.visible) this.clouds.update(this.camera.position, performance.now() / 1000, sky, cloudRange);
    if (under) {
      const level = (this.world.lighting.get(Math.floor(view.x), Math.floor(view.y), Math.floor(view.z)) >> 4) / 15;
      const bright = Math.max(0.08, (level / (3 - 2 * level)) * (0.2 + 0.8 * sky.daylight));
      u.fogColour.value.setRGB(0.07 * bright, 0.2 * bright, 0.36 * bright);
      u.fogNear.value = 1;
      u.fogFar.value = 22;
      this.gl.setClearColor(u.fogColour.value);
    }
    this.farLand.setVisible(far > 0 && !under);
    if (far) {
      this.farLand.update(this.camera.position, (this.settings.renderDistance - 1) * CHUNK_SIZE, far);
      this.farLand.setLook(sky.daylight, sky.sunTint, u.fogColour.value, u.fogNear.value, u.fogFar.value);
    }
    // far enough for the land (near and distant), and for clouds out to the edge of their layer
    this.camera.far = Math.max(reach * 1.2 + 32, far * 1.05, this.settings.clouds ? Math.hypot(cloudRange, CLOUD_HEIGHT) : 0);
    this.camera.updateProjectionMatrix();

    this.shadows.update(this.scene, this.camera.position, sky.sunDir, performance.now() / 1000);

    this.highlight.visible = !!target;
    if (target) this.highlight.position.set(target.x + 0.5, target.y + 0.5, target.z + 0.5);

    this.gl.render(this.scene, this.camera);
    const info = this.gl.info.render;
    this.stats.triangles = info.triangles;
    this.hand.render(this.gl);
    this.stats.sections = this.sections.size;
    this.stats.farTriangles = this.farLand.triangleCount;
  }
}

/** How far distant land reaches: four times the view distance, between 512 and 1536 blocks. */
function distantRange(reach) { return Math.min(1536, Math.max(512, reach * 4)); }

function toGeometry(d) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(d.position, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2));
  g.setAttribute('layer', new THREE.BufferAttribute(d.layer, 1));
  g.setAttribute('light', new THREE.BufferAttribute(d.light, 3));
  g.setAttribute('tint', new THREE.BufferAttribute(d.tint, 3));
  g.setIndex(new THREE.BufferAttribute(d.index, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(8, 8, 8), 14);
  return g;
}

/** A thin dark outline round the block the player is pointing at. */
function makeHighlightBox() {
  const box = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)),
    new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55 }),
  );
  box.visible = false;
  return box;
}
