// The first-person hand: the held item (or the bare arm) at the bottom right of the view, as Minecraft shows it, with a swing
// when the player hits or places, a dip and rise when the item changes, and a little bob while walking.
//
// It is drawn after the world, with its own 70-degree camera and a cleared depth buffer, so it never pokes into walls.
// The placements are Minecraft's own first-person transforms (as worked out for the first version):
//   swing      translate(-0.4 s1, 0.2 s2, -0.2 s3), translate(0.56, -0.52, -0.72), rotate Y(45 - 20f) Z(-20g) X(-80g) Y(-45)
//   tools and flat items ("handheld"): translate(1.13, 3.2, 1.13)/16, rotate Y 90 then Z 25, scale 0.68, a 1-pixel-thick slab
//   blocks ("block"): rotate Y 45, scale 0.4, the real block
//   the bare arm: renderPlayerArm's own transform, a 4 x 12 x 4 pixel box
// Models are made from the same pixel art as everything else, one small square per texture pixel, and cached per item.
import * as THREE from 'three';
import { BLOCKS } from '../world/blocks.js';
import { BIOMES } from '../world/biomes.js';
import { itemOf } from '../items/items.js';
import { TINT_BASE } from './tiles.js';

const DEG = Math.PI / 180;
const SWING_SECONDS = 0.3;            // Minecraft's swing: 6 ticks
const EQUIP_SECONDS = 0.2;
const SKIN = [198, 150, 112], CUFF = [92, 70, 52];

export class Hand {
  constructor(tiles) {
    this.tiles = tiles;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.01, 10);
    this.ambient = new THREE.AmbientLight(0xffffff, 0.6);
    this.sun = new THREE.DirectionalLight(0xffffff, 0.6);
    this.sun.position.set(-0.35, 0.8, 0.5);
    this.scene.add(this.ambient, this.sun);
    this.material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
    this.mesh.matrixAutoUpdate = false;
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    this.models = new Map();
    this.key = undefined;
    this.swing = 1;                   // 0..1 through a swing; 1 = at rest
    this.equip = 0;                   // seconds left of the dip-and-rise after the item changed
    this.visible = true;
  }

  /** The item in hand (an item key, or null for the bare arm). */
  setItem(key) {
    if (key === this.key) return;
    this.key = key;
    this.equip = EQUIP_SECONDS;
    if (!this.models.has(key)) this.models.set(key, buildModel(key, this.tiles));
    this.mesh.geometry = this.models.get(key).geometry;
  }

  /** Start a swing (if one is not already under way). */
  startSwing() { if (this.swing >= 1) this.swing = 0; }

  /**
   * @param {number} bob  walking bob, -1..1
   * @param {{ sky: number, glow: number }} light  brightness of the spot the player stands in, 0..1 each (after day / night)
   */
  update(dt, bob, light) {
    this.swing = Math.min(1, this.swing + dt / SWING_SECONDS);
    this.equip = Math.max(0, this.equip - dt);
    const sp = this.swing >= 1 ? 0 : this.swing;
    const lift = -0.6 * Math.sin((this.equip / EQUIP_SECONDS) * Math.PI / 2);
    const model = this.models.get(this.key);
    this.mesh.matrix.copy(model.kind === 'arm' ? armMatrix(sp, bob * 0.02 + lift) : handMatrix(sp, bob * 0.02, lift, model.kind));
    // lit like the place the player stands: warm torchlight, or the sky's light
    const warm = light.glow > light.sky;
    const level = Math.max(light.sky, light.glow, 0.06);
    this.ambient.intensity = 0.75 * level * Math.PI;
    this.sun.intensity = 0.45 * level * Math.PI;
    this.ambient.color.setRGB(1, warm ? 0.86 : 1, warm ? 0.66 : 1);
  }

  setAspect(aspect) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); }

  /** Draw over the world (call after the world is drawn). */
  render(gl) {
    if (!this.visible || this.key === undefined) return;
    gl.autoClear = false;
    gl.clearDepth();
    gl.render(this.scene, this.camera);
    gl.autoClear = true;
  }
}

// ---- placements ----

const T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
const RX = a => new THREE.Matrix4().makeRotationX(a), RY = a => new THREE.Matrix4().makeRotationY(a), RZ = a => new THREE.Matrix4().makeRotationZ(a);
const S = k => new THREE.Matrix4().makeScale(k, k, k);
const chain = (...ms) => ms.reduce((a, m) => a.multiply(m), new THREE.Matrix4());

/** The arm swing every held thing shares (Minecraft's applyItemArmTransform and applyItemArmAttackTransform). */
function swingMatrix(sp, bob) {
  const r = Math.sqrt(sp), f = Math.sin(sp * sp * Math.PI), g = Math.sin(r * Math.PI);
  return chain(T(-0.4 * Math.sin(r * Math.PI), 0.2 * Math.sin(r * Math.PI * 2) + bob, -0.2 * Math.sin(sp * Math.PI)),
    T(0.56, -0.52, -0.72), RY((45 - 20 * f) * DEG), RZ(-20 * g * DEG), RX(-80 * g * DEG), RY(-45 * DEG));
}

function handMatrix(sp, bob, lift, kind) {
  const m = swingMatrix(sp, bob).multiply(T(0, lift, 0));
  if (kind === 'block') return m.multiply(chain(RY(45 * DEG), S(0.4), T(-0.5, -0.5, -0.5)));
  return m.multiply(chain(T(1.13 / 16, 3.2 / 16, 1.13 / 16), RY(-90 * DEG), RZ(25 * DEG), S(0.68), T(-0.5, -0.5, -0.5)));
}

/** The bare right arm (Minecraft's renderPlayerArm). */
function armMatrix(sp, bob) {
  const r = Math.sqrt(sp), k = Math.sin(sp * sp * Math.PI), l = Math.sin(r * Math.PI);
  return chain(T(-0.3 * Math.sin(r * Math.PI) + 0.64, 0.4 * Math.sin(r * Math.PI * 2) - 0.6 + bob, -0.4 * Math.sin(sp * Math.PI) - 0.72),
    RY(45 * DEG), RY(l * 70 * DEG), RZ(k * -20 * DEG), T(-1, 3.6, 3.5), RZ(120 * DEG), RX(200 * DEG), RY(-135 * DEG), T(5.6, 0, 0), T(-5 / 16, 2 / 16, 0));
}

// ---- models ----

/** Squares collected into one geometry: each square is 4 corners, a normal and a colour (0-255). */
class Builder {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.index = []; }
  quad(corners, n, c) {
    const v = this.pos.length / 3;
    for (const p of corners) { this.pos.push(...p); this.nor.push(...n); this.col.push(c[0] / 255, c[1] / 255, c[2] / 255); }
    this.index.push(v, v + 1, v + 2, v, v + 2, v + 3);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.index);
    return g;
  }
}

/** A tile's pixel colour (x right, y down), tinted for grass and leaves; null where it is clear. */
function pixel(tile, x, y, tint) {
  const i = y * 16 + x;
  if (tile.rgba[i * 4 + 3] < 128) return null;
  const k = tile.tint[i] && tint ? tint.map(v => v / 255 / TINT_BASE) : [1, 1, 1];
  return [0, 1, 2].map(c => Math.min(255, tile.rgba[i * 4 + c] * k[c]));
}

function buildModel(key, tiles) {
  const it = itemOf(key);
  if (!it) return { kind: 'arm', geometry: armGeometry() };
  const block = it.block != null ? BLOCKS[it.block] : null;
  if (block && ['cube', 'cutout', 'glass'].includes(block.render)) return { kind: 'block', geometry: blockGeometry(block, tiles) };
  const tile = tiles.get(block ? block.textures.side : it.icon);
  const tint = block?.tint === 'foliage' ? BIOMES[1].foliage : block?.tint === 'grass' ? BIOMES[1].grass : null;
  return { kind: 'flat', geometry: slabGeometry(tile, tint) };
}

/** A 16 x 16 picture as a slab one pixel thick (tools, flat items, plants), in the unit cube, picture facing +z. */
function slabGeometry(tile, tint) {
  const b = new Builder(), s = 1 / 16, z0 = 7.5 / 16, z1 = 8.5 / 16;
  const at = (x, y) => (x < 0 || y < 0 || x > 15 || y > 15 ? null : pixel(tile, x, y, tint));
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const c = at(x, y);
    if (!c) continue;
    const x0 = x * s, x1 = x0 + s, y1 = 1 - y * s, y0 = y1 - s;
    b.quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], c);
    b.quad([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], c);
    if (!at(x - 1, y)) b.quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], c);
    if (!at(x + 1, y)) b.quad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], c);
    if (!at(x, y - 1)) b.quad([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], c);
    if (!at(x, y + 1)) b.quad([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], c);
  }
  return b.geometry();
}

/** A block in the unit cube: each face made of its texture's 16 x 16 pixels (holes left open for leaves and glass). */
function blockGeometry(block, tiles) {
  const b = new Builder(), s = 1 / 16;
  const tint = block.tint === 'foliage' ? BIOMES[1].foliage : block.tint === 'grass' ? BIOMES[1].grass : null;
  const faces = [
    { tile: block.textures.top, n: [0, 1, 0], at: (u, v) => [[u, 1, v + s], [u + s, 1, v + s], [u + s, 1, v], [u, 1, v]] },
    { tile: block.textures.bottom, n: [0, -1, 0], at: (u, v) => [[u, 0, 1 - v - s], [u + s, 0, 1 - v - s], [u + s, 0, 1 - v], [u, 0, 1 - v]].reverse() },
    { tile: block.textures.side, n: [0, 0, 1], at: (u, v) => [[u, 1 - v - s, 1], [u + s, 1 - v - s, 1], [u + s, 1 - v, 1], [u, 1 - v, 1]] },
    { tile: block.textures.side, n: [0, 0, -1], at: (u, v) => [[1 - u, 1 - v - s, 0], [1 - u - s, 1 - v - s, 0], [1 - u - s, 1 - v, 0], [1 - u, 1 - v, 0]] },
    { tile: block.textures.side, n: [1, 0, 0], at: (u, v) => [[1, 1 - v - s, 1 - u], [1, 1 - v - s, 1 - u - s], [1, 1 - v, 1 - u - s], [1, 1 - v, 1 - u]] },
    { tile: block.textures.side, n: [-1, 0, 0], at: (u, v) => [[0, 1 - v - s, u], [0, 1 - v - s, u + s], [0, 1 - v, u + s], [0, 1 - v, u]] },
  ];
  for (const f of faces) {
    const tile = tiles.get(f.tile);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const c = pixel(tile, x, y, tint);
      if (c) b.quad(f.at(x * s, y * s), f.n, c);
    }
  }
  return b.geometry();
}

/** The bare right arm: Minecraft's arm box, 4 x 12 x 4 pixels from the shoulder down, skin with a sleeve cuff at the top.
 *  Each pixel varies a little and each side is shaded, so it reads as a pixel-art arm rather than a flat shape. */
function armGeometry() {
  const b = new Builder(), s = 1 / 16, X0 = -3, Y0 = -2, Z0 = -2;
  const V = (x, y, z) => [(X0 + x) * s, (Y0 + y) * s, (Z0 + z) * s];
  const colour = (y, i, side, shade) => {
    const base = y < 4 ? CUFF : SKIN, n = 0.94 + 0.12 * (((i * 37 + y * 17 + side * 11) % 7) / 6);
    return base.map(v => v * n * shade);
  };
  for (let y = 0; y < 12; y++) for (let i = 0; i < 4; i++) {
    b.quad([V(i, y, 0), V(i + 1, y, 0), V(i + 1, y + 1, 0), V(i, y + 1, 0)], [0, 0, -1], colour(y, i, 0, 1.0));
    b.quad([V(i, y, 4), V(i, y + 1, 4), V(i + 1, y + 1, 4), V(i + 1, y, 4)], [0, 0, 1], colour(y, i, 1, 0.8));
    b.quad([V(0, y, i), V(0, y + 1, i), V(0, y + 1, i + 1), V(0, y, i + 1)], [-1, 0, 0], colour(y, i, 2, 0.88));
    b.quad([V(4, y, i), V(4, y, i + 1), V(4, y + 1, i + 1), V(4, y + 1, i)], [1, 0, 0], colour(y, i, 3, 0.72));
  }
  for (let z = 0; z < 4; z++) for (let x = 0; x < 4; x++) {
    b.quad([V(x, 0, z), V(x, 0, z + 1), V(x + 1, 0, z + 1), V(x + 1, 0, z)], [0, -1, 0], colour(0, x + z * 4, 4, 0.7));
    b.quad([V(x, 12, z), V(x + 1, 12, z), V(x + 1, 12, z + 1), V(x, 12, z + 1)], [0, 1, 0], colour(11, x + z * 4, 5, 0.95));
  }
  return b.geometry();
}
