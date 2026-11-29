// Distant land: the land beyond the loaded chunks, drawn as a coarse blocky surface out to several times the view distance, so
// mountains, coasts and forests stand on the horizon instead of the world ending in fog.
//
// The workers sample far tiles (world/far.js); here each tile becomes one mesh: a flat top for each cell at the ground's height,
// in the average colour of the block on top (biome-coloured for grass and leaves), raised a few blocks and leaf-coloured where it
// is wooded, with walls down to lower neighbours. Cells are 8 blocks across near the loaded land and 16 further out.
// Close to the player, where the real chunks are drawn, the distant land is cut away (discarded in the shader); it shows from the
// edge of the loaded land outwards, and fills in gaps while chunks are still loading.
import * as THREE from 'three';
import { BLOCKS, BLOCK, woodBlock } from '../world/blocks.js';
import { BIOMES, TREES_BY_BIOME } from '../world/biomes.js';
import { SEA_LEVEL } from '../world/constants.js';
import { FAR_TILE } from '../world/far.js';
import { averageColour, TINT_BASE } from './tiles.js';

const FINE_STEP = 8, COARSE_STEP = 16, FINE_UNTIL = 512;   // cell size, and how far out the finer cells are used
const MAX_IN_FLIGHT = 2;                                   // far tiles being sampled at once (chunks come first)
const CANOPY = [0, 2, 5];                                  // how far a cell is raised by its trees: none, scattered, forest
const SUNK = 0.6;                                          // drawn a little low, so it never pokes through the real land

const VERTEX = /* glsl */`
in vec3 colour;
out vec3 vColour;
out vec3 vWorldPos;
out float vFogDepth;
void main() {
  vColour = colour;
  vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
  vec4 viewPos = modelViewMatrix * vec4(position, 1.0);
  vFogDepth = length(viewPos.xyz);
  gl_Position = projectionMatrix * viewPos;
}`;

const FRAGMENT = /* glsl */`
precision highp float;
uniform float daylight;
uniform vec3 sunTint;
uniform vec3 fogColour;
uniform float fogNear;
uniform float fogFar;
uniform vec3 eye;
uniform float innerRadius;       // inside this the real chunks are drawn
in vec3 vColour;
in vec3 vWorldPos;
in float vFogDepth;
out vec4 outColour;
void main() {
  if (length(vWorldPos.xz - eye.xz) < innerRadius) discard;
  vec3 lit = vColour * mix(0.2, 1.0, daylight) * sunTint;      // open sky, like the real land's surface
  outColour = vec4(mix(lit, fogColour, smoothstep(fogNear, fogFar, vFogDepth)), 1.0);
}`;

export class FarLand {
  /**
   * @param {THREE.Scene} scene
   * @param {Map<string, import('./tiles.js').Tile>} tiles  the block art, for each block's average colour
   */
  constructor(scene, tiles) {
    this.scene = scene;
    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT,
      uniforms: {
        daylight: { value: 1 }, sunTint: { value: new THREE.Color(1, 1, 1) }, fogColour: { value: new THREE.Color() },
        fogNear: { value: 300 }, fogFar: { value: 700 }, eye: { value: new THREE.Vector3() }, innerRadius: { value: 0 },
      },
    });
    this.colours = blockColours(tiles);
    this.tiles = new Map();        // "tx,tz,step" -> mesh
    this.wanted = new Set();
    this.inFlight = new Set();
    this.world = null;
  }

  setWorld(world) {
    for (const mesh of this.tiles.values()) this.disposeMesh(mesh);
    this.tiles.clear();
    this.inFlight.clear();
    this.world = world;
  }

  /**
   * Keep the tiles round the eye: ask for missing ones (nearest first, when chunk loading is quiet), drop ones out of range.
   * @param {THREE.Vector3} eye
   * @param {number} innerRadius  blocks out to which the real chunks are drawn
   * @param {number} range        blocks out to which distant land is drawn
   */
  update(eye, innerRadius, range) {
    this.material.uniforms.eye.value.copy(eye);
    this.material.uniforms.innerRadius.value = innerRadius;
    if (!this.world) return;
    const wanted = [];
    const t0x = Math.floor((eye.x - range) / FAR_TILE), t1x = Math.floor((eye.x + range) / FAR_TILE);
    const t0z = Math.floor((eye.z - range) / FAR_TILE), t1z = Math.floor((eye.z + range) / FAR_TILE);
    for (let tx = t0x; tx <= t1x; tx++) for (let tz = t0z; tz <= t1z; tz++) {
      const x0 = tx * FAR_TILE, z0 = tz * FAR_TILE;
      const nearX = Math.max(x0 - eye.x, 0, eye.x - x0 - FAR_TILE), nearZ = Math.max(z0 - eye.z, 0, eye.z - z0 - FAR_TILE);
      const farX = Math.max(Math.abs(eye.x - x0), Math.abs(eye.x - x0 - FAR_TILE)), farZ = Math.max(Math.abs(eye.z - z0), Math.abs(eye.z - z0 - FAR_TILE));
      const near = Math.hypot(nearX, nearZ);
      if (near > range || Math.hypot(farX, farZ) < innerRadius) continue;     // out of range, or all inside the real land
      const step = near < FINE_UNTIL ? FINE_STEP : COARSE_STEP;
      wanted.push([near, `${tx},${tz},${step}`, tx, tz, step]);
    }
    this.wanted = new Set(wanted.map(w => w[1]));
    for (const [key, mesh] of this.tiles) {
      if (this.wanted.has(key)) continue;
      // a tile changing cell size keeps its old mesh until the new one arrives, so no hole opens meanwhile
      const [tx, tz, step] = key.split(',').map(Number), other = `${tx},${tz},${step === FINE_STEP ? COARSE_STEP : FINE_STEP}`;
      if (this.wanted.has(other) && !this.tiles.has(other)) continue;
      this.disposeMesh(mesh); this.tiles.delete(key);
    }
    if (this.inFlight.size >= MAX_IN_FLIGHT || this.world.pending.size > this.world.workers.length) return;
    wanted.sort((a, b) => a[0] - b[0]);
    for (const [, key, tx, tz, step] of wanted) {
      if (this.tiles.has(key) || this.inFlight.has(key)) continue;
      this.inFlight.add(key);
      this.world.requestFarTile(tx, tz, step);
      if (this.inFlight.size >= MAX_IN_FLIGHT) break;
    }
  }

  /** A sampled tile came back from a worker: build its mesh. */
  tileArrived({ tx, tz, step, n, height, top, biome, wooded }) {
    const key = `${tx},${tz},${step}`;
    this.inFlight.delete(key);
    if (!this.wanted.has(key) || this.tiles.has(key)) return;
    // drop the same tile at the other cell size, now replaced
    for (const s of [FINE_STEP, COARSE_STEP]) {
      const other = `${tx},${tz},${s}`;
      if (s !== step && this.tiles.has(other)) { this.disposeMesh(this.tiles.get(other)); this.tiles.delete(other); }
    }
    const mesh = new THREE.Mesh(this.buildGeometry(n, step, height, top, biome, wooded), this.material);
    mesh.position.set(tx * FAR_TILE, -SUNK, tz * FAR_TILE);
    mesh.frustumCulled = true;
    mesh.geometry.computeBoundingSphere();
    this.scene.add(mesh);
    this.tiles.set(key, mesh);
  }

  buildGeometry(n, step, height, top, biome, wooded) {
    const N = n + 2, at = (i, j) => (j + 1) * N + (i + 1);
    // the surface height and colour of every sample, the edge ring included
    const surface = new Float32Array(N * N), colour = [];
    for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) {
      const k = at(i, j), id = top[k], b = BIOMES[biome[k]];
      const water = id === BLOCK.water || id === BLOCK.ice;
      surface[k] = water ? SEA_LEVEL + 0.875 : height[k] + 1 + CANOPY[wooded[k]];
      let c = this.colours.get(id) ?? [0.5, 0.5, 0.5];
      if (BLOCKS[id].tint) c = tinted(c, this.colours.tintAmount.get(id), b.grass);
      if (wooded[k] === 2) c = this.colours.leaves[biome[k]];
      else if (wooded[k] === 1) c = mix(c, this.colours.leaves[biome[k]], 0.5);
      colour[k] = c;
    }
    const pos = [], col = [], index = [];
    const quad = (corners, c, shade) => {
      const v = pos.length / 3;
      for (const p of corners) { pos.push(p[0], p[1], p[2]); col.push(c[0] * shade, c[1] * shade, c[2] * shade); }
      index.push(v, v + 1, v + 2, v, v + 2, v + 3);
    };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = at(i, j), y = surface[k], c = colour[k];
      const x0 = i * step, x1 = x0 + step, z0 = j * step, z1 = z0 + step;
      quad([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], c, 1.0);
      // walls down to each lower neighbour, shaded like block faces
      const e = surface[at(i + 1, j)], w = surface[at(i - 1, j)], s = surface[at(i, j + 1)], nn = surface[at(i, j - 1)];
      if (e < y) quad([[x1, e, z1], [x1, e, z0], [x1, y, z0], [x1, y, z1]], c, 0.8);
      if (w < y) quad([[x0, w, z0], [x0, w, z1], [x0, y, z1], [x0, y, z0]], c, 0.8);
      if (s < y) quad([[x0, s, z1], [x1, s, z1], [x1, y, z1], [x0, y, z1]], c, 0.68);
      if (nn < y) quad([[x1, nn, z0], [x0, nn, z0], [x0, y, z0], [x1, y, z0]], c, 0.68);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('colour', new THREE.BufferAttribute(new Float32Array(col), 3));
    g.setIndex(new THREE.BufferAttribute(pos.length / 3 > 65535 ? new Uint32Array(index) : new Uint16Array(index), 1));
    return g;
  }

  /** Fog and daylight, the same as the real land's. */
  setLook(daylight, sunTint, fogColour, fogNear, fogFar) {
    const u = this.material.uniforms;
    u.daylight.value = daylight;
    u.sunTint.value.copy(sunTint);
    u.fogColour.value.copy(fogColour);
    u.fogNear.value = fogNear;
    u.fogFar.value = fogFar;
  }

  setVisible(on) { for (const m of this.tiles.values()) m.visible = on; }

  get triangleCount() { let t = 0; for (const m of this.tiles.values()) t += m.geometry.index.count / 3; return t; }

  disposeMesh(mesh) { this.scene.remove(mesh); mesh.geometry.dispose(); }
}

/** Each block's top colour (the average of its top tile, 0-1), how much of it takes the biome colour, and each biome's leaves. */
function blockColours(tiles) {
  const out = new Map();
  out.tintAmount = new Map();
  for (const b of BLOCKS) {
    if (!b.textures) continue;
    const t = tiles.get(b.textures.top);
    if (!t) continue;
    out.set(b.id, averageColour(t).map(v => v / 255));
    let tinted = 0, solid = 0;
    for (let i = 0; i < 256; i++) if (t.rgba[i * 4 + 3] > 0) { solid++; if (t.tint[i]) tinted++; }
    out.tintAmount.set(b.id, solid ? tinted / solid : 0);
  }
  // each biome's forests in the colour of its commonest tree's leaves
  out.leaves = BIOMES.map((b, i) => {
    const id = woodBlock(TREES_BY_BIOME[i][0][0], 'leaves');
    return BLOCKS[id].tint ? tinted(out.get(id), out.tintAmount.get(id), b.foliage) : out.get(id);
  });
  return out;
}

const tinted = (c, amount, biomeColour) => c.map((v, i) => v * (1 - amount + amount * biomeColour[i] / 255 / TINT_BASE));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
