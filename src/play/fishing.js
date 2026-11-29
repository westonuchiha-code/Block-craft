// Fishing. With a fishing rod in hand, use (LT / right click) casts the bobber; it flies in an arc along a line from the rod and,
// if it lands in water, floats there. After a while a fish bites: the bobber dips and a notice appears, and pressing use within
// a second hooks it. Then the catch mini-game (CatchGame below): keep the fish inside your catch zone until the meter fills.
// Pressing use while nothing bites reels the line in. Walking too far away, or putting the rod away, reels it in too.
//
// The kind of fish depends on the biome and on the water: 'deep' (6 blocks or more: the sea, big lakes) or 'shallow'.
import * as THREE from 'three';
import { BLOCK } from '../world/blocks.js';
import { BIOMES } from '../world/biomes.js';
import { pickFish } from '../items/fish.js';

const CAST_SPEED = 13, GRAVITY = 20;
const WAIT = [5, 18];                 // seconds before a bite (random between)
const BITE_SECONDS = 1.2;             // how long a bite lasts: hook it in this time or it swims off
const MAX_LINE = 34;                  // further than this from the player, the line is reeled in
const DEEP = 6;                       // water this deep or more counts as deep
const CATCH_STEP = 1 / 60;

export class Fishing {
  /** @param {THREE.Scene} scene */
  constructor(scene) {
    this.state = 'idle';              // idle, flying, floating, landed (on ground: nothing will bite), bite, reeling
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.timer = 0;
    this.fish = null;
    this.catchGame = null;
    this.waitRange = WAIT;            // (tests shorten it)
    this.autoplay = null;             // (tests: a function deciding, each step, whether the button is held)
    // the bobber: a red top over a white bottom; and the line from the rod's tip
    this.bobber = new THREE.Group();
    this.bobberMaterials = [new THREE.MeshBasicMaterial({ color: 0xd83a2e }), new THREE.MeshBasicMaterial({ color: 0xf2f0ea })];
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.24), this.bobberMaterials[0]);
    const bottom = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.24), this.bobberMaterials[1]);
    top.position.y = 0.06; bottom.position.y = -0.06;
    this.bobber.add(top, bottom);
    this.lineGeometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 12), 3));
    this.lineMaterial = new THREE.LineBasicMaterial({ color: 0xe8e8e8 });
    this.line = new THREE.Line(this.lineGeometry, this.lineMaterial);
    this.line.frustumCulled = false;
    this.bobber.visible = this.line.visible = false;
    scene.add(this.bobber, this.line);
  }

  get active() { return this.state !== 'idle'; }
  get reeling() { return this.state === 'reeling'; }

  /**
   * Use pressed with the rod in hand. Returns what happened: 'cast', 'hooked', 'reeled in'.
   * @param {THREE.Vector3} eye  @param {THREE.Vector3} look  unit vector the player faces
   */
  use(eye, look) {
    if (this.state === 'idle') {
      this.pos.copy(eye).addScaledVector(look, 0.6);
      this.vel.copy(look).multiplyScalar(CAST_SPEED);
      this.vel.y += 3;
      this.state = 'flying';
      return 'cast';
    }
    if (this.state === 'bite') {
      this.state = 'reeling';
      this.catchGame = new CatchGame(this.fish);
      return 'hooked';
    }
    if (this.state !== 'reeling') { this.stop(); return 'reeled in'; }
    return null;
  }

  stop() { this.state = 'idle'; this.fish = null; this.catchGame = null; this.bobber.visible = this.line.visible = false; }

  /**
   * Each frame. Returns an event when something happens: { bite: fish }, { caught: fish }, { lost: fish }, or null.
   * @param {boolean} holding  is use held (for the mini-game)
   * @param {THREE.Vector3} rodTip  where the line leaves the rod
   * @param {number} brightness  0..1, to darken the bobber and line at night
   */
  update(dt, world, eye, rodTip, holding, brightness) {
    if (this.state === 'idle') return null;
    let event = null;
    if (this.pos.distanceTo(eye) > MAX_LINE) { this.stop(); return null; }

    if (this.state === 'flying') {
      this.vel.y -= GRAVITY * dt;
      const next = this.pos.clone().addScaledVector(this.vel, dt);
      const id = world.getBlock(Math.floor(next.x), Math.floor(next.y), Math.floor(next.z));
      if (id === BLOCK.water) {
        // float on the surface of this water: the top of the column, a little below the top of that block
        let y = Math.floor(next.y);
        while (world.getBlock(Math.floor(next.x), y + 1, Math.floor(next.z)) === BLOCK.water) y++;
        this.pos.set(next.x, y + 1 - 0.125, next.z);
        this.surface = this.pos.y;
        this.state = 'floating';
        this.timer = this.wait();
      } else if (world.isSolid(Math.floor(next.x), Math.floor(next.y), Math.floor(next.z))) {
        this.state = 'landed';                                           // on the ground: nothing will bite here
      } else this.pos.copy(next);
    } else if (this.state === 'floating') {
      this.timer -= dt;
      this.pos.y = this.surface + Math.sin(performance.now() / 400) * 0.02;
      if (this.timer <= 0) {
        const x = Math.floor(this.pos.x), z = Math.floor(this.pos.z), top = Math.floor(this.surface);
        let depth = 0;
        while (depth < DEEP && world.getBlock(x, top - depth, z) === BLOCK.water) depth++;
        const biome = BIOMES[world.generator.biomeAt(x, z)].key;
        this.fish = pickFish(biome, depth >= DEEP ? 'deep' : 'shallow', Math.random());
        this.state = 'bite';
        this.timer = BITE_SECONDS;
        event = { bite: this.fish };
      }
    } else if (this.state === 'bite') {
      this.timer -= dt;
      this.pos.y = this.surface - 0.12;                                 // pulled under
      if (this.timer <= 0) { this.state = 'floating'; this.timer = this.wait(); this.fish = null; this.pos.y = this.surface; }
    } else if (this.state === 'reeling') {
      // the catch runs in steps of at most 1/60 s, so it plays the same at any frame rate
      let result = null;
      for (let left = dt; left > 1e-6 && !result; left -= CATCH_STEP) {
        const step = Math.min(CATCH_STEP, left);
        result = this.catchGame.update(step, this.autoplay ? this.autoplay(this.catchGame) : holding);
      }
      this.pos.y = this.surface - 0.06 + Math.sin(performance.now() / 90) * 0.04;   // the fish tugging
      if (result) { event = { [result]: this.fish }; this.stop(); return event; }
    }
    this.draw(rodTip, brightness);
    return event;
  }

  wait() { return this.waitRange[0] + Math.random() * (this.waitRange[1] - this.waitRange[0]); }

  /** Place the bobber, and draw the line from the rod's tip to it, sagging a little in the middle. */
  draw(rodTip, brightness) {
    this.bobber.visible = this.line.visible = true;
    this.bobber.position.copy(this.pos);
    const k = 0.25 + 0.75 * brightness;
    this.bobberMaterials[0].color.setRGB(0.85 * k, 0.23 * k, 0.18 * k);
    this.bobberMaterials[1].color.setRGB(0.95 * k, 0.94 * k, 0.92 * k);
    this.lineMaterial.color.setRGB(0.9 * k, 0.9 * k, 0.9 * k);
    const a = this.lineGeometry.attributes.position, n = a.count, sag = this.state === 'flying' ? 0 : 0.6;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      a.setXYZ(i, rodTip.x + (this.pos.x - rodTip.x) * t, rodTip.y + (this.pos.y - rodTip.y) * t - Math.sin(t * Math.PI) * sag, rodTip.z + (this.pos.z - rodTip.z) * t);
    }
    a.needsUpdate = true;
  }
}

/**
 * The catch mini-game. A tall track; the fish darts up and down it; your catch zone sits on the track and rises while use is held,
 * falling when it is let go. While the fish is inside the zone the catch meter fills; outside it empties. Full: caught. Empty:
 * it got away. Harder fish dart faster and more often, and the zone is smaller for them.
 * Positions run 0 (bottom) .. 1 (top).
 */
export class CatchGame {
  constructor(fish) {
    this.fish = fish;
    const d = fish.difficulty;
    this.zoneSize = 0.3 - d * 0.022;
    this.zone = 0;                     // bottom of the zone
    this.zoneSpeed = 0;
    this.fishAt = 0.5;
    this.fishTarget = 0.5;
    this.retarget = 0;
    this.fishSpeed = 0.25 + d * 0.13;
    this.progress = 0.3;
    this.drain = 0.18 + d * 0.02;
  }

  get inZone() { return this.fishAt >= this.zone && this.fishAt <= this.zone + this.zoneSize; }

  /** @returns {'caught'|'lost'|null} */
  update(dt, holding) {
    // the zone: lifted while held, falling otherwise, bouncing softly off the bottom
    this.zoneSpeed += (holding ? 2.4 : -2.2) * dt;
    this.zoneSpeed = Math.max(-1.4, Math.min(1.4, this.zoneSpeed));
    this.zone += this.zoneSpeed * dt;
    if (this.zone < 0) { this.zone = 0; this.zoneSpeed = -this.zoneSpeed * 0.3; }
    if (this.zone > 1 - this.zoneSize) { this.zone = 1 - this.zoneSize; this.zoneSpeed = 0; }
    // the fish: heads for a new spot now and then (more often the harder it is)
    this.retarget -= dt;
    if (this.retarget <= 0) {
      this.fishTarget = 0.05 + Math.random() * 0.9;
      this.retarget = (0.5 + Math.random() * 1.5) * (1.4 - this.fish.difficulty * 0.18);
    }
    const step = this.fishSpeed * dt, gap = this.fishTarget - this.fishAt;
    this.fishAt += Math.abs(gap) < step ? gap : Math.sign(gap) * step;
    // the meter
    this.progress += (this.inZone ? 0.3 : -this.drain) * dt;
    if (this.progress >= 1) return 'caught';
    if (this.progress <= 0) return 'lost';
    return null;
  }
}
